// High-craft 60fps Canvas visual demos for Yihui Atlas v4.0 — Wave 2 Slice 1:
// `artcraft` first 33 terms (东方笔墨与传统画理 14 + 西方油画与古典技法 14 + 水彩与水性媒介 5).
// Every demo faithfully implements the taxonomy `visualIdea` of its own term.
// Zero external dependencies, deterministic in `t`, HiDPI-safe, interactive, card-clean.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeOutBack,
  roundRect,
  drawBadge,
  mulberry32,
  valueNoise2D,
  fbm2D,
  drawPaperGrain,
  drawHalftone,
  drawWoodcutHatch,
  drawEditorialLabel,
  createCamera3D,
  project3D,
} from '../engine.js';

const TAU = Math.PI * 2;

// ── Shared colour, control & brush helpers ───────────────────────────────────

const INK = [20, 18, 16];
const XUAN = [238, 230, 212];
const SILK = [226, 210, 176];

function rgb(c, a = 1) {
  const r = Math.round(clamp(c[0], 0, 255));
  const g = Math.round(clamp(c[1], 0, 255));
  const b = Math.round(clamp(c[2], 0, 255));
  return a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function mix(a, b, k) {
  const t = clamp(k, 0, 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function osc(t, period, phase = 0) {
  return 0.5 - 0.5 * Math.cos(TAU * (t / period + phase));
}

function ctrlX(state, t, period = 5, phase = 0) {
  return state.pointer.inside ? state.pointer.x : osc(t, period, phase);
}

function ctrlY(state, t, period = 5, phase = 0) {
  return state.pointer.inside ? state.pointer.y : osc(t, period, phase);
}

const CACHE = new Map();
function memo(key, build) {
  if (CACHE.has(key)) return CACHE.get(key);
  const v = build();
  if (CACHE.size > 96) CACHE.delete(CACHE.keys().next().value);
  CACHE.set(key, v);
  return v;
}

function makeCanvas(w, h) {
  const cw = Math.max(1, Math.round(w));
  const ch = Math.max(1, Math.round(h));
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(cw, ch);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    return c;
  }
  return null;
}

// Mode switcher: click cycles modes; otherwise auto-cycles every `period` seconds.
function clickMode(state, t, n, period, key) {
  const c = state.custom;
  if (state.clickCount > 0) {
    if (c[key + '_n'] !== state.clickCount) {
      c[key + '_n'] = state.clickCount;
      c[key + '_t'] = t;
    }
    const ph = t - (c[key + '_t'] ?? t);
    return { mode: state.clickCount % n, phase: ph < 0 ? 9 : ph, manual: true };
  }
  return { mode: Math.floor(t / period) % n, phase: t % period, manual: false };
}

// Click-placed drops (persisted per mount), pure-in-t for auto ones.
function clickDrops(state, t, key, max = 10) {
  const c = state.custom;
  const arr = c[key] || (c[key] = []);
  const seen = c[key + '_n'] ?? 0;
  if (state.clickCount > seen) {
    arr.push({ x: state.pointer.x, y: state.pointer.y, t0: t, i: state.clickCount });
    if (arr.length > max) arr.shift();
    c[key + '_n'] = state.clickCount;
  }
  return arr.filter((d) => t >= d.t0).map((d) => ({ ...d, age: t - d.t0 }));
}

function autoDrops(list, t, period) {
  const tl = t % period;
  return list.filter((d) => d.t0 <= tl).map((d) => ({ ...d, age: tl - d.t0 }));
}

function paper(ctx, w, h, base = XUAN, opts = {}) {
  ctx.fillStyle = rgb(base);
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(255,252,240,0.18)');
  g.addColorStop(1, 'rgba(92,70,40,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, {
    style: opts.style || 'xuan',
    tone: opts.tone || 'warm',
    alpha: opts.alpha ?? 0.2,
    seed: opts.seed ?? 7,
  });
}

function vignette(ctx, w, h, s = 0.35, col = [10, 8, 6]) {
  const r0 = Math.max(2, Math.min(w, h) * 0.28);
  const r1 = Math.max(r0 + 2, Math.max(w, h) * 0.75);
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, r0, w * 0.5, h * 0.5, r1);
  g.addColorStop(0, rgb(col, 0));
  g.addColorStop(1, rgb(col, s));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function label(ctx, state, text, x, y, opts = {}) {
  if (state.isCard || !text) return;
  drawEditorialLabel(ctx, text, x, y, { fontSize: 8, pill: true, ...opts });
}

function badge(ctx, state, text, w, h, dark = true) {
  if (state.isCard) return;
  drawBadge(ctx, text, w, h, dark);
}

function hudSlider(ctx, state, x, y, width, frac, text, accent = '#d4a24c', dark = true) {
  if (state.isCard) return;
  ctx.save();
  roundRect(ctx, x, y, width, 4, 2);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.18)' : 'rgba(28,26,23,0.16)';
  ctx.fill();
  roundRect(ctx, x, y, Math.max(3, width * clamp(frac)), 4, 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + width * clamp(frac), y + 2, 5, 0, TAU);
  ctx.fillStyle = dark ? '#f5f2eb' : '#1c1a17';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (text) {
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = dark ? 'rgba(245,242,235,0.82)' : 'rgba(28,26,23,0.78)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(text, x, y - 4);
  }
  ctx.restore();
}

function blobPath(ctx, cx, cy, r, seed, rough = 0.25, steps = 56, freq = 2.2, squash = 1, hf = 0) {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const n = fbm2D(ca * freq + seed, sa * freq + seed * 1.7, 4);
    const nh = hf > 0 ? (valueNoise2D(ca * 9 + seed * 3, sa * 9 - seed, seed | 0) - 0.5) * hf : 0;
    const rr = Math.max(0.5, r * (1 + (n - 0.5) * 2 * rough + nh));
    const x = cx + ca * rr;
    const y = cy + sa * rr * squash;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function strokePoly(ctx, pts, widths) {
  const n = pts.length;
  if (n < 2) return false;
  const L = [];
  const R = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[Math.min(n - 1, i + 1)];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const hw = Math.max(0.15, widths[i] * 0.5);
    L.push([pts[i].x + nx * hw, pts[i].y + ny * hw]);
    R.push([pts[i].x - nx * hw, pts[i].y - ny * hw]);
  }
  ctx.beginPath();
  ctx.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath();
  return true;
}

function cubic(p0, p1, p2, p3, u) {
  const v = 1 - u;
  return {
    x: v * v * v * p0.x + 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u * u * u * p3.x,
    y: v * v * v * p0.y + 3 * v * v * u * p1.y + 3 * v * u * u * p2.y + u * u * u * p3.y,
  };
}

function sampleCubic(p0, p1, p2, p3, n, uMax = 1) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(cubic(p0, p1, p2, p3, (i / n) * uMax));
  return out;
}

function P(x, y) {
  return { x, y };
}

// Mountain silhouette (East-Asian peak), returns ridge points from x0 to x1.
function mountainPts(x0, x1, baseY, height, seed, opts = {}) {
  const { n = 48, jag = 0.35, sharp = 1.2, skew = 0 } = opts;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const us = clamp(u + skew * u * (1 - u), 0, 1);
    const env = Math.pow(Math.sin(Math.PI * us), sharp);
    const nn = fbm2D(u * 5 + seed, seed * 0.37, 4);
    pts.push(P(lerp(x0, x1, u), baseY - height * env * (1 - jag + jag * 2 * nn)));
  }
  return pts;
}

function mountainPath(ctx, pts, baseY) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, baseY);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.lineTo(pts[pts.length - 1].x, baseY);
  ctx.closePath();
}

function inkMountain(ctx, pts, baseY, alpha, col = INK, mist = 0.85) {
  let top = baseY;
  for (const p of pts) top = Math.min(top, p.y);
  mountainPath(ctx, pts, baseY);
  const g = ctx.createLinearGradient(0, top, 0, baseY);
  g.addColorStop(0, rgb(col, alpha));
  g.addColorStop(clamp(1 - mist * 0.6, 0.05, 0.95), rgb(col, alpha * 0.7));
  g.addColorStop(1, rgb(col, 0));
  ctx.fillStyle = g;
  ctx.fill();
}

function mistBand(ctx, w, y, hh, t, speed, col = [246, 241, 228], a = 0.55) {
  const off = ((t * speed) % 1) * w;
  for (let k = -1; k <= 1; k++) {
    const cx = off + k * w;
    const g = ctx.createRadialGradient(cx, y, 1, cx, y, w * 0.55);
    g.addColorStop(0, rgb(col, a));
    g.addColorStop(1, rgb(col, 0));
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(1, Math.max(0.05, hh / (w * 0.55)));
    ctx.translate(0, -y);
    ctx.fillStyle = g;
    ctx.fillRect(cx - w * 0.6, y - w * 0.6, w * 1.2, w * 1.2);
    ctx.restore();
  }
}

function sealStamp(ctx, x, y, s, text = '意') {
  ctx.save();
  roundRect(ctx, x, y, s, s, s * 0.08);
  ctx.fillStyle = 'rgba(178,34,30,0.86)';
  ctx.fill();
  ctx.font = `700 ${Math.round(s * 0.62)}px "KaiTi","STKaiti","SimSun",serif`;
  ctx.fillStyle = 'rgba(244,232,210,0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + s / 2, y + s / 2 + 1);
  ctx.restore();
}

// ── Oriental-brush pine-needle cluster ───────────────────────────────────────
function pineCluster(ctx, x, y, r, col, a, seed, lw = 1) {
  const rng = mulberry32(seed);
  ctx.strokeStyle = rgb(col, a);
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const base = -Math.PI * 0.5 + (rng() - 0.5) * 0.6;
  for (let i = 0; i < 13; i++) {
    const ang = base + (i / 12 - 0.5) * Math.PI * 1.05;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * r * (0.8 + rng() * 0.3), y + Math.sin(ang) * r * (0.8 + rng() * 0.3));
  }
  ctx.stroke();
}

export const META = {
  'cavalier-scattered-perspective': { goldenTime: 1.6 },
  'ji-bai-dang-hei': { goldenTime: 1.5 },
  'flying-white-feibai': { goldenTime: 2.2 },
  'ink-five-tones': { goldenTime: 1.6 },
  'broken-ink-pomo': { goldenTime: 2.4 },
  'cunfa-rock-strokes': { goldenTime: 1.8 },
  'mogu-boneless-painting': { goldenTime: 2.4 },
  'gongbi-fine-line': { goldenTime: 3.2 },
  'blue-green-shanshui': { goldenTime: 1.6 },
  'ukiyo-e-bokashi': { goldenTime: 1.6 },
  'rimpa-tarashikomi': { goldenTime: 2.4 },
  'suzhou-new-year-print': { goldenTime: 4.6 },
  'baimiao-line-modulation': { goldenTime: 2.0 },
  'seal-carving-zhuangke': { goldenTime: 1.6 },
  'sfumato-smoky-veil': { goldenTime: 2.0 },
  'impasto-thick-relief': { goldenTime: 1.6 },
  'glazing-optical-layer': { goldenTime: 1.8 },
  'scumbling-broken-veil': { goldenTime: 2.2 },
  'alla-prima-wet-on-wet': { goldenTime: 2.6 },
  'grisaille-underpainting': { goldenTime: 1.6 },
  'tenebrism-spotlight-dark': { goldenTime: 1.6 },
  'pointillism-optical-mix': { goldenTime: 1.4 },
  'lost-and-found-edges': { goldenTime: 1.6 },
  'palette-knife-edge': { goldenTime: 3.0 },
  'egg-tempera-hatching': { goldenTime: 1.6 },
  'buon-fresco-plaster': { goldenTime: 1.8 },
  'sgraffito-scratch-layer': { goldenTime: 3.0 },
  'gold-leaf-gilding': { goldenTime: 1.6 },
  'wet-on-wet-bloom': { goldenTime: 2.6 },
  'watercolor-cauliflower-backrun': { goldenTime: 2.4 },
  'pigment-granulation': { goldenTime: 2.8 },
  'graded-wash-sky': { goldenTime: 3.6 },
  'gouache-velvet-flat': { goldenTime: 3.0 },
};

export const DEMOS = {
  // ═══════════════════════════════════════════════════════════════════════════
  // PART 1 · 东方笔墨与传统画理 (1 – 14)
  // ═══════════════════════════════════════════════════════════════════════════

  // 1. 散点透视游观 — 横卷山水随鼠标左右展卷连续平移视点，近岸茅屋/中景飞瀑/远山主峰各自成立
  'cavalier-scattered-perspective': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [236, 226, 204], { style: 'xuan', alpha: 0.24, seed: 101 });

    // Scroll world width = 2.6 * w; view pans smoothly across 3 independent viewpoints
    const scrollFrac = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.5 - 0.5 * Math.cos(t * 0.55);
    const worldW = w * 2.55;
    const camX = scrollFrac * (worldW - w);

    // Top/bottom brocade silk mount borders (手卷绫边)
    const rim = Math.max(8, h * 0.065);
    const viewY = rim;
    const viewH = h - rim * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, viewY, w, viewH);
    ctx.clip();

    // Subtle warm sky wash inside scroll
    const skyG = ctx.createLinearGradient(0, viewY, 0, viewY + viewH);
    skyG.addColorStop(0, 'rgba(216,198,162,0.34)');
    skyG.addColorStop(0.55, 'rgba(240,232,214,0.08)');
    skyG.addColorStop(1, 'rgba(184,174,154,0.28)');
    ctx.fillStyle = skyG;
    ctx.fillRect(0, viewY, w, viewH);

    // Three distinct scenic centers (each rendered in parallel orthographic-like projection, no single VP)
    // Parallax shifts are intentionally gentle (shifting viewpoint, not converging perspective)
    ctx.save();
    ctx.translate(-camX * 0.62, 0);
    // Far peaks across the whole scroll (高远 + 平远)
    const far1 = mountainPts(-w * 0.1, worldW * 0.52, viewY + viewH * 0.62, viewH * 0.44, 11, { n: 56, jag: 0.34, sharp: 1.05 });
    inkMountain(ctx, far1, viewY + viewH * 0.62, 0.22, [48, 56, 62], 0.92);
    const far2 = mountainPts(worldW * 0.34, worldW * 0.96, viewY + viewH * 0.60, viewH * 0.52, 27, { n: 64, jag: 0.42, sharp: 1.25, skew: 0.12 });
    inkMountain(ctx, far2, viewY + viewH * 0.60, 0.34, [34, 42, 48], 0.88);
    // Principal distant summit (远山主峰) at right third
    const summit = mountainPts(worldW * 0.66, worldW * 1.08, viewY + viewH * 0.64, viewH * 0.58, 43, { n: 60, jag: 0.38, sharp: 1.45 });
    inkMountain(ctx, summit, viewY + viewH * 0.64, 0.48, [26, 32, 36], 0.82);
    // Ochre & mineral-green accents on summit ridges
    ctx.strokeStyle = 'rgba(72,96,88,0.26)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 6; i < summit.length - 6; i++) {
      const p = summit[i];
      if (i === 6) ctx.moveTo(p.x, p.y + 3);
      else ctx.lineTo(p.x, p.y + 3);
    }
    ctx.stroke();
    ctx.restore();

    // Floating mist separating far/mid planes
    mistBand(ctx, w, viewY + viewH * 0.58, viewH * 0.16, t, 0.03, [242, 236, 220], 0.64);

    // Mid-ground layer: cliffs + cascading waterfall (中景飞瀑) + stone bridge + pines
    ctx.save();
    ctx.translate(-camX * 0.88, 0);
    const midCliffL = mountainPts(worldW * 0.24, worldW * 0.52, viewY + viewH * 0.84, viewH * 0.56, 53, { n: 44, jag: 0.44, sharp: 1.15 });
    inkMountain(ctx, midCliffL, viewY + viewH * 0.84, 0.68, [28, 30, 28], 0.72);
    const midCliffR = mountainPts(worldW * 0.46, worldW * 0.72, viewY + viewH * 0.86, viewH * 0.50, 61, { n: 40, jag: 0.38, sharp: 1.25 });
    inkMountain(ctx, midCliffR, viewY + viewH * 0.86, 0.58, [34, 38, 36], 0.76);

    // Animated waterfall in the cleft (中景飞瀑)
    const wfX = worldW * 0.475;
    const wfTop = viewY + viewH * 0.35;
    const wfBot = viewY + viewH * 0.78;
    const wfW = Math.max(7, w * 0.032);
    ctx.fillStyle = 'rgba(244,240,228,0.88)';
    ctx.fillRect(wfX - wfW * 0.5, wfTop, wfW, wfBot - wfTop);
    for (let s = 0; s < 5; s++) {
      const sx = wfX - wfW * 0.38 + (s / 4) * wfW * 0.76;
      ctx.strokeStyle = s % 2 === 0 ? 'rgba(92,108,112,0.34)' : 'rgba(255,252,246,0.92)';
      ctx.lineWidth = s % 2 === 0 ? 1 : 1.5;
      ctx.beginPath();
      const dashOff = (t * 28 + s * 11) % 16;
      for (let y = wfTop + dashOff; y < wfBot; y += 16) {
        ctx.moveTo(sx, y);
        ctx.lineTo(sx + Math.sin(y * 0.15 + s) * 1.2, Math.min(wfBot, y + 9));
      }
      ctx.stroke();
    }
    // Waterfall splash mist
    for (let k = 0; k < 5; k++) {
      const r = 6 + ((t * 9 + k * 4.5) % 14);
      const a = (1 - r / 20) * 0.45;
      ctx.fillStyle = `rgba(246,242,232,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(wfX + Math.sin(k * 2.1 + t) * 8, wfBot - 2, r, 0, TAU);
      ctx.fill();
    }

    // Temple pavilion perched on far-right ridge (高远观景亭)
    const pvX = worldW * 0.79;
    const pvY = viewY + viewH * 0.43;
    ctx.strokeStyle = 'rgba(28,24,20,0.84)';
    ctx.fillStyle = 'rgba(136,56,40,0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pvX - 15, pvY);
    ctx.quadraticCurveTo(pvX, pvY - 12, pvX + 15, pvY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pvX - 9, pvY);
    ctx.lineTo(pvX - 9, pvY + 11);
    ctx.moveTo(pvX + 9, pvY);
    ctx.lineTo(pvX + 9, pvY + 11);
    ctx.stroke();
    ctx.restore();

    // Foreground plane: near riverbank, thatched cottage (近岸茅屋), willow/pine, skiff
    ctx.save();
    ctx.translate(-camX, 0);
    // River ripples spanning the lower scroll
    ctx.strokeStyle = 'rgba(66,76,80,0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 22; i++) {
      const rx = (i * 0.115 + 0.03) * worldW + Math.sin(t * 1.4 + i) * 4;
      const ry = viewY + viewH * (0.76 + (i % 4) * 0.055);
      const len = 18 + (i % 3) * 14;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + len * 0.5, ry + Math.sin(t * 2 + i) * 1.4, rx + len, ry);
      ctx.stroke();
    }

    // Near rocky promontory on left third
    const bankPts = mountainPts(-20, worldW * 0.34, viewY + viewH + 4, viewH * 0.36, 77, { n: 36, jag: 0.25, sharp: 0.85 });
    inkMountain(ctx, bankPts, viewY + viewH + 4, 0.84, [30, 28, 24], 0.35);

    // Thatched cottage (近岸茅屋 — parallel isometric-like roof, own eye level)
    const hx = worldW * 0.145;
    const hy = viewY + viewH * 0.67;
    // Ochre thatched roof
    ctx.fillStyle = 'rgba(176,138,84,0.88)';
    ctx.strokeStyle = 'rgba(26,22,18,0.88)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx - 24, hy + 4);
    ctx.lineTo(hx - 14, hy - 11);
    ctx.lineTo(hx + 16, hy - 11);
    ctx.lineTo(hx + 26, hy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cottage walls & warm lantern window
    ctx.fillStyle = 'rgba(232,222,200,0.92)';
    ctx.fillRect(hx - 17, hy + 4, 34, 17);
    ctx.strokeRect(hx - 17, hy + 4, 34, 17);
    ctx.fillStyle = `rgba(218,128,46,${(0.72 + 0.18 * Math.sin(t * 3)).toFixed(3)})`;
    ctx.fillRect(hx - 6, hy + 9, 9, 8);
    // Flanking ink pines
    ctx.strokeStyle = 'rgba(26,22,18,0.88)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hx - 30, hy + 22);
    ctx.quadraticCurveTo(hx - 35, hy - 4, hx - 26, hy - 22);
    ctx.stroke();
    pineCluster(ctx, hx - 26, hy - 22, 13, INK, 0.86, 12, 1.1);
    pineCluster(ctx, hx - 36, hy - 11, 10, [32, 46, 38], 0.78, 19, 1.0);

    // Drifting sampan boat between scenes
    const bx = worldW * 0.38 + Math.sin(t * 0.7) * 18;
    const by = viewY + viewH * 0.86;
    ctx.fillStyle = 'rgba(28,24,20,0.88)';
    ctx.beginPath();
    ctx.moveTo(bx - 16, by);
    ctx.quadraticCurveTo(bx, by + 6, bx + 18, by - 2);
    ctx.quadraticCurveTo(bx + 2, by + 2, bx - 16, by);
    ctx.fill();
    // Boatman with straw hat
    ctx.beginPath();
    ctx.moveTo(bx - 4, by - 1);
    ctx.lineTo(bx - 1, by - 9);
    ctx.moveTo(bx - 7, by - 8);
    ctx.lineTo(bx + 5, by - 8);
    ctx.strokeStyle = 'rgba(28,24,20,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Right shore boulder & pine anchoring far-right viewpoint
    const rBank = mountainPts(worldW * 0.74, worldW * 1.04, viewY + viewH + 4, viewH * 0.28, 91, { n: 28, jag: 0.3, sharp: 0.9 });
    inkMountain(ctx, rBank, viewY + viewH + 4, 0.78, [34, 34, 30], 0.32);
    sealStamp(ctx, worldW * 0.94, viewY + 14, 15, '游');

    // Viewpoint reticle indicators showing 3 independent stations (non-converging)
    if (!state.isCard) {
      const stations = [
        { x: worldW * 0.15, y: viewY + 18, name: '视点 I · 近岸茅屋' },
        { x: worldW * 0.48, y: viewY + 18, name: '视点 II · 中景飞瀑' },
        { x: worldW * 0.81, y: viewY + 18, name: '视点 III · 远山主峰' },
      ];
      for (const st of stations) {
        const sx = st.x;
        ctx.strokeStyle = 'rgba(176,56,40,0.52)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, st.y + 12);
        ctx.lineTo(sx, viewY + viewH * 0.32);
        ctx.stroke();
        ctx.setLineDash([]);
        drawEditorialLabel(ctx, st.name, sx, st.y, { align: 'center', dark: false, pill: true, fontSize: 8, accent: '#b43c2c' });
      }
    }
    ctx.restore();
    ctx.restore();

    // Silk brocade scroll mount borders + jade end roller bars
    const brocade = ctx.createLinearGradient(0, 0, w, 0);
    brocade.addColorStop(0, '#c8b896');
    brocade.addColorStop(0.5, '#d6c8a8');
    brocade.addColorStop(1, '#bfa982');
    ctx.fillStyle = brocade;
    ctx.fillRect(0, 0, w, rim);
    ctx.fillRect(0, h - rim, w, rim);
    ctx.strokeStyle = 'rgba(82,62,38,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, rim);
    ctx.lineTo(w, rim);
    ctx.moveTo(0, h - rim);
    ctx.lineTo(w, h - rim);
    ctx.stroke();

    // Mini scroll-position rail on top brocade
    const railW = w * 0.36;
    const railX = (w - railW) * 0.5;
    const railY = rim * 0.5;
    ctx.strokeStyle = 'rgba(72,54,34,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(railX, railY);
    ctx.lineTo(railX + railW, railY);
    ctx.stroke();
    ctx.fillStyle = '#a63628';
    roundRect(ctx, railX + scrollFrac * (railW - 22), railY - 2.5, 22, 5, 2.5);
    ctx.fill();

    const zone = scrollFrac < 0.33 ? '近岸茅屋' : scrollFrac < 0.67 ? '中景飞瀑' : '远山主峰';
    badge(ctx, state, `散点游观 · ${zone} · 展卷 ${Math.round(scrollFrac * 100)}%`, w, h, false);
  },

  // 2. 计白当黑虚实相生 — 寥寥浓墨松枝与孤舟把大片素宣空白化作烟波江水，点击翻转黑白
  'ji-bai-dang-hei': (ctx, w, h, t, state) => {
    const { mode, phase } = clickMode(state, t, 2, 3.6, 'jbdh');
    const flip = mode === 1 ? smoothstep(0, 0.65, phase) : 1 - smoothstep(0, 0.65, phase);

    const bg = mix([242, 236, 222], [18, 19, 22], flip);
    const fg = mix([18, 18, 20], [238, 232, 218], flip);
    const subFg = mix([54, 58, 62], [176, 172, 160], flip);

    ctx.fillStyle = rgb(bg);
    ctx.fillRect(0, 0, w, h);
    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: flip > 0.5 ? 'dark' : 'warm', alpha: 0.16, seed: 202 });

    // Subtle breathing void — only the minimal water-ripple hints wake up the vast blankness
    const breath = 0.5 + 0.5 * Math.sin(t * 1.15);

    // Upper-left sparse ink cliff & gnarled pine branch reaching into the emptiness
    ctx.save();
    ctx.fillStyle = rgb(fg, 0.9);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.24, 0);
    ctx.quadraticCurveTo(w * 0.16, h * 0.14, w * 0.09, h * 0.25);
    ctx.quadraticCurveTo(w * 0.04, h * 0.34, 0, h * 0.38);
    ctx.closePath();
    ctx.fill();

    // Sweeping pine bough with organic brush width taper
    const sway = Math.sin(t * 1.3) * 3.5;
    const boughPts = sampleCubic(
      P(w * 0.08, h * 0.14),
      P(w * 0.22, h * 0.10),
      P(w * 0.34, h * 0.24 + sway * 0.4),
      P(w * 0.48, h * 0.18 + sway),
      26
    );
    const boughW = boughPts.map((_, i) => lerp(7.5, 1.2, i / 26) * (0.85 + 0.2 * Math.sin(i * 0.9)));
    strokePoly(ctx, boughPts, boughW);
    ctx.fillStyle = rgb(fg, 0.92);
    ctx.fill();

    // Secondary twig
    const twigPts = sampleCubic(
      boughPts[11],
      P(w * 0.26, h * 0.28 + sway * 0.5),
      P(w * 0.32, h * 0.32 + sway * 0.7),
      P(w * 0.39, h * 0.29 + sway * 0.8),
      14
    );
    strokePoly(ctx, twigPts, twigPts.map((_, i) => lerp(3.4, 0.7, i / 14)));
    ctx.fill();

    // Crisp needle fans
    const clusters = [
      [boughPts[15].x, boughPts[15].y, 16, 11],
      [boughPts[20].x, boughPts[20].y - 2, 18, 23],
      [boughPts[25].x, boughPts[25].y, 15, 37],
      [twigPts[13].x, twigPts[13].y, 13, 51],
    ];
    for (const [cx, cy, r, sd] of clusters) {
      pineCluster(ctx, cx, cy, r * (w / 320), fg, 0.9, sd, 1.15);
    }
    ctx.restore();

    // Lone fishing boat anchored in the vast blankness (一叶孤舟 — Ma Yuan "寒江独钓")
    const bx = w * 0.62 + Math.sin(t * 0.85) * 9;
    const by = h * 0.72 + Math.cos(t * 1.4) * 2.2;
    ctx.save();
    ctx.fillStyle = rgb(fg, 0.92);
    ctx.strokeStyle = rgb(fg, 0.9);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 28, by - 3);
    ctx.quadraticCurveTo(bx - 4, by + 8, bx + 28, by - 4);
    ctx.quadraticCurveTo(bx + 2, by + 2, bx - 28, by - 3);
    ctx.fill();

    // Angler silhouette + fishing rod curving into the blank river
    ctx.beginPath();
    ctx.arc(bx + 2, by - 11, 3.2, 0, TAU);
    ctx.fill();
    // Bamboo hat
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(bx - 5, by - 12);
    ctx.quadraticCurveTo(bx + 2, by - 17, bx + 9, by - 12);
    ctx.stroke();
    // Bowed torso
    ctx.beginPath();
    ctx.moveTo(bx + 2, by - 8);
    ctx.quadraticCurveTo(bx - 2, by - 3, bx + 1, by);
    ctx.stroke();
    // Slender fishing rod + silk line
    ctx.lineWidth = 1.15;
    const tipX = bx - 36;
    const tipY = by - 22 + Math.sin(t * 1.9) * 2.5;
    ctx.beginPath();
    ctx.moveTo(bx - 2, by - 6);
    ctx.quadraticCurveTo(bx - 20, by - 20, tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = rgb(subFg, 0.45);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - 3, by + 7);
    ctx.stroke();

    // Concentric delicate water rings where line touches the "blank" river
    for (let r = 0; r < 3; r++) {
      const prog = ((t * 0.55 + r / 3) % 1);
      const rx = 5 + prog * 34;
      const ry = rx * 0.24;
      ctx.strokeStyle = rgb(subFg, (1 - prog) * 0.48);
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.ellipse(tipX - 3, by + 7, rx, ry, 0, 0, TAU);
      ctx.stroke();
    }

    // Two tiny distant water ripples giving depth to the empty paper
    for (let i = 0; i < 4; i++) {
      const rx = w * (0.28 + i * 0.16) + Math.sin(t * 0.7 + i * 2) * 8;
      const ry = h * (0.56 + (i % 2) * 0.24);
      ctx.strokeStyle = rgb(subFg, 0.2 + 0.12 * breath);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(rx - 14, ry);
      ctx.quadraticCurveTo(rx, ry + 1.8, rx + 14, ry);
      ctx.stroke();
    }
    ctx.restore();

    // Faint seal stamp in vermilion (holds visual anchor in both polarities)
    sealStamp(ctx, w - 28, 12, 16, '白');

    // Void ratio readout
    label(ctx, state, flip > 0.5 ? '黑白反转 · 虚实互证' : '留白 ≈ 86% · 无画处皆江波', w * 0.5, 13, {
      align: 'center',
      dark: flip > 0.5,
    });
    badge(ctx, state, flip > 0.5 ? '反转视域 · 虚即实（点击切换）' : '计白当黑 · 以少胜多（点击翻转）', w, h, flip > 0.5);
  },

  // 3. 枯笔飞白牵丝 — 高速拖动画笔掠过纸面，蓄墨将尽自然撕裂出苍劲丝缕留白
  'flying-white-feibai': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [239, 231, 214], { style: 'xuan', alpha: 0.26, seed: 303 });

    // Track live pointer trail when dragging/moving; also draw an expressive calligraphic cursive sweep
    const trail = state.custom.trail || (state.custom.trail = []);
    if (state.pointer.inside) {
      const px = state.pointer.x * w;
      const py = state.pointer.y * h;
      const prev = trail[trail.length - 1];
      const dist = prev ? Math.hypot(px - prev.x, py - prev.y) : 99;
      if (dist > 3) {
        const dt = prev ? Math.max(0.012, t - prev.t) : 0.02;
        const speed = clamp(dist / (dt * 420), 0.1, 1.5);
        trail.push({ x: px, y: py, t, speed });
        if (trail.length > 64) trail.shift();
      }
    }

    // Helper: render a dry-brush bristle stroke along a polyline with speed-dependent feibai splitting
    function drawDryStroke(pts, baseW, inkLoad, seed) {
      const bristles = 19;
      const rng = mulberry32(seed);
      const offsets = [];
      for (let b = 0; b < bristles; b++) {
        const u = (b / (bristles - 1)) * 2 - 1;
        offsets.push({
          u,
          w: (0.65 + rng() * 0.95) * (1 - Math.abs(u) * 0.35),
          dryBias: rng(),
          jitter: (rng() - 0.5) * 0.3,
        });
      }

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const frac = i / Math.max(1, pts.length - 1);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        // Pressure envelope (heavy entry, swift dry mid-sweep, flying tail)
        const pressure = Math.sin(Math.PI * Math.pow(frac, 0.72));
        const bw = Math.max(2, baseW * (0.28 + 0.92 * pressure));
        const speed = clamp(b.speed ?? 0.65, 0.1, 1.5);
        // Remaining ink drops as stroke progresses AND as speed rises -> opens crisp white gaps
        const wetness = clamp(inkLoad * (1 - frac * 0.78) - speed * 0.42, 0.06, 1);

        // Wet core only when brush still has enough ink
        if (wetness > 0.56) {
          ctx.strokeStyle = rgb(INK, (wetness - 0.5) * 1.45);
          ctx.lineWidth = bw * 0.78;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }

        // Individual split bristles tearing paper tooth into white filaments (飞白牵丝)
        for (let k = 0; k < bristles; k++) {
          const br = offsets[k];
          const tooth = valueNoise2D(b.x * 0.14 + k * 2.3, b.y * 0.14 - seed, seed);
          const edgeDrop = Math.abs(br.u) * 0.32;
          const threshold = 1 - wetness + edgeDrop;
          if (tooth * 0.75 + br.dryBias * 0.35 < threshold) continue;

          const off = (br.u + br.jitter * (1 - wetness)) * bw * 0.52;
          const alpha = clamp((wetness * 0.9 + 0.25) * (0.55 + tooth * 0.45), 0.16, 0.95);
          ctx.strokeStyle = rgb(INK, alpha);
          ctx.lineWidth = Math.max(0.55, (bw / bristles) * 1.35 * br.w);
          ctx.beginPath();
          ctx.moveTo(a.x + nx * off, a.y + ny * off);
          ctx.lineTo(b.x + nx * off, b.y + ny * off);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Animated cursive calligraphy sweeping cycle (3.6s loop, always visible and moving)
    const cycle = (t % 3.8) / 3.8;
    const progress = smoothstep(0.02, 0.86, cycle);
    const speedCtrl = state.pointer.inside ? lerp(0.3, 1.35, state.pointer.x) : lerp(0.38, 1.25, osc(t, 5.2));

    // Primary heroic sweeping stroke ("疾风劲草" S-flourish)
    const p0 = P(w * 0.11, h * 0.68);
    const p1 = P(w * 0.26, h * 0.14);
    const p2 = P(w * 0.66, h * 0.88);
    const p3 = P(w * 0.89, h * 0.24);
    const steps = Math.max(6, Math.floor(62 * progress));
    const mainPts = [];
    for (let i = 0; i <= steps; i++) {
      const u = (i / 62);
      const pt = cubic(p0, p1, p2, p3, u);
      mainPts.push({ ...pt, speed: speedCtrl * (0.55 + 0.9 * u) });
    }
    drawDryStroke(mainPts, Math.min(w, h) * 0.145, 0.96, 31);

    // Secondary crisp horizontal flick (牵丝收锋) once primary passes 55%
    if (progress > 0.52) {
      const p2prog = clamp((progress - 0.52) / 0.45);
      const s2 = Math.max(4, Math.floor(32 * p2prog));
      const flick = [];
      for (let i = 0; i <= s2; i++) {
        const u = i / 32;
        const pt = cubic(P(w * 0.22, h * 0.78), P(w * 0.44, h * 0.62), P(w * 0.68, h * 0.52), P(w * 0.86, h * 0.64), u);
        flick.push({ ...pt, speed: speedCtrl * (0.85 + 0.6 * u) });
      }
      drawDryStroke(flick, Math.min(w, h) * 0.08, 0.72, 79);
    }

    // Live interactive brush stroke when pointer is moving on canvas
    if (trail.length > 2) {
      drawDryStroke(trail, Math.min(w, h) * 0.10, 0.82, 137);
    }

    // Moving brush tip indicator at current head
    const head = mainPts[mainPts.length - 1];
    if (head && progress < 0.96) {
      ctx.save();
      ctx.fillStyle = 'rgba(176,42,32,0.72)';
      ctx.beginPath();
      ctx.arc(head.x, head.y, 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    sealStamp(ctx, w - 28, h - 28, 16, '飞');
    hudSlider(ctx, state, 12, 22, Math.min(115, w * 0.34), clamp((speedCtrl - 0.3) / 1.05), `运笔速度 · 飞白度 ${Math.round(speedCtrl * 72)}%`, '#9e3226', false);
    badge(ctx, state, '枯笔飞白 · 疾笔裂墨露纸纹', w, h, false);
  },

  // 4. 墨分五色焦浓重淡清 — 单一墨锭兑水浓度分化焦/浓/重/淡/清五重山岚层级
  'ink-five-tones': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [240, 234, 219], { style: 'xuan', alpha: 0.22, seed: 404 });

    // Water dilution control (0 = dry/dense焦墨 bias, 1 = misty/dilute清墨 bias)
    const water = ctrlX(state, t, 5.4, 0.1);

    // 5 canonical tones from farthest (清) to nearest (焦)
    const tones = [
      { name: '清', en: 'Qing', baseA: 0.13, col: [56, 64, 72], y: 0.44, ht: 0.30, seed: 12, mist: 0.95 },
      { name: '淡', en: 'Dan',  baseA: 0.28, col: [46, 52, 58], y: 0.56, ht: 0.34, seed: 25, mist: 0.88 },
      { name: '重', en: 'Zhong',baseA: 0.48, col: [36, 40, 44], y: 0.68, ht: 0.36, seed: 39, mist: 0.76 },
      { name: '浓', en: 'Nong', baseA: 0.72, col: [26, 28, 30], y: 0.80, ht: 0.34, seed: 54, mist: 0.58 },
      { name: '焦', en: 'Jiao', baseA: 0.94, col: [14, 14, 15], y: 0.94, ht: 0.28, seed: 68, mist: 0.22 },
    ];

    // Water dilution shifts atmospheric spread & feathering
    const feather = lerp(0.55, 1.35, water);
    const densityMod = lerp(1.14, 0.78, water);

    for (let i = 0; i < tones.length; i++) {
      const lv = tones[i];
      const sway = Math.sin(t * (0.45 + i * 0.1) + i * 1.4) * (2.5 + (4 - i) * 1.5);
      const pts = mountainPts(-w * 0.06, w * 1.06, h * lv.y + sway * 0.3, h * lv.ht, lv.seed, {
        n: 52,
        jag: 0.26 + i * 0.04,
        sharp: 0.95 + i * 0.08,
        skew: (i % 2 === 0 ? 1 : -1) * 0.16,
      });
      const a = clamp(lv.baseA * densityMod, 0.08, 0.96);

      // Soft ink-bleed halo expanding with water content
      if (water > 0.18) {
        ctx.save();
        ctx.translate(0, -water * (4 - i) * 1.4);
        inkMountain(ctx, pts, h * lv.y + 6, a * 0.24 * water, lv.col, clamp(lv.mist * feather, 0.3, 1));
        ctx.restore();
      }
      inkMountain(ctx, pts, h * lv.y + 4, a, lv.col, clamp(lv.mist * feather, 0.2, 1));

      // Mist veil between mountain ranks
      if (i < 4) {
        mistBand(ctx, w, h * lv.y - 2, h * (0.09 + water * 0.06), t, 0.02 + i * 0.006, [242, 236, 222], 0.32 + water * 0.28);
      }

      // Crisp焦墨 pine silhouettes on the foremost ridge
      if (i === 4) {
        const px = pts[Math.floor(pts.length * 0.26)];
        const px2 = pts[Math.floor(pts.length * 0.74)];
        pineCluster(ctx, px.x, px.y - 4, 10, [14, 14, 14], 0.94, 41, 1.1);
        pineCluster(ctx, px2.x, px2.y - 5, 11, [14, 14, 14], 0.94, 57, 1.1);
      }
    }

    // Right-side ink-swatch scale bar (五色色阶条: 焦 / 浓 / 重 / 淡 / 清)
    if (!state.isCard) {
      const swW = 24;
      const swX = w - swW - 10;
      const swY = 12;
      const swH = h - 44;
      const stepH = swH / 5;
      ctx.save();
      roundRect(ctx, swX - 3, swY - 3, swW + 6, swH + 6, 5);
      ctx.fillStyle = 'rgba(244,238,224,0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,28,24,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      for (let i = 0; i < 5; i++) {
        const lv = tones[4 - i]; // top = 焦, bottom = 清
        const y0 = swY + i * stepH;
        const a = clamp(lv.baseA * densityMod, 0.09, 0.96);
        roundRect(ctx, swX, y0 + 1, swW, stepH - 2, 3);
        ctx.fillStyle = rgb(lv.col, a);
        ctx.fill();
        ctx.font = '700 9px "KaiTi","STKaiti",serif';
        ctx.fillStyle = a > 0.45 ? 'rgba(246,240,228,0.92)' : 'rgba(30,28,24,0.84)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lv.name, swX + swW * 0.5, y0 + stepH * 0.5);
      }
      ctx.restore();
    }

    hudSlider(ctx, state, 12, 22, Math.min(115, w * 0.34), water, `兑水含水量 ${Math.round(water * 100)}%`, '#4c5e68', false);
    badge(ctx, state, `墨分五色 · 焦浓重淡清 · 水分 ${Math.round(water * 100)}%`, w, h, false);
  },

  // 5. 破墨水墨交融 — 趁淡墨未干滴入浓墨（浓破淡）或清水（水破墨），实时演算边缘羽化冲撞
  'broken-ink-pomo': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [238, 232, 216], { style: 'xuan', alpha: 0.25, seed: 505 });

    // Mode alternates 浓破淡 vs 水破墨 (or user clicks to drop ink/water in alternating modes)
    const period = 5.4;
    const isWaterBreak = state.clickCount > 0 ? (state.clickCount % 2 === 0) : (Math.floor(t / period) % 2 === 1);

    // Base wet pale-ink pool (第一层未干淡墨)
    const poolCx = w * 0.5;
    const poolCy = h * 0.5;
    const poolR = Math.min(w, h) * 0.42;
    ctx.save();
    for (let ring = 3; ring >= 0; ring--) {
      const rr = poolR * (0.76 + ring * 0.105);
      blobPath(ctx, poolCx, poolCy, rr, 17 + ring * 2.1, 0.22, 64, 2.3, 0.74, 0.04);
      const grad = ctx.createRadialGradient(poolCx, poolCy, rr * 0.1, poolCx, poolCy, rr);
      grad.addColorStop(0, `rgba(46,52,58,${(0.18 + (3 - ring) * 0.06).toFixed(3)})`);
      grad.addColorStop(0.82, `rgba(38,44,50,${(0.22 + (3 - ring) * 0.04).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(38,44,50,0.02)');
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.restore();

    // Auto drops + user click drops colliding inside the wet wash
    const autoList = [
      { x: 0.38, y: 0.47, t0: 0.15, seed: 11, heavy: !isWaterBreak },
      { x: 0.58, y: 0.53, t0: 1.05, seed: 29, heavy: !isWaterBreak },
      { x: 0.49, y: 0.42, t0: 2.15, seed: 47, heavy: !isWaterBreak },
    ];
    const drops = [
      ...autoDrops(autoList, t, period),
      ...clickDrops(state, t, 'pomo', 8).map((d) => ({ ...d, seed: 80 + d.i * 13, heavy: d.i % 2 === 1 })),
    ];

    for (const d of drops) {
      const cx = d.x * w;
      const cy = d.y * h;
      const spread = easeOutCubic(clamp(d.age / 2.2, 0, 1));
      const baseR = Math.min(w, h) * (0.04 + spread * 0.24);

      ctx.save();
      if (d.heavy) {
        // 浓破淡: dark ink blooming & dendritic feather tendrils pushing into wet pale wash
        for (let l = 4; l >= 0; l--) {
          const lr = baseR * (0.45 + l * 0.17);
          const alpha = (0.46 - l * 0.075) * (0.65 + 0.35 * spread);
          blobPath(ctx, cx, cy, lr, d.seed + l * 1.9, 0.34, 60, 3.1 + l * 0.5, 0.88, 0.1);
          const g = ctx.createRadialGradient(cx, cy, lr * 0.08, cx, cy, lr);
          g.addColorStop(0, `rgba(14,15,17,${clamp(alpha * 1.4, 0, 0.88).toFixed(3)})`);
          g.addColorStop(0.7, `rgba(26,29,33,${clamp(alpha, 0, 0.72).toFixed(3)})`);
          g.addColorStop(1, 'rgba(34,38,44,0)');
          ctx.fillStyle = g;
          ctx.fill();
        }
        // Feathered capillary tendrils at wet boundary
        const rng = mulberry32(d.seed * 7);
        ctx.strokeStyle = 'rgba(22,24,28,0.22)';
        ctx.lineWidth = 1.1;
        for (let k = 0; k < 18; k++) {
          const ang = (k / 18) * TAU + (rng() - 0.5) * 0.25;
          const r0 = baseR * (0.68 + rng() * 0.2);
          const r1 = r0 + baseR * (0.18 + rng() * 0.24) * spread;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 0.88);
          ctx.lineTo(cx + Math.cos(ang + 0.06) * r1, cy + Math.sin(ang + 0.06) * r1 * 0.88);
          ctx.stroke();
        }
      } else {
        // 水破墨: clear water drop pushing ink pigment outward into luminous cloudy rim
        blobPath(ctx, cx, cy, baseR * 1.08, d.seed, 0.28, 60, 2.8, 0.88, 0.08);
        ctx.strokeStyle = `rgba(24,28,34,${(0.46 * (0.4 + 0.6 * spread)).toFixed(3)})`;
        ctx.lineWidth = 2.6 + spread * 2.2;
        ctx.stroke();

        blobPath(ctx, cx, cy, baseR, d.seed, 0.28, 60, 2.8, 0.88, 0.08);
        const wg = ctx.createRadialGradient(cx, cy, baseR * 0.05, cx, cy, baseR);
        wg.addColorStop(0, 'rgba(242,236,222,0.84)');
        wg.addColorStop(0.75, 'rgba(232,226,212,0.68)');
        wg.addColorStop(1, 'rgba(54,60,66,0.22)');
        ctx.fillStyle = wg;
        ctx.fill();
      }
      ctx.restore();
    }

    // Falling droplet indicator right at start of drop cycle
    const tl = t % period;
    for (const d of autoList) {
      if (tl >= d.t0 - 0.25 && tl < d.t0 + 0.06) {
        const u = clamp((tl - (d.t0 - 0.25)) / 0.25);
        ctx.fillStyle = d.heavy ? 'rgba(18,18,20,0.9)' : 'rgba(162,196,214,0.82)';
        ctx.beginPath();
        ctx.arc(d.x * w, lerp(d.y * h - 38, d.y * h, u * u), 3.4, 0, TAU);
        ctx.fill();
      }
    }

    sealStamp(ctx, w - 28, 12, 16, '破');
    label(ctx, state, isWaterBreak ? '水破墨 · 清水冲开云气光环' : '浓破淡 · 浓墨渗入湿底羽化', 12, 12, { dark: false });
    badge(ctx, state, `破墨 · ${isWaterBreak ? '水破墨' : '浓破淡'}（点击纸面落滴）`, w, h, false);
  },

  // 6. 山水皴法山石骨力 — 同一山峰骨架一键切换披麻皴、斧劈皴、米点皴三种传统笔法
  'cunfa-rock-strokes': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [238, 229, 208], { style: 'xuan', alpha: 0.24, seed: 606 });

    const { mode, phase } = clickMode(state, t, 3, 2.8, 'cunfa');
    const names = [
      { zh: '披麻皴', sub: '江南柔润 · 长线披拂', accent: '#5a7262' },
      { zh: '斧劈皴', sub: '北派峭拔 · 侧锋劈削', accent: '#48525e' },
      { zh: '米点皴', sub: '烟雨迷蒙 · 横点攒簇', accent: '#3e5466' },
    ];
    const info = names[mode];
    const reveal = easeOutCubic(clamp(phase / 1.5, 0.12, 1));

    // Shared canonical mountain skeleton across all 3 cunfa modes
    const baseY = h * 0.88;
    const ridgeA = mountainPts(w * 0.06, w * 0.94, baseY, h * 0.68, 61, { n: 56, jag: 0.34, sharp: 1.28, skew: 0.08 });
    const ridgeB = mountainPts(w * 0.44, w * 0.98, baseY + 6, h * 0.46, 83, { n: 36, jag: 0.3, sharp: 1.15, skew: -0.1 });

    // Light mineral under-wash
    inkMountain(ctx, ridgeA, baseY, 0.14, [66, 72, 64], 0.85);
    inkMountain(ctx, ridgeB, baseY + 6, 0.18, [56, 62, 58], 0.8);

    // Clip to mountain body and paint the selected stroke grammar
    ctx.save();
    mountainPath(ctx, ridgeA, baseY);
    ctx.clip();

    const rng = mulberry32(600 + mode * 101);
    const wind = Math.sin(t * 1.4) * 1.8;

    if (mode === 0) {
      // 披麻皴 (Hemp-fiber): long, supple, curving parallel-ish contour lines draped down slopes
      ctx.lineCap = 'round';
      const total = Math.floor(110 * reveal);
      for (let i = 0; i < total; i++) {
        const u = 0.08 + rng() * 0.84;
        const idx = Math.floor(u * (ridgeA.length - 1));
        const topP = ridgeA[idx];
        const depth = rng();
        const sy = lerp(topP.y + 4, baseY - 12, depth * 0.72);
        const sx = topP.x + (rng() - 0.5) * 10;
        const slopeDir = u < 0.52 ? -1 : 1;
        const len = 18 + rng() * 34;
        const shade = u > 0.52 ? 0.52 : 0.28;
        ctx.strokeStyle = rgb([26, 28, 24], shade * (0.5 + 0.5 * rng()));
        ctx.lineWidth = 0.8 + rng() * 1.25;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(
          sx + slopeDir * len * 0.35 + wind * 0.3,
          sy + len * 0.48,
          sx + slopeDir * len * 0.72,
          sy + len * 0.95
        );
        ctx.stroke();
      }
    } else if (mode === 1) {
      // 斧劈皴 (Axe-cut): angular, broad flat-side-brush chiselled planes with sharp facets
      const total = Math.floor(72 * reveal);
      for (let i = 0; i < total; i++) {
        const u = 0.10 + rng() * 0.82;
        const idx = Math.floor(u * (ridgeA.length - 1));
        const topP = ridgeA[idx];
        const sy = lerp(topP.y + 4, baseY - 14, rng() * 0.78);
        const sx = topP.x + (rng() - 0.5) * 12;
        const ang = (u > 0.52 ? 0.92 : 2.18) + (rng() - 0.5) * 0.22;
        const len = 14 + rng() * 26;
        const thick = 4.5 + rng() * 7.5;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const px = -sa;
        const py = ca;
        const shade = u > 0.50 ? 0.68 : 0.32;
        const g = ctx.createLinearGradient(sx, sy, sx + ca * len, sy + sa * len);
        g.addColorStop(0, rgb([18, 20, 22], shade));
        g.addColorStop(0.65, rgb([30, 34, 38], shade * 0.55));
        g.addColorStop(1, 'rgba(30,34,38,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + px * thick, sy + py * thick);
        ctx.lineTo(sx + ca * len + px * thick * 0.25, sy + sa * len + py * thick * 0.25);
        ctx.lineTo(sx + ca * len * 0.88, sy + sa * len * 0.88);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // 米点皴 (Mi-dot): horizontal wet oval ink dots clustered thickly along misty peaks
      const total = Math.floor(175 * reveal);
      for (let i = 0; i < total; i++) {
        const u = 0.06 + rng() * 0.88;
        const idx = Math.floor(u * (ridgeA.length - 1));
        const topP = ridgeA[idx];
        const yFrac = Math.pow(rng(), 0.75);
        const sy = lerp(topP.y + 3, baseY - 18, yFrac * 0.8);
        const sx = topP.x + (rng() - 0.5) * 16 + wind * 0.25;
        const rx = 5 + rng() * 7.5;
        const ry = 2.1 + rng() * 2.4;
        const a = (0.24 + (1 - yFrac) * 0.52) * (0.55 + rng() * 0.45);
        ctx.fillStyle = rgb([20, 24, 28], a);
        ctx.beginPath();
        ctx.ellipse(sx, sy, rx, ry, (rng() - 0.5) * 0.18, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // Shared mountain contour skeleton stroke (shows identical bone structure under all 3 strokes)
    ctx.save();
    ctx.strokeStyle = rgb(INK, mode === 2 ? 0.34 : 0.78);
    ctx.lineWidth = mode === 1 ? 2.1 : 1.45;
    ctx.lineJoin = mode === 1 ? 'miter' : 'round';
    ctx.beginPath();
    for (let i = 0; i < ridgeA.length; i++) {
      const p = ridgeA[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();

    // Gentle valley mist drifting at base
    mistBand(ctx, w, baseY - 2, h * 0.14, t, 0.025, [242, 236, 220], mode === 2 ? 0.72 : 0.42);

    // 3-mode selector pills along top
    if (!state.isCard) {
      for (let m = 0; m < 3; m++) {
        const px = 12 + m * 58;
        const active = m === mode;
        roundRect(ctx, px, 10, 52, 18, 5);
        ctx.fillStyle = active ? 'rgba(28,26,24,0.88)' : 'rgba(244,238,224,0.75)';
        ctx.fill();
        ctx.strokeStyle = active ? '#b44834' : 'rgba(28,26,24,0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = active ? '#f5f2eb' : '#2a2622';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(names[m].zh, px + 26, 19.5);
      }
    }

    sealStamp(ctx, w - 28, 12, 16, '皴');
    badge(ctx, state, `${info.zh} · ${info.sub}（点击切换）`, w, h, false);
  },

  // 7. 没骨法无廓点染 — 舍弃墨线勾勒，饱含胭脂与白粉撞色笔触点画牡丹花瓣
  'mogu-boneless-painting': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [242, 235, 220], { style: 'xuan', alpha: 0.24, seed: 707 });

    const cx = w * 0.52;
    const cy = h * 0.48;
    const scale = Math.min(w, h) / 210;

    // Boneless graded petal brush dab (NO ink outline at all — colour value edge defines form)
    function drawBonelessPetal(x, y, ang, len, wid, innerCol, outerCol, alpha, seed) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.globalAlpha = clamp(alpha, 0, 1);

      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, rgb(innerCol, 0.92));
      g.addColorStop(0.55, rgb(mix(innerCol, outerCol, 0.52), 0.86));
      g.addColorStop(1, rgb(outerCol, 0.95));

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.28, -wid * 0.72, len * 0.76, -wid * 0.68, len, -wid * 0.14);
      ctx.quadraticCurveTo(len * 1.07, 0, len * 0.96, wid * 0.2);
      ctx.bezierCurveTo(len * 0.72, wid * 0.66, len * 0.26, wid * 0.64, 0, 0);
      ctx.closePath();
      ctx.fill();

      // Subtle internal pigment pooling highlight (撞粉水晕)
      const hl = ctx.createRadialGradient(len * 0.72, 0, 1, len * 0.68, 0, wid * 0.62);
      hl.addColorStop(0, rgb(outerCol, 0.45));
      hl.addColorStop(1, rgb(outerCol, 0));
      ctx.fillStyle = hl;
      ctx.fill();
      ctx.restore();
    }

    // Green boneless peony leaves & tender stem (石绿 + 花青撞色, zero outlines)
    const leafProg = smoothstep(0.0, 0.32, (t % 5.0) / 5.0 + 0.35);
    const leaves = [
      { x: cx - 18 * scale, y: cy + 28 * scale, a: 2.35, l: 58 * scale, w: 22 * scale },
      { x: cx - 8 * scale, y: cy + 32 * scale, a: 2.75, l: 50 * scale, w: 18 * scale },
      { x: cx + 22 * scale, y: cy + 26 * scale, a: 0.52, l: 54 * scale, w: 20 * scale },
      { x: cx - 26 * scale, y: cy - 12 * scale, a: 3.45, l: 44 * scale, w: 16 * scale },
      { x: cx + 30 * scale, y: cy - 18 * scale, a: -0.45, l: 46 * scale, w: 17 * scale },
    ];
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      const sway = Math.sin(t * 1.3 + i) * 0.04;
      drawBonelessPetal(lf.x, lf.y, lf.a + sway, lf.l * leafProg, lf.w * leafProg, [42, 74, 62], [116, 146, 98], 0.85, i);
    }

    // Branchless inkless stem
    ctx.strokeStyle = 'rgba(72,94,64,0.72)';
    ctx.lineWidth = 3.2 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 28 * scale, h + 6);
    ctx.quadraticCurveTo(cx - 12 * scale, cy + 52 * scale, cx, cy + 12 * scale);
    ctx.stroke();

    // Bloom timing: petals unfurl one brush-dab after another
    const cycle = (t % 5.0) / 5.0;
    const bloom = easeOutCubic(clamp(cycle * 1.35 + 0.18, 0.25, 1));
    const swayAll = Math.sin(t * 1.1) * 0.035;

    // Outer lush petals: deep carmine base -> powdery white-pink tip (胭脂撞白粉)
    const outerN = 10;
    for (let i = 0; i < outerN; i++) {
      const p = clamp((bloom * outerN - i * 0.55) / 1.8, 0, 1);
      if (p <= 0.01) continue;
      const a = (i / outerN) * TAU - Math.PI * 0.5 + swayAll;
      const len = (42 + (i % 3) * 6) * scale * p;
      const wid = (24 + (i % 2) * 5) * scale * p;
      drawBonelessPetal(cx, cy, a, len, wid, [156, 30, 58], [244, 212, 214], 0.86, 10 + i);
    }

    // Middle cupped petals: richer rouge
    const midN = 8;
    for (let i = 0; i < midN; i++) {
      const p = clamp((bloom * midN - i * 0.5 - 1.2) / 1.6, 0, 1);
      if (p <= 0.01) continue;
      const a = (i / midN) * TAU + 0.32 + swayAll * 1.3;
      drawBonelessPetal(cx, cy, a, (28 + (i % 2) * 5) * scale * p, 17 * scale * p, [132, 20, 46], [234, 152, 168], 0.9, 30 + i);
    }

    // Inner heart petals + golden stamens (藤黄花蕊)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - 0.15 - swayAll;
      drawBonelessPetal(cx, cy, a, 15 * scale * bloom, 10 * scale * bloom, [108, 16, 38], [218, 96, 122], 0.92, 50 + i);
    }
    const rng = mulberry32(707);
    for (let i = 0; i < 20; i++) {
      const a = rng() * TAU;
      const r = (3 + rng() * 10) * scale * bloom;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(246,214,96,0.95)' : 'rgba(218,162,48,0.9)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.8 * scale, 0, TAU);
      ctx.fill();
    }

    // User click drops extra boneless peony petals wherever clicked
    for (const d of clickDrops(state, t, 'mogu', 8)) {
      const p = easeOutCubic(clamp(d.age / 0.45, 0, 1));
      const ang = (d.i * 1.7) % TAU;
      drawBonelessPetal(d.x * w, d.y * h, ang, 30 * scale * p, 18 * scale * p, [148, 28, 56], [244, 214, 218], 0.88, d.i);
    }

    sealStamp(ctx, w - 28, 12, 16, '没');
    label(ctx, state, '无墨廓 · 一笔含胭脂与白粉自生明暗', 12, 12, { dark: false });
    badge(ctx, state, '没骨法 · 撞粉点染（点击落瓣）', w, h, false);
  },

  // 8. 工笔铁线描与三矾九染 — 逐层叠加九遍极薄植物色晕染，游丝线稿变得玉润通透
  'gongbi-fine-line': (ctx, w, h, t, state) => {
    // Sized alum-silk ground (熟绢底)
    paper(ctx, w, h, [232, 219, 190], { style: 'linen', alpha: 0.22, seed: 808 });

    const washFrac = ctrlX(state, t, 6.2, 0.08);
    const passes = Math.round(washFrac * 9); // 0..9 washes
    const smoothPasses = washFrac * 9;

    const cx = w * 0.52;
    const cy = h * 0.52;
    const s = Math.min(w, h) / 210;

    // Classic Song-dynasty gongbi lotus blossom + bud + broad leaf
    const leafCenter = P(cx - 46 * s, cy + 16 * s);
    const petalAngles = [-2.55, -2.05, -1.57, -1.08, -0.58, -1.8, -1.34];
    const petalLens = [56, 68, 76, 68, 56, 62, 62];
    const petalWids = [20, 23, 25, 23, 20, 19, 19];

    function lotusPetalPath(ax, ay, ang, len, wid) {
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.3, -wid * 0.7, len * 0.74, -wid * 0.56, len, 0);
      ctx.bezierCurveTo(len * 0.74, wid * 0.56, len * 0.3, wid * 0.7, 0, 0);
      ctx.closePath();
      ctx.restore();
    }

    // 1. Nine translucent botanical colour washes (分染 / 罩染 / 三矾九染)
    const fullCount = Math.floor(smoothPasses);
    const partial = smoothPasses - fullCount;

    // Lotus leaf washes (花青 + 藤黄叠染)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(leafCenter.x, leafCenter.y, 44 * s, 28 * s, -0.22, 0, TAU);
    ctx.clip();
    for (let k = 0; k < 9; k++) {
      const wFactor = k < fullCount ? 1 : (k === fullCount ? partial : 0);
      if (wFactor <= 0.01) continue;
      const g = ctx.createRadialGradient(
        leafCenter.x - 6 * s, leafCenter.y - 4 * s, 2 * s,
        leafCenter.x, leafCenter.y, (46 - k * 2.2) * s
      );
      const col = k % 3 === 2 ? [156, 174, 92] : [58, 108, 86];
      g.addColorStop(0, rgb(col, 0.14 * wFactor));
      g.addColorStop(0.75, rgb(col, 0.08 * wFactor));
      g.addColorStop(1, rgb(col, 0.02 * wFactor));
      ctx.fillStyle = g;
      ctx.fillRect(leafCenter.x - 52 * s, leafCenter.y - 36 * s, 104 * s, 72 * s);
    }
    ctx.restore();

    // Lotus petals — each wash builds from tip inward (倒染胭脂) + warm white base (提粉)
    for (let i = 0; i < petalAngles.length; i++) {
      const ang = petalAngles[i] + Math.sin(t * 0.9 + i) * 0.012;
      const len = petalLens[i] * s;
      const wid = petalWids[i] * s;
      ctx.save();
      lotusPetalPath(cx, cy + 24 * s, ang, len, wid);
      ctx.clip();

      // Base translucent white silk priming
      ctx.fillStyle = `rgba(252,246,236,${(0.18 + Math.min(1, smoothPasses / 3) * 0.45).toFixed(3)})`;
      ctx.fillRect(cx - 90 * s, cy - 90 * s, 180 * s, 140 * s);

      for (let k = 0; k < 9; k++) {
        const wFactor = k < fullCount ? 1 : (k === fullCount ? partial : 0);
        if (wFactor <= 0.01) continue;
        // Each wash advances tint slightly deeper from the crimson tip (分染渐变)
        const tx = cx + Math.cos(ang) * len;
        const ty = cy + 24 * s + Math.sin(ang) * len;
        const reach = len * lerp(0.32, 0.88, k / 8);
        const g = ctx.createRadialGradient(tx, ty, 1, tx, ty, reach);
        const tint = k >= 6 ? [184, 48, 76] : [214, 96, 118];
        g.addColorStop(0, rgb(tint, 0.17 * wFactor));
        g.addColorStop(0.55, rgb(tint, 0.075 * wFactor));
        g.addColorStop(1, rgb(tint, 0));
        ctx.fillStyle = g;
        ctx.fillRect(cx - 95 * s, cy - 95 * s, 190 * s, 145 * s);
      }

      // Jade-like luminous glow after alum-fixing passes (3rd, 6th, 9th — 三矾)
      const alumFix = Math.floor(passes / 3);
      if (alumFix > 0) {
        const gx = cx + Math.cos(ang) * len * 0.45;
        const gy = cy + 24 * s + Math.sin(ang) * len * 0.45;
        const sheen = ctx.createRadialGradient(gx, gy, 1, gx, gy, wid * 0.9);
        sheen.addColorStop(0, `rgba(255,250,242,${(alumFix * 0.09).toFixed(3)})`);
        sheen.addColorStop(1, 'rgba(255,250,242,0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(cx - 95 * s, cy - 95 * s, 190 * s, 145 * s);
      }
      ctx.restore();
    }

    // 2. Iron-wire fine line ink drawing (铁线描 — uniform, taut, springy hair-thin line)
    ctx.save();
    ctx.strokeStyle = 'rgba(32,26,22,0.86)';
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Stem & leaf outline + radiating veins
    ctx.beginPath();
    ctx.moveTo(cx, cy + 24 * s);
    ctx.quadraticCurveTo(cx + 4 * s, cy + 56 * s, cx - 2 * s, h + 4);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(leafCenter.x, leafCenter.y, 44 * s, 28 * s, -0.22, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(38,48,36,0.52)';
    ctx.lineWidth = 0.75;
    for (let v = 0; v < 9; v++) {
      const va = (v / 9) * TAU;
      ctx.beginPath();
      ctx.moveTo(leafCenter.x, leafCenter.y);
      ctx.lineTo(leafCenter.x + Math.cos(va) * 38 * s, leafCenter.y + Math.sin(va) * 23 * s);
      ctx.stroke();
    }

    // Crisp uniform iron-wire petal outlines + delicate central veins
    for (let i = 0; i < petalAngles.length; i++) {
      const ang = petalAngles[i] + Math.sin(t * 0.9 + i) * 0.012;
      const len = petalLens[i] * s;
      const wid = petalWids[i] * s;
      ctx.strokeStyle = 'rgba(34,26,24,0.84)';
      ctx.lineWidth = 1.05;
      lotusPetalPath(cx, cy + 24 * s, ang, len, wid);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(132,68,78,0.34)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 24 * s);
      ctx.lineTo(cx + Math.cos(ang) * len * 0.85, cy + 24 * s + Math.sin(ang) * len * 0.85);
      ctx.stroke();
    }
    ctx.restore();

    // 9-step wash ladder along left margin
    if (!state.isCard) {
      const alumCount = Math.floor(passes / 3);
      hudSlider(ctx, state, 12, 22, Math.min(130, w * 0.40), washFrac, `罩染 ${passes}/9 遍 · 上矾 ${alumCount}/3 次`, '#b8465e', false);
    }

    sealStamp(ctx, w - 28, 12, 16, '工');
    badge(ctx, state, `工笔铁线描 · 三矾九染（第 ${passes} 染）`, w, h, false);
  },

  // 9. 青绿山水重彩设色 — 赭石打底+石青石绿+山脊泥金亮线，移动光线滑过矿物颗粒
  'blue-green-shanshui': (ctx, w, h, t, state) => {
    // Antique golden silk ground (盛唐金碧绢本)
    const silkBg = ctx.createLinearGradient(0, 0, 0, h);
    silkBg.addColorStop(0, '#c8ae74');
    silkBg.addColorStop(0.5, '#d7c28e');
    silkBg.addColorStop(1, '#bca068');
    ctx.fillStyle = silkBg;
    ctx.fillRect(0, 0, w, h);
    drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'warm', alpha: 0.22, seed: 909 });

    // Light source sweeping across mineral pigments & gold outlines
    const lx = ctrlX(state, t, 4.6, 0.0) * w;
    const ly = lerp(h * 0.14, h * 0.56, ctrlY(state, t, 6.2, 0.2));

    // Distant warm ochre foothills
    const m0 = mountainPts(-w * 0.05, w * 1.05, h * 0.62, h * 0.36, 91, { n: 54, jag: 0.28, sharp: 1.15 });
    mountainPath(ctx, m0, h * 0.62);
    const g0 = ctx.createLinearGradient(0, h * 0.26, 0, h * 0.62);
    g0.addColorStop(0, '#306d7a');
    g0.addColorStop(0.65, '#689270');
    g0.addColorStop(1, '#b68a52');
    ctx.fillStyle = g0;
    ctx.fill();

    // Swirling gold-rimmed cloud bands (勾金祥云)
    mistBand(ctx, w, h * 0.58, h * 0.11, t, 0.022, [242, 224, 178], 0.55);

    // Main Tang/Song mineral-pigment peaks (赭石底 -> 石绿腰 -> 石青顶 -> 泥金勾勒)
    const peaks = [
      { pts: mountainPts(-w * 0.06, w * 0.58, h * 0.90, h * 0.66, 93, { n: 48, jag: 0.34, sharp: 1.32, skew: 0.1 }), base: h * 0.90, seed: 93 },
      { pts: mountainPts(w * 0.34, w * 1.08, h * 0.92, h * 0.72, 97, { n: 54, jag: 0.36, sharp: 1.38, skew: -0.08 }), base: h * 0.92, seed: 97 },
      { pts: mountainPts(w * 0.14, w * 0.74, h * 0.98, h * 0.44, 103, { n: 40, jag: 0.28, sharp: 1.12 }), base: h * 0.98, seed: 103 },
    ];

    for (let idx = 0; idx < peaks.length; idx++) {
      const pk = peaks[idx];
      let topY = pk.base;
      for (const p of pk.pts) topY = Math.min(topY, p.y);

      ctx.save();
      mountainPath(ctx, pk.pts, pk.base);
      ctx.clip();

      // Layer 1: Burnt ochre underpainting (赭石打底)
      ctx.fillStyle = '#a46a3a';
      ctx.fillRect(0, topY, w, pk.base - topY);

      // Layer 2: Malachite green middle & azurite blue crest (石绿 + 石青重彩)
      const mg = ctx.createLinearGradient(0, topY, 0, pk.base);
      mg.addColorStop(0, '#184b86');    // 头青 azurite
      mg.addColorStop(0.28, '#1e6e7a'); // 二青
      mg.addColorStop(0.58, '#2d8d68'); // 石绿 malachite
      mg.addColorStop(0.82, '#7d8a4b');
      mg.addColorStop(1, '#a96e3c');    // 赭石山脚
      ctx.fillStyle = mg;
      ctx.fillRect(0, topY, w, pk.base - topY);

      // Crystalline mineral pigment sparkle reacting to moving light (矿物晶粒闪光)
      const rng = mulberry32(pk.seed * 31);
      for (let i = 0; i < 85; i++) {
        const px = pk.pts[0].x + rng() * (pk.pts[pk.pts.length - 1].x - pk.pts[0].x);
        const py = topY + rng() * (pk.base - topY);
        const d = Math.hypot(px - lx, py - ly);
        const spec = Math.pow(clamp(1 - d / (w * 0.42), 0, 1), 2.2);
        const sz = 1.1 + rng() * 1.4;
        ctx.fillStyle = spec > 0.25
          ? `rgba(255,244,196,${(0.32 + spec * 0.62).toFixed(3)})`
          : `rgba(22,68,94,${(0.18 + rng() * 0.22).toFixed(3)})`;
        ctx.fillRect(px, py, sz, sz);
      }

      // Specular mineral sheen passing across mountain face
      const sheen = ctx.createRadialGradient(lx, ly, 4, lx, ly, Math.min(w, h) * 0.48);
      sheen.addColorStop(0, 'rgba(255,232,160,0.34)');
      sheen.addColorStop(0.5, 'rgba(130,224,196,0.12)');
      sheen.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, topY, w, pk.base - topY);
      ctx.restore();

      // Layer 3: Gold-powder ridge outline (泥金勾勒 — reacts brightly as light sweeps over!)
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (let i = 1; i < pk.pts.length; i++) {
        const a = pk.pts[i - 1];
        const b = pk.pts[i];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const d = Math.hypot(mx - lx, my - ly);
        const glint = Math.pow(clamp(1 - d / (w * 0.36), 0, 1), 1.8);
        ctx.strokeStyle = glint > 0.15
          ? rgb(mix([216, 174, 72], [255, 248, 206], glint), 0.78 + glint * 0.22)
          : 'rgba(196,154,62,0.72)';
        ctx.lineWidth = 1.4 + glint * 1.8;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Tiny vermilion Tang palace pavilion nestled in the blue-green valley
    const px = w * 0.46;
    const py = h * 0.73;
    ctx.fillStyle = '#b4352a';
    ctx.fillRect(px - 10, py, 20, 9);
    ctx.fillStyle = '#e5be62';
    ctx.beginPath();
    ctx.moveTo(px - 15, py);
    ctx.quadraticCurveTo(px, py - 9, px + 15, py);
    ctx.closePath();
    ctx.fill();

    // Subtle moving light reticle
    if (!state.isCard) {
      ctx.save();
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 18);
      lg.addColorStop(0, 'rgba(255,248,210,0.75)');
      lg.addColorStop(1, 'rgba(255,248,210,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, 18, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    sealStamp(ctx, w - 28, 12, 16, '碧');
    badge(ctx, state, '金碧青绿 · 赭石底 + 石青石绿 + 泥金线', w, h, true);
  },

  // 10. 浮世绘平涂与擦晕渐变 — 粗实墨线框住平涂色块，天空与海浪边缘手工普鲁士蓝擦晕(Bokashi)
  'ukiyo-e-bokashi': (ctx, w, h, t, state) => {
    // Hand-wiped Bokashi reach controlled by pointer X or smooth sweep
    const bokashi = clamp(ctrlX(state, t, 5.2, 0.15), 0.12, 0.92);

    // Mulberry washi cream ground
    ctx.fillStyle = '#efe5ca';
    ctx.fillRect(0, 0, w, h);

    // 1. Sky Bokashi (一文字ぼかし — hand-wiped Prussian blue gradient from top bar down)
    const skyReach = h * lerp(0.18, 0.62, bokashi);
    const skyG = ctx.createLinearGradient(0, 0, 0, skyReach);
    skyG.addColorStop(0, '#14335a');
    skyG.addColorStop(0.28, '#234f7d');
    skyG.addColorStop(0.66, 'rgba(56,102,138,0.48)');
    skyG.addColorStop(1, 'rgba(239,229,202,0)');
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, w, skyReach);

    // Warm Edo sunset glow band (flat fill)
    const horizonY = h * 0.68;
    const warmG = ctx.createLinearGradient(0, horizonY - h * 0.24, 0, horizonY);
    warmG.addColorStop(0, 'rgba(239,229,202,0)');
    warmG.addColorStop(1, 'rgba(222,158,108,0.52)');
    ctx.fillStyle = warmG;
    ctx.fillRect(0, horizonY - h * 0.24, w, h * 0.24);

    // 2. Mount Fuji — iconic flat-fill indigo body + pure paper snow cap + bokashi base
    const fujiX = w * 0.64;
    const fujiPeakY = h * 0.34;
    const fujiW = w * 0.38;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(fujiX - fujiW * 0.55, horizonY);
    ctx.quadraticCurveTo(fujiX - fujiW * 0.16, horizonY - h * 0.12, fujiX - fujiW * 0.06, fujiPeakY);
    ctx.lineTo(fujiX + fujiW * 0.06, fujiPeakY);
    ctx.quadraticCurveTo(fujiX + fujiW * 0.16, horizonY - h * 0.12, fujiX + fujiW * 0.55, horizonY);
    ctx.closePath();
    const fg2 = ctx.createLinearGradient(0, fujiPeakY, 0, horizonY);
    fg2.addColorStop(0, '#1a3a64');
    fg2.addColorStop(0.62, '#2a5886');
    fg2.addColorStop(1, rgb(mix([42, 88, 134], [239, 229, 202], 0.35 + bokashi * 0.35)));
    ctx.fillStyle = fg2;
    ctx.fill();

    // Jagged snow cap (flat paper fill)
    ctx.fillStyle = '#f4ecda';
    ctx.beginPath();
    ctx.moveTo(fujiX - fujiW * 0.06, fujiPeakY);
    ctx.lineTo(fujiX + fujiW * 0.06, fujiPeakY);
    ctx.lineTo(fujiX + fujiW * 0.16, fujiPeakY + h * 0.11);
    ctx.lineTo(fujiX + fujiW * 0.07, fujiPeakY + h * 0.075);
    ctx.lineTo(fujiX, fujiPeakY + h * 0.125);
    ctx.lineTo(fujiX - fujiW * 0.08, fujiPeakY + h * 0.08);
    ctx.lineTo(fujiX - fujiW * 0.16, fujiPeakY + h * 0.115);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Bold sumi key-block outline on Fuji
    ctx.strokeStyle = '#18181a';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(fujiX - fujiW * 0.55, horizonY);
    ctx.quadraticCurveTo(fujiX - fujiW * 0.16, horizonY - h * 0.12, fujiX - fujiW * 0.06, fujiPeakY);
    ctx.lineTo(fujiX + fujiW * 0.06, fujiPeakY);
    ctx.quadraticCurveTo(fujiX + fujiW * 0.16, horizonY - h * 0.12, fujiX + fujiW * 0.55, horizonY);
    ctx.stroke();

    // 3. Great Wave crest (Hokusai-inspired bold sumi key-block + Prussian blue flat fill + bokashi rim)
    const surge = Math.sin(t * 1.65) * 6;
    const waveX = w * 0.30 + Math.sin(t * 1.1) * 7;

    // Back sea swell (flat indigo)
    ctx.fillStyle = '#1b416c';
    ctx.strokeStyle = '#161618';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-4, h + 4);
    ctx.lineTo(-4, h * 0.64);
    ctx.quadraticCurveTo(w * 0.25, h * 0.56 + surge * 0.4, w * 0.52, h * 0.69);
    ctx.quadraticCurveTo(w * 0.78, h * 0.76 - surge * 0.3, w + 4, h * 0.66);
    ctx.lineTo(w + 4, h + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Foreground curling wave claw with bokashi interior
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-6, h + 6);
    ctx.lineTo(-6, h * 0.54);
    ctx.bezierCurveTo(w * 0.08, h * 0.24 + surge, w * 0.32, h * 0.16 + surge, waveX + w * 0.16, h * 0.34 + surge);
    ctx.bezierCurveTo(waveX + w * 0.02, h * 0.30 + surge, waveX - w * 0.04, h * 0.48 + surge * 0.5, waveX + w * 0.08, h * 0.68);
    ctx.quadraticCurveTo(w * 0.58, h * 0.80, w + 6, h * 0.74);
    ctx.lineTo(w + 6, h + 6);
    ctx.closePath();

    const wg = ctx.createLinearGradient(0, h * 0.2, 0, h);
    wg.addColorStop(0, '#0f2d52');
    wg.addColorStop(clamp(0.32 + bokashi * 0.28, 0.2, 0.85), '#255c8c');
    wg.addColorStop(1, '#5d92b4');
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#141518';
    ctx.stroke();

    // White foam claw fingers along crest (flat cream with bold sumi outlines)
    ctx.fillStyle = '#f5eedb';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const fx = waveX + (i - 1.5) * 11 + Math.sin(t * 2 + i) * 1.5;
      const fy = h * 0.27 + Math.abs(i - 2.5) * 5 + surge;
      ctx.beginPath();
      ctx.moveTo(fx - 5, fy + 6);
      ctx.quadraticCurveTo(fx + 2, fy - 7, fx + 9, fy + 1);
      ctx.quadraticCurveTo(fx + 2, fy + 5, fx - 5, fy + 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Washi fibre + delicate woodgrain overprint
    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.16, seed: 1010 });

    // Edo cartouche title box (top right)
    if (!state.isCard) {
      roundRect(ctx, w - 30, 12, 18, 54, 2);
      ctx.fillStyle = '#e7cf98';
      ctx.fill();
      ctx.strokeStyle = '#18181a';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = '700 10px "KaiTi","SimSun",serif';
      ctx.fillStyle = '#18181a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('擦', w - 21, 26);
      ctx.fillText('晕', w - 21, 41);
      ctx.fillText('蓝', w - 21, 55);
    }

    hudSlider(ctx, state, 12, 22, Math.min(118, w * 0.36), bokashi, `擦晕渐变范围 ${Math.round(bokashi * 100)}%`, '#265c90', true);
    badge(ctx, state, '浮世绘 · 墨线平涂 + 普鲁士蓝擦晕', w, h, true);
  },

  // 11. 琳派溜込滴色渗晕 — 湿润底色水潭中滴入第二道金泥与深绿颜料，推挤沉淀大理石云纹
  'rimpa-tarashikomi': (ctx, w, h, t, state) => {
    // Rich Edo Rimpa gold-leaf screen background (金箔屏风底)
    const gBg = ctx.createLinearGradient(0, 0, w, h);
    gBg.addColorStop(0, '#d8b460');
    gBg.addColorStop(0.5, '#e5c676');
    gBg.addColorStop(1, '#c49b46');
    ctx.fillStyle = gBg;
    ctx.fillRect(0, 0, w, h);

    // Subtle square gold-leaf grid seams
    const tile = Math.max(26, Math.min(w, h) * 0.22);
    ctx.strokeStyle = 'rgba(130,92,24,0.22)';
    ctx.lineWidth = 0.9;
    for (let x = tile; x < w; x += tile) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = tile; y < h; y += tile) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Wet pooling base — broad Rimpa ink-green & turquoise wet wash pool (湿底水潭)
    const cx = w * 0.5;
    const cy = h * 0.52;
    const rx = Math.min(w, h) * 0.45;
    ctx.save();
    blobPath(ctx, cx, cy, rx, 111, 0.22, 64, 2.2, 0.78, 0.04);
    const baseG = ctx.createRadialGradient(cx - rx * 0.15, cy - rx * 0.1, rx * 0.08, cx, cy, rx * 1.1);
    baseG.addColorStop(0, 'rgba(34,86,74,0.92)');
    baseG.addColorStop(0.65, 'rgba(26,68,62,0.86)');
    baseG.addColorStop(0.92, 'rgba(18,46,44,0.78)');
    baseG.addColorStop(1, 'rgba(18,46,44,0.12)');
    ctx.fillStyle = baseG;
    ctx.fill();
    ctx.clip();

    // Second-pass pooled pigment drops (金泥 + 群青 + 深翠绿 — tarashikomi marbling)
    const period = 5.6;
    const autoList = [
      { x: 0.36, y: 0.48, t0: 0.1,  col: [238, 198, 96], rim: [16, 48, 44], seed: 14 },
      { x: 0.60, y: 0.46, t0: 0.9,  col: [26, 126, 98],  rim: [12, 34, 48], seed: 28 },
      { x: 0.48, y: 0.60, t0: 1.8,  col: [246, 212, 114],rim: [22, 74, 62], seed: 42 },
      { x: 0.44, y: 0.38, t0: 2.8,  col: [34, 88, 132],  rim: [216, 174, 72], seed: 56 },
    ];
    const palette = [
      { col: [244, 206, 102], rim: [18, 52, 48] },
      { col: [30, 134, 104],  rim: [16, 40, 56] },
      { col: [40, 96, 146],   rim: [222, 180, 78] },
    ];
    const drops = [
      ...autoDrops(autoList, t, period),
      ...clickDrops(state, t, 'tarashikomi', 10).map((d) => ({
        ...d,
        ...palette[d.i % palette.length],
        seed: 70 + d.i * 11,
      })),
    ];

    for (const d of drops) {
      const dx = d.x * w;
      const dy = d.y * h;
      const grow = easeOutCubic(clamp(d.age / 2.4, 0, 1));
      const r = Math.min(w, h) * (0.04 + grow * 0.22);

      // Pushed dark pigment ring at advancing wet front (颜料被推挤沉淀出大理石硬边)
      blobPath(ctx, dx, dy, r * 1.07, d.seed + grow * 0.25, 0.36, 56, 3.2, 0.9, 0.08);
      ctx.strokeStyle = rgb(d.rim, 0.56 * (0.4 + 0.6 * grow));
      ctx.lineWidth = 2.6 + grow * 2.0;
      ctx.stroke();

      // Inner marbled pigment swirl
      blobPath(ctx, dx, dy, r, d.seed + grow * 0.25, 0.36, 56, 3.2, 0.9, 0.08);
      const dg = ctx.createRadialGradient(dx, dy, r * 0.05, dx, dy, r);
      dg.addColorStop(0, rgb(d.col, 0.9));
      dg.addColorStop(0.68, rgb(d.col, 0.72));
      dg.addColorStop(0.95, rgb(d.rim, 0.52));
      dg.addColorStop(1, rgb(d.rim, 0));
      ctx.fillStyle = dg;
      ctx.fill();

      // Inner golden mica speckle
      const rng = mulberry32(d.seed * 19);
      for (let k = 0; k < 14; k++) {
        const ang = rng() * TAU;
        const rr = rng() * r * 0.85;
        ctx.fillStyle = `rgba(255,240,180,${(0.28 + rng() * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(dx + Math.cos(ang) * rr, dy + Math.sin(ang) * rr * 0.9, 1.1 + rng() * 1.3, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.14, seed: 1111 });
    sealStamp(ctx, w - 28, 12, 16, '琳');
    label(ctx, state, '湿底滴入金泥与深翠 · 自然推挤成云纹', 12, 12, { dark: false });
    badge(ctx, state, '琳派溜込 · 滴色渗晕（点击落滴）', w, h, false);
  },

  // 12. 年画木版套色分版 — 墨线主版/朱红版/藤黄版/石绿版四版逐层对齐压印，拖动层间微错位
  'suzhou-new-year-print': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [242, 233, 212], { style: 'xuan', alpha: 0.24, seed: 1212 });

    // Registration offset (错版度) controlled by pointer X or gentle cycle; plates also stamp in sequentially
    const misreg = state.pointer.inside
      ? (state.pointer.x - 0.5) * 16
      : Math.sin(t * 1.15) * 6.5;
    const misregY = state.pointer.inside
      ? (state.pointer.y - 0.5) * 10
      : Math.cos(t * 0.85) * 3.5;

    // 4-plate press cycle (first 4s stamps plates 1..4 in, then breathes continuously)
    const seq = (t % 7.2);
    const p1 = smoothstep(0.0, 0.5, seq + 0.4);   // 墨线主版
    const p2 = smoothstep(0.35, 0.95, seq + 0.4); // 朱红版
    const p3 = smoothstep(0.85, 1.45, seq + 0.4); // 藤黄版
    const p4 = smoothstep(1.35, 1.95, seq + 0.4); // 石绿版

    const cx = w * 0.5;
    const cy = h * 0.50;
    const s = Math.min(w, h) / 205;

    // Auspicious Suzhou Taohuawu carp & lotus motif (莲年有余木版年画)
    function drawPlate(ox, oy, alpha, fn) {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.translate(cx + ox, cy + oy);
      ctx.scale(s, s);
      ctx.globalAlpha = clamp(alpha, 0, 1);
      fn();
      ctx.restore();
    }

    // Plate 4: 石绿版 (Lotus leaf & auspicious wave ribbon)
    drawPlate(misreg * 0.95, -misregY * 0.7, p4 * 0.88, () => {
      ctx.fillStyle = '#2d8458';
      ctx.beginPath();
      ctx.ellipse(-42, 24, 34, 20, -0.25, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(48, 28, 28, 17, 0.28, 0, TAU);
      ctx.fill();
      // Stylized folk waves
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(i * 32, 62, 20, Math.PI, 0);
        ctx.fill();
      }
    });

    // Plate 3: 藤黄版 (Gold halo, carp belly, lotus stamen, coin medallion)
    drawPlate(-misreg * 0.65, misregY * 0.85, p3 * 0.9, () => {
      ctx.fillStyle = '#e5ae24';
      ctx.beginPath();
      ctx.arc(0, -14, 48, 0, TAU);
      ctx.fill();
      // Carp dorsal fin & tail accent
      ctx.beginPath();
      ctx.moveTo(-22, -4);
      ctx.quadraticCurveTo(4, -34, 36, -12);
      ctx.quadraticCurveTo(10, -8, -22, -4);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(42, -2);
      ctx.lineTo(74, -22);
      ctx.lineTo(66, 16);
      ctx.closePath();
      ctx.fill();
    });

    // Plate 2: 朱红版 (Vermilion auspicious carp body & lotus blossom petals)
    drawPlate(misreg * 0.5, misregY * 0.5, p2 * 0.9, () => {
      ctx.fillStyle = '#c83226';
      // Plump curved folk carp body
      ctx.beginPath();
      ctx.moveTo(-54, 4);
      ctx.bezierCurveTo(-30, -34, 24, -32, 48, -4);
      ctx.bezierCurveTo(22, 24, -28, 26, -54, 4);
      ctx.closePath();
      ctx.fill();
      // Upper lotus petals
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(-44 + i * 9, -24 - (2 - Math.abs(i)) * 4, 8, 16, i * 0.25, 0, TAU);
        ctx.fill();
      }
      // Corner auspicious cloud motifs
      ctx.fillRect(-84, -64, 168, 5);
      ctx.fillRect(-84, 62, 168, 5);
    });

    // Plate 1: 墨线主版 (Bold carved woodblock key outline + fish scales + hatch)
    drawPlate(0, 0, p1 * 0.95, () => {
      ctx.strokeStyle = '#181614';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // Border frame
      ctx.strokeRect(-84, -64, 168, 131);
      // Carp key-line contour
      ctx.beginPath();
      ctx.moveTo(-54, 4);
      ctx.bezierCurveTo(-30, -34, 24, -32, 48, -4);
      ctx.bezierCurveTo(22, 24, -28, 26, -54, 4);
      ctx.closePath();
      ctx.stroke();
      // Tail
      ctx.beginPath();
      ctx.moveTo(46, -4);
      ctx.lineTo(74, -22);
      ctx.quadraticCurveTo(64, -2, 66, 16);
      ctx.closePath();
      ctx.stroke();
      // Eye & gill arc
      ctx.fillStyle = '#181614';
      ctx.beginPath();
      ctx.arc(-34, -2, 3.6, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-22, 2, 12, -1.1, 1.1);
      ctx.stroke();
      // Carved scales pattern
      ctx.lineWidth = 1.6;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const sx = -8 + c * 11;
          const sy = -12 + r * 10 + (c % 2) * 3;
          ctx.beginPath();
          ctx.arc(sx, sy, 5.5, -1.2, 1.2);
          ctx.stroke();
        }
      }
      // Whiskers
      ctx.beginPath();
      ctx.moveTo(-52, 6);
      ctx.quadraticCurveTo(-68, 18, -56, 26);
      ctx.stroke();
    });

    // Subtle woodcut chisel grain over the print
    drawWoodcutHatch(ctx, w * 0.14, h * 0.14, w * 0.72, h * 0.72, {
      angle: 0.05,
      spacing: 11,
      lineWidth: 0.7,
      color: 'rgba(24,20,16,0.14)',
      seed: 121,
      alpha: 0.55,
    });

    // 4-plate registration swatch strip on top-left
    if (!state.isCard) {
      const chips = [
        { name: '墨', col: '#1a1816' },
        { name: '朱', col: '#c83226' },
        { name: '黄', col: '#e5ae24' },
        { name: '绿', col: '#2d8458' },
      ];
      for (let i = 0; i < 4; i++) {
        const bx = 12 + i * 24;
        roundRect(ctx, bx, 10, 20, 18, 4);
        ctx.fillStyle = chips[i].col;
        ctx.fill();
        ctx.font = '700 9px "KaiTi","SimSun",serif';
        ctx.fillStyle = i === 2 ? '#1a1816' : '#f8f3e8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(chips[i].name, bx + 10, 19.5);
      }
    }

    badge(ctx, state, `年画四版套色 · 错版偏移 ${misreg >= 0 ? '+' : ''}${misreg.toFixed(1)}px`, w, h, false);
  },

  // 13. 白描十八描线韵 — 不施半点明暗阴影，纯靠高古游丝描与钉头鼠尾描的提按顿挫表现飘逸衣褶
  'baimiao-line-modulation': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [242, 236, 223], { style: 'xuan', alpha: 0.22, seed: 1313 });

    const { mode, phase } = clickMode(state, t, 3, 2.8, 'baimiao');
    const modes = [
      { zh: '高古游丝描', en: 'Gossamer Silk', desc: '匀细圆劲如春蚕吐丝' },
      { zh: '钉头鼠尾描', en: 'Nail-Head Rat-Tail', desc: '重顿起笔 · 疾提尖收' },
      { zh: '兰叶描', en: 'Orchid-Leaf', desc: '轻入重按 · 飘逸提按' },
    ];
    const info = modes[mode];

    // Pure linework — zero shading, zero fill shadows. Flowing celestial ribbon & sleeve drapery.
    const sway = Math.sin(t * 1.7) * 9;
    const sway2 = Math.cos(t * 1.35) * 7;
    const reveal = easeOutCubic(clamp(phase / 1.1, 0.25, 1));

    const ribbons = [
      [P(w * 0.12, h * 0.28), P(w * 0.34, h * 0.10 + sway * 0.4), P(w * 0.62, h * 0.56 - sway * 0.5), P(w * 0.88, h * 0.24 + sway)],
      [P(w * 0.10, h * 0.44), P(w * 0.36, h * 0.24 + sway * 0.6), P(w * 0.60, h * 0.74 - sway * 0.4), P(w * 0.90, h * 0.40 + sway2)],
      [P(w * 0.16, h * 0.62), P(w * 0.38, h * 0.44 - sway2 * 0.5), P(w * 0.58, h * 0.86 + sway * 0.4), P(w * 0.86, h * 0.58 - sway * 0.6)],
      [P(w * 0.22, h * 0.78), P(w * 0.46, h * 0.58 + sway * 0.3), P(w * 0.68, h * 0.90 - sway2 * 0.4), P(w * 0.84, h * 0.72 + sway * 0.4)],
      // Inner drapery fold curves (衣纹折转)
      [P(w * 0.28, h * 0.22), P(w * 0.42, h * 0.38 + sway * 0.3), P(w * 0.46, h * 0.60), P(w * 0.38, h * 0.80 - sway2 * 0.3)],
      [P(w * 0.52, h * 0.18), P(w * 0.60, h * 0.40 - sway * 0.3), P(w * 0.54, h * 0.66), P(w * 0.66, h * 0.84 + sway * 0.3)],
      [P(w * 0.36, h * 0.30), P(w * 0.50, h * 0.48 + sway2 * 0.4), P(w * 0.66, h * 0.44), P(w * 0.78, h * 0.30 - sway * 0.4)],
    ];

    function widthAt(u, m) {
      if (m === 0) {
        // 高古游丝描: crisp, near-uniform thread thickness with subtle turn elasticity
        return 1.35 + 0.35 * Math.sin(u * Math.PI);
      }
      if (m === 1) {
        // 钉头鼠尾描: bold nail-head pause at start (u < 0.09), then long tapering rat-tail
        if (u < 0.08) return lerp(2.2, 6.2, u / 0.08);
        return Math.max(0.35, 5.8 * Math.pow(1 - (u - 0.08) / 0.92, 1.55));
      }
      // 兰叶描: graceful orchid-leaf swell in middle, needle tips at both ends
      return 0.45 + 5.6 * Math.pow(Math.sin(u * Math.PI), 1.35);
    }

    ctx.save();
    for (let r = 0; r < ribbons.length; r++) {
      const [p0, p1, p2, p3] = ribbons[r];
      const uMax = clamp(reveal * 1.15 - r * 0.04, 0.18, 1);
      const pts = sampleCubic(p0, p1, p2, p3, 52, uMax);
      const widths = pts.map((_, i) => widthAt(i / 52, mode) * (r >= 4 ? 0.82 : 1));
      if (strokePoly(ctx, pts, widths)) {
        ctx.fillStyle = rgb(INK, r >= 4 ? 0.78 : 0.92);
        ctx.fill();
      }
      // Nail-head ink dot accent for 钉头鼠尾描
      if (mode === 1) {
        ctx.fillStyle = rgb(INK, 0.92);
        ctx.beginPath();
        ctx.ellipse(pts[0].x, pts[0].y, r >= 4 ? 2.4 : 3.2, r >= 4 ? 1.8 : 2.3, 0.4, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // Line-pressure profile sparkline inset (bottom-right above badge area)
    if (!state.isCard) {
      const gx = w - 92;
      const gy = 12;
      const gw = 80;
      const gh = 26;
      roundRect(ctx, gx, gy, gw, gh, 5);
      ctx.fillStyle = 'rgba(244,238,224,0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,24,20,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = '#9a3024';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const u = i / 32;
        const ww = widthAt(u, mode);
        const px = gx + 6 + u * (gw - 12);
        const py = gy + gh - 5 - (ww / 6.6) * (gh - 10);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      label(ctx, state, `${info.zh} · ${info.desc}`, 12, 12, { dark: false });
    }

    badge(ctx, state, `白描线韵 · ${info.zh}（点击切描法）`, w, h, false);
  },

  // 14. 篆刻朱白印文虚实 — 朱文阳刻与白文阴刻一键互换，保留崩裂残边金石味，指针悬停凸显疏密
  'seal-carving-zhuangke': (ctx, w, h, t, state) => {
    paper(ctx, w, h, [242, 236, 222], { style: 'xuan', alpha: 0.24, seed: 1414 });

    const { mode, phase } = clickMode(state, t, 2, 3.2, 'seal');
    const isBaiwen = mode === 1; // 0 = 朱文(阳刻红字), 1 = 白文(阴刻白字)
    const trans = easeOutBack(clamp(phase / 0.55, 0, 1), 1.2);
    const scalePop = lerp(0.92, 1, clamp(trans, 0, 1.04));

    const cx = w * 0.5;
    const cy = h * 0.49;
    const sz = Math.min(w, h) * 0.66 * scalePop;
    const x0 = cx - sz * 0.5;
    const y0 = cy - sz * 0.5;

    // Subtle spacing guide pulse (疏可走马 / 密不透风 highlight on pointer hover or rhythmic breath)
    const highlightDensity = state.pointer.inside ? 0.9 : osc(t, 3.2, 0.25);

    const vermilion = [184, 34, 28];
    const vermilionDark = [148, 22, 18];
    const paperCol = [242, 236, 222];

    ctx.save();
    // Slight organic stone stamp tilt
    ctx.translate(cx, cy);
    ctx.rotate(-0.015 + Math.sin(t * 0.9) * 0.008);
    ctx.translate(-cx, -cy);

    // Chipped rough perimeter polygon for seal body (残边金石味)
    function chippedRectPath(rx, ry, rw, rh, seed, chipAmp) {
      const rng = mulberry32(seed);
      const segs = 22;
      ctx.beginPath();
      const pts = [];
      for (let i = 0; i < segs; i++) pts.push([rx + (i / segs) * rw, ry + (rng() - 0.5) * chipAmp]);
      for (let i = 0; i < segs; i++) pts.push([rx + rw + (rng() - 0.5) * chipAmp, ry + (i / segs) * rh]);
      for (let i = 0; i < segs; i++) pts.push([rx + rw - (i / segs) * rw, ry + rh + (rng() - 0.5) * chipAmp]);
      for (let i = 0; i < segs; i++) pts.push([rx + (rng() - 0.5) * chipAmp, ry + rh - (i / segs) * rh]);
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
      ctx.closePath();
    }

    if (isBaiwen) {
      // 白文阴刻: solid cinnabar block with carved white seal-script lines
      chippedRectPath(x0, y0, sz, sz, 141, 3.2);
      const sg = ctx.createLinearGradient(x0, y0, x0 + sz, y0 + sz);
      sg.addColorStop(0, rgb(vermilion, 0.94));
      sg.addColorStop(1, rgb(vermilionDark, 0.96));
      ctx.fillStyle = sg;
      ctx.fill();
    } else {
      // 朱文阳刻: outer carved cinnabar border + red seal-script strokes on bare paper
      chippedRectPath(x0, y0, sz, sz, 141, 3.2);
      ctx.strokeStyle = rgb(vermilion, 0.94);
      ctx.lineWidth = Math.max(4, sz * 0.055);
      ctx.stroke();
    }

    // Seal-script geometric character layout demonstrating 疏可走马(left sparse) vs 密不透风(right dense)
    const strokeCol = isBaiwen ? rgb(paperCol, 0.96) : rgb(vermilion, 0.93);
    const sw = Math.max(3.2, sz * (isBaiwen ? 0.058 : 0.048));
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = sw;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';

    const pad = sz * 0.13;
    const ix = x0 + pad;
    const iy = y0 + pad;
    const iw = sz - pad * 2;
    const ih = sz - pad * 2;

    // Right column (密不透风 — dense, tightly folded seal strokes: stylized "意/印")
    const rx0 = ix + iw * 0.44;
    const rw = iw * 0.54;
    ctx.beginPath();
    // Upper nested square strokes
    ctx.strokeRect(rx0 + rw * 0.08, iy + ih * 0.04, rw * 0.84, ih * 0.30);
    ctx.moveTo(rx0 + rw * 0.08, iy + ih * 0.19);
    ctx.lineTo(rx0 + rw * 0.92, iy + ih * 0.19);
    ctx.moveTo(rx0 + rw * 0.50, iy + ih * 0.04);
    ctx.lineTo(rx0 + rw * 0.50, iy + ih * 0.46);
    // Middle tight parallel bars
    ctx.moveTo(rx0 + rw * 0.04, iy + ih * 0.46);
    ctx.lineTo(rx0 + rw * 0.96, iy + ih * 0.46);
    ctx.moveTo(rx0 + rw * 0.14, iy + ih * 0.58);
    ctx.lineTo(rx0 + rw * 0.86, iy + ih * 0.58);
    ctx.moveTo(rx0 + rw * 0.14, iy + ih * 0.70);
    ctx.lineTo(rx0 + rw * 0.86, iy + ih * 0.70);
    // Lower U-enclosure with inner tick
    ctx.moveTo(rx0 + rw * 0.10, iy + ih * 0.58);
    ctx.lineTo(rx0 + rw * 0.10, iy + ih * 0.94);
    ctx.lineTo(rx0 + rw * 0.90, iy + ih * 0.94);
    ctx.lineTo(rx0 + rw * 0.90, iy + ih * 0.58);
    ctx.moveTo(rx0 + rw * 0.50, iy + ih * 0.70);
    ctx.lineTo(rx0 + rw * 0.50, iy + ih * 0.94);
    ctx.stroke();

    // Left column (疏可走马 — generous breathing space, slender minimal vertical & hook: stylized "白/止")
    const lx0 = ix + iw * 0.04;
    const lw = iw * 0.30;
    ctx.beginPath();
    ctx.moveTo(lx0 + lw * 0.5, iy + ih * 0.08);
    ctx.lineTo(lx0 + lw * 0.5, iy + ih * 0.88);
    ctx.moveTo(lx0 + lw * 0.08, iy + ih * 0.38);
    ctx.lineTo(lx0 + lw * 0.92, iy + ih * 0.38);
    ctx.moveTo(lx0 + lw * 0.08, iy + ih * 0.88);
    ctx.lineTo(lx0 + lw * 0.92, iy + ih * 0.88);
    ctx.stroke();

    // Stone-chipped "残边 / 残破" nicks punched out in paper colour along rim and interior
    const rng = mulberry32(1414);
    ctx.fillStyle = rgb(paperCol, 0.94);
    for (let i = 0; i < 24; i++) {
      const side = i % 4;
      let nx, ny;
      if (side === 0) { nx = x0 + rng() * sz; ny = y0 + (rng() - 0.3) * 4; }
      else if (side === 1) { nx = x0 + sz + (rng() - 0.7) * 4; ny = y0 + rng() * sz; }
      else if (side === 2) { nx = x0 + rng() * sz; ny = y0 + sz + (rng() - 0.7) * 4; }
      else { nx = x0 + (rng() - 0.3) * 4; ny = y0 + rng() * sz; }
      ctx.beginPath();
      ctx.ellipse(nx, ny, 1.4 + rng() * 2.8, 1.0 + rng() * 2.0, rng() * Math.PI, 0, TAU);
      ctx.fill();
    }
    // Fine vermilion ink-pad granularity inside seal
    for (let i = 0; i < 48; i++) {
      const gx = x0 + rng() * sz;
      const gy = y0 + rng() * sz;
      ctx.fillStyle = rgb(paperCol, 0.22 + rng() * 0.28);
      ctx.fillRect(gx, gy, 1.2 + rng() * 1.4, 1.2 + rng() * 1.4);
    }

    // Visual callout overlays highlighting 疏 vs 密 balance
    if (!state.isCard && highlightDensity > 0.25) {
      ctx.save();
      ctx.globalAlpha = clamp((highlightDensity - 0.25) / 0.75, 0, 0.85);
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = isBaiwen ? 'rgba(255,244,210,0.88)' : 'rgba(42,96,112,0.82)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(lx0 - 2, iy, lw + 4, ih);
      ctx.strokeStyle = isBaiwen ? 'rgba(255,210,120,0.9)' : 'rgba(184,34,28,0.82)';
      ctx.strokeRect(rx0 - 2, iy, rw + 4, ih);
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.restore();

    label(ctx, state, '疏可走马', Math.max(10, x0 - 8), cy, { align: 'right', dark: false });
    label(ctx, state, '密不透风', Math.min(w - 10, x0 + sz + 8), cy, { align: 'left', dark: false });
    badge(ctx, state, `篆刻 · ${isBaiwen ? '白文阴刻' : '朱文阳刻'} · 金石残边（点击互换）`, w, h, false);
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 2 · 西方油画与古典技法 (15 – 28)
  // ═══════════════════════════════════════════════════════════════════════════

  // 15. 晕涂法烟雾柔边 — 达·芬奇式柔和肖像嘴角与眼窝彻底消融硬轮廓，拖动薄涂透明罩层数
  'sfumato-smoky-veil': (ctx, w, h, t, state) => {
    const veilFrac = ctrlX(state, t, 5.4, 0.08);
    const layers = Math.round(lerp(1, 24, veilFrac));

    // Warm Renaissance atmospheric umber/olive landscape backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#363b36');
    bg.addColorStop(0.52, '#2a261e');
    bg.addColorStop(1, '#171410');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Distant hazy Renaissance valley horizon behind portrait
    const hG = ctx.createRadialGradient(w * 0.5, h * 0.42, 6, w * 0.5, h * 0.48, w * 0.56);
    hG.addColorStop(0, 'rgba(132,126,98,0.34)');
    hG.addColorStop(0.6, 'rgba(66,64,52,0.18)');
    hG.addColorStop(1, 'rgba(20,17,13,0)');
    ctx.fillStyle = hG;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.49;
    const s = Math.min(w, h) / 210;

    // Classical Da Vinci portrait head & shoulders silhouette
    // Hard-edge cartoon baseline fades out as smoky glaze layers build up (0 -> 24 thin veils)
    const hardAlpha = clamp(1 - veilFrac * 1.15, 0, 1);
    const softSpread = lerp(1.0, 2.35, veilFrac);

    // Dark velvet mantle & draped shoulders
    const shG = ctx.createRadialGradient(cx, cy + 72 * s, 8 * s, cx, cy + 78 * s, 95 * s);
    shG.addColorStop(0, '#3b2c1e');
    shG.addColorStop(0.7, '#1b1510');
    shG.addColorStop(1, 'rgba(16,13,10,0)');
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 84 * s, 84 * s, 54 * s, 0, 0, TAU);
    ctx.fill();

    // Soft smoky hair veil framing the face
    for (let k = 0; k < 5; k++) {
      const rr = (58 + k * 5 * softSpread) * s;
      const hg = ctx.createRadialGradient(cx, cy - 2 * s, 20 * s, cx, cy + 4 * s, rr);
      hg.addColorStop(0, 'rgba(34,24,16,0.52)');
      hg.addColorStop(0.75, 'rgba(24,18,12,0.22)');
      hg.addColorStop(1, 'rgba(20,15,11,0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4 * s, rr * 0.9, rr * 1.05, 0, 0, TAU);
      ctx.fill();
    }

    // Neck & head luminous golden-ochre flesh form
    ctx.save();
    // Base sculpted oval
    const faceG = ctx.createRadialGradient(cx - 10 * s, cy - 14 * s, 4 * s, cx + 2 * s, cy, 52 * s * (0.9 + 0.25 * veilFrac));
    faceG.addColorStop(0, '#ebd0a8');
    faceG.addColorStop(0.42, '#cfa679');
    faceG.addColorStop(0.74, '#8d6646');
    faceG.addColorStop(0.92, 'rgba(54,38,26,0.65)');
    faceG.addColorStop(1, 'rgba(28,20,14,0)');
    ctx.fillStyle = faceG;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2 * s, 40 * s * (1 + 0.1 * veilFrac), 51 * s * (1 + 0.08 * veilFrac), 0, 0, TAU);
    ctx.fill();

    // Hard contour visible only at low layer count (demonstrates what sfumato dissolves!)
    if (hardAlpha > 0.02) {
      ctx.strokeStyle = `rgba(38,24,16,${(hardAlpha * 0.82).toFixed(3)})`;
      ctx.lineWidth = 1.8 * hardAlpha;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2 * s, 39 * s, 49 * s, 0, 0, TAU);
      ctx.stroke();
    }

    // Eye sockets (眼窝) — smoky radial shadows dissolving corners
    const eyes = [P(cx - 14 * s, cy - 10 * s), P(cx + 13 * s, cy - 10 * s)];
    for (const e of eyes) {
      // Multi-pass translucent umber smoke
      const passes = Math.max(2, Math.round(lerp(2, 8, veilFrac)));
      for (let p = 0; p < passes; p++) {
        const rr = lerp(9, 18, p / passes) * s * softSpread * 0.7;
        const eg = ctx.createRadialGradient(e.x, e.y + 1 * s, 1, e.x, e.y, rr);
        eg.addColorStop(0, `rgba(42,27,18,${(0.24 / Math.sqrt(passes * 0.45)).toFixed(3)})`);
        eg.addColorStop(0.65, `rgba(68,46,30,${(0.11 / Math.sqrt(passes * 0.45)).toFixed(3)})`);
        eg.addColorStop(1, 'rgba(42,27,18,0)');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, rr * 1.15, rr * 0.72, 0, 0, TAU);
        ctx.fill();
      }
      // Subtle iris glint
      ctx.fillStyle = `rgba(28,20,16,${(0.55 + 0.35 * hardAlpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, 4.2 * s, 2.5 * s, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(248,236,214,0.72)';
      ctx.beginPath();
      ctx.arc(e.x - 1.2 * s, e.y - 0.8 * s, 1.1 * s, 0, TAU);
      ctx.fill();
      if (hardAlpha > 0.04) {
        ctx.strokeStyle = `rgba(30,18,12,${(hardAlpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(e.x - 8 * s, e.y);
        ctx.quadraticCurveTo(e.x, e.y - 5 * s, e.x + 8 * s, e.y);
        ctx.stroke();
      }
    }

    // Soft nose bridge highlight & smoky cast shadow
    const noseG = ctx.createLinearGradient(cx - 4 * s, cy - 10 * s, cx + 10 * s, cy + 8 * s);
    noseG.addColorStop(0, 'rgba(246,222,184,0.34)');
    noseG.addColorStop(0.55, 'rgba(130,90,56,0.18)');
    noseG.addColorStop(1, 'rgba(48,30,18,0)');
    ctx.fillStyle = noseG;
    ctx.beginPath();
    ctx.ellipse(cx + 1 * s, cy + 1 * s, 7 * s * (0.9 + 0.35 * veilFrac), 14 * s, 0.08, 0, TAU);
    ctx.fill();

    // Enigmatic Mona-Lisa mouth corners (嘴角在烟雾明暗中消融)
    const my = cy + 20 * s;
    const cornerR = lerp(5, 16, veilFrac) * s;
    for (const side of [-1, 1]) {
      const mcx = cx + side * 12 * s;
      const mg = ctx.createRadialGradient(mcx, my, 1, mcx, my, cornerR);
      mg.addColorStop(0, `rgba(48,26,18,${(0.45 * (0.4 + 0.6 * veilFrac)).toFixed(3)})`);
      mg.addColorStop(0.6, `rgba(82,48,32,${(0.22 * veilFrac).toFixed(3)})`);
      mg.addColorStop(1, 'rgba(48,26,18,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mcx, my, cornerR, 0, TAU);
      ctx.fill();
    }
    // Delicate warm lip tint
    const lipG = ctx.createRadialGradient(cx, my, 1, cx, my, 15 * s);
    lipG.addColorStop(0, 'rgba(154,84,64,0.68)');
    lipG.addColorStop(0.65, 'rgba(116,66,48,0.28)');
    lipG.addColorStop(1, 'rgba(90,52,36,0)');
    ctx.fillStyle = lipG;
    ctx.beginPath();
    ctx.ellipse(cx, my, 14 * s, 5.5 * s, 0, 0, TAU);
    ctx.fill();

    if (hardAlpha > 0.04) {
      ctx.strokeStyle = `rgba(56,28,22,${(hardAlpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 12 * s, my);
      ctx.quadraticCurveTo(cx, my + 2.2 * s, cx + 12 * s, my - 0.5 * s);
      ctx.stroke();
    }

    // Translucent golden-umber sfumato glaze veil drifting gently with time
    const drift = Math.sin(t * 0.9) * 8;
    const smokeG = ctx.createRadialGradient(cx + drift, cy, 12 * s, cx, cy, 92 * s);
    smokeG.addColorStop(0, `rgba(222,188,136,${(0.14 * veilFrac).toFixed(3)})`);
    smokeG.addColorStop(0.55, `rgba(74,54,34,${(0.18 * veilFrac).toFixed(3)})`);
    smokeG.addColorStop(1, 'rgba(18,14,10,0.42)');
    ctx.fillStyle = smokeG;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.14, seed: 1515 });
    vignette(ctx, w, h, 0.48, [12, 9, 6]);

    hudSlider(ctx, state, 12, 22, Math.min(130, w * 0.40), veilFrac, `透明烟雾罩染 ${layers} 层 · 边界消融`, '#d6a45c', true);
    badge(ctx, state, `晕涂法 Sfumato · ${layers} 层极薄柔边`, w, h, true);
  },

  // 16. 厚涂法颜料堆叠 — 刮刀与硬毛刷堆砌立体油彩旋涡，移动斜光投下真实微缩投影
  'impasto-thick-relief': (ctx, w, h, t, state) => {
    // Deep Prussian / ultramarine Starry-Night inspired thick oil vortex
    ctx.fillStyle = '#142038';
    ctx.fillRect(0, 0, w, h);

    // Virtual raking light direction (斜光方向) driven by pointer or orbiting smoothly
    const lightAng = state.pointer.inside
      ? Math.atan2(state.pointer.y - 0.5, state.pointer.x - 0.5)
      : t * 0.95;
    const lx = Math.cos(lightAng);
    const ly = Math.sin(lightAng);

    // Build deterministic thick swirl-dab ridges once (cached geometry)
    const dabs = memo('impasto_dabs', () => {
      const rng = mulberry32(1616);
      const list = [];
      // Two swirling impasto vortexes + bold wave flow field
      const centers = [
        { x: 0.36, y: 0.46, dir: 1, pal: [[34, 86, 168], [62, 134, 206], [238, 198, 72], [250, 232, 154]] },
        { x: 0.72, y: 0.54, dir: -1, pal: [[28, 72, 142], [228, 152, 46], [248, 218, 92], [186, 212, 236]] },
      ];
      // Background sweeping brush courses
      for (let i = 0; i < 64; i++) {
        const u = rng();
        const v = rng();
        const ang = Math.sin(u * 4.2 + v * 2.1) * 0.85;
        const pal = [[24, 54, 108], [38, 82, 148], [26, 66, 98], [54, 104, 164]];
        list.push({
          x: u, y: v, ang,
          len: 0.08 + rng() * 0.07,
          wid: 0.032 + rng() * 0.024,
          height: 2.0 + rng() * 2.4,
          col: pal[i % pal.length],
          grooves: 3 + (i % 3),
        });
      }
      // Thick concentric vortex ribbons
      for (const c of centers) {
        for (let ring = 1; ring <= 4; ring++) {
          const rad = ring * 0.075;
          const cnt = 6 + ring * 4;
          for (let k = 0; k < cnt; k++) {
            const a = (k / cnt) * TAU + ring * 0.4;
            const px = c.x + Math.cos(a) * rad * 1.15;
            const py = c.y + Math.sin(a) * rad * 0.92;
            const tang = a + c.dir * Math.PI * 0.5 + (rng() - 0.5) * 0.16;
            const col = c.pal[(ring + k) % c.pal.length];
            list.push({
              x: px, y: py, ang: tang,
              len: 0.075 + rng() * 0.045,
              wid: 0.028 + rng() * 0.022,
              height: 3.0 + rng() * 3.2,
              col,
              grooves: 4,
            });
          }
        }
      }
      // Hero golden sun/star impasto rosette
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * TAU;
        list.push({
          x: 0.72 + Math.cos(a) * 0.04,
          y: 0.54 + Math.sin(a) * 0.04,
          ang: a + Math.PI * 0.45,
          len: 0.055,
          wid: 0.024,
          height: 4.5,
          col: k % 2 === 0 ? [252, 224, 96] : [244, 174, 48],
          grooves: 3,
        });
      }
      return list;
    });

    const minDim = Math.min(w, h);
    for (let i = 0; i < dabs.length; i++) {
      const d = dabs[i];
      const cx = d.x * w;
      const cy = d.y * h;
      const len = d.len * minDim;
      const wid = d.wid * minDim;
      const hgt = d.height * (minDim / 200);

      // Cast micro-shadow opposite to raking light vector
      const shX = -lx * hgt * 1.65;
      const shY = -ly * hgt * 1.65;

      ctx.save();
      ctx.translate(cx + shX, cy + shY);
      ctx.rotate(d.ang);
      roundRect(ctx, -len * 0.5, -wid * 0.5, len, wid, wid * 0.45);
      ctx.fillStyle = 'rgba(6,10,18,0.52)';
      ctx.fill();
      ctx.restore();

      // Raised paint mound body
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(d.ang);

      // Local light vector in dab's rotated space
      const ca = Math.cos(-d.ang);
      const sa = Math.sin(-d.ang);
      const llx = lx * ca - ly * sa;
      const lly = lx * sa + ly * ca;

      const bodyG = ctx.createLinearGradient(
        llx * len * 0.45, lly * wid * 0.7,
        -llx * len * 0.45, -lly * wid * 0.7
      );
      bodyG.addColorStop(0, rgb(mix(d.col, [255, 250, 232], 0.42)));
      bodyG.addColorStop(0.48, rgb(d.col));
      bodyG.addColorStop(1, rgb(mix(d.col, [12, 16, 26], 0.48)));

      roundRect(ctx, -len * 0.5, -wid * 0.5, len, wid, wid * 0.46);
      ctx.fillStyle = bodyG;
      ctx.fill();

      // Hog-bristle parallel relief ridges catching raking specular edge
      for (let g = 0; g < d.grooves; g++) {
        const gy = lerp(-wid * 0.3, wid * 0.3, g / Math.max(1, d.grooves - 1));
        ctx.strokeStyle = 'rgba(255,250,235,0.44)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-len * 0.38, gy + (lly > 0 ? 0.8 : -0.8));
        ctx.lineTo(len * 0.38, gy + (lly > 0 ? 0.8 : -0.8));
        ctx.stroke();

        ctx.strokeStyle = 'rgba(10,14,24,0.34)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-len * 0.38, gy - (lly > 0 ? 0.8 : -0.8));
        ctx.lineTo(len * 0.38, gy - (lly > 0 ? 0.8 : -0.8));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Virtual raking light indicator arrow
    if (!state.isCard) {
      const rx = w * 0.5 + lx * Math.min(w, h) * 0.40;
      const ry = h * 0.5 + ly * Math.min(w, h) * 0.40;
      const rg = ctx.createRadialGradient(rx, ry, 2, rx, ry, 26);
      rg.addColorStop(0, 'rgba(255,244,198,0.85)');
      rg.addColorStop(1, 'rgba(255,244,198,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, 26, 0, TAU);
      ctx.fill();
    }

    const deg = ((Math.round((lightAng * 180) / Math.PI) % 360) + 360) % 360;
    badge(ctx, state, `厚涂法 Impasto · 斜光角 ${deg}° 颜料脊线投影`, w, h, true);
  },

  // 17. 透明罩染光学混色 — 对比直接调和变闷的灰绿 vs 底黄+透蓝罩染的宝石内光，鼠标剥离釉膜
  'glazing-optical-layer': (ctx, w, h, t, state) => {
    const peel = ctrlX(state, t, 5.4, 0.12);

    ctx.fillStyle = '#181614';
    ctx.fillRect(0, 0, w, h);
    drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.14, seed: 1717 });

    const splitX = w * 0.36;

    // LEFT PANEL: Direct palette physical mixing (直接调和 — opaque, muddy, dead green)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    ctx.fillStyle = '#201d19';
    ctx.fillRect(0, 0, splitX, h);

    const mx = splitX * 0.5;
    const my = h * 0.52;
    const mr = Math.min(splitX, h) * 0.34;
    // Flat opaque mixed olive-green disc (no internal light bounce)
    const mudG = ctx.createRadialGradient(mx - mr * 0.25, my - mr * 0.25, 2, mx, my, mr);
    mudG.addColorStop(0, '#6a7954');
    mudG.addColorStop(0.6, '#4f5d40');
    mudG.addColorStop(1, '#323a29');
    ctx.fillStyle = mudG;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, TAU);
    ctx.fill();

    // Small pigment swatches showing direct mix
    ctx.fillStyle = '#e5bd36';
    ctx.beginPath(); ctx.arc(mx - 16, my - mr - 14, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#22599e';
    ctx.beginPath(); ctx.arc(mx + 16, my - mr - 14, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(240,234,220,0.7)';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('+', mx, my - mr - 10);
    ctx.restore();

    // Divider line
    ctx.strokeStyle = 'rgba(255,250,240,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX, 10);
    ctx.lineTo(splitX, h - 10);
    ctx.stroke();

    // RIGHT PANEL: Isometric exploded translucent glazing layers (底白 -> 底黄 -> 透蓝釉 -> 翡翠光釉)
    const rx = splitX + (w - splitX) * 0.52;
    const ry = h * 0.54;
    const cardW = Math.min((w - splitX) * 0.56, h * 0.58);
    const cardH = cardW * 0.58;
    const spread = lerp(6, Math.min(28, h * 0.145), peel);

    function drawLayerPlate(yOff, fillStyle, strokeStyle, sheen, lbl) {
      ctx.save();
      ctx.translate(rx, ry + yOff);
      ctx.beginPath();
      ctx.moveTo(0, -cardH * 0.5);
      ctx.lineTo(cardW * 0.56, 0);
      ctx.lineTo(0, cardH * 0.5);
      ctx.lineTo(-cardW * 0.56, 0);
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (sheen > 0) {
        const sg = ctx.createLinearGradient(-cardW * 0.4, -cardH * 0.4, cardW * 0.4, cardH * 0.4);
        sg.addColorStop(0, `rgba(255,255,255,${(0.32 * sheen).toFixed(3)})`);
        sg.addColorStop(0.5, 'rgba(255,255,255,0)');
        sg.addColorStop(1, `rgba(180,255,220,${(0.18 * sheen).toFixed(3)})`);
        ctx.fillStyle = sg;
        ctx.fill();
      }
      if (!state.isCard && lbl && spread > 12) {
        ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = 'rgba(244,238,224,0.84)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, cardW * 0.56 + 6, 0);
      }
      ctx.restore();
    }

    // 1. Luminous chalk-white gesso ground (白底反光层)
    drawLayerPlate(spread * 1.4, '#efe9db', 'rgba(255,252,244,0.6)', 0.1, '白粉底');
    // 2. Radiant cadmium/lead-tin yellow underlayer (透明底黄)
    const yg = ctx.createRadialGradient(rx, ry + spread * 0.5, 4, rx, ry + spread * 0.5, cardW * 0.6);
    yg.addColorStop(0, '#ffe862');
    yg.addColorStop(1, '#d89f18');
    drawLayerPlate(spread * 0.5, yg, 'rgba(255,232,120,0.65)', 0.2, '底黄');
    // 3. Translucent Prussian/Ultramarine oil glaze (透明蓝釉)
    drawLayerPlate(-spread * 0.45, 'rgba(20,108,188,0.56)', 'rgba(130,210,255,0.68)', 0.7, '透蓝釉');
    // 4. Resulting jewel emerald inner-glow glaze (宝石通透翡翠内光)
    const emG = ctx.createRadialGradient(rx - cardW * 0.1, ry - spread * 1.35, 3, rx, ry - spread * 1.35, cardW * 0.58);
    emG.addColorStop(0, 'rgba(72,242,172,0.52)');
    emG.addColorStop(0.65, 'rgba(16,162,118,0.44)');
    emG.addColorStop(1, 'rgba(10,92,86,0.34)');
    drawLayerPlate(-spread * 1.35, emG, 'rgba(166,255,222,0.75)', 1.0, '翡翠光');

    // Animated light ray piercing down to white gesso & bouncing back out as emerald jewel glow
    const bounce = (t * 0.9) % 1;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,244,180,0.78)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx - 22, ry - spread * 2.1 - 12);
    ctx.lineTo(rx - 4, ry + spread * 1.35);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92,255,196,0.92)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(rx - 4, ry + spread * 1.35);
    ctx.lineTo(rx + 18, ry - spread * 2.1 - 12);
    ctx.stroke();

    // Moving photon pulse along ray
    const px = bounce < 0.5 ? lerp(rx - 22, rx - 4, bounce * 2) : lerp(rx - 4, rx + 18, (bounce - 0.5) * 2);
    const py = bounce < 0.5 ? lerp(ry - spread * 2.1 - 12, ry + spread * 1.35, bounce * 2) : lerp(ry + spread * 1.35, ry - spread * 2.1 - 12, (bounce - 0.5) * 2);
    ctx.fillStyle = bounce < 0.5 ? '#fff6c4' : '#6effcb';
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    label(ctx, state, '直接混色 · 闷浊', splitX * 0.5, 12, { align: 'center' });
    label(ctx, state, '透明罩染 · 宝石内光', rx, 12, { align: 'center', accent: '#48e8ad' });
    badge(ctx, state, `透明罩染 · 釉层剥离 ${Math.round(peel * 100)}%`, w, h, true);
  },

  // 18. 干扫枯擦透底 — 半干不透明浅暖色薄擦深蓝粗糙底布，底层深蓝从间隙隐约呼吸透出
  'scumbling-broken-veil': (ctx, w, h, t, state) => {
    const pressure = clamp(ctrlX(state, t, 5.2, 0.1), 0.14, 0.94);

    // Deep moody Prussian/indigo coarse canvas ground (深色粗糙底布)
    const underG = ctx.createLinearGradient(0, 0, 0, h);
    underG.addColorStop(0, '#132444');
    underG.addColorStop(0.55, '#193258');
    underG.addColorStop(1, '#0e1b33');
    ctx.fillStyle = underG;
    ctx.fillRect(0, 0, w, h);

    // Coarse linen weave valleys visible underneath (canvas tooth)
    drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.28, seed: 1818 });

    // Subtle Turner-esque distant sea/mountain silhouette beneath the scumble
    const mPts = mountainPts(0, w, h * 0.78, h * 0.24, 181, { n: 40, jag: 0.22, sharp: 1.0 });
    inkMountain(ctx, mPts, h * 0.78, 0.55, [10, 20, 38], 0.5);

    // Semi-dry opaque warm ivory/peach/gold scumble scrubbed across high canvas ridges
    // Cached coarse canvas tooth grid evaluated at low cost, skipping valleys so deep blue breathes through
    const cell = 4;
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);
    const drift = Math.sin(t * 0.85) * 0.18;

    // Warm morning mist zone focused across upper-middle sky & sunlit horizon
    for (let gy = 0; gy < rows; gy++) {
      const ny = gy / rows;
      // Cloud/mist envelope strongest in upper-center
      const mistEnv = Math.exp(-Math.pow((ny - 0.44) / 0.36, 2));
      for (let gx = 0; gx < cols; gx++) {
        const nx = gx / cols;
        // Linen weave ridge height + organic brush sweep
        const weave = ((gx % 2 === 0 ? 0.58 : 0.34) + (gy % 2 === 0 ? 0.58 : 0.34)) * 0.5;
        const brush = fbm2D(nx * 3.8 + drift, ny * 6.5, 3, 2, 0.5, 18);
        const ridge = weave * 0.48 + brush * 0.52;

        // Pressure controls how much opaque pale paint catches on the ridges (never seals 100%)
        const coverage = clamp((ridge - (0.64 - pressure * 0.38)) * 3.2, 0, 1) * (0.28 + 0.72 * mistEnv);
        if (coverage < 0.08) continue;

        const warm = mix([234, 214, 182], [252, 238, 204], clamp(mistEnv * 1.15));
        ctx.fillStyle = rgb(warm, coverage * (0.48 + pressure * 0.42));
        ctx.fillRect(gx * cell, gy * cell, cell - 0.4, cell - 0.4);
      }
    }

    // Dry bristle drag-marks (horizontal Turner scumble sweeps)
    const rng = mulberry32(1819);
    ctx.save();
    ctx.lineCap = 'round';
    const strokeCount = Math.round(lerp(16, 46, pressure));
    for (let i = 0; i < strokeCount; i++) {
      const sx = rng() * w * 0.85;
      const sy = h * (0.14 + rng() * 0.66);
      const len = 26 + rng() * 64;
      const a = (0.12 + rng() * 0.24) * pressure;
      ctx.strokeStyle = `rgba(248,232,202,${a.toFixed(3)})`;
      ctx.lineWidth = 1.0 + rng() * 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + len * 0.5, sy + Math.sin(t + i) * 3.5, sx + len, sy + (rng() - 0.5) * 6);
      ctx.stroke();
    }
    ctx.restore();

    // Radiant dawn disc glowing behind the broken scumbled veil
    const sunX = w * 0.54 + Math.sin(t * 0.6) * 14;
    const sunY = h * 0.42;
    const sunG = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, Math.min(w, h) * 0.36);
    sunG.addColorStop(0, `rgba(255,244,210,${(0.32 + pressure * 0.24).toFixed(3)})`);
    sunG.addColorStop(0.5, 'rgba(242,196,138,0.12)');
    sunG.addColorStop(1, 'rgba(242,196,138,0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, w, h);

    hudSlider(ctx, state, 12, 22, Math.min(126, w * 0.38), pressure, `枯擦笔压 ${Math.round(pressure * 100)}% · 透底呼吸`, '#f0cfa0', true);
    badge(ctx, state, '干扫枯擦 Scumbling · 浅暖薄罩透深蓝', w, h, true);
  },

  // 19. 直接画法一次成型 — 趁油彩未干果断落笔，笔锋拖曳带起相邻色彩即兴混合，萨金特式一气呵成
  'alla-prima-wet-on-wet': (ctx, w, h, t, state) => {
    // Warm raw-sienna toned oil canvas ground (imprimatura)
    ctx.fillStyle = '#4c3a2a';
    ctx.fillRect(0, 0, w, h);
    drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.22, seed: 1919 });

    // Sargent-style bold bravura brushwork of a luminous white/rose vase & sunlit flowers painted in one sitting
    const cycle = (t % 4.8) / 4.8;
    const drawProg = easeOutCubic(clamp(cycle * 1.25 + 0.14, 0.2, 1));
    const sway = state.pointer.inside ? (state.pointer.x - 0.5) * 18 : Math.sin(t * 1.4) * 6;

    // Helper: multi-bristle loaded wet-into-wet Sargent brushstroke (drags neighbour hue along trail!)
    function bravuraStroke(p0, p1, p2, wid, colA, colB, prog, seed) {
      if (prog <= 0.02) return;
      const rng = mulberry32(seed);
      const strands = 9;
      ctx.save();
      ctx.lineCap = 'round';
      for (let s = 0; s < strands; s++) {
        const u = (s / (strands - 1)) * 2 - 1;
        const mixK = clamp((u + 1) * 0.5 + (rng() - 0.5) * 0.25, 0, 1);
        const col = mix(colA, colB, mixK);
        const offX = u * wid * 0.44;
        const offY = -u * wid * 0.18;
        ctx.strokeStyle = rgb(col, 0.86);
        ctx.lineWidth = Math.max(1.2, (wid / strands) * (1.4 + rng() * 0.6));
        ctx.beginPath();
        const steps = 16;
        for (let i = 0; i <= steps; i++) {
          const k = (i / steps) * prog;
          const v = 1 - k;
          const x = v * v * p0.x + 2 * v * k * p1.x + k * k * p2.x + offX;
          const y = v * v * p0.y + 2 * v * k * p1.y + k * k * p2.y + offY;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    const strokes = [
      // Background sweeping dark emerald & cerulean atmosphere strokes
      { p: [P(w * 0.06, h * 0.18), P(w * 0.26, h * 0.48), P(w * 0.18, h * 0.88)], w: 32, a: [24, 52, 68], b: [56, 78, 72] },
      { p: [P(w * 0.92, h * 0.16), P(w * 0.78, h * 0.50), P(w * 0.88, h * 0.88)], w: 34, a: [32, 46, 74], b: [86, 62, 48] },
      // Sunlit table slab slash
      { p: [P(w * 0.08, h * 0.82), P(w * 0.50, h * 0.78), P(w * 0.94, h * 0.84)], w: 28, a: [148, 108, 66], b: [212, 174, 118] },
      // Bold leafy green sweeps picking up background blue
      { p: [P(w * 0.30, h * 0.54), P(w * 0.42, h * 0.36), P(w * 0.24, h * 0.24)], w: 18, a: [38, 94, 62], b: [116, 152, 82] },
      { p: [P(w * 0.68, h * 0.52), P(w * 0.58, h * 0.34), P(w * 0.76, h * 0.22)], w: 18, a: [32, 84, 58], b: [134, 162, 88] },
      // Porcelain vase — 3 decisive loaded strokes (cobalt shadow -> cream mid -> blazing highlight)
      { p: [P(w * 0.40, h * 0.56), P(w * 0.37, h * 0.72), P(w * 0.44, h * 0.84)], w: 22, a: [52, 88, 138], b: [158, 184, 206] },
      { p: [P(w * 0.58, h * 0.56), P(w * 0.61, h * 0.72), P(w * 0.54, h * 0.84)], w: 22, a: [118, 146, 176], b: [236, 232, 222] },
      { p: [P(w * 0.49, h * 0.56), P(w * 0.46, h * 0.70), P(w * 0.49, h * 0.81)], w: 13, a: [252, 248, 236], b: [254, 234, 186] },
      // Wet-into-wet rose & cadmium blooms dragging wet crimson into cream
      { p: [P(w * 0.36, h * 0.44), P(w * 0.46, h * 0.30), P(w * 0.56, h * 0.44)], w: 22, a: [204, 46, 62], b: [248, 198, 188] },
      { p: [P(w * 0.50, h * 0.48), P(w * 0.60, h * 0.32), P(w * 0.68, h * 0.46)], w: 20, a: [238, 142, 48], b: [254, 232, 144] },
      { p: [P(w * 0.42, h * 0.32), P(w * 0.52, h * 0.16), P(w * 0.62, h * 0.30)], w: 21, a: [242, 224, 212], b: [216, 78, 96] },
      // Final crisp Sargent specular highlight flicks (画龙点睛最后一笔)
      { p: [P(w * 0.44, h * 0.25), P(w * 0.50, h * 0.22), P(w * 0.55, h * 0.27)], w: 8, a: [255, 252, 240], b: [255, 220, 170] },
      { p: [P(w * 0.45, h * 0.62), P(w * 0.44, h * 0.68), P(w * 0.46, h * 0.74)], w: 6, a: [255, 255, 248], b: [224, 240, 255] },
    ];

    const n = strokes.length;
    const activeCount = Math.max(1, Math.ceil(drawProg * n));
    for (let i = 0; i < n; i++) {
      const st = strokes[i];
      const localP = clamp(drawProg * n - i * 0.72, 0, 1);
      const shift = i >= 8 ? sway * 0.25 : 0;
      const p0 = P(st.p[0].x + shift, st.p[0].y);
      const p1 = P(st.p[1].x + shift, st.p[1].y);
      const p2 = P(st.p[2].x + shift, st.p[2].y);
      bravuraStroke(p0, p1, p2, st.w * (Math.min(w, h) / 200), st.a, st.b, localP, 190 + i * 17);
    }

    // Live wet smear brush when pointer moves inside
    if (state.pointer.inside) {
      const px = state.pointer.x * w;
      const py = state.pointer.y * h;
      bravuraStroke(P(px - 22, py + 8), P(px, py - 4), P(px + 24, py - 8), 11, [246, 228, 178], [214, 72, 76], 1, 999);
    }

    vignette(ctx, w, h, 0.34);
    badge(ctx, state, `直接画法 Alla Prima · 第 ${activeCount}/${n} 笔湿碰湿`, w, h, true);
  },

  // 20. 单色灰调底画 — 左半保持雕塑般冷灰素描明暗底稿，右半叠加温暖透明罩染层，拖动卷帘拆解
  'grisaille-underpainting': (ctx, w, h, t, state) => {
    const splitFrac = clamp(ctrlX(state, t, 5.2, 0.1), 0.12, 0.88);
    const splitX = w * splitFrac;

    // Reusable classical still-life scene rendered either in cool monochrome Grisaille OR glazed warm color
    function drawStillLife(glazed) {
      // Background drapery
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (glazed) {
        bg.addColorStop(0, '#2e241b');
        bg.addColorStop(0.6, '#1f1812');
        bg.addColorStop(1, '#120e0b');
      } else {
        bg.addColorStop(0, '#30343a');
        bg.addColorStop(0.6, '#212428');
        bg.addColorStop(1, '#131518');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Stone tabletop ledge
      const tableY = h * 0.72;
      const tg = ctx.createLinearGradient(0, tableY, 0, h);
      tg.addColorStop(0, glazed ? '#5a4430' : '#4a4e54');
      tg.addColorStop(1, glazed ? '#261b12' : '#202226');
      ctx.fillStyle = tg;
      ctx.fillRect(0, tableY, w, h - tableY);

      const cx = w * 0.5;
      const s = Math.min(w, h) / 205;

      // Cast shadows on tabletop
      ctx.fillStyle = glazed ? 'rgba(18,10,6,0.58)' : 'rgba(10,12,16,0.56)';
      ctx.beginPath();
      ctx.ellipse(cx + 16 * s, tableY + 12 * s, 68 * s, 12 * s, 0, 0, TAU);
      ctx.fill();

      // Classical amphora / jug (sculptural chiaroscuro turning form)
      const jx = cx - 22 * s;
      const jy = tableY - 26 * s;
      const jugG = ctx.createRadialGradient(jx - 16 * s, jy - 16 * s, 4 * s, jx, jy, 44 * s);
      if (glazed) {
        jugG.addColorStop(0, '#f8deb0');
        jugG.addColorStop(0.38, '#c67d3c');
        jugG.addColorStop(0.75, '#68361c');
        jugG.addColorStop(1, '#26130b');
      } else {
        jugG.addColorStop(0, '#e8ecf0');
        jugG.addColorStop(0.38, '#969ca4');
        jugG.addColorStop(0.75, '#4b4f56');
        jugG.addColorStop(1, '#1b1d21');
      }
      ctx.fillStyle = jugG;
      ctx.beginPath();
      ctx.ellipse(jx, jy, 34 * s, 38 * s, 0, 0, TAU);
      ctx.fill();
      // Amphora neck & lip
      ctx.fillRect(jx - 12 * s, jy - 54 * s, 24 * s, 22 * s);
      ctx.beginPath();
      ctx.ellipse(jx, jy - 54 * s, 16 * s, 4.5 * s, 0, 0, TAU);
      ctx.fill();
      // Specular highlight bead
      ctx.fillStyle = glazed ? 'rgba(255,244,212,0.78)' : 'rgba(250,252,255,0.76)';
      ctx.beginPath();
      ctx.ellipse(jx - 13 * s, jy - 15 * s, 5 * s, 11 * s, -0.35, 0, TAU);
      ctx.fill();

      // Classical drapery cloth fold behind & beside jug
      const drapeG = ctx.createLinearGradient(cx + 6 * s, h * 0.2, cx + 82 * s, tableY);
      if (glazed) {
        drapeG.addColorStop(0, '#8e2228');
        drapeG.addColorStop(0.5, '#541218');
        drapeG.addColorStop(1, '#26080a');
      } else {
        drapeG.addColorStop(0, '#888e96');
        drapeG.addColorStop(0.5, '#4c5058');
        drapeG.addColorStop(1, '#222428');
      }
      ctx.fillStyle = drapeG;
      ctx.beginPath();
      ctx.moveTo(cx + 8 * s, tableY + 4 * s);
      ctx.quadraticCurveTo(cx + 28 * s, h * 0.34, cx + 68 * s, h * 0.16);
      ctx.lineTo(w, h * 0.16);
      ctx.lineTo(w, tableY + 6 * s);
      ctx.closePath();
      ctx.fill();

      // Foreground ripe peach/apple sphere
      const fx = cx + 30 * s;
      const fy = tableY - 8 * s;
      const fr = 22 * s;
      const fG = ctx.createRadialGradient(fx - 7 * s, fy - 7 * s, 2 * s, fx, fy, fr);
      if (glazed) {
        fG.addColorStop(0, '#ffe89c');
        fG.addColorStop(0.35, '#e26a32');
        fG.addColorStop(0.75, '#8c221c');
        fG.addColorStop(1, '#36100e');
      } else {
        fG.addColorStop(0, '#f0f2f4');
        fG.addColorStop(0.35, '#a4aab2');
        fG.addColorStop(0.75, '#545860');
        fG.addColorStop(1, '#202226');
      }
      ctx.fillStyle = fG;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, TAU);
      ctx.fill();

      // Golden lemon beside fruit
      const lx = cx + 56 * s;
      const ly = tableY + 2 * s;
      const lG = ctx.createRadialGradient(lx - 4 * s, ly - 5 * s, 1.5 * s, lx, ly, 16 * s);
      if (glazed) {
        lG.addColorStop(0, '#fff7b0');
        lG.addColorStop(0.5, '#dfb024');
        lG.addColorStop(1, '#6c4d10');
      } else {
        lG.addColorStop(0, '#eef0f2');
        lG.addColorStop(0.5, '#9ea4ac');
        lG.addColorStop(1, '#444850');
      }
      ctx.fillStyle = lG;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 16 * s, 12 * s, 0.2, 0, TAU);
      ctx.fill();

      drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.14, seed: 2020 });
    }

    // Left half: Monochrome Grisaille sculptural underpainting
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    drawStillLife(false);
    ctx.restore();

    // Right half: Warm transparent colour glazes over the exact same grisaille values
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, w - splitX, h);
    ctx.clip();
    drawStillLife(true);
    ctx.restore();

    // Vertical wipe curtain handle
    ctx.save();
    ctx.strokeStyle = 'rgba(255,250,240,0.86)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, h);
    ctx.stroke();
    ctx.fillStyle = '#181614';
    ctx.beginPath();
    ctx.arc(splitX, h * 0.5, 8, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5f2eb';
    ctx.beginPath();
    ctx.moveTo(splitX - 4, h * 0.5); ctx.lineTo(splitX - 1.4, h * 0.5 - 2.6); ctx.lineTo(splitX - 1.4, h * 0.5 + 2.6);
    ctx.moveTo(splitX + 4, h * 0.5); ctx.lineTo(splitX + 1.4, h * 0.5 - 2.6); ctx.lineTo(splitX + 1.4, h * 0.5 + 2.6);
    ctx.fill();
    ctx.restore();

    if (splitX > 58) label(ctx, state, '冷灰底画 Grisaille', splitX - 8, 12, { align: 'right' });
    if (w - splitX > 64) label(ctx, state, '温暖罩染 Glazed', splitX + 8, 12, { align: 'left', accent: '#e0843c' });
    badge(ctx, state, '单色灰调底画 · 先定素描形体，再罩暖色釉', w, h, true);
  },

  // 21. 暗色调主义剧场黑底 — 卡拉瓦乔式吞没全场的漆黑，仅一束高反差强光刺亮手势与面庞
  'tenebrism-spotlight-dark': (ctx, w, h, t, state) => {
    // Darkness enclosure intensity (0.35 = strong chiaroscuro, 0.96 = theatrical Caravaggio abyss)
    const darkWrap = clamp(ctrlX(state, t, 5.0, 0.15), 0.25, 0.96);

    // Pitch-black Baroque abyss background
    ctx.fillStyle = '#060505';
    ctx.fillRect(0, 0, w, h);

    // High-angle theatrical beam originating top-left
    const beamX = w * 0.16;
    const beamY = -h * 0.06;
    const targetX = w * 0.54 + Math.sin(t * 0.85) * 10;
    const targetY = h * 0.52;
    const spread = lerp(0.58, 0.24, darkWrap);

    // Subtle dusty shaft of cellar window light
    ctx.save();
    const beamG = ctx.createLinearGradient(beamX, beamY, targetX + w * 0.2, h * 0.92);
    beamG.addColorStop(0, `rgba(255,232,184,${(0.28 * (1 - darkWrap * 0.35)).toFixed(3)})`);
    beamG.addColorStop(0.55, 'rgba(232,194,132,0.08)');
    beamG.addColorStop(1, 'rgba(10,8,6,0)');
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(beamX - 12, beamY);
    ctx.lineTo(beamX + 26, beamY);
    ctx.lineTo(targetX + w * spread, h);
    ctx.lineTo(targetX - w * spread * 0.75, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const s = Math.min(w, h) / 205;

    // Dramatic Caravaggio figure: bowed face in profile + outstretched calling hand piercing the spotlight
    // Back crimson cloak emerging dimly out of the pitch black
    const cloakG = ctx.createRadialGradient(targetX - 18 * s, targetY + 12 * s, 4 * s, targetX - 6 * s, targetY + 34 * s, 84 * s);
    cloakG.addColorStop(0, `rgba(174,42,32,${(0.92 - darkWrap * 0.15).toFixed(3)})`);
    cloakG.addColorStop(0.45, 'rgba(72,16,14,0.68)');
    cloakG.addColorStop(0.85, 'rgba(14,8,8,0.2)');
    cloakG.addColorStop(1, 'rgba(6,5,5,0)');
    ctx.fillStyle = cloakG;
    ctx.beginPath();
    ctx.ellipse(targetX - 24 * s, targetY + 42 * s, 68 * s, 54 * s, -0.25, 0, TAU);
    ctx.fill();

    // Sculpted face catching razor-sharp top-left raking spotlight; back half plunged into pure black
    const fx = targetX - 22 * s;
    const fy = targetY - 18 * s;
    const faceG = ctx.createRadialGradient(fx - 12 * s, fy - 12 * s, 2 * s, fx + 4 * s, fy + 4 * s, 34 * s);
    faceG.addColorStop(0, '#fff2d2');
    faceG.addColorStop(0.32, '#dfa972');
    faceG.addColorStop(0.62, '#6c3e24');
    faceG.addColorStop(0.86, '#140c09');
    faceG.addColorStop(1, '#060505');
    ctx.fillStyle = faceG;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 24 * s, 30 * s, 0.12, 0, TAU);
    ctx.fill();

    // Razor-bright brow ridge, nose bridge & cheekbone highlight
    ctx.fillStyle = 'rgba(255,244,218,0.88)';
    ctx.beginPath();
    ctx.ellipse(fx - 8 * s, fy - 10 * s, 9 * s, 3.2 * s, -0.18, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(fx - 10 * s, fy + 1 * s, 4.5 * s, 9 * s, 0.2, 0, TAU);
    ctx.fill();

    // Outstretched Baroque hand (卡拉瓦乔式指向手势) thrust straight into the brightest cone
    const hx = targetX + 34 * s;
    const hy = targetY + 8 * s + Math.sin(t * 1.4) * 3;
    const armG = ctx.createLinearGradient(targetX - 12 * s, targetY + 26 * s, hx + 18 * s, hy - 8 * s);
    armG.addColorStop(0, '#120a08');
    armG.addColorStop(0.45, '#7a4526');
    armG.addColorStop(0.8, '#e8b984');
    armG.addColorStop(1, '#fff3d6');
    ctx.strokeStyle = armG;
    ctx.lineCap = 'round';
    ctx.lineWidth = 11 * s;
    ctx.beginPath();
    ctx.moveTo(targetX - 10 * s, targetY + 24 * s);
    ctx.quadraticCurveTo(targetX + 12 * s, targetY + 18 * s, hx, hy);
    ctx.stroke();

    // Pointing index finger + curled fingers lit sharply on upper rim
    ctx.lineWidth = 4.2 * s;
    ctx.strokeStyle = '#ffefd0';
    ctx.beginPath();
    ctx.moveTo(hx - 2 * s, hy - 1 * s);
    ctx.lineTo(hx + 22 * s, hy - 5 * s);
    ctx.stroke();
    ctx.lineWidth = 3.4 * s;
    ctx.strokeStyle = '#d49a62';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 3 * s);
    ctx.lineTo(hx + 13 * s, hy + 2 * s);
    ctx.moveTo(hx - 1 * s, hy + 6 * s);
    ctx.lineTo(hx + 9 * s, hy + 7 * s);
    ctx.stroke();

    // Dramatic pitch-black enclosure mask tightening around the lit focus
    const holeR = Math.min(w, h) * lerp(0.68, 0.34, darkWrap);
    const encG = ctx.createRadialGradient(targetX + 4 * s, targetY - 2 * s, holeR * 0.28, targetX, targetY, holeR);
    encG.addColorStop(0, 'rgba(6,5,5,0)');
    encG.addColorStop(0.62, `rgba(6,5,5,${(darkWrap * 0.58).toFixed(3)})`);
    encG.addColorStop(1, `rgba(5,4,4,${clamp(0.62 + darkWrap * 0.38, 0, 0.98).toFixed(3)})`);
    ctx.fillStyle = encG;
    ctx.fillRect(0, 0, w, h);

    drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.12, seed: 2121 });

    hudSlider(ctx, state, 12, 22, Math.min(126, w * 0.38), darkWrap, `黑暗包围度 ${Math.round(darkWrap * 100)}%`, '#f0c678', true);
    badge(ctx, state, `暗色调主义 Tenebrism · 剧场黑底占比 ${Math.round(52 + darkWrap * 38)}%`, w, h, true);
  },

  // 22. 点彩派光学并置混色 — 数千枚纯红/纯蓝/纯黄独立细点闪烁铺排，拖动视距滑杆退远时自动光学融合
  'pointillism-optical-mix': (ctx, w, h, t, state) => {
    // Viewing distance: 0 = close-up (distinct pure RGB/RYB dots), 1 = stepped back (optical fusion into luminous lake)
    const dist = ctrlX(state, t, 5.4, 0.12);

    // Warm cream canvas priming shining between dots
    ctx.fillStyle = '#f2ecdc';
    ctx.fillRect(0, 0, w, h);

    // Precompute deterministic Seurat lakeside landscape point cloud (sunlit sky, glowing water, violet shadow, sunlit grass)
    const dots = memo('pointillism_dots', () => {
      const rng = mulberry32(2222);
      const pts = [];
      const cols = 58;
      const rows = 38;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nx = (c + 0.15 + rng() * 0.7) / cols;
          const ny = (r + 0.15 + rng() * 0.7) / rows;
          let pal;
          const sunD = Math.hypot((nx - 0.68) * 1.4, ny - 0.24);
          if (sunD < 0.16) {
            // Radiant sun disc: pure cadmium yellow + vermilion + white
            pal = [[252, 214, 34], [244, 118, 42], [255, 246, 206]];
          } else if (ny < 0.42) {
            // Luminous sky: cobalt blue + rose + lemon yellow
            pal = [[44, 116, 214], [248, 210, 82], [234, 134, 162], [116, 184, 238]];
          } else if (ny < 0.74) {
            // Shimmering lake reflecting sun: pure cyan-blue + golden-orange + violet dots
            const shimmer = Math.abs(nx - 0.68) < 0.18;
            pal = shimmer
              ? [[252, 198, 40], [234, 96, 46], [34, 108, 198], [255, 242, 196]]
              : [[24, 88, 186], [56, 154, 198], [134, 72, 168], [238, 188, 66]];
          } else {
            // Sunlit Grande-Jatte meadow bank: pure yellow + cobalt blue + emerald + orange dots (optical green!)
            const inShadow = nx < 0.34;
            pal = inShadow
              ? [[42, 66, 158], [122, 48, 138], [32, 128, 86], [198, 72, 64]]
              : [[248, 206, 36], [32, 116, 192], [68, 168, 74], [240, 124, 48]];
          }
          const col = pal[Math.floor(rng() * pal.length)];
          // Optical average colour of the zone (for stepped-back retina fusion)
          const avg = [0, 0, 0];
          for (const p of pal) { avg[0] += p[0]; avg[1] += p[1]; avg[2] += p[2]; }
          avg[0] /= pal.length; avg[1] /= pal.length; avg[2] /= pal.length;
          pts.push({ nx, ny, col, avg, ph: rng() * TAU, rad: 0.75 + rng() * 0.5 });
        }
      }
      return pts;
    });

    // As viewing distance increases (dist -> 1), soft optically-fused under-luminance emerges AND dots tighten & blend
    if (dist > 0.15) {
      const fuseA = smoothstep(0.15, 0.92, dist);
      // Optically fused luminous lakeside bands
      const skyF = ctx.createLinearGradient(0, 0, 0, h * 0.42);
      skyF.addColorStop(0, `rgba(148,176,204,${(fuseA * 0.85).toFixed(3)})`);
      skyF.addColorStop(1, `rgba(222,196,162,${(fuseA * 0.85).toFixed(3)})`);
      ctx.fillStyle = skyF;
      ctx.fillRect(0, 0, w, h * 0.42);

      const lakeF = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.74);
      lakeF.addColorStop(0, `rgba(92,134,174,${(fuseA * 0.88).toFixed(3)})`);
      lakeF.addColorStop(1, `rgba(74,112,162,${(fuseA * 0.88).toFixed(3)})`);
      ctx.fillStyle = lakeF;
      ctx.fillRect(0, h * 0.42, w, h * 0.32);

      const bankF = ctx.createLinearGradient(0, h * 0.74, w, h);
      bankF.addColorStop(0, `rgba(82,82,126,${(fuseA * 0.88).toFixed(3)})`);
      bankF.addColorStop(0.45, `rgba(142,158,84,${(fuseA * 0.88).toFixed(3)})`);
      bankF.addColorStop(1, `rgba(164,168,82,${(fuseA * 0.88).toFixed(3)})`);
      ctx.fillStyle = bankF;
      ctx.fillRect(0, h * 0.74, w, h * 0.26);

      // Sun optical reflection column
      const refG = ctx.createRadialGradient(w * 0.68, h * 0.56, 4, w * 0.68, h * 0.56, w * 0.24);
      refG.addColorStop(0, `rgba(255,212,118,${(fuseA * 0.68).toFixed(3)})`);
      refG.addColorStop(1, 'rgba(255,212,118,0)');
      ctx.fillStyle = refG;
      ctx.fillRect(w * 0.4, h * 0.38, w * 0.55, h * 0.4);
    }

    // Individual vibrating pure-pigment dots (bigger & separated up close; finer & shimmering at distance)
    const baseR = lerp(Math.min(w, h) * 0.0175, Math.min(w, h) * 0.0105, dist);
    const dotAlpha = lerp(0.95, 0.56, dist);
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const shimmer = 0.88 + 0.16 * Math.sin(t * 3.4 + d.ph);
      const col = mix(d.col, d.avg, dist * 0.55);
      const px = d.nx * w;
      const py = d.ny * h + (d.ny > 0.42 && d.ny < 0.74 ? Math.sin(t * 2.2 + d.ph) * 0.9 : 0);
      ctx.fillStyle = rgb(col, dotAlpha);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.1, baseR * d.rad * shimmer), 0, TAU);
      ctx.fill();
    }

    // Loupe preview ring showing pure unmixed primaries when stepped back
    if (!state.isCard && dist > 0.45) {
      const lx = w * 0.22;
      const ly = h * 0.34;
      const lr = Math.min(w, h) * 0.15;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, TAU);
      ctx.fillStyle = '#f2ecdc';
      ctx.fill();
      ctx.clip();
      const prims = [[248, 206, 36], [34, 112, 198], [236, 78, 56]];
      for (let gx = -3; gx <= 3; gx++) {
        for (let gy = -3; gy <= 3; gy++) {
          ctx.fillStyle = rgb(prims[Math.abs(gx * 3 + gy * 5) % 3]);
          ctx.beginPath();
          ctx.arc(lx + gx * 7, ly + gy * 7, 2.7, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(24,22,20,0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, TAU);
      ctx.stroke();
    }

    const meters = lerp(0.3, 4.5, dist).toFixed(1);
    hudSlider(ctx, state, 12, 22, Math.min(126, w * 0.38), dist, `观画视距 ${meters}m · ${dist > 0.55 ? '视网膜光学融合' : '近观纯色点阵'}`, '#2a72c8', false);
    badge(ctx, state, `点彩派 Pointillism · 视距 ${meters}m`, w, h, true);
  },

  // 23. 虚实藏露边缘控制 — 受光亮面边缘锋利如刀，暗部轮廓悄然融进背景阴影，点击高光显示全轮廓对比
  'lost-and-found-edges': (ctx, w, h, t, state) => {
    const { mode, phase } = clickMode(state, t, 2, 3.2, 'lostfound');
    const showAllOutline = mode === 1;
    const outlineA = showAllOutline ? smoothstep(0, 0.45, phase) : 1 - smoothstep(0, 0.45, phase);

    // Rich Rembrandt dark umber-charcoal studio backdrop
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#2a241e');
    bg.addColorStop(0.5, '#191613');
    bg.addColorStop(1, '#100e0c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle key light angle breathing left-to-right slightly
    const lightShift = state.pointer.inside ? (state.pointer.x - 0.5) * 16 : Math.sin(t * 1.15) * 9;
    const cx = w * 0.50;
    const cy = h * 0.50;
    const s = Math.min(w, h) / 205;

    // Subtle warm studio key-light falloff on background behind the lit side (enhances sharp FOUND edge)
    const bgGlow = ctx.createRadialGradient(cx - 56 * s + lightShift, cy - 26 * s, 4, cx - 32 * s, cy - 10 * s, 96 * s);
    bgGlow.addColorStop(0, 'rgba(62,50,38,0.55)');
    bgGlow.addColorStop(1, 'rgba(16,14,12,0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, w, h);

    // Classical sculpted bust / portrait head & shoulder
    // Left side (lit cheek, brow, nose ridge, collar) has razor-sharp FOUND edge;
    // Right side (shadow cheek, jaw, back of skull, dark shoulder) melts seamlessly into #141210 (LOST edge)
    ctx.save();

    // Shoulder / collar mass — right side dissolves seamlessly into backdrop
    const shG = ctx.createLinearGradient(cx - 58 * s, cy + 54 * s, cx + 44 * s, cy + 72 * s);
    shG.addColorStop(0, '#c89b6c');
    shG.addColorStop(0.32, '#5c412c');
    shG.addColorStop(0.65, '#1b1714');
    shG.addColorStop(1, 'rgba(18,16,14,0)');
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.moveTo(cx - 64 * s, h + 4);
    ctx.quadraticCurveTo(cx - 54 * s, cy + 44 * s, cx - 16 * s, cy + 38 * s);
    ctx.lineTo(cx + 22 * s, cy + 40 * s);
    ctx.quadraticCurveTo(cx + 64 * s, cy + 48 * s, cx + 68 * s, h + 4);
    ctx.closePath();
    ctx.fill();

    // Head silhouette path
    function traceHead() {
      ctx.beginPath();
      ctx.moveTo(cx - 2 * s, cy - 52 * s);
      // Lit left profile (sharp forehead, brow, nose, lips, chin)
      ctx.bezierCurveTo(cx - 34 * s, cy - 50 * s, cx - 42 * s, cy - 22 * s, cx - 38 * s, cy - 2 * s);
      ctx.lineTo(cx - 44 * s, cy + 8 * s); // crisp nose tip
      ctx.lineTo(cx - 37 * s, cy + 12 * s);
      ctx.quadraticCurveTo(cx - 39 * s, cy + 24 * s, cx - 32 * s, cy + 32 * s); // lips & chin
      ctx.quadraticCurveTo(cx - 18 * s, cy + 44 * s, cx + 2 * s, cy + 42 * s);
      // Shadow right side (merges into dark void)
      ctx.bezierCurveTo(cx + 34 * s, cy + 38 * s, cx + 44 * s, cy + 4 * s, cx + 38 * s, cy - 22 * s);
      ctx.bezierCurveTo(cx + 34 * s, cy - 46 * s, cx + 18 * s, cy - 54 * s, cx - 2 * s, cy - 52 * s);
      ctx.closePath();
    }

    // Fill head with strong directional light matching background darkness on shadow side
    traceHead();
    const headG = ctx.createLinearGradient(cx - 46 * s + lightShift * 0.4, cy - 18 * s, cx + 32 * s, cy + 10 * s);
    headG.addColorStop(0, '#fae2ba');
    headG.addColorStop(0.26, '#dfa974');
    headG.addColorStop(0.52, '#7b4f32');
    headG.addColorStop(0.76, '#231b16');
    headG.addColorStop(1, '#151210'); // Matches backdrop value -> LOST EDGE!
    ctx.fillStyle = headG;
    ctx.fill();

    // Knife-sharp FOUND edge highlight tracing only the sunlit left profile
    ctx.strokeStyle = 'rgba(255,244,218,0.88)';
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(cx - 14 * s, cy - 49 * s);
    ctx.bezierCurveTo(cx - 35 * s, cy - 44 * s, cx - 42 * s, cy - 20 * s, cx - 38 * s, cy - 2 * s);
    ctx.lineTo(cx - 44 * s, cy + 8 * s);
    ctx.lineTo(cx - 37 * s, cy + 12 * s);
    ctx.quadraticCurveTo(cx - 39 * s, cy + 24 * s, cx - 32 * s, cy + 32 * s);
    ctx.stroke();

    // Subtle Rembrandt eye & cheekbone plane
    ctx.fillStyle = 'rgba(42,26,18,0.68)';
    ctx.beginPath();
    ctx.ellipse(cx - 26 * s, cy - 6 * s, 7 * s, 3.2 * s, 0.08, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,246,226,0.85)';
    ctx.beginPath();
    ctx.arc(cx - 28 * s, cy - 6.5 * s, 1.3 * s, 0, TAU);
    ctx.fill();

    // Toggleable rigid full-contour comparison (shows why outlining every edge looks flat & stiff!)
    if (outlineA > 0.02) {
      traceHead();
      ctx.strokeStyle = `rgba(244,108,82,${(outlineA * 0.92).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Crisp visual pointers to FOUND vs LOST edge
    if (!state.isCard) {
      drawEditorialLabel(ctx, '实边 FOUND · 锐如刀切', Math.max(12, cx - 50 * s), cy - 26 * s, {
        align: 'right',
        pill: true,
        fontSize: 8,
        accent: '#f6d28a',
      });
      drawEditorialLabel(ctx, showAllOutline ? '全实线 · 僵硬贴纸感' : '虚边 LOST · 融入暗背景', Math.min(w - 12, cx + 44 * s), cy + 6 * s, {
        align: 'left',
        pill: true,
        fontSize: 8,
        accent: showAllOutline ? '#f46c52' : '#7b8088',
      });
    }

    drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.13, seed: 2323 });
    badge(ctx, state, showAllOutline ? '对比：全轮廓实线（僵硬）· 点击还原藏露' : '虚实藏露 · 亮部实边 / 暗部融底（点击对比）', w, h, true);
  },

  // 24. 油画刮刀块面切光 — 宽阔刚劲扁平刮刀一抹切出几何感海浪与建筑立面，刀口收尾堆起亮边
  'palette-knife-edge': (ctx, w, h, t, state) => {
    // Bold Nicolas de Staël / Leonid Afremov palette-knife harbour architecture & sea planes
    ctx.fillStyle = '#1b2638';
    ctx.fillRect(0, 0, w, h);

    // Knife tilt angle & progress driven by pointer or rhythmic chopping cadence
    const knifeAng = state.pointer.inside
      ? (state.pointer.x - 0.5) * 0.45
      : Math.sin(t * 1.1) * 0.16;
    const cycle = (t % 5.4) / 5.4;
    const reveal = easeOutCubic(clamp(cycle * 1.25 + 0.18, 0.25, 1));

    // Helper: crisp rectangular palette-knife smear with raised bright pigment ridge at trailing edge
    function knifeSlab(x, y, rw, rh, ang, col, ridgeCol, prog = 1) {
      if (prog <= 0.02) return;
      const curW = rw * prog;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      // Subtle cast shadow underneath thick slab
      ctx.fillStyle = 'rgba(8,12,20,0.34)';
      ctx.fillRect(-rw * 0.5 + 2, -rh * 0.5 + 2, curW, rh);

      // Flat sheared oil plane (crisp geometric edge)
      const g = ctx.createLinearGradient(-rw * 0.5, 0, -rw * 0.5 + curW, 0);
      g.addColorStop(0, rgb(mix(col, [18, 22, 32], 0.18)));
      g.addColorStop(0.84, rgb(col));
      g.addColorStop(1, rgb(ridgeCol));
      ctx.fillStyle = g;
      ctx.fillRect(-rw * 0.5, -rh * 0.5, curW, rh);

      // Knife-blade scrape striations across the slab
      ctx.strokeStyle = 'rgba(255,250,240,0.16)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-rw * 0.5, -rh * 0.22);
      ctx.lineTo(-rw * 0.5 + curW, -rh * 0.22);
      ctx.moveTo(-rw * 0.5, rh * 0.18);
      ctx.lineTo(-rw * 0.5 + curW, rh * 0.18);
      ctx.stroke();

      // Thick bright piled-up ridge of paint at the knife lift-off edge (刀口收尾亮边)
      ctx.fillStyle = rgb(ridgeCol, 0.96);
      ctx.fillRect(-rw * 0.5 + curW - 2.6, -rh * 0.5 - 0.4, 2.8, rh + 0.8);
      ctx.fillStyle = 'rgba(255,252,240,0.75)';
      ctx.fillRect(-rw * 0.5 + curW - 1.2, -rh * 0.5, 1.1, rh);
      ctx.restore();
    }

    // Horizon & faceted Mediterranean harbour facade + geometric choppy sea waves
    const slabs = [
      // Sky planes (warm cadmium apricot & cerulean blocks)
      { x: 0.24, y: 0.14, rw: 0.56, rh: 0.22, a: -0.04, c: [64, 118, 174], r: [152, 200, 232] },
      { x: 0.72, y: 0.16, rw: 0.58, rh: 0.24, a: 0.03,  c: [232, 168, 92], r: [255, 228, 166] },
      { x: 0.46, y: 0.28, rw: 0.52, rh: 0.16, a: -0.02, c: [242, 198, 128], r: [255, 242, 204] },
      // Architectural sunlit facades (crisp vertical knife blocks)
      { x: 0.22, y: 0.46, rw: 0.16, rh: 0.34, a: 0.0,   c: [236, 222, 194], r: [255, 250, 236] },
      { x: 0.33, y: 0.48, rw: 0.10, rh: 0.32, a: 0.0,   c: [48, 66, 98],   r: [96, 124, 162] },
      { x: 0.50, y: 0.42, rw: 0.18, rh: 0.40, a: 0.0,   c: [212, 82, 54],  r: [248, 152, 112] },
      { x: 0.62, y: 0.46, rw: 0.11, rh: 0.34, a: 0.0,   c: [68, 42, 52],   r: [128, 76, 84] },
      { x: 0.78, y: 0.47, rw: 0.18, rh: 0.32, a: 0.0,   c: [242, 196, 86], r: [255, 242, 174] },
      // Sea faceted wave planes (horizontal & diagonal knife slashes)
      { x: 0.25, y: 0.70, rw: 0.46, rh: 0.14, a: -0.05, c: [24, 72, 128],  r: [96, 168, 218] },
      { x: 0.74, y: 0.72, rw: 0.48, rh: 0.15, a: 0.06,  c: [32, 98, 148],  r: [148, 214, 236] },
      { x: 0.48, y: 0.80, rw: 0.42, rh: 0.13, a: -0.04, c: [218, 134, 58], r: [255, 214, 124] },
      { x: 0.20, y: 0.86, rw: 0.38, rh: 0.14, a: 0.05,  c: [20, 56, 108],  r: [112, 182, 224] },
      { x: 0.76, y: 0.88, rw: 0.44, rh: 0.14, a: -0.05, c: [38, 116, 142], r: [244, 240, 226] },
      // Razor-bright crest highlight slashes
      { x: 0.52, y: 0.74, rw: 0.24, rh: 0.045, a: 0.02, c: [252, 244, 218], r: [255, 255, 248] },
      { x: 0.36, y: 0.90, rw: 0.22, rh: 0.045, a: -0.03,c: [252, 234, 178], r: [255, 252, 238] },
    ];

    for (let i = 0; i < slabs.length; i++) {
      const sb = slabs[i];
      const lp = clamp(reveal * slabs.length - i * 0.78, 0, 1);
      const ang = sb.a + (i >= 8 ? knifeAng : knifeAng * 0.22);
      knifeSlab(sb.x * w, sb.y * h, sb.rw * w, sb.rh * h, ang, sb.c, sb.r, lp);
    }

    // Live interactive steel palette knife blade silhouette sweeping across canvas
    const kx = state.pointer.inside ? state.pointer.x * w : lerp(w * 0.2, w * 0.82, osc(t, 4.2));
    const ky = state.pointer.inside ? state.pointer.y * h : h * 0.76 + Math.sin(t * 2.1) * 14;
    if (state.pointer.inside) {
      knifeSlab(kx - 14, ky, 46, 14, knifeAng, [246, 206, 98], [255, 250, 226], 1);
    }
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(knifeAng - 0.38);
    // Steel diamond blade
    const bladeG = ctx.createLinearGradient(0, -6, 28, 6);
    bladeG.addColorStop(0, '#eef2f6');
    bladeG.addColorStop(0.5, '#9ea8b4');
    bladeG.addColorStop(1, '#dce4ec');
    ctx.fillStyle = bladeG;
    ctx.strokeStyle = 'rgba(20,24,30,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(14, -5.5);
    ctx.lineTo(30, -1.5);
    ctx.lineTo(30, 1.5);
    ctx.lineTo(14, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wooden handle
    ctx.fillStyle = '#5e321e';
    roundRect(ctx, 30, -2.5, 20, 5, 2);
    ctx.fill();
    ctx.restore();

    badge(ctx, state, `油画刮刀 · 几何块面切光 · 倾角 ${Math.round((knifeAng * 180) / Math.PI)}°`, w, h, true);
  },

  // 25. 蛋彩画细密排线 — 快干蛋彩千百条发丝般交叉排线交织瓷釉哑光温润质感，悬停放大镜显露编织结构
  'egg-tempera-hatching': (ctx, w, h, t, state) => {
    // Classic Renaissance gessoed wood panel with luminous ultramarine & gilded ochre ground
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a415d');
    bg.addColorStop(0.55, '#3b4e64');
    bg.addColorStop(1, '#2a2824');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle matte chalk-gesso sheen
    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'dark', alpha: 0.14, seed: 2525 });

    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.35;

    // Classical gilded tempera halo behind sculpted form (Botticelli / Wyeth satin tempera luminosity)
    const haloG = ctx.createRadialGradient(cx, cy, r * 0.78, cx, cy, r * 1.38);
    haloG.addColorStop(0, 'rgba(232,196,112,0.52)');
    haloG.addColorStop(0.65, 'rgba(196,154,74,0.22)');
    haloG.addColorStop(1, 'rgba(196,154,74,0)');
    ctx.fillStyle = haloG;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.38, 0, TAU);
    ctx.fill();

    // Sculpted ceramic/egg-tempera porcelain apple/orb built from fine hair-thin directional hatching
    // Base terre-verte (绿土底) + warm luminous flesh/vermilion tempera layers
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();

    const baseG = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.08, cx, cy, r * 1.05);
    baseG.addColorStop(0, '#f8e6cb');
    baseG.addColorStop(0.38, '#dfa47a');
    baseG.addColorStop(0.72, '#8b5a46');
    baseG.addColorStop(1, '#363b38'); // classical terre-verte cool shadow undertone
    ctx.fillStyle = baseG;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Hundreds of hair-thin curved egg-tempera hatch lines weaving across the sphere
    const drawWeave = (targetCtx, ox, oy, rad, scaleFactor, phaseOff) => {
      const passes = [
        { ang: -0.42, col: [255, 244, 224], a: 0.42, lightBias: 1 },
        { ang: 0.46,  col: [204, 118, 86],  a: 0.34, lightBias: 0 },
        { ang: -1.12, col: [58, 72, 66],    a: 0.38, lightBias: -1 },
      ];
      targetCtx.lineCap = 'round';
      for (let p = 0; p < passes.length; p++) {
        const ps = passes[p];
        const step = Math.max(2.1, 3.2 / scaleFactor);
        targetCtx.strokeStyle = rgb(ps.col, ps.a);
        targetCtx.lineWidth = Math.max(0.55, 0.72 * scaleFactor);
        targetCtx.save();
        targetCtx.translate(ox, oy);
        targetCtx.rotate(ps.ang);
        for (let y = -rad; y <= rad; y += step) {
          const span = Math.sqrt(Math.max(0, rad * rad - y * y));
          // Shadow/light weighting per hatch pass
          const sideNorm = y / rad;
          if (ps.lightBias === 1 && sideNorm > 0.35) continue;
          if (ps.lightBias === -1 && sideNorm < -0.25) continue;
          targetCtx.beginPath();
          const curve = Math.sin(y * 0.07 + phaseOff + p) * 2.5 * scaleFactor;
          targetCtx.moveTo(-span, y);
          targetCtx.quadraticCurveTo(0, y + curve, span, y);
          targetCtx.stroke();
        }
        targetCtx.restore();
      }
    };
    drawWeave(ctx, cx, cy, r, 1, t * 0.3);
    ctx.restore();

    // Subtle porcelain rim
    ctx.strokeStyle = 'rgba(246,226,184,0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();

    // Magnifying inspection loupe orbiting across the surface (or tracking pointer) revealing 2.8x woven egg-tempera strokes!
    const lx = state.pointer.inside ? state.pointer.x * w : cx + Math.cos(t * 0.9) * r * 0.62;
    const ly = state.pointer.inside ? state.pointer.y * h : cy + Math.sin(t * 0.9) * r * 0.48;
    const lr = Math.min(w, h) * (state.isCard ? 0.17 : 0.21);
    const zoom = 2.6;

    ctx.save();
    // Loupe drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(lx + 3, ly + 4, lr + 2, 0, TAU);
    ctx.fill();

    // Clip inside loupe and render zoomed hair-fine cross-hatching weave
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, TAU);
    ctx.clip();

    // Zoomed local base tone matching position relative to sphere
    const relX = (lx - cx) / r;
    const relY = (ly - cy) / r;
    const lightAmt = clamp(0.65 - (relX + relY) * 0.45, 0.1, 1);
    const localCol = mix([64, 72, 66], [244, 214, 178], lightAmt);
    ctx.fillStyle = rgb(localCol);
    ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);

    // Crisp magnified egg-tempera woven hatch strokes (visible individual hair-strokes!)
    const hatchLayers = [
      { ang: -0.42, col: [255, 246, 228], a: 0.78, sp: 4.6 },
      { ang: 0.46,  col: [198, 98, 72],   a: 0.62, sp: 5.2 },
      { ang: -1.12, col: [48, 66, 62],    a: 0.54, sp: 5.8 },
      { ang: 1.05,  col: [232, 184, 102], a: 0.48, sp: 6.4 },
    ];
    ctx.lineCap = 'round';
    for (let k = 0; k < hatchLayers.length; k++) {
      const hl = hatchLayers[k];
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(hl.ang);
      ctx.strokeStyle = rgb(hl.col, hl.a);
      ctx.lineWidth = 1.05;
      for (let gy = -lr - 8; gy <= lr + 8; gy += hl.sp) {
        ctx.beginPath();
        ctx.moveTo(-lr - 6, gy);
        ctx.quadraticCurveTo(0, gy + Math.sin(gy * 0.2 + k) * 2.2, lr + 6, gy);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Subtle glass specular arc on loupe
    const lg = ctx.createLinearGradient(lx - lr, ly - lr, lx + lr, ly + lr);
    lg.addColorStop(0, 'rgba(255,255,255,0.28)');
    lg.addColorStop(0.45, 'rgba(255,255,255,0)');
    lg.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    ctx.restore();

    // Brass magnifier bezel
    ctx.strokeStyle = '#d8b66c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, TAU);
    ctx.stroke();

    label(ctx, state, `${zoom.toFixed(1)}× 排线编织检视`, lx, Math.max(14, ly - lr - 8), { align: 'center' });
    badge(ctx, state, '蛋彩画 Egg Tempera · 细密排线编织', w, h, true);
  },

  // 26. 湿壁画石灰渗色 — 矿物颜料沁入未干湿灰泥并随干燥泛出粉白柔和包浆，局部岁月剥落裂痕
  'buon-fresco-plaster': (ctx, w, h, t, state) => {
    // Carbonation / drying progression (0 = fresh wet intonaco rich pigment, 1 = centuries-cured powdery lime patina)
    const dry = ctrlX(state, t, 5.8, 0.08);

    // Underlying rough terracotta/arriccio brick wall revealed only inside peeled fresco cracks
    ctx.fillStyle = '#9c785c';
    ctx.fillRect(0, 0, w, h);

    // Fresh lime intonaco plaster layer absorbing mineral fresco pigments (ultramarine, terracotta, yellow ochre, celadon)
    // As calcium hydroxide dries into calcium carbonate (CaCO3), pigments lighten & gain chalky velvet veil
    const chalk = lerp(0.08, 0.44, dry);
    const skyCol = mix([56, 98, 146], [234, 228, 214], chalk);
    const goldCol = mix([212, 152, 54], [238, 228, 206], chalk * 0.9);
    const terraCol = mix([176, 76, 56], [232, 220, 204], chalk * 0.95);
    const sageCol = mix([84, 126, 96], [228, 226, 212], chalk);
    const plasterCol = mix([218, 206, 184], [238, 232, 220], chalk * 0.7);

    // Renaissance chapel fresco arch composition
    ctx.fillStyle = rgb(plasterCol);
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const archR = Math.min(w * 0.42, h * 0.72);
    const archY = h * 0.58;

    // Fresco vaulted arch interior
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, archY, archR, Math.PI, 0);
    ctx.lineTo(cx + archR, h);
    ctx.lineTo(cx - archR, h);
    ctx.closePath();
    ctx.clip();

    // Fresco lapis-lazuli chapel sky
    const sg = ctx.createLinearGradient(0, archY - archR, 0, h);
    sg.addColorStop(0, rgb(skyCol));
    sg.addColorStop(0.65, rgb(mix(skyCol, plasterCol, 0.38)));
    sg.addColorStop(1, rgb(sageCol));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);

    // Golden sunburst halo & stylized Renaissance fresco winged arch/drapery figure
    const haloG = ctx.createRadialGradient(cx, h * 0.36, 4, cx, h * 0.36, archR * 0.54);
    haloG.addColorStop(0, rgb(goldCol, 0.95));
    haloG.addColorStop(0.55, rgb(goldCol, 0.32));
    haloG.addColorStop(1, rgb(goldCol, 0));
    ctx.fillStyle = haloG;
    ctx.beginPath();
    ctx.arc(cx, h * 0.36, archR * 0.54, 0, TAU);
    ctx.fill();

    // Terracotta fresco robe & serene silhouette
    ctx.fillStyle = rgb(terraCol);
    ctx.beginPath();
    ctx.moveTo(cx - archR * 0.44, h);
    ctx.quadraticCurveTo(cx - archR * 0.28, h * 0.44, cx, h * 0.42);
    ctx.quadraticCurveTo(cx + archR * 0.28, h * 0.44, cx + archR * 0.44, h);
    ctx.closePath();
    ctx.fill();

    // Classical fresco olive mantle fold
    ctx.fillStyle = rgb(sageCol);
    ctx.beginPath();
    ctx.moveTo(cx - archR * 0.14, h);
    ctx.quadraticCurveTo(cx + archR * 0.08, h * 0.58, cx + archR * 0.32, h * 0.62);
    ctx.lineTo(cx + archR * 0.44, h);
    ctx.closePath();
    ctx.fill();

    // Head & serene halo ring
    ctx.fillStyle = rgb(mix([224, 186, 152], [240, 232, 220], chalk * 0.8));
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.35, archR * 0.14, archR * 0.18, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgb(goldCol, 0.85);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, h * 0.34, archR * 0.24, 0, TAU);
    ctx.stroke();

    // Giotto-style chapel stars
    const rngStars = mulberry32(2626);
    ctx.fillStyle = rgb(goldCol, 0.72);
    for (let i = 0; i < 14; i++) {
      const sx = cx + (rngStars() - 0.5) * archR * 1.65;
      const sy = archY - archR + 14 + rngStars() * archR * 0.55;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Architectural arch border frame (fresco ochre border)
    ctx.strokeStyle = rgb(mix([146, 98, 58], [220, 212, 196], chalk * 0.7));
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, archY, archR, Math.PI, 0);
    ctx.stroke();

    // Soft calcium-carbonate lime bloom patina (干燥泛出的粉白石灰包浆)
    for (let i = 0; i < 5; i++) {
      const bx = w * (0.18 + i * 0.16) + Math.sin(t * 0.4 + i) * 5;
      const by = h * (0.28 + (i % 3) * 0.22);
      const br = Math.min(w, h) * (0.22 + dry * 0.18);
      const lg = ctx.createRadialGradient(bx, by, 2, bx, by, br);
      lg.addColorStop(0, `rgba(244,238,226,${(dry * 0.34).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(244,238,226,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);
    }

    // Aged plaster spalling patches & fine hairline giornata cracks (岁月剥落裂痕)
    const crackAlpha = smoothstep(0.18, 0.92, dry);
    if (crackAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = crackAlpha;
      // Two weathered peeled plaster islands exposing raw rough arriccio under-plaster
      const patches = [
        { x: w * 0.16, y: h * 0.72, r: Math.min(w, h) * 0.11, s: 261 },
        { x: w * 0.84, y: h * 0.26, r: Math.min(w, h) * 0.09, s: 269 },
      ];
      for (const pt of patches) {
        blobPath(ctx, pt.x, pt.y, pt.r, pt.s, 0.36, 36, 3.2, 0.85, 0.06);
        ctx.fillStyle = '#a2866c';
        ctx.fill();
        ctx.strokeStyle = 'rgba(66,50,38,0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      // Branching hairline fresco fissures
      const rngC = mulberry32(2627);
      ctx.strokeStyle = 'rgba(64,52,42,0.48)';
      ctx.lineWidth = 0.9;
      for (let c = 0; c < 6; c++) {
        let px = w * (0.1 + rngC() * 0.8);
        let py = h * (0.1 + rngC() * 0.7);
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let seg = 0; seg < 7; seg++) {
          px += (rngC() - 0.48) * 26;
          py += (rngC() - 0.35) * 22;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.26, seed: 2628 });

    hudSlider(ctx, state, 12, 22, Math.min(130, w * 0.40), dry, `石灰碳化干燥 ${Math.round(dry * 100)}% · 粉白包浆`, '#d8b472', false);
    badge(ctx, state, `湿壁画 Buon Fresco · ${dry > 0.55 ? '碳化粉白包浆 + 岁月裂痕' : '湿灰泥沁色中'}`, w, h, false);
  },

  // 27. 刮画法刮露底色 — 黑色覆盖层下暗藏绚丽金红底漆，鼠标化作刻针直接在画布刮擦星纹轨迹
  'sgraffito-scratch-layer': (ctx, w, h, t, state) => {
    // 1. Vibrant metallic gold-crimson-turquoise oil pastel/lacquer underlayer (绚丽金红底漆)
    const under = ctx.createLinearGradient(0, 0, w, h);
    under.addColorStop(0, '#ff4838');
    under.addColorStop(0.28, '#ff9f24');
    under.addColorStop(0.55, '#ffe052');
    under.addColorStop(0.78, '#e83d58');
    under.addColorStop(1, '#36c2b4');
    ctx.fillStyle = under;
    ctx.fillRect(0, 0, w, h);

    // Luminous nebula flares inside underlayer so scratched lines gleam with rich tonal shifts
    const fl = ctx.createRadialGradient(w * 0.35, h * 0.35, 6, w * 0.35, h * 0.35, w * 0.5);
    fl.addColorStop(0, 'rgba(255,248,176,0.75)');
    fl.addColorStop(0.5, 'rgba(255,86,58,0.35)');
    fl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fl;
    ctx.fillRect(0, 0, w, h);

    // 2. Matte India-ink / black oil-overcoat mask scratched via destination-out on offscreen layer
    const mask = makeCanvas(w, h);
    if (mask) {
      const mctx = mask.getContext('2d');
      mctx.fillStyle = '#131214';
      mctx.fillRect(0, 0, w, h);

      // Subtle waxy sheen on black topcoat
      const sheen = mctx.createLinearGradient(0, 0, w, h);
      sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
      sheen.addColorStop(0.5, 'rgba(0,0,0,0)');
      sheen.addColorStop(1, 'rgba(255,255,255,0.04)');
      mctx.fillStyle = sheen;
      mctx.fillRect(0, 0, w, h);

      // Scratch through black overcoat using destination-out
      mctx.globalCompositeOperation = 'destination-out';
      mctx.lineCap = 'round';
      mctx.lineJoin = 'round';

      // Automated Klimt/celestial stylus engraving choreography (continuous swirling hair & star filigree)
      const cycle = (t % 5.4) / 5.4;
      const prog = easeOutCubic(clamp(cycle * 1.25 + 0.16, 0.22, 1));
      const cx = w * 0.5;
      const cy = h * 0.5;
      const minD = Math.min(w, h);

      // Flowing engraved golden locks / cosmic wave ribbons (发丝轨迹)
      let tipX = cx;
      let tipY = cy;
      for (let strand = 0; strand < 11; strand++) {
        const sp = clamp(prog * 1.4 - strand * 0.045, 0, 1);
        if (sp <= 0.01) continue;
        const yOff = (strand - 5) * (minD * 0.052);
        const steps = Math.max(4, Math.floor(44 * sp));
        mctx.lineWidth = strand % 3 === 0 ? 2.4 : 1.35;
        mctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / 44;
          const x = lerp(w * 0.08, w * 0.92, u);
          const y = cy + yOff + Math.sin(u * Math.PI * 2.4 + strand * 0.42) * minD * 0.16;
          if (i === 0) mctx.moveTo(x, y);
          else mctx.lineTo(x, y);
          if (strand === 5 && i === steps) { tipX = x; tipY = y; }
        }
        mctx.stroke();
      }

      // Radiant scratched sunburst stars (星纹轨迹)
      const stars = [
        { x: w * 0.26, y: h * 0.30, r: minD * 0.13, rays: 12, t0: 0.2 },
        { x: w * 0.74, y: h * 0.32, r: minD * 0.15, rays: 16, t0: 0.35 },
        { x: w * 0.50, y: h * 0.66, r: minD * 0.11, rays: 10, t0: 0.48 },
      ];
      for (const st of stars) {
        const sp = clamp((prog - st.t0) / 0.35, 0, 1);
        if (sp <= 0.01) continue;
        mctx.lineWidth = 1.6;
        for (let k = 0; k < st.rays; k++) {
          const a = (k / st.rays) * TAU + t * 0.08;
          const rr = st.r * (k % 2 === 0 ? 1 : 0.58) * sp;
          mctx.beginPath();
          mctx.moveTo(st.x + Math.cos(a) * 3, st.y + Math.sin(a) * 3);
          mctx.lineTo(st.x + Math.cos(a) * rr, st.y + Math.sin(a) * rr);
          mctx.stroke();
        }
        // Concentric scratch ring
        mctx.lineWidth = 1.1;
        mctx.beginPath();
        mctx.arc(st.x, st.y, st.r * 0.42 * sp, 0, TAU * sp);
        mctx.stroke();
      }

      // Live user interactive engraving stylus scratches stored in state.custom
      const scratches = state.custom.scratches || (state.custom.scratches = []);
      if (state.pointer.inside) {
        const px = state.pointer.x * w;
        const py = state.pointer.y * h;
        const last = scratches[scratches.length - 1];
        if (!last || Math.hypot(px - last.x, py - last.y) > 2.5) {
          scratches.push({ x: px, y: py, break: !last || Math.hypot(px - last.x, py - last.y) > 45 });
          if (scratches.length > 140) scratches.shift();
        }
        tipX = px;
        tipY = py;
      }
      if (scratches.length > 1) {
        mctx.lineWidth = 2.6;
        mctx.beginPath();
        for (let i = 0; i < scratches.length; i++) {
          const pt = scratches[i];
          if (i === 0 || pt.break) mctx.moveTo(pt.x, pt.y);
          else mctx.lineTo(pt.x, pt.y);
        }
        mctx.stroke();
      }

      ctx.drawImage(mask, 0, 0);

      // Sleek silver engraving stylus needle at active scratch head
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(-0.65);
      ctx.strokeStyle = '#e8edf2';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.fillStyle = '#c89b52';
      roundRect(ctx, 13, -2.5, 20, 5, 2);
      ctx.fill();
      // Tiny spark right at stylus tip
      ctx.fillStyle = '#fff5b8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    badge(ctx, state, '刮画法 Sgraffito · 移动刻针刮露金红底漆', w, h, true);
  },

  // 28. 金箔贴饰平面华彩 — 写实柔润面容被克里姆特式扁平几何金箔锦缎包围，移动光源折射流金
  'gold-leaf-gilding': (ctx, w, h, t, state) => {
    // Moving studio light vector making individual gold-leaf squares glint at distinct facets
    const lx = ctrlX(state, t, 4.6, 0.05) * w;
    const ly = lerp(h * 0.18, h * 0.72, ctrlY(state, t, 5.8, 0.25));

    // 1. Flat Klimt-style gilded gold-leaf mosaic background (方格贴金接缝 + 高低错落流金反光)
    const tile = Math.max(22, Math.round(Math.min(w, h) * 0.14));
    const cols = Math.ceil(w / tile);
    const rows = Math.ceil(h / tile);
    const rng = mulberry32(2828);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tx = c * tile;
        const ty = r * tile;
        const cx = tx + tile * 0.5;
        const cy = ty + tile * 0.5;
        // Each square gold leaf has a micro surface tilt so they flash independently!
        const tiltX = (rng() - 0.5) * 0.8;
        const tiltY = (rng() - 0.5) * 0.8;
        const dx = (lx - cx) / w;
        const dy = (ly - cy) / h;
        const align = clamp(1 - Math.hypot(dx - tiltX * 0.35, dy - tiltY * 0.35) * 1.45, 0, 1);
        const spec = Math.pow(align, 2.0);

        const baseGold = mix([168, 122, 36], [238, 198, 86], 0.35 + rng() * 0.4);
        const litGold = mix(baseGold, [255, 248, 198], spec * 0.85);

        const g = ctx.createLinearGradient(tx, ty, tx + tile, ty + tile);
        g.addColorStop(0, rgb(mix(litGold, [255, 244, 190], 0.22)));
        g.addColorStop(1, rgb(mix(litGold, [132, 88, 22], 0.25)));
        ctx.fillStyle = g;
        ctx.fillRect(tx, ty, tile + 0.5, tile + 0.5);

        // Visible hand-laid gold-leaf square overlap seam (方格贴金接缝)
        ctx.strokeStyle = `rgba(110,72,16,${(0.34 - spec * 0.16).toFixed(3)})`;
        ctx.lineWidth = 0.8;
        ctx.strokeRect(tx + 0.5, ty + 0.5, tile - 1, tile - 1);
      }
    }

    // 2. Klimt-style flat decorative ornamental brocade cloak (concentric spirals, golden rectangles, Byzantine eye tiles)
    const fx = w * 0.50;
    const fy = h * 0.44;
    const s = Math.min(w, h) / 205;

    // Cloak silhouette filling lower & flanking canvas in flat ornamental geometry
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h);
    ctx.quadraticCurveTo(w * 0.18, h * 0.42, fx, h * 0.48);
    ctx.quadraticCurveTo(w * 0.82, h * 0.42, w * 0.86, h);
    ctx.closePath();
    const cloakG = ctx.createLinearGradient(0, h * 0.45, w, h);
    cloakG.addColorStop(0, '#c89226');
    cloakG.addColorStop(0.5, '#e8bc48');
    cloakG.addColorStop(1, '#9c6818');
    ctx.fillStyle = cloakG;
    ctx.fill();
    ctx.clip();

    // Ornate Byzantine rectangles & swirling spirals inside cloak
    const rngO = mulberry32(2830);
    for (let i = 0; i < 36; i++) {
      const ox = w * (0.16 + rngO() * 0.68);
      const oy = h * (0.48 + rngO() * 0.50);
      const d = Math.hypot(ox - lx, oy - ly);
      const glint = clamp(1 - d / (w * 0.48), 0, 1);
      const kind = i % 3;
      if (kind === 0) {
        // Vertical mosaic gold/ebony/jade rectangle
        const rw = (6 + rngO() * 8) * s;
        const rh = (12 + rngO() * 14) * s;
        ctx.fillStyle = i % 6 === 0 ? '#242220' : i % 6 === 3 ? '#2d6864' : rgb(mix([228, 178, 58], [255, 248, 200], glint * 0.7));
        ctx.fillRect(ox - rw * 0.5, oy - rh * 0.5, rw, rh);
        ctx.strokeStyle = 'rgba(255,240,180,0.65)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(ox - rw * 0.5, oy - rh * 0.5, rw, rh);
      } else if (kind === 1) {
        // Golden Klimt spiral medallion
        const sr = (7 + rngO() * 6) * s;
        ctx.strokeStyle = rgb(mix([116, 72, 16], [255, 246, 198], glint), 0.88);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let a = 0; a < TAU * 2.2; a += 0.32) {
          const rr = (a / (TAU * 2.2)) * sr;
          const px = ox + Math.cos(a) * rr;
          const py = oy + Math.sin(a) * rr;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else {
        // Byzantine gilded eye-diamond
        ctx.fillStyle = '#b43428';
        ctx.beginPath();
        ctx.ellipse(ox, oy, 7 * s, 4 * s, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffe994';
        ctx.beginPath();
        ctx.arc(ox, oy, 2.2 * s, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // 3. Soft, fleshy, naturalistic painted portrait head contrasting starkly against flat gold leaf!
    // Dark auburn hair framing face
    ctx.fillStyle = '#2c1c14';
    ctx.beginPath();
    ctx.ellipse(fx, fy - 4 * s, 32 * s, 36 * s, 0, 0, TAU);
    ctx.fill();

    // Delicate modelled skin oval (3D painterly warmth vs 2D flat gold)
    const skinG = ctx.createRadialGradient(fx - 7 * s, fy - 6 * s, 3 * s, fx, fy + 2 * s, 30 * s);
    skinG.addColorStop(0, '#fce6d4');
    skinG.addColorStop(0.55, '#e8be9e');
    skinG.addColorStop(0.9, '#b88266');
    skinG.addColorStop(1, '#7e523e');
    ctx.fillStyle = skinG;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 2 * s, 23 * s, 29 * s, 0, 0, TAU);
    ctx.fill();

    // Gentle closed/serene Klimt eyelids, blush cheeks & carmine lips
    ctx.fillStyle = 'rgba(222,116,108,0.28)';
    ctx.beginPath();
    ctx.arc(fx - 11 * s, fy + 6 * s, 6.5 * s, 0, TAU);
    ctx.arc(fx + 11 * s, fy + 6 * s, 6.5 * s, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56,34,26,0.78)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(fx - 13 * s, fy - 1 * s);
    ctx.quadraticCurveTo(fx - 8 * s, fy + 2 * s, fx - 3 * s, fy - 1 * s);
    ctx.moveTo(fx + 3 * s, fy - 1 * s);
    ctx.quadraticCurveTo(fx + 8 * s, fy + 2 * s, fx + 13 * s, fy - 1 * s);
    ctx.stroke();

    ctx.fillStyle = '#b44442';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 15 * s, 6.5 * s, 2.8 * s, 0, 0, TAU);
    ctx.fill();

    // Moving light sheen sweeping across gilded surface
    const sheen = ctx.createRadialGradient(lx, ly, 4, lx, ly, Math.min(w, h) * 0.45);
    sheen.addColorStop(0, 'rgba(255,250,214,0.38)');
    sheen.addColorStop(0.5, 'rgba(255,226,132,0.12)');
    sheen.addColorStop(1, 'rgba(255,226,132,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    badge(ctx, state, '金箔贴饰 · 写实面容 × 克里姆特几何流金', w, h, true);
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 3 · 水彩与水性媒介 (29 – 33)
  // ═══════════════════════════════════════════════════════════════════════════

  // 29. 水彩湿画法晕染 — 预先刷湿纸面点击落色，钴蓝与玫瑰红自由漫游融合成梦幻雾气云层
  'wet-on-wet-bloom': (ctx, w, h, t, state) => {
    // Dampened 300gsm cold-press cotton watercolor paper (pre-wetted glossy paper base)
    paper(ctx, w, h, [246, 243, 236], { style: 'coldpress', alpha: 0.28, seed: 2929 });

    // Subtle sheen of clean water pre-wash across the sheet
    const wetSheen = ctx.createLinearGradient(0, 0, w, h);
    wetSheen.addColorStop(0, 'rgba(220,234,248,0.22)');
    wetSheen.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    wetSheen.addColorStop(1, 'rgba(244,228,236,0.20)');
    ctx.fillStyle = wetSheen;
    ctx.fillRect(0, 0, w, h);

    // Soft pigment clouds diffusing seamlessly into each other (cobalt blue + rose madder -> dreamy lavender)
    const period = 6.0;
    const autoList = [
      { x: 0.30, y: 0.44, t0: 0.0,  col: [40, 108, 206], seed: 291 }, // Cobalt Blue
      { x: 0.66, y: 0.50, t0: 0.35, col: [216, 62, 114], seed: 292 }, // Rose Madder
      { x: 0.48, y: 0.36, t0: 1.15, col: [54, 152, 198], seed: 293 }, // Cerulean mist
      { x: 0.54, y: 0.62, t0: 1.95, col: [232, 104, 134], seed: 294 }, // Warm Opera Rose
      { x: 0.36, y: 0.60, t0: 2.85, col: [118, 86, 186], seed: 295 }, // Wet-blended violet
    ];
    const palette = [
      [38, 106, 204],
      [218, 60, 112],
      [62, 162, 196],
      [238, 148, 92],
    ];
    const drops = [
      ...autoDrops(autoList, t, period),
      ...clickDrops(state, t, 'wetwet', 10).map((d) => ({
        ...d,
        col: palette[d.i % palette.length],
        seed: 310 + d.i * 17,
      })),
    ];

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (const d of drops) {
      const cx = d.x * w + Math.sin(t * 0.6 + d.seed) * 6;
      const cy = d.y * h + Math.cos(t * 0.5 + d.seed) * 4;
      const grow = easeOutCubic(clamp((d.age + 0.35) / 2.8, 0.12, 1));
      const maxR = Math.min(w, h) * (0.14 + grow * 0.34);

      // Multi-layered ultra-soft feather clouds (zero hard edges!)
      for (let layer = 3; layer >= 0; layer--) {
        const lr = maxR * (0.55 + layer * 0.22);
        blobPath(ctx, cx, cy, lr, d.seed + layer * 1.4 + t * 0.04, 0.24, 52, 2.1, 0.88, 0);
        const g = ctx.createRadialGradient(cx, cy, lr * 0.04, cx, cy, lr);
        const a = (0.34 - layer * 0.065) * (0.7 + 0.3 * grow);
        g.addColorStop(0, rgb(d.col, a));
        g.addColorStop(0.55, rgb(d.col, a * 0.52));
        g.addColorStop(1, rgb(d.col, 0));
        ctx.fillStyle = g;
        ctx.fill();
      }
    }
    ctx.restore();

    // Subtle paper cold-press tooth re-applied over wet pigment
    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.16, seed: 2930 });

    label(ctx, state, '钴蓝 × 玫瑰红 · 湿纸自由漫游无硬边', 12, 12, { dark: false });
    badge(ctx, state, '水彩湿画法 Wet-on-Wet（点击纸面落色）', w, h, false);
  },

  // 30. 水彩水痕开花效应 — 一滴清水落入半干蓝靛色层，向外推挤凝聚出一圈锋利迷人的深色蕾丝花边
  'watercolor-cauliflower-backrun': (ctx, w, h, t, state) => {
    // Cold-press watercolor sheet
    paper(ctx, w, h, [245, 241, 232], { style: 'coldpress', alpha: 0.26, seed: 3030 });

    // Semi-dry indigo/Prussian watercolor wash covering the middle-full sheet
    const washG = ctx.createLinearGradient(0, 0, w, h);
    washG.addColorStop(0, '#274c78');
    washG.addColorStop(0.45, '#336292');
    washG.addColorStop(0.85, '#2b507e');
    washG.addColorStop(1, '#1e3a60');
    ctx.fillStyle = washG;
    ctx.fillRect(0, 0, w, h);

    // Subtle irregular watercolor mottling in the semi-dry base wash
    const rngM = mulberry32(3031);
    for (let i = 0; i < 8; i++) {
      const mx = rngM() * w;
      const my = rngM() * h;
      const mr = Math.min(w, h) * (0.2 + rngM() * 0.25);
      const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
      mg.addColorStop(0, i % 2 === 0 ? 'rgba(18,38,68,0.22)' : 'rgba(130,174,212,0.16)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, w, h);
    }

    // Backrun / cauliflower blooms caused by clean water drops pushing indigo outward into crisp dark lacy rims
    const period = 5.8;
    const autoList = [
      { x: 0.36, y: 0.48, t0: 0.1,  seed: 301, maxScale: 1.0 },
      { x: 0.65, y: 0.54, t0: 1.15, seed: 302, maxScale: 0.92 },
      { x: 0.50, y: 0.35, t0: 2.35, seed: 303, maxScale: 0.78 },
    ];
    const blooms = [
      ...autoDrops(autoList, t, period),
      ...clickDrops(state, t, 'backrun', 10).map((d) => ({ ...d, seed: 320 + d.i * 19, maxScale: 0.88 })),
    ];

    for (const b of blooms) {
      const cx = b.x * w;
      const cy = b.y * h;
      const grow = easeOutCubic(clamp(b.age / 2.2, 0.08, 1));
      const r = Math.min(w, h) * (0.045 + grow * 0.24) * b.maxScale;

      ctx.save();
      // 1. Cauliflower scalloped lacy path (multiple fractal harmonic lobes)
      blobPath(ctx, cx, cy, r, b.seed + grow * 0.15, 0.34, 72, 3.6, 0.92, 0.12);

      // Washed-out pale interior (water pushed the indigo pigment out!)
      const inG = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
      inG.addColorStop(0, 'rgba(232,238,244,0.86)');
      inG.addColorStop(0.62, 'rgba(182,208,230,0.68)');
      inG.addColorStop(0.88, 'rgba(92,138,180,0.48)');
      inG.addColorStop(1, 'rgba(16,38,70,0.34)');
      ctx.fillStyle = inG;
      ctx.fill();

      // 2. Signature razor-sharp dark pigment caustics rim (深色蕾丝水痕边)
      ctx.strokeStyle = `rgba(12,26,54,${(0.72 + 0.22 * grow).toFixed(3)})`;
      ctx.lineWidth = 2.0 + grow * 1.4;
      ctx.stroke();

      // 3. Delicate inner cauliflower feathering tendrils pointing back toward center
      const rng = mulberry32(b.seed * 13);
      ctx.strokeStyle = `rgba(16,36,68,${(0.38 * grow).toFixed(3)})`;
      ctx.lineWidth = 0.95;
      for (let k = 0; k < 22; k++) {
        const a = (k / 22) * TAU + (rng() - 0.5) * 0.2;
        const n = fbm2D(Math.cos(a) * 3.6 + b.seed, Math.sin(a) * 3.6 + b.seed * 1.7, 4);
        const edgeR = r * (1 + (n - 0.5) * 0.62);
        const innerR = edgeR * (0.58 + rng() * 0.24);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * edgeR, cy + Math.sin(a) * edgeR * 0.92);
        ctx.lineTo(cx + Math.cos(a + 0.04) * innerR, cy + Math.sin(a + 0.04) * innerR * 0.92);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.20, seed: 3032 });
    label(ctx, state, '清水推挤半干蓝靛 · 边缘凝聚蕾丝暗边', 12, 12);
    badge(ctx, state, '水彩开花 Backrun（点击画布种水花）', w, h, true);
  },

  // 31. 矿物颜料沉淀颗粒 — 群青与赭石重矿物在水彩纸凹谷自然沉降分离，拖动水流倾斜度观察沉淀
  'pigment-granulation': (ctx, w, h, t, state) => {
    // Board tilt / water flow angle & gravity drag
    const tilt = state.pointer.inside ? (state.pointer.x - 0.5) * 2 : Math.sin(t * 0.85);
    const settle = smoothstep(0.05, 0.95, ctrlY(state, t, 4.8, 0.2));

    // Rough 300gsm cold-press cotton paper base
    paper(ctx, w, h, [244, 239, 228], { style: 'coldpress', alpha: 0.34, seed: 3131 });

    // Wet translucent wash pool containing French Ultramarine (PB29) + Burnt Sienna (PBr7)
    const washG = ctx.createLinearGradient(0, 0, w, h);
    washG.addColorStop(0, 'rgba(38,68,148,0.42)');
    washG.addColorStop(0.48, 'rgba(92,84,114,0.34)');
    washG.addColorStop(1, 'rgba(166,86,46,0.40)');
    ctx.fillStyle = washG;
    ctx.fillRect(0, 0, w, h);

    // Precompute deterministic rough cold-press paper valley heightmap + heavy mineral pigment grains
    const grains = memo('granulation_particles', () => {
      const rng = mulberry32(3131);
      const list = [];
      for (let i = 0; i < 680; i++) {
        const x = rng();
        const y = rng();
        // Paper tooth valley depth (0 = peak, 1 = deep valley where heavy mineral pigment pools!)
        const valley = 1 - fbm2D(x * 16 + 3.1, y * 11 + 7.4, 4, 2.1, 0.55, 31);
        const isBlue = rng() < 0.54; // PB29 Ultramarine vs PBr7 Burnt Sienna
        // Flocculation size: Ultramarine forms slightly heavier dark-blue floccules in deep valleys
        const sz = (isBlue ? 1.3 : 1.15) + rng() * 1.9;
        list.push({ x, y, valley, isBlue, sz, ph: rng() * TAU });
      }
      return list;
    });

    // Draw textured cold-press paper dimples (micro-valleys) softly
    const stepX = Math.max(8, Math.round(w / 32));
    const stepY = Math.max(8, Math.round(h / 20));
    for (let gy = 0; gy < h; gy += stepY) {
      for (let gx = 0; gx < w; gx += stepX) {
        const v = fbm2D((gx / w) * 16 + 3.1, (gy / h) * 11 + 7.4, 3, 2, 0.5, 31);
        if (v < 0.48) {
          const depth = (0.48 - v) * 2.1;
          ctx.fillStyle = `rgba(34,54,104,${(depth * 0.24).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(gx + stepX * 0.5, gy + stepY * 0.5, stepX * 0.48, 0, TAU);
          ctx.fill();
        }
      }
    }

    // Mineral pigment flocculation settling & drifting downhill with tilt!
    // Ultramarine (cooler, heavier) sinks faster into deep valleys; Burnt Sienna (warmer) flows slightly further along tilt
    for (let i = 0; i < grains.length; i++) {
      const p = grains[i];
      const flowShiftX = tilt * (p.isBlue ? 10 : 22) * (1 - p.valley * 0.55) * (0.35 + 0.65 * settle);
      const flowShiftY = Math.abs(tilt) * (p.isBlue ? 5 : 11) + Math.sin(t * 1.2 + p.ph) * 0.8;
      const px = ((p.x * w + flowShiftX) % w + w) % w;
      const py = ((p.y * h + flowShiftY) % h + h) % h;

      // Grains concentrate visibly inside low valleys (valley > 0.45)
      const inValley = smoothstep(0.32, 0.72, p.valley);
      const a = clamp(0.18 + inValley * (0.58 + settle * 0.24), 0.14, 0.92);
      const col = p.isBlue
        ? mix([36, 72, 168], [18, 36, 108], inValley)
        : mix([198, 104, 52], [134, 56, 26], inValley);

      ctx.fillStyle = rgb(col, a);
      const r = p.sz * (0.7 + inValley * 0.65);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    }

    // Subtle cold-press tooth highlight on ridges
    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.18, seed: 3133 });

    // Tilt gravity indicator pill
    const deg = Math.round(tilt * 28);
    hudSlider(ctx, state, 12, 22, Math.min(130, w * 0.40), (tilt + 1) * 0.5, `水流倾角 ${deg >= 0 ? '+' : ''}${deg}° · 冷暖双色沉降`, '#3c5ea8', false);
    badge(ctx, state, '矿物沉淀 Granulation · 群青 + 赭石入凹谷', w, h, false);
  },

  // 32. 水彩单色平滑渐染 — 倾斜画板让积水珠一笔接一笔加水向下匀涂，由浓郁群青丝滑过渡至纯白地平线
  'graded-wash-sky': (ctx, w, h, t, state) => {
    // Clean cotton watercolor paper exposed at the bottom horizon
    paper(ctx, w, h, [248, 245, 238], { style: 'coldpress', alpha: 0.24, seed: 3232 });

    // Wash sweep progress (animated continuously across 5.0s or scrubbed directly by pointer Y)
    const washProg = state.pointer.inside
      ? clamp((state.pointer.y - 0.08) / 0.84, 0.12, 1)
      : easeInOutCubic(clamp(((t % 5.2) / 4.2), 0.14, 1));

    const horizonY = h * 0.84;
    const frontY = lerp(h * 0.14, horizonY, washProg);

    // 1. Completed silky graded ultramarine wash above the active water bead (浓郁群青 -> 淡天青 -> 纯白地平线)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, frontY);
    // Natural wavy wet bead edge along the advancing brush pass
    for (let x = w; x >= 0; x -= 12) {
      const wave = Math.sin(x * 0.045 + t * 2.2) * 2.4 + Math.cos(x * 0.02 - t) * 1.4;
      ctx.lineTo(x, frontY + wave);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
    grad.addColorStop(0, 'rgba(18,46,118,0.95)');    // 浓郁群青天顶
    grad.addColorStop(0.28, 'rgba(34,78,154,0.82)');
    grad.addColorStop(0.56, 'rgba(72,126,188,0.52)');
    grad.addColorStop(0.82, 'rgba(148,192,226,0.22)');
    grad.addColorStop(1, 'rgba(248,245,238,0)');      // 纯白地平线
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // 2. Glistening gravity-fed "watercolor bead" (积水珠) pooling right at the bottom edge of the current stroke
    if (washProg < 0.985) {
      const beadCol = mix([20, 54, 134], [156, 198, 232], washProg);
      ctx.save();
      ctx.strokeStyle = rgb(beadCol, 0.58 * (1 - washProg * 0.45));
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = 0; x <= w; x += 10) {
        const wy = frontY + Math.sin(x * 0.045 + t * 2.2) * 2.4 + Math.cos(x * 0.02 - t) * 1.4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      // Glossy specular highlight on the wet pooling bead
      ctx.strokeStyle = `rgba(255,255,255,${(0.45 * (1 - washProg * 0.3)).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 10) {
        const wy = frontY - 1.2 + Math.sin(x * 0.045 + t * 2.2) * 2.4 + Math.cos(x * 0.02 - t) * 1.4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      // Animated wide flat hake brush gliding horizontally across the wet bead
      const strokeIdx = Math.floor(washProg * 7);
      const sweepDir = strokeIdx % 2 === 0 ? 1 : -1;
      const localPhase = (washProg * 7) % 1;
      const brushX = sweepDir > 0 ? lerp(w * 0.08, w * 0.92, localPhase) : lerp(w * 0.92, w * 0.08, localPhase);
      const brushY = frontY;

      ctx.translate(brushX, brushY);
      ctx.rotate(sweepDir > 0 ? -0.18 : 0.18);
      // Soft wet goat-hair bristles
      ctx.fillStyle = rgb(mix([24, 58, 128], [214, 212, 204], 0.35 + washProg * 0.45), 0.92);
      roundRect(ctx, -18, -10, 36, 12, 3);
      ctx.fill();
      // Metal ferrule & wooden handle
      ctx.fillStyle = '#c8c2b4';
      ctx.fillRect(-18, -15, 36, 5);
      ctx.fillStyle = '#8b5e38';
      roundRect(ctx, -15, -34, 30, 19, 3);
      ctx.fill();
      ctx.restore();
    }

    // Minimal crisp distant mountain ridge resting on pure white horizon to anchor the sky scale
    const ridge = mountainPts(0, w, h, h * 0.15, 323, { n: 44, jag: 0.24, sharp: 0.9 });
    inkMountain(ctx, ridge, h, 0.32, [34, 54, 84], 0.3);

    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.16, seed: 3233 });

    // Right-side dilution meter (颜料浓度 -> 清水稀释)
    if (!state.isCard) {
      const mx = w - 18;
      const my = 16;
      const mh = horizonY - 26;
      const mg = ctx.createLinearGradient(0, my, 0, my + mh);
      mg.addColorStop(0, '#122e76');
      mg.addColorStop(1, '#f8f5ee');
      roundRect(ctx, mx, my, 6, mh, 3);
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,34,64,0.28)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // Active bead level tick
      const ty = lerp(my, my + mh, washProg);
      ctx.fillStyle = '#d44834';
      ctx.beginPath();
      ctx.arc(mx + 3, ty, 3.5, 0, TAU);
      ctx.fill();
    }

    label(ctx, state, `板面倾角 15° · 颜料浓度 ${Math.round((1 - washProg) * 100)}%`, 12, 12, { dark: true });
    badge(ctx, state, '单色平涂渐染 · 积水珠逐笔加水匀涂', w, h, false);
  },

  // 33. 不透明水粉哑光厚涂 — 高遮盖力粉质色块直接覆画深蓝夜空明黄灯火，宫崎骏背景画温润粉雾感
  'gouache-velvet-flat': (ctx, w, h, t, state) => {
    // Layer buildup / opacity slider (0.15 = bare deep indigo night sky -> 1.0 = full luminous matte gouache overpaint!)
    const overpaint = clamp(ctrlX(state, t, 5.4, 0.12), 0.12, 1.0);

    // 1. Deep velvet ultramarine-indigo matte gouache night sky (深蓝夜空底色 — zero transparency)
    const skyG = ctx.createLinearGradient(0, 0, 0, h);
    skyG.addColorStop(0, '#142048');
    skyG.addColorStop(0.58, '#1e3368');
    skyG.addColorStop(1, '#192a4c');
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, w, h);

    // Ghibli-style opaque chalky pastel clouds painted directly over the dark sky!
    const cloudA = smoothstep(0.12, 0.65, overpaint);
    const drift = Math.sin(t * 0.65) * 8;
    if (cloudA > 0.02) {
      ctx.save();
      ctx.globalAlpha = cloudA;
      // Soft slate-lavender cloud belly + warm cream moonlight rim (100% opaque flat gouache)
      const puffs = [
        [w * 0.22 + drift, h * 0.26, 36, 18, '#425d8f'],
        [w * 0.34 + drift, h * 0.22, 42, 22, '#5472a6'],
        [w * 0.28 + drift, h * 0.20, 30, 15, '#c8d6e4'],
        [w * 0.78 - drift * 0.7, h * 0.30, 40, 18, '#3d5686'],
        [w * 0.86 - drift * 0.7, h * 0.26, 32, 16, '#9cb4cc'],
      ];
      for (const [px, py, rx, ry, col] of puffs) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(px, py, rx * (w / 320), ry * (h / 200), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Rolling velvety matte-gouache hills & Ghibli hillside cottage (flat opaque mid-tone blocking)
    const hill1 = mountainPts(-10, w + 10, h, h * 0.42, 331, { n: 40, jag: 0.14, sharp: 0.75 });
    mountainPath(ctx, hill1, h);
    ctx.fillStyle = '#1b3d46';
    ctx.fill();

    const hill2 = mountainPts(-10, w * 0.78, h, h * 0.30, 335, { n: 32, jag: 0.12, sharp: 0.85 });
    mountainPath(ctx, hill2, h);
    ctx.fillStyle = '#255250';
    ctx.fill();

    // Opaque foliage dabs along hill ridge (chalky sage & teal flat strokes)
    const rngF = mulberry32(3333);
    for (let i = 0; i < 22; i++) {
      const fx = w * (0.04 + rngF() * 0.92);
      const fy = h * (0.72 + rngF() * 0.24);
      ctx.fillStyle = i % 3 === 0 ? '#366f5e' : i % 3 === 1 ? '#29574e' : '#538c6a';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 11 + rngF() * 14, 6 + rngF() * 7, (rngF() - 0.5) * 0.4, 0, TAU);
      ctx.fill();
    }

    // 3. Hillside storybook cottage painted right on top of the deep blue sky!
    const hx = w * 0.54;
    const hy = h * 0.58;
    const s = Math.min(w, h) / 205;

    // Cream stucco wall & terracotta roof (opaque gouache blocks covering dark indigo completely)
    ctx.save();
    ctx.globalAlpha = smoothstep(0.16, 0.55, overpaint);
    ctx.fillStyle = '#d8cbb4';
    ctx.fillRect(hx - 24 * s, hy, 48 * s, 32 * s);
    ctx.fillStyle = '#a84438';
    ctx.beginPath();
    ctx.moveTo(hx - 32 * s, hy + 2 * s);
    ctx.lineTo(hx, hy - 22 * s);
    ctx.lineTo(hx + 32 * s, hy + 2 * s);
    ctx.closePath();
    ctx.fill();
    // Chimney puff
    ctx.fillStyle = '#b45c46';
    ctx.fillRect(hx + 12 * s, hy - 20 * s, 8 * s, 14 * s);
    ctx.restore();

    // 4. HERO SIGNATURE OF GOUACHE: Bright opaque cadmium-yellow windows, moon, and firefly lanterns
    // painted cleanly DIRECTLY OVER dark indigo sky (impossible with transparent watercolor!)
    const lightOver = smoothstep(0.28, 0.88, overpaint);
    if (lightOver > 0.02) {
      ctx.save();
      ctx.globalAlpha = lightOver;

      // Glowing butter-yellow crescent/full moon painted straight onto #142048 dark sky
      const moonX = w * 0.22;
      const moonY = h * 0.24;
      ctx.fillStyle = '#ffe568';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 15 * s, 0, TAU);
      ctx.fill();
      // Subtle matte chalky halo around moon
      const mg = ctx.createRadialGradient(moonX, moonY, 12 * s, moonX, moonY, 42 * s);
      mg.addColorStop(0, 'rgba(255,232,126,0.34)');
      mg.addColorStop(1, 'rgba(255,232,126,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 42 * s, 0, TAU);
      ctx.fill();

      // Blazing opaque warm-yellow cottage windows & doorway (高遮盖力明黄灯火)
      const pulse = 0.92 + 0.08 * Math.sin(t * 2.8);
      ctx.fillStyle = '#ffe458';
      roundRect(ctx, hx - 16 * s, hy + 7 * s, 12 * s, 12 * s, 2);
      ctx.fill();
      roundRect(ctx, hx + 4 * s, hy + 7 * s, 12 * s, 12 * s, 2);
      ctx.fill();
      // Soft lantern spill onto meadow
      const wg = ctx.createRadialGradient(hx, hy + 14 * s, 4 * s, hx, hy + 20 * s, 56 * s * pulse);
      wg.addColorStop(0, 'rgba(255,224,96,0.42)');
      wg.addColorStop(0.55, 'rgba(255,192,72,0.14)');
      wg.addColorStop(1, 'rgba(255,192,72,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(0, 0, w, h);

      // Crisp opaque gouache yellow/cream lantern specks & stars dotted right over the dark navy
      const rngS = mulberry32(3334);
      for (let i = 0; i < 24; i++) {
        const sx = rngS() * w;
        const sy = rngS() * h * 0.52;
        const tw = 0.72 + 0.28 * Math.sin(t * 2.4 + i * 1.7);
        ctx.fillStyle = i % 3 === 0 ? '#fff2a6' : '#ffe066';
        ctx.beginPath();
        ctx.arc(sx, sy, (1.1 + rngS() * 1.6) * tw, 0, TAU);
        ctx.fill();
      }

      // Floating warm golden gouache lanterns drifting up the dark sky
      for (let i = 0; i < 5; i++) {
        const lx = w * (0.34 + i * 0.12) + Math.sin(t * 1.1 + i * 2) * 8;
        const ly = h * (0.48 - ((t * 0.06 + i * 0.21) % 0.36));
        ctx.fillStyle = '#ffda52';
        roundRect(ctx, lx - 3.5 * s, ly - 4.5 * s, 7 * s, 9 * s, 2.5);
        ctx.fill();
        ctx.fillStyle = '#fff6c8';
        ctx.beginPath();
        ctx.arc(lx, ly, 1.8 * s, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // Chalky velvet matte powder finish (宫崎骏水粉哑光粉雾感)
    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.20, seed: 3335 });

    hudSlider(ctx, state, 12, 22, Math.min(130, w * 0.40), overpaint, `不透明浅色覆画 ${Math.round(overpaint * 100)}%`, '#ffe458', true);
    badge(ctx, state, '水粉哑光厚涂 Gouache · 深蓝夜空直接覆画明黄', w, h, true);
  },
};

export default DEMOS;
