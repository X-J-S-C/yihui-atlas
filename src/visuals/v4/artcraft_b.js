// High-craft 60fps Canvas live visual demos for Yihui Atlas v4.0 — Wave 2 `artcraft` slice B (32 terms).
// Covers:
//   1–6:   水彩与水性媒介 (Watercolor & Aqueous Media)
//   7–20:  素描线稿与版画工艺 (Drawing, Linework & Printmaking)
//   21–32: 混合媒介与现代插画 (Mixed Media & Contemporary Illustration)
// Pure Canvas 2D, deterministic, cached offscreen textures, interactive pointer steering.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  roundRect,
  mulberry32,
  hash2D,
  valueNoise2D,
  fbm2D,
  drawPaperGrain,
  drawEditorialLabel,
} from '../engine.js';

const TWO_PI = Math.PI * 2;
const texCache = new Map();

function getCachedCanvas(key, w, h, builder) {
  if (texCache.has(key)) return texCache.get(key);
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const cctx = c.getContext('2d');
  if (cctx) builder(cctx, c.width, c.height);
  if (texCache.size > 64) {
    const oldest = texCache.keys().next().value;
    texCache.delete(oldest);
  }
  texCache.set(key, c);
  return c;
}

function getPointer(state, autoX, autoY) {
  const ptr = state && state.pointer;
  if (ptr && ptr.inside) {
    return { x: clamp(ptr.x, 0, 1), y: clamp(ptr.y, 0, 1), inside: true, down: !!ptr.down };
  }
  return { x: clamp(autoX, 0, 1), y: clamp(autoY, 0, 1), inside: false, down: false };
}

function getCustom(state, key, initFn) {
  if (!state) return initFn();
  if (!state.custom) state.custom = {};
  if (!state.custom[key]) state.custom[key] = initFn();
  return state.custom[key];
}

function isCardMode(state, w) {
  return Boolean((state && state.isCard) || w < 260);
}

function labelIfFull(ctx, state, w, text, x, y, opts) {
  if (isCardMode(state, w)) return;
  drawEditorialLabel(ctx, text, x, y, opts);
}

// ============================================================================
// 1. salt-crystal-burst — 撒盐结晶星斑技法
// ============================================================================
function drawSaltCrystalBurst(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.24 * Math.cos(t * 0.7), 0.46 + 0.18 * Math.sin(t * 0.9));

  // Cached wet night-sky watercolor wash base
  const washTile = getCachedCanvas('salt_wash_v1', 256, 160, (c, cw, ch) => {
    const img = c.createImageData(cw, ch);
    const d = img.data;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const nx = x / cw;
        const ny = y / ch;
        const n1 = fbm2D(nx * 4.5, ny * 3.8, 4, 2.0, 0.52, 17);
        const n2 = fbm2D(nx * 9.0 + 3.1, ny * 7.5 + 1.4, 3, 2.1, 0.5, 41);
        const vig = 1 - Math.hypot((nx - 0.5) * 1.15, (ny - 0.48) * 1.2) * 0.48;
        const r = clamp(12 + n1 * 38 + n2 * 26 * (1 - ny * 0.4), 8, 92) * vig;
        const g = clamp(24 + n1 * 56 + (1 - ny) * 28 + n2 * 18, 16, 132) * vig;
        const b = clamp(58 + n1 * 96 + n2 * 44, 42, 210) * vig;
        const idx = (y * cw + x) * 4;
        d[idx] = r;
        d[idx + 1] = g;
        d[idx + 2] = b;
        d[idx + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });

  if (washTile) {
    ctx.drawImage(washTile, 0, 0, w, h);
  } else {
    ctx.fillStyle = '#182b52';
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle wet sheen drift across the paper
  const sheenX = w * (0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.6)));
  const sheen = ctx.createRadialGradient(sheenX, h * 0.35, 8, sheenX, h * 0.35, w * 0.55);
  sheen.addColorStop(0, 'rgba(130, 188, 245, 0.14)');
  sheen.addColorStop(0.6, 'rgba(65, 110, 195, 0.05)');
  sheen.addColorStop(1, 'rgba(12, 20, 48, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Store clicked salt drops + fixed seeded blooms
  const store = getCustom(state, 'salt_drops', () => ({ lastClick: 0, drops: [] }));
  if (state && state.clickCount > store.lastClick) {
    store.lastClick = state.clickCount;
    store.drops.push({ x: ptr.x, y: ptr.y, born: t, seed: (state.clickCount * 73) % 997 });
    if (store.drops.length > 8) store.drops.shift();
  }

  const fixedGrains = [
    { x: 0.22, y: 0.34, phase: 0.0, size: 1.05, seed: 11 },
    { x: 0.43, y: 0.62, phase: 0.55, size: 1.2, seed: 23 },
    { x: 0.66, y: 0.31, phase: 1.1, size: 1.15, seed: 37 },
    { x: 0.79, y: 0.64, phase: 1.7, size: 0.92, seed: 53 },
    { x: 0.34, y: 0.24, phase: 2.2, size: 0.78, seed: 67 },
    { x: 0.57, y: 0.74, phase: 2.7, size: 0.85, seed: 83 },
    { x: ptr.x, y: ptr.y, phase: -0.35, size: 1.12, seed: 97, live: true },
  ];

  const drawBurst = (cx, cy, maxR, growth, seed, isLive) => {
    const r = maxR * growth;
    if (r < 2) return;
    const rng = mulberry32(seed);
    ctx.save();
    ctx.translate(cx, cy);

    // Outer dark pigment backrun rim pushed outward by salt osmosis
    const rimGrad = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.18);
    rimGrad.addColorStop(0, 'rgba(18, 28, 66, 0)');
    rimGrad.addColorStop(0.68, 'rgba(14, 18, 52, 0.46)');
    rimGrad.addColorStop(0.9, 'rgba(32, 22, 72, 0.26)');
    rimGrad.addColorStop(1, 'rgba(14, 18, 52, 0)');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, TWO_PI);
    ctx.fill();

    // Pale lifted water-star halo
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    halo.addColorStop(0, 'rgba(235, 246, 255, 0.86)');
    halo.addColorStop(0.28, 'rgba(186, 224, 248, 0.55)');
    halo.addColorStop(0.68, 'rgba(122, 178, 226, 0.16)');
    halo.addColorStop(1, 'rgba(122, 178, 226, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // Dendritic snowflake crystallization rays
    const rays = 14 + Math.floor(rng() * 8);
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * TWO_PI + (rng() - 0.5) * 0.28;
      const len = r * (0.48 + rng() * 0.56);
      const spread = 0.08 + rng() * 0.11;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const mx = Math.cos(ang) * len * 0.55 + Math.cos(ang + 1.5) * len * 0.07 * (rng() - 0.5);
      const my = Math.sin(ang) * len * 0.55 + Math.sin(ang + 1.5) * len * 0.07 * (rng() - 0.5);
      const ex = Math.cos(ang) * len;
      const ey = Math.sin(ang) * len;
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.strokeStyle = `rgba(222, 241, 255, ${(0.24 + rng() * 0.36) * growth})`;
      ctx.lineWidth = 0.8 + rng() * 1.8;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Secondary dendritic twigs
      if (len > r * 0.55) {
        for (const side of [-1, 1]) {
          const bx = lerp(0, ex, 0.58);
          const by = lerp(0, ey, 0.58);
          const bang = ang + side * (0.42 + spread);
          const blen = len * 0.32;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(bang) * blen, by + Math.sin(bang) * blen);
          ctx.strokeStyle = `rgba(205, 232, 252, ${0.26 * growth})`;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
      }
    }

    // Actual crisp translucent sea-salt crystal cube at center
    ctx.rotate(rng() * Math.PI);
    const cs = 2.4 + (isLive ? 1.2 : 0.7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fillRect(-cs * 0.5, -cs * 0.5, cs, cs);
    ctx.strokeStyle = 'rgba(120, 175, 225, 0.7)';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-cs * 0.5, -cs * 0.5, cs, cs);
    ctx.restore();
  };

  const baseR = Math.min(w, h) * 0.21;
  for (const g of fixedGrains) {
    const cycle = g.live
      ? 0.55 + 0.42 * (0.5 + 0.5 * Math.sin(t * 1.9))
      : 0.42 + 0.58 * easeInOutCubic(0.5 + 0.5 * Math.sin(t * 1.05 + g.phase));
    drawBurst(g.x * w, g.y * h, baseR * g.size, cycle, g.seed, g.live);
  }
  for (const d of store.drops) {
    const age = clamp((t - d.born) * 0.85, 0.12, 1);
    drawBurst(d.x * w, d.y * h, baseR * 1.1, easeInOutCubic(age), d.seed, true);
  }

  // Subtle fine stardust micro-salts
  const rngTiny = mulberry32(404);
  ctx.fillStyle = 'rgba(228, 244, 255, 0.48)';
  for (let i = 0; i < 36; i++) {
    const sx = rngTiny() * w;
    const sy = rngTiny() * h;
    const tw = 0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.3);
    ctx.beginPath();
    ctx.arc(sx, sy, (0.7 + rngTiny() * 1.1) * tw, 0, TWO_PI);
    ctx.fill();
  }

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'dark', alpha: 0.14, seed: 12 });
  labelIfFull(ctx, state, w, 'OSMOTIC SALT BURST', 12, 12, {
    kicker: 'WET SHEEN',
    accent: '#93c5fd',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 2. masking-fluid-preserve — 留白液锐利护白
// ============================================================================
function drawMaskingFluidPreserve(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.52 + 0.36 * Math.sin(t * 0.95), 0.5);
  const store = getCustom(state, 'mask_peel', () => ({ lastClick: 0, toggled: false }));
  if (state && state.clickCount > store.lastClick) {
    store.lastClick = state.clickCount;
    store.toggled = !store.toggled;
  }
  const peelFrac = ptr.inside
    ? clamp((ptr.x - 0.08) / 0.84, 0.05, 0.98)
    : store.toggled
      ? 0.95
      : clamp(0.18 + 0.74 * (0.5 + 0.5 * Math.sin(t * 0.95 - 0.5)), 0.08, 0.96);
  const peelX = w * peelFrac;

  // Deep ocean watercolor splash background
  const seaBg = ctx.createLinearGradient(0, 0, w, h);
  seaBg.addColorStop(0, '#0a2540');
  seaBg.addColorStop(0.45, '#114b72');
  seaBg.addColorStop(0.82, '#1d6f8a');
  seaBg.addColorStop(1, '#0c2f4f');
  ctx.fillStyle = seaBg;
  ctx.fillRect(0, 0, w, h);

  // Expressive watercolor wet washes & blooms
  const blooms = [
    { x: 0.2, y: 0.25, r: 0.42, c: 'rgba(12, 54, 108, 0.55)' },
    { x: 0.75, y: 0.3, r: 0.45, c: 'rgba(20, 126, 156, 0.42)' },
    { x: 0.55, y: 0.78, r: 0.5, c: 'rgba(9, 34, 68, 0.65)' },
    { x: 0.88, y: 0.72, r: 0.35, c: 'rgba(56, 165, 184, 0.35)' },
  ];
  for (const b of blooms) {
    const gr = ctx.createRadialGradient(b.x * w, b.y * h, 4, b.x * w, b.y * h, b.r * w);
    gr.addColorStop(0, b.c);
    gr.addColorStop(1, 'rgba(10,37,64,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, h);
  }

  // Paint dynamic sweeping wave crest & flying spray paths
  const traceSprayShapes = (c) => {
    c.beginPath();
    // Main dramatic breaking wave arc
    c.moveTo(w * 0.08, h * 0.76);
    c.bezierCurveTo(w * 0.22, h * 0.62, w * 0.32, h * 0.28, w * 0.56, h * 0.26);
    c.bezierCurveTo(w * 0.7, h * 0.25, w * 0.78, h * 0.33, w * 0.82, h * 0.43);
    c.bezierCurveTo(w * 0.72, h * 0.37, w * 0.63, h * 0.36, w * 0.53, h * 0.41);
    c.bezierCurveTo(w * 0.38, h * 0.48, w * 0.31, h * 0.68, w * 0.22, h * 0.8);
    c.closePath();

    // Secondary foam ribbon
    c.moveTo(w * 0.36, h * 0.68);
    c.bezierCurveTo(w * 0.52, h * 0.54, w * 0.72, h * 0.55, w * 0.9, h * 0.64);
    c.bezierCurveTo(w * 0.75, h * 0.65, w * 0.56, h * 0.65, w * 0.44, h * 0.75);
    c.closePath();

    // Crisp flying droplets
    const rng = mulberry32(2026);
    for (let i = 0; i < 38; i++) {
      const u = rng();
      const bx = w * (0.14 + u * 0.76);
      const archY = h * (0.58 - Math.sin(u * Math.PI) * 0.36);
      const by = archY + (rng() - 0.5) * h * 0.34;
      const rad = 1.6 + rng() * 4.4;
      c.moveTo(bx + rad, by);
      c.ellipse(bx, by, rad * (1 + rng() * 0.7), rad * 0.75, (rng() - 0.5) * 1.4, 0, TWO_PI);
    }
  };

  // Left of peelX: Peeled! Pure crisp cold-press paper white reserve
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, peelX, h);
  ctx.clip();
  traceSprayShapes(ctx);
  ctx.fillStyle = '#fcfaf4';
  ctx.fill();
  // Razor-sharp dried pigment boundary along the crisp white reserve
  ctx.strokeStyle = 'rgba(7, 29, 54, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();

  // Right of peelX: Still covered by rubbery amber-yellow liquid frisket film
  ctx.save();
  ctx.beginPath();
  ctx.rect(peelX, 0, w - peelX, h);
  ctx.clip();
  traceSprayShapes(ctx);
  ctx.fillStyle = 'rgba(232, 206, 120, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(182, 146, 54, 0.9)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.restore();

  // Peeling translucent latex curl strip right at peelX
  const curlW = Math.min(26, w * 0.085);
  ctx.save();
  // Drop shadow under curled rubber film
  const shGrad = ctx.createLinearGradient(peelX - 6, 0, peelX + curlW + 10, 0);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shGrad.addColorStop(0.4, 'rgba(4, 14, 28, 0.42)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shGrad;
  ctx.fillRect(peelX - 6, h * 0.14, curlW + 16, h * 0.72);

  // Curled rubber strip silhouette
  const wobble = Math.sin(t * 3.1) * 3.2;
  ctx.beginPath();
  ctx.moveTo(peelX, h * 0.15);
  ctx.quadraticCurveTo(peelX + curlW * 0.7 + wobble, h * 0.5, peelX + 2, h * 0.85);
  ctx.lineTo(peelX + curlW * 0.45, h * 0.82);
  ctx.quadraticCurveTo(peelX + curlW * 1.05 + wobble, h * 0.5, peelX + curlW * 0.42, h * 0.18);
  ctx.closePath();
  const curlGrad = ctx.createLinearGradient(peelX, 0, peelX + curlW, 0);
  curlGrad.addColorStop(0, 'rgba(246, 226, 146, 0.95)');
  curlGrad.addColorStop(0.55, 'rgba(215, 184, 92, 0.86)');
  curlGrad.addColorStop(1, 'rgba(255, 245, 202, 0.92)');
  ctx.fillStyle = curlGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 134, 48, 0.72)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.16, seed: 28 });
  labelIfFull(ctx, state, w, `PEEL ${Math.round(peelFrac * 100)}%`, 12, 12, {
    kicker: 'FRISKET MASK',
    accent: '#fde047',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 3. drybrush-sparkle-water — 干笔掠纸水面碎光
// ============================================================================
function drawDrybrushSparkleWater(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.32 * Math.sin(t * 0.85), 0.48 + 0.25 * Math.sin(t * 0.7));
  // Brush tilt angle controls threshold: low tilt (12°) = sparse bright sparkle; steep (45°) = dense dark coverage
  const tiltNorm = clamp(ptr.y, 0.1, 0.9);
  const angleDeg = Math.round(lerp(10, 44, tiltNorm));

  // Cached rough cold-press watercolor paper tooth heightmap
  const toothW = 240;
  const toothH = 150;
  const toothData = getCachedCanvas('drybrush_tooth_data', toothW, toothH, (c, cw, ch) => {
    const img = c.createImageData(cw, ch);
    const d = img.data;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const n = fbm2D(x * 0.19, y * 0.24, 3, 2.2, 0.55, 91);
        const grain = valueNoise2D(x * 0.65, y * 0.75, 19);
        const val = clamp(Math.floor((n * 0.68 + grain * 0.32) * 255), 0, 255);
        const i = (y * cw + x) * 4;
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
        d[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });

  // Warm sunlit watercolor paper base
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, '#f4e7cf');
  skyGrad.addColorStop(0.32, '#f9f3e6');
  skyGrad.addColorStop(0.35, '#fbf9f2');
  skyGrad.addColorStop(1, '#f3efe5');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit distant horizon glow & mountains
  const horizY = h * 0.33;
  const sunX = w * (0.52 + 0.14 * (ptr.x - 0.5));
  const sunHalo = ctx.createRadialGradient(sunX, horizY - 6, 4, sunX, horizY - 6, w * 0.34);
  sunHalo.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
  sunHalo.addColorStop(0.35, 'rgba(253, 219, 152, 0.45)');
  sunHalo.addColorStop(1, 'rgba(244, 231, 207, 0)');
  ctx.fillStyle = sunHalo;
  ctx.fillRect(0, 0, w, horizY + 20);

  // Distant soft indigo mountain silhouette
  ctx.fillStyle = 'rgba(71, 98, 134, 0.42)';
  ctx.beginPath();
  ctx.moveTo(0, horizY);
  ctx.lineTo(w * 0.18, horizY - h * 0.08);
  ctx.lineTo(w * 0.37, horizY - h * 0.03);
  ctx.lineTo(w * 0.64, horizY - h * 0.1);
  ctx.lineTo(w * 0.85, horizY - h * 0.04);
  ctx.lineTo(w, horizY - h * 0.06);
  ctx.lineTo(w, horizY + 1);
  ctx.lineTo(0, horizY + 1);
  ctx.closePath();
  ctx.fill();

  // Render drybrush skipped-tooth water strokes dynamically onto reusable small offscreen canvas
  const dryCanvas = getCustom(state, 'drybrush_buf', () => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = toothW;
    c.height = toothH;
    return c;
  });

  if (dryCanvas && toothData) {
    const tctx = toothData.getContext('2d');
    const bctx = dryCanvas.getContext('2d');
    const src = tctx.getImageData(0, 0, toothW, toothH).data;
    const out = bctx.createImageData(toothW, toothH);
    const od = out.data;

    const hyPx = Math.floor(toothH * 0.33);
    const sunNormX = sunX / w;
    const waveShift = t * 1.4;
    const baseThresh = lerp(0.58, 0.34, tiltNorm);

    for (let y = hyPx; y < toothH; y++) {
      const wy = (y - hyPx) / (toothH - hyPx); // 0 near horizon, 1 foreground
      const bandRipple = Math.sin(wy * 28 - waveShift * 2.2) * 0.065;
      for (let x = 0; x < toothW; x++) {
        const nx = x / toothW;
        const idx = (y * toothW + x) * 4;
        const tooth = src[idx] / 255;

        // Horizontal bristle streak variation
        const bristle = valueNoise2D(nx * 5.0, y * 0.82, 77) * 0.18;
        // Sun-path sparkle corridor gets higher threshold -> more bright white broken paper gaps!
        const distSun = Math.abs(nx - sunNormX) / (0.14 + wy * 0.36);
        const sunBoost = Math.exp(-distSun * distSun * 1.45) * 0.24;
        const shimmer = 0.05 * Math.sin(x * 0.45 + y * 0.7 - t * 3.8);

        const thresh = baseThresh + sunBoost + bandRipple + shimmer - wy * 0.08;
        const caught = tooth + bristle - thresh;

        if (caught > 0) {
          const strength = clamp(caught * 3.8, 0, 1);
          // Deep ultramarine / Prussian blue pigment catching paper peaks
          const pr = lerp(42, 16, wy);
          const pg = lerp(92, 48, wy);
          const pb = lerp(152, 108, wy);
          od[idx] = pr;
          od[idx + 1] = pg;
          od[idx + 2] = pb;
          od[idx + 3] = Math.round(strength * (195 + wy * 52));
        }
      }
    }
    bctx.putImageData(out, 0, 0);
    ctx.drawImage(dryCanvas, 0, 0, w, h);
  }

  // Animated flat brush sweeping across lower-right water zone
  const bx = w * (0.2 + 0.62 * (0.5 + 0.5 * Math.sin(t * 1.25)));
  const by = lerp(h * 0.44, h * 0.84, tiltNorm);
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-0.18 - tiltNorm * 0.45);
  // Bristles
  ctx.fillStyle = '#183760';
  roundRect(ctx, -18, -5, 16, 10, 2);
  ctx.fill();
  // Metal ferrule
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-2, -4.5, 12, 9);
  // Wooden handle
  ctx.fillStyle = '#8b5a36';
  roundRect(ctx, 10, -3.8, 42, 7.6, 3);
  ctx.fill();
  ctx.restore();

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.12, seed: 35 });
  labelIfFull(ctx, state, w, `TILT ${angleDeg}°`, 12, 12, {
    kicker: 'DRYBRUSH TOOTH',
    accent: '#2563eb',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 4. wax-crayon-resist — 油水分离蜡笔抗染
// ============================================================================
function drawWaxCrayonResist(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.52 + 0.42 * Math.sin(t * 0.85), 0.5);
  const washExtent = ptr.inside
    ? clamp(ptr.x, 0.08, 0.96)
    : clamp(0.24 + 0.68 * (0.5 + 0.5 * Math.sin(t * 0.9 - 0.6)), 0.14, 0.94);

  // Offscreen hidden wax-crayon drawing mask (stars, crescent moon, swimming fish, waves)
  const waxMask = getCachedCanvas('wax_resist_mask_v1', 320, 200, (c, cw, ch) => {
    const drawCrayonStroke = (points, width, seed) => {
      const rng = mulberry32(seed);
      c.fillStyle = '#ffffff';
      for (let i = 0; i < points.length - 1; i++) {
        const [x0, y0] = points[i];
        const [x1, y1] = points[i + 1];
        const dist = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(4, Math.ceil(dist * 1.4));
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const px = lerp(x0, x1, u);
          const py = lerp(y0, y1, u);
          for (let k = 0; k < 7; k++) {
            const ox = (rng() - 0.5) * width;
            const oy = (rng() - 0.5) * width;
            const r = 0.7 + rng() * 1.6;
            c.globalAlpha = 0.45 + rng() * 0.55;
            c.beginPath();
            c.arc(px + ox, py + oy, r, 0, TWO_PI);
            c.fill();
          }
        }
      }
      c.globalAlpha = 1;
    };

    // Crescent moon
    const moonPts = [];
    for (let i = 0; i <= 18; i++) {
      const a = -0.9 + (i / 18) * 3.8;
      moonPts.push([cw * 0.22 + Math.cos(a) * 26, ch * 0.3 + Math.sin(a) * 26]);
    }
    drawCrayonStroke(moonPts, 6.5, 11);

    // Swimming playful fish
    const fishTop = [];
    const fishBot = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const fx = cw * (0.4 + u * 0.34);
      const arch = Math.sin(u * Math.PI) * 24;
      fishTop.push([fx, ch * 0.56 - arch]);
      fishBot.push([fx, ch * 0.56 + arch]);
    }
    drawCrayonStroke(fishTop, 5.5, 22);
    drawCrayonStroke(fishBot, 5.5, 23);
    // Fish tail & scales
    drawCrayonStroke([[cw * 0.74, ch * 0.56], [cw * 0.84, ch * 0.43], [cw * 0.84, ch * 0.69], [cw * 0.74, ch * 0.56]], 5, 24);
    drawCrayonStroke([[cw * 0.5, ch * 0.48], [cw * 0.52, ch * 0.56], [cw * 0.5, ch * 0.64]], 4, 25);
    drawCrayonStroke([[cw * 0.58, ch * 0.46], [cw * 0.6, ch * 0.56], [cw * 0.58, ch * 0.66]], 4, 26);

    // Stars
    const starCenters = [[0.46, 0.24, 12], [0.68, 0.22, 15], [0.84, 0.3, 10], [0.16, 0.66, 11]];
    starCenters.forEach(([sx, sy, sr], idx) => {
      for (let arm = 0; arm < 4; arm++) {
        const a = (arm * Math.PI) / 4;
        drawCrayonStroke([
          [cw * sx - Math.cos(a) * sr, ch * sy - Math.sin(a) * sr],
          [cw * sx + Math.cos(a) * sr, ch * sy + Math.sin(a) * sr],
        ], 4.2, 40 + idx * 7 + arm);
      }
    });

    // Wavy sea lines along bottom
    for (let row = 0; row < 2; row++) {
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        pts.push([cw * (0.06 + u * 0.88), ch * (0.8 + row * 0.09) + Math.sin(u * TWO_PI * 3.5 + row) * 5.5]);
      }
      drawCrayonStroke(pts, 4.5, 80 + row);
    }
  });

  // Bare cream watercolor paper
  ctx.fillStyle = '#faf5ea';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.18, seed: 44 });

  // Barely visible glossy cream wax outline on unpainted right half
  if (waxMask) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.drawImage(waxMask, 0, 0, w, h);
    ctx.restore();
  }

  // Painted watercolor wash area (left of washExtent), with hydrophobic wax resist punching through!
  const comp = getCustom(state, 'wax_comp', () => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    return c;
  });

  if (comp && waxMask) {
    const cc = comp.getContext('2d');
    const cw = comp.width;
    const ch = comp.height;
    cc.clearRect(0, 0, cw, ch);

    // Watercolor wash gradient inside brushed boundary
    const cutX = cw * washExtent;
    cc.save();
    cc.beginPath();
    cc.moveTo(0, 0);
    for (let y = 0; y <= ch; y += 8) {
      const wave = Math.sin(y * 0.07 + t * 2.1) * 5 + Math.cos(y * 0.13) * 3;
      cc.lineTo(cutX + wave, y);
    }
    cc.lineTo(0, ch);
    cc.closePath();
    cc.clip();

    const wash = cc.createLinearGradient(0, 0, cw, ch);
    wash.addColorStop(0, '#1e5aa8');
    wash.addColorStop(0.5, '#2282b8');
    wash.addColorStop(1, '#184b8c');
    cc.fillStyle = wash;
    cc.fillRect(0, 0, cw, ch);

    // Organic pooling blotches
    const b1 = cc.createRadialGradient(cw * 0.28, ch * 0.35, 8, cw * 0.28, ch * 0.35, 115);
    b1.addColorStop(0, 'rgba(66, 175, 208, 0.55)');
    b1.addColorStop(1, 'rgba(30, 90, 168, 0)');
    cc.fillStyle = b1;
    cc.fillRect(0, 0, cw, ch);

    const b2 = cc.createRadialGradient(cw * 0.65, ch * 0.68, 8, cw * 0.65, ch * 0.68, 120);
    b2.addColorStop(0, 'rgba(18, 48, 114, 0.5)');
    b2.addColorStop(1, 'rgba(24, 75, 140, 0)');
    cc.fillStyle = b2;
    cc.fillRect(0, 0, cw, ch);

    // Wax repels water: punch out waxMask via destination-out
    cc.globalCompositeOperation = 'destination-out';
    cc.drawImage(waxMask, 0, 0, cw, ch);
    cc.restore();

    ctx.drawImage(comp, 0, 0, w, h);

    // Soft bright beaded water drops along wax edges inside washed region
    const rngBead = mulberry32(99);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w * washExtent, h);
    ctx.clip();
    for (let i = 0; i < 24; i++) {
      const bx = rngBead() * w * 0.86 + w * 0.07;
      const by = rngBead() * h * 0.78 + h * 0.1;
      const r = 1.5 + rngBead() * 2.2;
      ctx.fillStyle = 'rgba(22, 88, 160, 0.32)';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(bx - r * 0.3, by - r * 0.3, r * 0.35, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  // Wide hake watercolor wash brush at wash edge
  const brushX = w * washExtent;
  const brushY = h * (0.48 + 0.12 * Math.sin(t * 2.0));
  ctx.save();
  ctx.translate(brushX, brushY);
  ctx.fillStyle = 'rgba(26, 98, 174, 0.82)';
  roundRect(ctx, -5, -24, 12, 48, 3);
  ctx.fill();
  ctx.fillStyle = '#e7d5b5';
  roundRect(ctx, 6, -22, 16, 44, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(92, 68, 44, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(6, -22, 16, 44);
  ctx.restore();

  labelIfFull(ctx, state, w, `WASH ${Math.round(washExtent * 100)}%`, 12, 12, {
    kicker: 'HYDROPHOBIC WAX',
    accent: '#38bdf8',
    dark: true,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 5. soft-pastel-velvet — 色粉指擦丝绒氤氲
// ============================================================================
function drawSoftPastelVelvet(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.25 * Math.cos(t * 0.9), 0.5 + 0.2 * Math.sin(t * 1.3));

  // Cached powdery dry-pastel artwork on warm taupe sanded paper
  const dryBase = getCachedCanvas('soft_pastel_dry_v1', 320, 200, (c, cw, ch) => {
    c.fillStyle = '#332d2b';
    c.fillRect(0, 0, cw, ch);

    // Subtle sanded velour tooth
    const rng = mulberry32(505);
    for (let i = 0; i < 1600; i++) {
      c.fillStyle = rng() > 0.5 ? 'rgba(255,244,230,0.06)' : 'rgba(18,14,12,0.12)';
      c.fillRect(rng() * cw, rng() * ch, 1.4, 1.4);
    }

    // Sweeping Degas ballerina skirt & atmospheric strokes in high-chroma chalk chunks
    const strokes = [
      { col: '#5c4d7d', x0: 0.1, y0: 0.28, x1: 0.9, y1: 0.22, w: 34 },
      { col: '#3e6289', x0: 0.08, y0: 0.72, x1: 0.92, y1: 0.76, w: 36 },
      { col: '#e87a90', x0: 0.2, y0: 0.55, x1: 0.82, y1: 0.44, w: 38 },
      { col: '#f4a261', x0: 0.28, y0: 0.36, x1: 0.74, y1: 0.62, w: 30 },
      { col: '#d8b4e2', x0: 0.22, y0: 0.48, x1: 0.78, y1: 0.56, w: 32 },
      { col: '#fde68a', x0: 0.36, y0: 0.46, x1: 0.68, y1: 0.49, w: 22 },
      { col: '#fff1e6', x0: 0.42, y0: 0.49, x1: 0.62, y1: 0.51, w: 16 },
    ];

    strokes.forEach((st, idx) => {
      const srng = mulberry32(700 + idx * 17);
      c.fillStyle = st.col;
      for (let k = 0; k < 220; k++) {
        const u = srng();
        const px = lerp(st.x0 * cw, st.x1 * cw, u) + Math.sin(u * Math.PI * 2 + idx) * 14;
        const py = lerp(st.y0 * ch, st.y1 * ch, u) + (srng() - 0.5) * st.w;
        const rx = 2.5 + srng() * 6.5;
        const ry = 1.2 + srng() * 3.0;
        c.globalAlpha = 0.28 + srng() * 0.58;
        c.beginPath();
        c.ellipse(px, py, rx, ry, (srng() - 0.5) * 0.6, 0, TWO_PI);
        c.fill();
      }
    });
    c.globalAlpha = 1;
  });

  // Cached soft finger-blended velvety counterpart
  const velvetLayer = getCachedCanvas('soft_pastel_velvet_v1', 320, 200, (c, cw, ch) => {
    c.fillStyle = '#332d2b';
    c.fillRect(0, 0, cw, ch);
    const glows = [
      { x: 0.26, y: 0.34, r: 120, col: 'rgba(104, 86, 146, 0.75)' },
      { x: 0.74, y: 0.68, r: 130, col: 'rgba(68, 108, 152, 0.72)' },
      { x: 0.46, y: 0.52, r: 108, col: 'rgba(238, 128, 150, 0.84)' },
      { x: 0.62, y: 0.45, r: 95, col: 'rgba(246, 174, 108, 0.78)' },
      { x: 0.36, y: 0.56, r: 88, col: 'rgba(222, 184, 236, 0.78)' },
      { x: 0.52, y: 0.49, r: 66, col: 'rgba(254, 236, 198, 0.85)' },
    ];
    for (const g of glows) {
      const rg = c.createRadialGradient(g.x * cw, g.y * ch, 4, g.x * cw, g.y * ch, g.r);
      rg.addColorStop(0, g.col);
      rg.addColorStop(0.6, g.col.replace(/[\d.]+\)$/, '0.32)'));
      rg.addColorStop(1, 'rgba(51, 45, 43, 0)');
      c.fillStyle = rg;
      c.fillRect(0, 0, cw, ch);
    }
    // Delicate dancer tulle silhouette glow
    c.save();
    c.translate(cw * 0.52, ch * 0.52);
    const tutu = c.createRadialGradient(0, 0, 4, 0, 0, 74);
    tutu.addColorStop(0, 'rgba(255, 246, 236, 0.68)');
    tutu.addColorStop(0.55, 'rgba(244, 168, 192, 0.32)');
    tutu.addColorStop(1, 'rgba(244, 168, 192, 0)');
    c.fillStyle = tutu;
    c.beginPath();
    c.ellipse(0, 0, 82, 34, -0.14, 0, TWO_PI);
    c.fill();
    c.restore();
  });

  if (dryBase) ctx.drawImage(dryBase, 0, 0, w, h);

  // Finger-smudge organically feathered blending zone following pointer / smooth figure-8
  const fx = ptr.x * w;
  const fy = ptr.y * h;
  const blendR = Math.min(w, h) * 0.48;

  const smudgeBuf = getCustom(state, 'pastel_smudge_buf', () => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    return c;
  });

  if (velvetLayer && smudgeBuf) {
    const sc = smudgeBuf.getContext('2d');
    const sw = smudgeBuf.width;
    const sh = smudgeBuf.height;
    sc.clearRect(0, 0, sw, sh);
    sc.globalCompositeOperation = 'source-over';
    sc.drawImage(velvetLayer, 0, 0, sw, sh);
    // Feathered soft elliptical smudge mask (zero hard circle edge!)
    sc.globalCompositeOperation = 'destination-in';
    const mx = ptr.x * sw;
    const my = ptr.y * sh;
    const mr = Math.min(sw, sh) * 0.56;
    const mask = sc.createRadialGradient(mx, my, mr * 0.12, mx, my, mr);
    mask.addColorStop(0, 'rgba(0, 0, 0, 0.98)');
    mask.addColorStop(0.45, 'rgba(0, 0, 0, 0.72)');
    mask.addColorStop(0.78, 'rgba(0, 0, 0, 0.24)');
    mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sc.fillStyle = mask;
    sc.fillRect(0, 0, sw, sh);
    sc.globalCompositeOperation = 'source-over';

    ctx.drawImage(smudgeBuf, 0, 0, w, h);
  }

  // Subtle fingertip blend halo & powdery motes
  const rim = ctx.createRadialGradient(fx, fy, 2, fx, fy, blendR * 0.45);
  rim.addColorStop(0, 'rgba(255, 240, 232, 0.2)');
  rim.addColorStop(1, 'rgba(255, 240, 232, 0)');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(fx, fy, blendR * 0.45, 0, TWO_PI);
  ctx.fill();

  const rngMote = mulberry32(551);
  for (let i = 0; i < 24; i++) {
    const a = rngMote() * TWO_PI + t * 0.45;
    const rad = blendR * (0.12 + rngMote() * 0.72);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 226, 200, 0.42)' : 'rgba(244, 166, 198, 0.38)';
    ctx.beginPath();
    ctx.arc(fx + Math.cos(a) * rad, fy + Math.sin(a) * rad, 0.9 + rngMote() * 1.4, 0, TWO_PI);
    ctx.fill();
  }

  drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.14, seed: 55 });
  labelIfFull(ctx, state, w, 'VELOUR SMUDGE', 12, 12, {
    kicker: 'SOFT PASTEL',
    accent: '#f4a261',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 6. alcohol-ink-cellular — 酒精墨水流体边界
// ============================================================================
function drawAlcoholInkCellular(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.25 * Math.cos(t * 0.8), 0.5 + 0.2 * Math.sin(t * 0.95));
  const windAng = Math.atan2(ptr.y - 0.5, ptr.x - 0.5);
  const pulse = (state && state.clickCount ? (state.clickCount % 3) * 0.14 : 0);

  // Glossy bright Yupo synthetic paper surface
  ctx.fillStyle = '#fbfcfa';
  ctx.fillRect(0, 0, w, h);

  // Layered translucent fluid alcohol ink petals pushing against each other
  const lobes = [
    { cx: 0.28, cy: 0.46, rx: 0.34, ry: 0.3, col: 'rgba(16, 138, 128, 0.52)', edge: '#d4af37', seed: 11 },
    { cx: 0.68, cy: 0.42, rx: 0.36, ry: 0.28, col: 'rgba(14, 92, 146, 0.48)', edge: '#e5c158', seed: 23 },
    { cx: 0.48, cy: 0.64, rx: 0.33, ry: 0.27, col: 'rgba(34, 168, 142, 0.46)', edge: '#f3d87d', seed: 37 },
    { cx: 0.54, cy: 0.32, rx: 0.26, ry: 0.22, col: 'rgba(68, 52, 146, 0.36)', edge: '#d9b44a', seed: 51 },
    { cx: 0.36, cy: 0.54, rx: 0.21, ry: 0.18, col: 'rgba(132, 224, 198, 0.45)', edge: '#e8c860', seed: 67 },
    { cx: 0.64, cy: 0.58, rx: 0.22, ry: 0.19, col: 'rgba(18, 68, 118, 0.44)', edge: '#f0d470', seed: 83 },
  ];

  const traceOrganicLobe = (cx, cy, rx, ry, seed, driftX, driftY, ringScale) => {
    const pts = 48;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * TWO_PI;
      const n1 = fbm2D(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4 + t * 0.28, 3, 2.0, 0.5, seed);
      const n2 = Math.sin(a * 3 + seed + t * 0.8) * 0.08;
      const mod = (0.72 + n1 * 0.52 + n2) * ringScale;
      const px = cx + driftX + Math.cos(a) * rx * mod;
      const py = cy + driftY + Math.sin(a) * ry * mod;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  lobes.forEach((lb, idx) => {
    const breath = 0.94 + 0.08 * Math.sin(t * 1.2 + idx * 1.1) + pulse * 0.12;
    const dx = Math.cos(windAng + idx * 0.5) * w * 0.035;
    const dy = Math.sin(windAng + idx * 0.5) * h * 0.035;
    const cx = lb.cx * w;
    const cy = lb.cy * h;
    const rx = lb.rx * w;
    const ry = lb.ry * h;

    // 3 concentric evaporative drying rings (classic alcohol-ink terraced veil)
    for (let ring = 0; ring < 3; ring++) {
      const sc = breath * (1 - ring * 0.18);
      traceOrganicLobe(cx, cy, rx, ry, lb.seed + ring * 3, dx * (1 - ring * 0.25), dy * (1 - ring * 0.25), sc);

      const g = ctx.createRadialGradient(cx + dx * 0.4, cy + dy * 0.4, 2, cx + dx, cy + dy, Math.max(rx, ry) * sc);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      g.addColorStop(0.65, lb.col);
      g.addColorStop(1, lb.col.replace(/[\d.]+\)$/, '0.74)'));
      ctx.fillStyle = g;
      ctx.fill();

      // Precipitated metallic gold vein along drying rim!
      ctx.strokeStyle = ring === 0 ? lb.edge : 'rgba(226, 192, 92, 0.55)';
      ctx.lineWidth = ring === 0 ? 1.8 : 0.95;
      ctx.stroke();
    }
  });

  // Shimmering gold mica dust along cellular boundaries
  const rngG = mulberry32(612);
  for (let i = 0; i < 42; i++) {
    const a = rngG() * TWO_PI + t * 0.18;
    const rad = 0.16 + rngG() * 0.34;
    const gx = w * 0.5 + Math.cos(a) * w * rad;
    const gy = h * 0.5 + Math.sin(a) * h * rad;
    const sparkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 4.5 + i * 2.1));
    ctx.fillStyle = `rgba(252, 226, 128, ${0.75 * sparkle})`;
    ctx.beginPath();
    ctx.arc(gx, gy, 0.9 + sparkle * 1.1, 0, TWO_PI);
    ctx.fill();
  }

  labelIfFull(ctx, state, w, `WIND ${Math.round(((windAng * 180) / Math.PI + 360) % 360)}°`, 12, 12, {
    kicker: 'MARANGONI GOLD VEIN',
    accent: '#d4af37',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 7. cross-hatching-volume — 交叉排线雕琢体块
// ============================================================================
function drawCrossHatchingVolume(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.28 + 0.28 * Math.cos(t * 0.9), 0.26 + 0.14 * Math.sin(t * 0.7));
  // Side-top dramatic studio light vector in 3D
  const lx = (ptr.x - 0.5) * 2.5;
  const ly = (ptr.y - 0.5) * 2.1;
  const lz = 0.72;
  const llen = Math.hypot(lx, ly, lz);
  const L = [lx / llen, ly / llen, lz / llen];

  // Warm cream drawing paper
  ctx.fillStyle = '#f5efe2';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.18, seed: 71 });

  // Ground horizon line
  const floorY = h * 0.77;
  ctx.strokeStyle = 'rgba(28, 25, 22, 0.35)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(w * 0.06, floorY);
  ctx.lineTo(w * 0.94, floorY);
  ctx.stroke();

  const scx = w * 0.4;
  const scy = h * 0.52;
  const sr = Math.min(w, h) * 0.28;

  // Cast shadow hatched ellipse on floor
  const shCx = scx - L[0] * sr * 0.9;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(shCx, floorY + 2, sr * 0.95, sr * 0.22, 0, 0, TWO_PI);
  ctx.clip();
  ctx.strokeStyle = 'rgba(22, 20, 18, 0.65)';
  ctx.lineWidth = 0.85;
  for (let x = shCx - sr * 1.2; x < shCx + sr * 1.2; x += 3.5) {
    ctx.beginPath();
    ctx.moveTo(x - 10, floorY - sr * 0.25);
    ctx.lineTo(x + 12, floorY + sr * 0.3);
    ctx.stroke();
  }
  for (let y = floorY - sr * 0.2; y < floorY + sr * 0.25; y += 3.8) {
    ctx.beginPath();
    ctx.moveTo(shCx - sr, y);
    ctx.lineTo(shCx + sr, y);
    ctx.stroke();
  }
  ctx.restore();

  // Sphere: paper fill + crisp outline + 4 contour-following hatching layers based on N·L
  ctx.fillStyle = '#f7f1e5';
  ctx.beginPath();
  ctx.arc(scx, scy, sr, 0, TWO_PI);
  ctx.fill();

  const drawSphereHatchLayer = (angle, spacing, threshold, alpha) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(scx, scy, sr, 0, TWO_PI);
    ctx.clip();
    ctx.strokeStyle = `rgba(20, 18, 16, ${alpha})`;
    ctx.lineWidth = 0.95;

    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let u = -sr * 1.05; u <= sr * 1.05; u += spacing) {
      let drawing = false;
      ctx.beginPath();
      for (let v = -sr * 1.05; v <= sr * 1.05; v += 3.2) {
        // Slightly curved cross-contour deflection along sphere surface
        const bend = u * 0.22 * (1 - (v * v) / (sr * sr * 1.2));
        const dx = (u + bend) * ca - v * sa;
        const dy = (u + bend) * sa + v * ca;
        const r2 = (dx * dx + dy * dy) / (sr * sr);
        if (r2 >= 0.99) {
          drawing = false;
          continue;
        }
        const nz = Math.sqrt(1 - r2);
        const ndotl = (dx / sr) * L[0] + (dy / sr) * L[1] + nz * L[2];
        const darkness = 1 - clamp(ndotl * 0.78 + 0.14, 0, 1);
        if (darkness >= threshold) {
          if (!drawing) {
            ctx.moveTo(scx + dx, scy + dy);
            drawing = true;
          } else {
            ctx.lineTo(scx + dx, scy + dy);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  drawSphereHatchLayer(0.32, 4.2, 0.2, 0.76);
  drawSphereHatchLayer(-0.48, 4.4, 0.38, 0.8);
  drawSphereHatchLayer(1.12, 4.8, 0.56, 0.84);
  drawSphereHatchLayer(-1.24, 5.0, 0.72, 0.88);

  ctx.strokeStyle = '#191714';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(scx, scy, sr, 0, TWO_PI);
  ctx.stroke();

  // Companion cylinder on right with curved latitude + vertical cross-hatching
  const cx0 = w * 0.72;
  const cw = Math.min(w, h) * 0.26;
  const ch = Math.min(w, h) * 0.44;
  const cyTop = floorY - ch;
  const ry = cw * 0.18;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx0 - cw * 0.5, cyTop);
  ctx.lineTo(cx0 - cw * 0.5, floorY);
  ctx.ellipse(cx0, floorY, cw * 0.5, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx0 + cw * 0.5, cyTop);
  ctx.ellipse(cx0, cyTop, cw * 0.5, ry, 0, 0, TWO_PI);
  ctx.fillStyle = '#f7f1e5';
  ctx.fill();

  // Clip cylinder body
  ctx.beginPath();
  ctx.moveTo(cx0 - cw * 0.5, cyTop);
  ctx.lineTo(cx0 - cw * 0.5, floorY);
  ctx.ellipse(cx0, floorY, cw * 0.5, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx0 + cw * 0.5, cyTop);
  ctx.ellipse(cx0, cyTop, cw * 0.5, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.clip();

  // Vertical hatching columns modulated by cylinder normal
  for (let i = 0; i <= 28; i++) {
    const u = (i / 28) * 2 - 1;
    const nz = Math.sqrt(Math.max(0.01, 1 - u * u));
    const ndotl = u * L[0] + nz * L[2];
    const dark = 1 - clamp(ndotl * 0.78 + 0.14, 0, 1);
    const x = cx0 + u * cw * 0.5;
    if (dark > 0.22) {
      ctx.strokeStyle = `rgba(22, 20, 18, ${clamp(dark * 0.92, 0.4, 0.9)})`;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(x, cyTop - ry);
      ctx.lineTo(x, floorY + ry);
      ctx.stroke();
    }
  }
  // Curved cross-contour rings on dark side
  for (let y = cyTop + 4; y <= floorY + ry; y += 4.5) {
    ctx.beginPath();
    let drawing = false;
    for (let i = 0; i <= 20; i++) {
      const u = (i / 20) * 2 - 1;
      const nz = Math.sqrt(Math.max(0.01, 1 - u * u));
      const dark = 1 - clamp((u * L[0] + nz * L[2]) * 0.78 + 0.14, 0, 1);
      const px = cx0 + u * cw * 0.5;
      const py = y + Math.sqrt(Math.max(0, 1 - u * u)) * ry;
      if (dark > 0.42) {
        if (!drawing) {
          ctx.moveTo(px, py);
          drawing = true;
        } else ctx.lineTo(px, py);
      } else drawing = false;
    }
    ctx.strokeStyle = 'rgba(20, 18, 16, 0.76)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
  ctx.restore();

  // Crisp cylinder ink contour
  ctx.strokeStyle = '#191714';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(cx0, cyTop, cw * 0.5, ry, 0, 0, TWO_PI);
  ctx.moveTo(cx0 - cw * 0.5, cyTop);
  ctx.lineTo(cx0 - cw * 0.5, floorY);
  ctx.ellipse(cx0, floorY, cw * 0.5, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx0 + cw * 0.5, cyTop);
  ctx.stroke();

  labelIfFull(ctx, state, w, '4-LAYER CONTOUR HATCH', 12, 12, {
    kicker: 'PEN & INK',
    accent: '#292524',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 8. stippling-ink-density — 针管笔点画密度明暗
// ============================================================================
function drawStipplingInkDensity(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.54 + 0.22 * Math.cos(t * 0.85), 0.48 + 0.16 * Math.sin(t * 1.1));

  // Cached botanical nautilus shell rendered purely via thousands of ink dots
  const stippleSheet = getCachedCanvas('stipple_nautilus_v1', 360, 225, (c, cw, ch) => {
    c.fillStyle = '#f6f0e2';
    c.fillRect(0, 0, cw, ch);

    // Archival hairline specimen plate frame
    c.strokeStyle = 'rgba(62, 54, 42, 0.25)';
    c.lineWidth = 1;
    c.strokeRect(10, 10, cw - 20, ch - 20);

    const cx = cw * 0.49;
    const cy = ch * 0.52;
    const rng = mulberry32(808);
    c.fillStyle = '#181614';

    // Logarithmic nautilus spiral made strictly of density-modulated dots
    const totalPts = 5200;
    for (let i = 0; i < totalPts; i++) {
      const u = rng();
      const theta = u * TWO_PI * 2.45;
      const baseR = 5.5 * Math.exp(0.245 * theta);
      const tubeR = baseR * 0.42;
      const phi = rng() * TWO_PI;
      // 3D cross-section lighting on the spiral tube
      const nx = Math.cos(phi);
      const ny = Math.sin(phi);
      const nz = Math.sqrt(Math.max(0.05, 1 - Math.pow(rng(), 2)));
      const light = nx * -0.55 + ny * -0.62 + nz * 0.56;
      const chamberStripe = 0.5 + 0.5 * Math.sin(theta * 5.2);
      const density = clamp(0.68 - light * 0.52 + chamberStripe * 0.22, 0.04, 0.96);

      if (rng() < density) {
        const radialOffset = (rng() * 2 - 1) * tubeR;
        const r = baseR + radialOffset * 0.58;
        const px = cx + Math.cos(theta) * r;
        const py = cy + Math.sin(theta) * r * 0.94;
        if (px > 16 && px < cw - 16 && py > 16 && py < ch - 16) {
          const dotR = 0.55 + (density > 0.65 ? 0.35 : 0.15) * rng();
          c.beginPath();
          c.arc(px, py, dotR, 0, TWO_PI);
          c.fill();
        }
      }
    }

    // Subtle stippled cast shadow beneath shell
    for (let i = 0; i < 650; i++) {
      const a = rng() * TWO_PI;
      const dist = Math.sqrt(rng());
      const sx = cx + 8 + Math.cos(a) * 86 * dist;
      const sy = cy + 68 + Math.sin(a) * 16 * dist;
      if (rng() < (1 - dist) * 0.78) {
        c.beginPath();
        c.arc(sx, sy, 0.6, 0, TWO_PI);
        c.fill();
      }
    }
  });

  if (stippleSheet) {
    ctx.drawImage(stippleSheet, 0, 0, w, h);
  }
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.14, seed: 82 });

  // Interactive 2.6x magnifying loupe gliding across the stippled shell
  const lx = ptr.x * w;
  const ly = ptr.y * h;
  const lr = Math.min(w, h) * 0.22;
  const zoom = 2.6;

  if (stippleSheet) {
    ctx.save();
    // Loupe drop shadow
    ctx.shadowColor = 'rgba(24, 20, 14, 0.28)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, TWO_PI);
    ctx.fillStyle = '#faf5e8';
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.clip();
    const srcW = (lr * 2) / zoom;
    const srcH = (lr * 2) / zoom;
    const sx = clamp((lx / w) * stippleSheet.width - srcW * 0.5, 0, stippleSheet.width - srcW);
    const sy = clamp((ly / h) * stippleSheet.height - srcH * 0.5, 0, stippleSheet.height - srcH);
    ctx.drawImage(stippleSheet, sx, sy, srcW, srcH, lx - lr, ly - lr, lr * 2, lr * 2);

    // Subtle glass specular reflection inside loupe
    const gl = ctx.createLinearGradient(lx - lr, ly - lr, lx + lr, ly + lr);
    gl.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    gl.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    gl.addColorStop(1, 'rgba(180, 160, 120, 0.12)');
    ctx.fillStyle = gl;
    ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    ctx.restore();

    // Brass rim
    ctx.strokeStyle = '#6b5537';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 240, 205, 0.65)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(lx, ly, lr - 2, -2.4, -0.8);
    ctx.stroke();
  }

  labelIfFull(ctx, state, w, '0.1mm STIPPLE · 2.6×', 12, 12, {
    kicker: 'BOTANICAL INK',
    accent: '#785a32',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 9. line-weight-hierarchy — 线宽轻重空间层次
// ============================================================================
function drawLineWeightHierarchy(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.46 + 0.3 * Math.sin(t * 0.95 - 1.55), 0.5);
  const splitX = clamp(ptr.x, 0.12, 0.88) * w;

  ctx.fillStyle = '#f8f5ee';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.12, seed: 94 });

  // Draw overlapping still-life (teapot + cube + sphere) with either flat uniform wire or modulated line weight
  const drawStillLife = (modulated) => {
    const cx = w * 0.5;
    const cy = h * 0.56;
    const sc = Math.min(w, h) * 0.0044;

    const stroke = (pathFn, lw, col = '#1a1917') => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = modulated ? lw : 1.15;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pathFn();
      ctx.stroke();
      ctx.restore();
    };

    // Table hairline
    stroke(() => {
      ctx.moveTo(w * 0.08, cy + 44 * sc);
      ctx.lineTo(w * 0.92, cy + 44 * sc);
    }, 0.85, modulated ? 'rgba(26,25,23,0.42)' : '#1a1917');

    // Back Cube (slightly lighter foreground depth)
    const bx = cx - 42 * sc;
    const by = cy - 4 * sc;
    // Fill to cleanly occlude behind
    ctx.fillStyle = '#f8f5ee';
    ctx.beginPath();
    ctx.moveTo(bx - 30 * sc, by - 22 * sc);
    ctx.lineTo(bx + 10 * sc, by - 38 * sc);
    ctx.lineTo(bx + 42 * sc, by - 18 * sc);
    ctx.lineTo(bx + 42 * sc, by + 34 * sc);
    ctx.lineTo(bx + 4 * sc, by + 48 * sc);
    ctx.lineTo(bx - 30 * sc, by + 26 * sc);
    ctx.closePath();
    ctx.fill();

    // Outer silhouette of cube (heavy!)
    stroke(() => {
      ctx.moveTo(bx - 30 * sc, by - 22 * sc);
      ctx.lineTo(bx + 10 * sc, by - 38 * sc);
      ctx.lineTo(bx + 42 * sc, by - 18 * sc);
      ctx.lineTo(bx + 42 * sc, by + 34 * sc);
      ctx.lineTo(bx + 4 * sc, by + 48 * sc);
      ctx.lineTo(bx - 30 * sc, by + 26 * sc);
      ctx.closePath();
    }, 2.4);
    // Heavy shadowed bottom contact edge
    stroke(() => {
      ctx.moveTo(bx - 30 * sc, by + 26 * sc);
      ctx.lineTo(bx + 4 * sc, by + 48 * sc);
      ctx.lineTo(bx + 42 * sc, by + 34 * sc);
    }, 3.6);
    // Interior cube ridges (whisper thin!)
    stroke(() => {
      ctx.moveTo(bx - 30 * sc, by - 22 * sc);
      ctx.lineTo(bx + 4 * sc, by - 4 * sc);
      ctx.lineTo(bx + 42 * sc, by - 18 * sc);
      ctx.moveTo(bx + 4 * sc, by - 4 * sc);
      ctx.lineTo(bx + 4 * sc, by + 48 * sc);
    }, 0.75, modulated ? 'rgba(26,25,23,0.65)' : '#1a1917');

    // Foreground Teapot (boldest outer silhouette + delicate lid & handle inner seams)
    const tx = cx + 22 * sc;
    const ty = cy + 8 * sc;
    ctx.fillStyle = '#f8f5ee';
    ctx.beginPath();
    ctx.ellipse(tx, ty, 38 * sc, 31 * sc, 0, 0, TWO_PI);
    ctx.fill();

    // Spout
    stroke(() => {
      ctx.moveTo(tx - 33 * sc, ty + 6 * sc);
      ctx.bezierCurveTo(tx - 54 * sc, ty - 2 * sc, tx - 56 * sc, ty - 22 * sc, tx - 64 * sc, ty - 26 * sc);
      ctx.lineTo(tx - 56 * sc, ty - 30 * sc);
      ctx.bezierCurveTo(tx - 46 * sc, ty - 22 * sc, tx - 44 * sc, ty - 8 * sc, tx - 30 * sc, ty - 12 * sc);
    }, 2.5);
    // Handle
    stroke(() => {
      ctx.moveTo(tx + 34 * sc, ty - 14 * sc);
      ctx.bezierCurveTo(tx + 62 * sc, ty - 24 * sc, tx + 64 * sc, ty + 18 * sc, tx + 32 * sc, ty + 16 * sc);
    }, 3.1);
    stroke(() => {
      ctx.moveTo(tx + 36 * sc, ty - 8 * sc);
      ctx.bezierCurveTo(tx + 54 * sc, ty - 14 * sc, tx + 54 * sc, ty + 10 * sc, tx + 33 * sc, ty + 10 * sc);
    }, 1.0);

    // Teapot body: light upper rim vs heavy shadowed lower curve!
    stroke(() => {
      ctx.arc(tx, ty, 34 * sc, Math.PI * 1.05, Math.PI * 1.95);
    }, 1.35);
    stroke(() => {
      ctx.arc(tx, ty, 34 * sc, -0.05, Math.PI * 1.05);
    }, 3.4);
    // Extra deep ground-contact occlusion stroke
    stroke(() => {
      ctx.arc(tx, ty, 34 * sc, Math.PI * 0.28, Math.PI * 0.78);
    }, 4.5);

    // Delicate inner lid & decorative contour lines
    stroke(() => {
      ctx.ellipse(tx, ty - 26 * sc, 18 * sc, 5.5 * sc, 0, 0, TWO_PI);
      ctx.moveTo(tx - 5 * sc, ty - 32 * sc);
      ctx.arc(tx, ty - 34 * sc, 5.5 * sc, 0, TWO_PI);
    }, 1.2);
    stroke(() => {
      ctx.ellipse(tx, ty + 2 * sc, 32 * sc, 8 * sc, 0, 0.15, Math.PI - 0.15);
    }, 0.65, modulated ? 'rgba(26,25,23,0.45)' : '#1a1917');
  };

  // Left side: uniform monotone wireframe
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  drawStillLife(false);
  ctx.restore();

  // Right side: hierarchical modulated line weight
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  // Subtle cool drafting tint on right half to clarify split
  ctx.fillStyle = 'rgba(235, 242, 248, 0.25)';
  ctx.fillRect(splitX, 0, w - splitX, h);
  drawStillLife(true);
  ctx.restore();

  // Interactive divider bar
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, h);
  ctx.stroke();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(splitX, h * 0.5, 5, 0, TWO_PI);
  ctx.fill();

  labelIfFull(ctx, state, w, 'FLAT 1.1px', 12, 12, { dark: false, fontSize: 9, pill: true });
  labelIfFull(ctx, state, w, 'HIERARCHY 0.6–4.5px', w - 12, 12, {
    align: 'right',
    accent: '#d97706',
    dark: false,
    fontSize: 9,
    pill: true,
  });
}

// ============================================================================
// 10. ligne-claire-clean — 清线派等宽平涂
// ============================================================================
function drawLigneClaireClean(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.34 * Math.sin(t * 0.85), 0.45);
  const showShadow = state && state.clickCount % 2 === 1 ? false : true;
  const sunShift = lerp(-0.32, 0.36, ptr.x);
  const lw = Math.max(1.5, Math.min(w, h) * 0.0085);

  // Pure flat sky (zero gradient — authentic Hergé Ligne Claire)
  ctx.fillStyle = '#9fd3e8';
  ctx.fillRect(0, 0, w, h * 0.68);
  // Flat sea strip
  ctx.fillStyle = '#4f9ec4';
  ctx.fillRect(0, h * 0.62, w, h * 0.14);
  // Flat warm cobblestone pier
  ctx.fillStyle = '#e9dcc5';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  const inkStroke = (fillCol, pathFn) => {
    ctx.beginPath();
    pathFn();
    if (fillCol) {
      ctx.fillStyle = fillCol;
      ctx.fill();
    }
    ctx.strokeStyle = '#141311';
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  // Stylized flat clouds drifting gently
  const cloudShift = (t * 8) % (w + 90);
  const drawCloud = (cx, cy, s) => {
    inkStroke('#fcfaf2', () => {
      ctx.moveTo(cx - 26 * s, cy + 8 * s);
      ctx.arc(cx - 14 * s, cy + 2 * s, 12 * s, Math.PI * 0.7, Math.PI * 1.9);
      ctx.arc(cx + 2 * s, cy - 4 * s, 15 * s, Math.PI * 1.05, Math.PI * 1.95);
      ctx.arc(cx + 18 * s, cy + 2 * s, 10 * s, Math.PI * 1.2, Math.PI * 0.3);
      ctx.closePath();
    });
  };
  drawCloud(((w * 0.22 + cloudShift) % (w + 80)) - 40, h * 0.2, 0.95);
  drawCloud(((w * 0.74 + cloudShift * 0.7) % (w + 80)) - 40, h * 0.16, 0.72);

  // Pier horizon ink lines
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(w, h * 0.62);
  ctx.moveTo(0, h * 0.72);
  ctx.lineTo(w, h * 0.72);
  ctx.stroke();

  // Hard geometric cast shadows on the pier (flat crisp shadow color)
  if (showShadow) {
    ctx.fillStyle = '#c4b192';
    // Lighthouse shadow
    ctx.beginPath();
    ctx.moveTo(w * 0.17, h * 0.74);
    ctx.lineTo(w * 0.29, h * 0.74);
    ctx.lineTo(w * (0.29 + sunShift * 0.52), h * 0.96);
    ctx.lineTo(w * (0.17 + sunShift * 0.42), h * 0.96);
    ctx.closePath();
    ctx.fill();

    // House shadow
    ctx.beginPath();
    ctx.moveTo(w * 0.56, h * 0.75);
    ctx.lineTo(w * 0.88, h * 0.75);
    ctx.lineTo(w * (0.88 + sunShift * 0.35), h * 0.91);
    ctx.lineTo(w * (0.56 + sunShift * 0.35), h * 0.91);
    ctx.closePath();
    ctx.fill();
  }

  // Striped Lighthouse (red & cream bands)
  const lhX = w * 0.23;
  const lhBot = h * 0.74;
  const lhTop = h * 0.24;
  inkStroke('#faf5e8', () => {
    ctx.moveTo(lhX - w * 0.055, lhBot);
    ctx.lineTo(lhX - w * 0.032, lhTop + h * 0.1);
    ctx.lineTo(lhX + w * 0.032, lhTop + h * 0.1);
    ctx.lineTo(lhX + w * 0.055, lhBot);
    ctx.closePath();
  });
  // Red stripe bands
  for (const band of [0.3, 0.66]) {
    const y0 = lerp(lhTop + h * 0.1, lhBot, band);
    const y1 = lerp(lhTop + h * 0.1, lhBot, band + 0.16);
    const w0 = lerp(w * 0.032, w * 0.055, band);
    const w1 = lerp(w * 0.032, w * 0.055, band + 0.16);
    inkStroke('#d84a38', () => {
      ctx.moveTo(lhX - w0, y0);
      ctx.lineTo(lhX + w0, y0);
      ctx.lineTo(lhX + w1, y1);
      ctx.lineTo(lhX - w1, y1);
      ctx.closePath();
    });
  }
  // Lantern room & cupola
  inkStroke('#f5c842', () => {
    ctx.rect(lhX - w * 0.03, lhTop + h * 0.02, w * 0.06, h * 0.08);
  });
  inkStroke('#d84a38', () => {
    ctx.moveTo(lhX - w * 0.036, lhTop + h * 0.02);
    ctx.lineTo(lhX, lhTop - h * 0.045);
    ctx.lineTo(lhX + w * 0.036, lhTop + h * 0.02);
    ctx.closePath();
  });

  // European cafe building on right
  const bx = w * 0.57;
  const bw = w * 0.31;
  const by = h * 0.39;
  const bh = h * 0.36;
  inkStroke('#f2d6a2', () => ctx.rect(bx, by, bw, bh));
  // Terracotta pitched roof
  inkStroke('#c8553d', () => {
    ctx.moveTo(bx - w * 0.02, by);
    ctx.lineTo(bx + bw * 0.5, by - h * 0.12);
    ctx.lineTo(bx + bw + w * 0.02, by);
    ctx.closePath();
  });
  // Crisp shuttered windows & blue-white striped awning
  inkStroke('#3772a8', () => ctx.rect(bx + bw * 0.14, by + bh * 0.16, bw * 0.24, bh * 0.26));
  inkStroke('#3772a8', () => ctx.rect(bx + bw * 0.62, by + bh * 0.16, bw * 0.24, bh * 0.26));
  for (let s = 0; s < 5; s++) {
    inkStroke(s % 2 === 0 ? '#d84a38' : '#fcfaf2', () => {
      ctx.rect(bx + (bw * s) / 5, by + bh * 0.55, bw / 5, bh * 0.15);
    });
  }
  // Vintage mustard roadster cruising gently along pier
  const carX = w * (0.34 + 0.11 * Math.sin(t * 0.9));
  const carY = h * 0.77;
  if (showShadow) {
    ctx.fillStyle = '#b49f80';
    ctx.beginPath();
    ctx.ellipse(carX + w * 0.08 + sunShift * 12, carY + h * 0.095, w * 0.1, h * 0.024, 0, 0, TWO_PI);
    ctx.fill();
  }
  inkStroke('#eab308', () => {
    ctx.moveTo(carX, carY + h * 0.07);
    ctx.lineTo(carX + w * 0.015, carY + h * 0.02);
    ctx.lineTo(carX + w * 0.055, carY + h * 0.02);
    ctx.lineTo(carX + w * 0.075, carY - h * 0.03);
    ctx.lineTo(carX + w * 0.13, carY - h * 0.03);
    ctx.lineTo(carX + w * 0.145, carY + h * 0.02);
    ctx.lineTo(carX + w * 0.17, carY + h * 0.03);
    ctx.lineTo(carX + w * 0.17, carY + h * 0.07);
    ctx.closePath();
  });
  inkStroke('#d8f0fa', () => {
    ctx.moveTo(carX + w * 0.065, carY + h * 0.02);
    ctx.lineTo(carX + w * 0.08, carY - h * 0.02);
    ctx.lineTo(carX + w * 0.125, carY - h * 0.02);
    ctx.lineTo(carX + w * 0.135, carY + h * 0.02);
    ctx.closePath();
  });
  for (const wx of [carX + w * 0.038, carX + w * 0.132]) {
    inkStroke('#2b2927', () => ctx.arc(wx, carY + h * 0.074, h * 0.032, 0, TWO_PI));
    inkStroke('#faf5e8', () => ctx.arc(wx, carY + h * 0.074, h * 0.013, 0, TWO_PI));
  }

  labelIfFull(ctx, state, w, showShadow ? 'FLAT + HARD SHADOW' : 'SHADOW OFF', 12, 12, {
    kicker: 'LIGNE CLAIRE',
    accent: '#d84a38',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 11. risograph-misregistration — 孔版印刷套色错位
// ============================================================================
function drawRisographMisregistration(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.36 * Math.cos(t * 1.05), 0.5 + 0.32 * Math.sin(t * 0.8));
  // 1–5 px authentic mechanical drum misregistration offset
  const ox = (ptr.x - 0.5) * 11;
  const oy = (ptr.y - 0.5) * 9;

  // Warm uncoated cream zine paper
  ctx.fillStyle = '#f6efe2';
  ctx.fillRect(0, 0, w, h);

  // Cached fine stochastic soy-ink stencil grain
  const risoGrain = getCachedCanvas('riso_grain_v1', 128, 128, (c, cw, ch) => {
    const rng = mulberry32(1111);
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = rng() > 0.45 ? 'rgba(246, 239, 226, 0.32)' : 'rgba(28, 22, 18, 0.07)';
      c.fillRect(rng() * cw, rng() * ch, 1.3, 1.3);
    }
  });

  // Helper to draw each translucent soy-ink drum plate with multiply blend
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  // Plate 1: Sunflower Yellow (#ffe200) — sun disc, geometric arch & leaves
  ctx.save();
  ctx.translate(-ox * 0.85, -oy * 0.7);
  ctx.fillStyle = 'rgba(255, 220, 0, 0.88)';
  ctx.beginPath();
  ctx.arc(w * 0.34, h * 0.35, Math.min(w, h) * 0.23, 0, TWO_PI);
  ctx.fill();
  // Botanical leaves behind vase
  ctx.beginPath();
  ctx.ellipse(w * 0.58, h * 0.34, w * 0.07, h * 0.16, -0.35, 0, TWO_PI);
  ctx.ellipse(w * 0.72, h * 0.42, w * 0.06, h * 0.15, 0.42, 0, TWO_PI);
  ctx.fill();
  // Checkered tabletop stripe
  ctx.fillRect(w * 0.08, h * 0.74, w * 0.84, h * 0.16);
  ctx.restore();

  // Plate 2: Fluorescent Pink (#ff48b0) — bold vase silhouette, flower blooms & graphic sun overlap
  ctx.save();
  ctx.translate(ox, -oy * 0.45);
  ctx.fillStyle = 'rgba(255, 72, 172, 0.84)';
  // Graphic sun overlap creates vibrant Riso orange!
  ctx.beginPath();
  ctx.arc(w * 0.42, h * 0.39, Math.min(w, h) * 0.17, 0, TWO_PI);
  ctx.fill();
  // Vase body
  ctx.beginPath();
  ctx.moveTo(w * 0.56, h * 0.52);
  ctx.bezierCurveTo(w * 0.48, h * 0.62, w * 0.51, h * 0.82, w * 0.58, h * 0.84);
  ctx.lineTo(w * 0.72, h * 0.84);
  ctx.bezierCurveTo(w * 0.79, h * 0.82, w * 0.82, h * 0.62, w * 0.74, h * 0.52);
  ctx.closePath();
  ctx.fill();
  // Top petal dots
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(w * (0.58 + i * 0.055), h * (0.24 + (i % 2) * 0.07), Math.min(w, h) * 0.055, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();

  // Plate 3: Federal Blue (#355698) — botanical stems, stripes & overlapping vase shadow -> deep violet + forest green!
  ctx.save();
  ctx.translate(-ox * 0.4, oy);
  ctx.fillStyle = 'rgba(53, 86, 152, 0.86)';
  ctx.strokeStyle = 'rgba(53, 86, 152, 0.86)';
  ctx.lineWidth = 3.2;
  // Stems & foliage overlapping yellow -> instant Riso emerald green!
  ctx.beginPath();
  ctx.ellipse(w * 0.61, h * 0.36, w * 0.055, h * 0.14, -0.35, 0, TWO_PI);
  ctx.ellipse(w * 0.7, h * 0.43, w * 0.05, h * 0.13, 0.42, 0, TWO_PI);
  ctx.fill();
  // Geometric shadow cut on right half of vase -> rich Riso purple!
  ctx.beginPath();
  ctx.moveTo(w * 0.65, h * 0.52);
  ctx.lineTo(w * 0.74, h * 0.52);
  ctx.bezierCurveTo(w * 0.82, h * 0.62, w * 0.79, h * 0.82, w * 0.72, h * 0.84);
  ctx.lineTo(w * 0.65, h * 0.84);
  ctx.closePath();
  ctx.fill();
  // Bold horizontal zine bands
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(w * 0.12, h * (0.64 + i * 0.048), w * 0.32, h * 0.022);
  }
  ctx.restore();
  ctx.restore();

  // Overlay authentic riso halftone grain punch-through
  if (risoGrain) {
    const pat = ctx.createPattern(risoGrain, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // Tiny registration crop marks in corners
  ctx.strokeStyle = 'rgba(42, 38, 34, 0.42)';
  ctx.lineWidth = 0.8;
  for (const [cx, cy] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) {
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 5, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.stroke();
  }

  const shiftPx = Math.hypot(ox, oy).toFixed(1);
  labelIfFull(ctx, state, w, `OFFSET ${shiftPx}px`, 12, 12, {
    kicker: 'RISO 3-DRUM',
    accent: '#ff48b0',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 12. linocut-gouge-chatter — 麻胶版画留刀噪纹
// ============================================================================
function drawLinocutGougeChatter(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.3 * Math.cos(t * 0.9), 0.42 + 0.16 * Math.sin(t * 0.8));

  // Cream heavy relief printmaking paper
  ctx.fillStyle = '#f3ebdc';
  ctx.fillRect(0, 0, w, h);

  const pad = Math.min(w, h) * 0.06;
  const bx = pad;
  const by = pad;
  const bw = w - pad * 2;
  const bh = h - pad * 2;

  // Heavy matte-black carved linoleum block border & base
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();

  // Sky carved away to cream paper with rhythmic concentric U-gouge chatter slivers
  const moonX = bx + bw * 0.68;
  const moonY = by + bh * 0.3;
  const angleBias = (ptr.x - 0.5) * 0.35;

  // Upper sky cream with hand-carved black chatter marks radiating around moon
  const rng = mulberry32(1212);
  ctx.strokeStyle = '#181614';
  ctx.lineCap = 'round';
  for (let ring = 0; ring < 9; ring++) {
    const rad = Math.min(bw, bh) * (0.16 + ring * 0.085);
    const segs = 12 + ring * 4;
    for (let s = 0; s < segs; s++) {
      if (rng() < 0.32) continue;
      const a0 = (s / segs) * TWO_PI + angleBias + (rng() - 0.5) * 0.12;
      const arcLen = (0.09 + rng() * 0.14) * (1 - ring * 0.03);
      const pulse = 1 + 0.18 * Math.sin(t * 2.1 + ring + s * 0.7);
      ctx.lineWidth = (1.1 + rng() * 2.1) * pulse;
      ctx.beginPath();
      ctx.arc(moonX, moonY, rad + (rng() - 0.5) * 3.5, a0, a0 + arcLen);
      ctx.stroke();
    }
  }

  // Bold solid black carved mountain & pine silhouette
  ctx.fillStyle = '#181614';
  ctx.beginPath();
  ctx.moveTo(bx, by + bh);
  ctx.lineTo(bx, by + bh * 0.58);
  ctx.lineTo(bx + bw * 0.24, by + bh * 0.36);
  ctx.lineTo(bx + bw * 0.47, by + bh * 0.56);
  ctx.lineTo(bx + bw * 0.76, by + bh * 0.42);
  ctx.lineTo(bx + bw, by + bh * 0.6);
  ctx.lineTo(bx + bw, by + bh);
  ctx.closePath();
  ctx.fill();

  // Carved white U-gouge directional ridges & snow cuts inside the black mountain!
  ctx.strokeStyle = '#f3ebdc';
  ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const u = i / 41;
    const gx = bx + bw * (0.04 + u * 0.92);
    const slopeY = u < 0.47
      ? lerp(by + bh * 0.62, by + bh * 0.42, 1 - Math.abs(u - 0.24) / 0.24)
      : lerp(by + bh * 0.64, by + bh * 0.47, 1 - Math.abs(u - 0.76) / 0.24);
    const len = bh * (0.14 + (i % 4) * 0.055);
    const tilt = (u < 0.24 || (u > 0.47 && u < 0.76) ? -0.45 : 0.48) + angleBias * 0.4;
    ctx.lineWidth = 2.0 + (i % 3) * 0.9;
    ctx.beginPath();
    ctx.moveTo(gx, slopeY + 4);
    ctx.quadraticCurveTo(gx + Math.sin(tilt) * len * 0.5, slopeY + len * 0.55, gx + Math.sin(tilt) * len, slopeY + len);
    ctx.stroke();
  }

  // Carved white crescent moon & soaring black bird
  ctx.fillStyle = '#181614';
  ctx.beginPath();
  ctx.arc(moonX, moonY, Math.min(bw, bh) * 0.115, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#f3ebdc';
  ctx.beginPath();
  ctx.arc(moonX + Math.min(bw, bh) * 0.036, moonY - Math.min(bw, bh) * 0.015, Math.min(bw, bh) * 0.095, 0, TWO_PI);
  ctx.fill();

  // Interactive gouge stroke ripple near pointer
  const px = ptr.x * w;
  const py = ptr.y * h;
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(px, py, 10 + 3 * Math.sin(t * 3), -0.6 + angleBias, 1.3 + angleBias);
  ctx.stroke();

  // Rough ink-block frame border
  ctx.strokeStyle = '#181614';
  ctx.lineWidth = 5;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.restore();

  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.16, seed: 125 });
  labelIfFull(ctx, state, w, 'U-GOUGE CHATTER', 14, 14, {
    kicker: 'LINOCUT RELIEF',
    accent: '#181614',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 13. copperplate-engraving — 铜版雕刻精密线网
// ============================================================================
function drawCopperplateEngraving(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.34 * Math.sin(t * 0.9), 0.5 + 0.25 * Math.cos(t * 0.7));
  // Line density pitch controlled by pointer Y / gentle modulation
  const spacing = lerp(3.4, 6.2, ptr.y);
  const lightX = (ptr.x - 0.5) * 1.9;

  // Ivory rag etching paper with debossed plate mark
  ctx.fillStyle = '#f4eedf';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.15, seed: 131 });

  const pm = Math.min(w, h) * 0.065;
  ctx.strokeStyle = 'rgba(130, 118, 96, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(pm, pm, w - pm * 2, h - pm * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.strokeRect(pm + 1.2, pm + 1.2, w - pm * 2 - 2.4, h - pm * 2 - 2.4);

  // Classical baroque urn / medallion engraved via tapered swelling parallel curves (banknote intaglio style)
  const cx = w * 0.5;
  const cy = h * 0.51;
  const rx = Math.min(w, h) * 0.34;
  const ry = Math.min(w, h) * 0.37;

  const ink = '#172924'; // Classic banknote deep intaglio forest-black

  // Background horizontal delicate fine engraved guilloché sky lines
  ctx.strokeStyle = 'rgba(23, 41, 36, 0.26)';
  ctx.lineWidth = 0.65;
  for (let y = pm + 8; y < h - pm - 8; y += spacing * 1.15) {
    ctx.beginPath();
    for (let x = pm + 8; x <= w - pm - 8; x += 10) {
      const wave = Math.sin(x * 0.045 + y * 0.02) * 1.4;
      if (x === pm + 8) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Classical sphere/medallion body cleared to paper then filled with swelling burin strokes
  ctx.fillStyle = '#f4eedf';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
  ctx.clip();

  // Horizontal undulating contour engraving lines that taper sharply at both ends & swell thick in shadow!
  const steps = 44;
  for (let y = cy - ry - spacing; y <= cy + ry + spacing; y += spacing) {
    const yn = (y - cy) / ry;
    if (Math.abs(yn) >= 0.99) continue;
    const halfW = Math.sqrt(1 - yn * yn) * rx;
    // Draw variable-width burin line as a sleek filled ribbon!
    const topPts = [];
    const botPts = [];
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * 2 - 1; // -1..1
      const px = cx + u * halfW;
      // 3D sphere latitude bow
      const bow = yn * Math.sqrt(Math.max(0, 1 - u * u)) * ry * 0.16;
      const py = y + bow;

      const nx = (px - cx) / rx;
      const ny = (py - cy) / ry;
      const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
      const ndotl = nx * lightX + ny * -0.45 + nz * 0.85;
      const darkness = clamp(1 - (ndotl * 0.78 + 0.25), 0.04, 1);

      // Authentic burin taper: razor sharp at ends (u -> ±1), full swell inside shadow
      const endTaper = Math.sin(((i / steps) * Math.PI));
      const halfThick = (0.18 + darkness * spacing * 0.36) * Math.pow(endTaper, 0.38);
      topPts.push([px, py - halfThick]);
      botPts.push([px, py + halfThick]);
    }
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
    for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle lozenge secondary cross-burin lines strictly in deepest core shadow
  ctx.strokeStyle = 'rgba(23, 41, 36, 0.72)';
  ctx.lineWidth = 0.75;
  for (let x = cx - rx * 1.4; x <= cx + rx * 1.4; x += spacing * 1.35) {
    ctx.beginPath();
    let drawing = false;
    for (let y = cy - ry; y <= cy + ry; y += 3.5) {
      const px = x + (y - cy) * 0.42;
      const nx = (px - cx) / rx;
      const ny = (y - cy) / ry;
      const r2 = nx * nx + ny * ny;
      if (r2 >= 0.98) {
        drawing = false;
        continue;
      }
      const nz = Math.sqrt(1 - r2);
      const dark = 1 - clamp((nx * lightX + ny * -0.45 + nz * 0.85) * 0.78 + 0.25, 0, 1);
      if (dark > 0.62) {
        if (!drawing) {
          ctx.moveTo(px, y);
          drawing = true;
        } else ctx.lineTo(px, y);
      } else drawing = false;
    }
    ctx.stroke();
  }
  ctx.restore();

  // Crisp double banknote medallion border
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
  ctx.stroke();
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 4, ry + 4, 0, 0, TWO_PI);
  ctx.stroke();

  labelIfFull(ctx, state, w, `PITCH ${spacing.toFixed(1)}px`, 12, 12, {
    kicker: 'BURIN INTAGLIO',
    accent: '#172924',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 14. mezzotint-velvet-dark — 美柔汀黑底刮亮
// ============================================================================
function drawMezzotintVelvetDark(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.52 + 0.2 * Math.cos(t * 0.85), 0.44 + 0.12 * Math.sin(t * 1.1));

  // Cached velvet-black rocked copper plate micro-burr grain
  const burrTile = getCachedCanvas('mezzotint_burr_v1', 160, 160, (c, cw, ch) => {
    const img = c.createImageData(cw, ch);
    const d = img.data;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        // Crossed diagonal rocker tooth micro-grid + fine velvet noise
        const r1 = Math.sin((x + y) * 1.35) * 0.5 + 0.5;
        const r2 = Math.sin((x - y) * 1.35) * 0.5 + 0.5;
        const n = hash2D(x, y, 144);
        const v = Math.round(6 + (r1 * r2 * 10 + n * 16));
        const idx = (y * cw + x) * 4;
        d[idx] = v;
        d[idx + 1] = Math.max(4, v - 1);
        d[idx + 2] = Math.max(4, v - 2);
        d[idx + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });

  if (burrTile) {
    const pat = ctx.createPattern(burrTile, 'repeat');
    ctx.fillStyle = pat || '#0b0a09';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#0b0a09';
    ctx.fillRect(0, 0, w, h);
  }

  // Zero outlines! Purely burnished/scraped velvet tonal light from black to ivory
  const flicker = 1 + 0.07 * Math.sin(t * 5.2) + 0.04 * Math.cos(t * 8.7);
  const candleX = w * 0.42;
  const candleY = h * 0.4;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Ambient burnished candle aura (soft continuous mezzotone gradient)
  const aura = ctx.createRadialGradient(candleX, candleY, 2, candleX, candleY, Math.min(w, h) * 0.62 * flicker);
  aura.addColorStop(0, 'rgba(255, 248, 232, 0.88)');
  aura.addColorStop(0.14, 'rgba(235, 214, 178, 0.44)');
  aura.addColorStop(0.42, 'rgba(148, 134, 114, 0.16)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  // Softly burnished candle wax cylinder (no hard lines!)
  const waxGrad = ctx.createLinearGradient(candleX - 16, candleY, candleX + 16, candleY);
  waxGrad.addColorStop(0, 'rgba(255,244,224,0)');
  waxGrad.addColorStop(0.32, 'rgba(186,174,154,0.34)');
  waxGrad.addColorStop(0.55, 'rgba(242,232,212,0.58)');
  waxGrad.addColorStop(0.85, 'rgba(92,84,74,0.18)');
  waxGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = waxGrad;
  ctx.fillRect(candleX - 16, candleY + 12, 32, h * 0.42);

  // Burnished glowing flame teardrop
  const flameH = Math.min(w, h) * 0.12 * flicker;
  const fg = ctx.createRadialGradient(candleX, candleY + 2, 1, candleX, candleY - 4, flameH);
  fg.addColorStop(0, 'rgba(255, 254, 246, 0.98)');
  fg.addColorStop(0.4, 'rgba(252, 232, 186, 0.68)');
  fg.addColorStop(1, 'rgba(255, 210, 140, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(candleX + Math.sin(t * 4.2) * 1.5, candleY - 2, flameH * 0.36, flameH, 0, 0, TWO_PI);
  ctx.fill();

  // Companion still-life porcelain pear on right emerging purely via soft burnished highlight crescent
  const px = w * 0.67;
  const py = h * 0.66;
  const pr = Math.min(w, h) * 0.17;
  const pearGlow = ctx.createRadialGradient(px - pr * 0.48, py - pr * 0.25, 2, px, py, pr * 1.15);
  pearGlow.addColorStop(0, 'rgba(246, 238, 224, 0.82)');
  pearGlow.addColorStop(0.38, 'rgba(176, 166, 150, 0.36)');
  pearGlow.addColorStop(0.75, 'rgba(68, 62, 56, 0.1)');
  pearGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = pearGlow;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TWO_PI);
  ctx.fill();

  // Interactive scraper/burnisher polish glow under pointer
  const bx = ptr.x * w;
  const by = ptr.y * h;
  const burnish = ctx.createRadialGradient(bx, by, 1, bx, by, Math.min(w, h) * 0.22);
  burnish.addColorStop(0, 'rgba(244, 236, 218, 0.46)');
  burnish.addColorStop(0.5, 'rgba(182, 170, 150, 0.15)');
  burnish.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = burnish;
  ctx.beginPath();
  ctx.arc(bx, by, Math.min(w, h) * 0.22, 0, TWO_PI);
  ctx.fill();

  ctx.restore();

  // Re-overlay micro-velvet burr subtly so highlights still feel printed from copper grain
  if (burrTile) {
    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.globalCompositeOperation = 'multiply';
    const pat = ctx.createPattern(burrTile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  labelIfFull(ctx, state, w, 'BURNISH DARK → LIGHT', 12, 12, {
    kicker: 'MEZZOTINT VELVET',
    accent: '#fde68a',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 15. screenprint-flat-stencil — 丝网印刷高饱和平印
// ============================================================================
function drawScreenprintFlatStencil(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5, 0.5);
  // Click cycles: 0=full 4-layer animated pull, 1=Yellow plate, 2=Red plate, 3=Blue plate, 4=Black key plate
  const plateMode = state ? state.clickCount % 5 : 0;

  // Heavy archival white poster card
  ctx.fillStyle = '#f8f5ee';
  ctx.fillRect(0, 0, w, h);

  const pad = Math.min(w, h) * 0.06;
  const px = pad;
  const py = pad;
  const pw = w - pad * 2;
  const ph = h - pad * 2;

  // Fine woven silk mesh overlay tile
  const meshTile = getCachedCanvas('screenprint_mesh_v1', 32, 32, (c, cw, ch) => {
    c.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    c.lineWidth = 0.6;
    for (let i = 0; i < cw; i += 4) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, ch);
      c.moveTo(0, i);
      c.lineTo(cw, i);
      c.stroke();
    }
  });

  // Animated 4-stage squeegee progression over 6s loop
  const cycle = (t * 0.68) % 4.4;
  const showLayer = (idx) => {
    if (plateMode === 0) return clamp(cycle - idx * 0.85, 0, 1);
    return plateMode === idx + 1 ? 1 : 0;
  };

  const drawLayerClipped = (prog, drawFn) => {
    if (prog <= 0.01) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph * easeInOutCubic(prog));
    ctx.clip();
    drawFn();
    ctx.restore();
  };

  // Layer 1: Vivid Opaque Cadmium Yellow
  drawLayerClipped(showLayer(0), () => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(px, py, pw, ph);
  });

  // Layer 2: Opaque Pop Vermilion Red (sunburst & bold geometric wave)
  drawLayerClipped(showLayer(1), () => {
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.arc(px + pw * 0.36, py + ph * 0.44, Math.min(pw, ph) * 0.34, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px, py + ph * 0.68);
    ctx.bezierCurveTo(px + pw * 0.3, py + ph * 0.54, px + pw * 0.62, py + ph * 0.86, px + pw, py + ph * 0.64);
    ctx.lineTo(px + pw, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.closePath();
    ctx.fill();
  });

  // Layer 3: Opaque Cobalt Blue (crisp sharp-edge cutout blocks + pop arc)
  drawLayerClipped(showLayer(2), () => {
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(px + pw * 0.68, py + ph * 0.46, Math.min(pw, ph) * 0.26, 0, TWO_PI);
    ctx.fill();
    // Crisp bold stripe grid
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(px + pw * 0.08, py + ph * (0.14 + i * 0.09), pw * 0.34, ph * 0.045);
    }
  });

  // Layer 4: Opaque Deep Carbon Black Key Plate (bold graphic eye / star motif)
  drawLayerClipped(showLayer(3), () => {
    ctx.fillStyle = '#141311';
    // Stylized Pop-Art almond motif
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.22, py + ph * 0.5);
    ctx.quadraticCurveTo(px + pw * 0.52, py + ph * 0.16, px + pw * 0.82, py + ph * 0.5);
    ctx.quadraticCurveTo(px + pw * 0.52, py + ph * 0.84, px + pw * 0.22, py + ph * 0.5);
    ctx.closePath();
    ctx.fill();

    // Inner stencil paper cutout ring (yellow/white eye)
    ctx.fillStyle = plateMode === 4 ? '#f8f5ee' : '#facc15';
    ctx.beginPath();
    ctx.arc(px + pw * 0.52, py + ph * 0.5, Math.min(pw, ph) * 0.145, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#141311';
    ctx.beginPath();
    ctx.arc(px + pw * 0.52, py + ph * 0.5, Math.min(pw, ph) * 0.075, 0, TWO_PI);
    ctx.fill();
  });

  // Fine silkscreen mesh texture
  if (meshTile) {
    const pat = ctx.createPattern(meshTile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(px, py, pw, ph);
    }
  }

  // Active rubber squeegee bar gliding down during current layer pull
  if (plateMode === 0) {
    const activeIdx = Math.min(3, Math.floor(cycle / 0.85));
    const localP = clamp(cycle - activeIdx * 0.85, 0, 1);
    if (localP > 0.02 && localP < 0.98) {
      const sqY = py + ph * easeInOutCubic(localP);
      const colors = ['#facc15', '#e63946', '#1d4ed8', '#141311'];
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(px - 4, sqY + 3, pw + 8, 6);
      ctx.fillStyle = '#c89b6e';
      roundRect(ctx, px - 6, sqY - 12, pw + 12, 12, 3);
      ctx.fill();
      ctx.fillStyle = colors[activeIdx];
      ctx.fillRect(px - 3, sqY - 2, pw + 6, 4);
    }
  }

  // Subtle 4-plate swatch dots top-right (non-card)
  if (!isCardMode(state, w)) {
    const sw = ['#facc15', '#e63946', '#1d4ed8', '#141311'];
    sw.forEach((col, i) => {
      const sx = w - 74 + i * 16;
      const sy = 18;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx, sy, plateMode === i + 1 ? 5.5 : 4, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  }

  const plateNames = ['4-COLOR SERIGRAPH', 'PLATE 1 · YELLOW', 'PLATE 2 · RED', 'PLATE 3 · BLUE', 'PLATE 4 · KEY BLACK'];
  labelIfFull(ctx, state, w, plateNames[plateMode], 12, 12, {
    kicker: 'SILKSCREEN',
    accent: '#e63946',
    dark: true,
    fontSize: 9,
    pill: true,
  });
}

// ============================================================================
// 16. charcoal-reductive-erase — 炭笔擦亮减法素描
// ============================================================================
function drawCharcoalReductiveErase(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.44 + 0.18 * Math.sin(t * 1.05), 0.44 + 0.16 * Math.cos(t * 0.85));

  // Cached smoky willow-charcoal toned paper base
  const smokyBase = getCachedCanvas('charcoal_smoky_v1', 256, 160, (c, cw, ch) => {
    const img = c.createImageData(cw, ch);
    const d = img.data;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const n1 = fbm2D(x * 0.045, y * 0.045, 4, 2.0, 0.55, 160);
        const tooth = hash2D(x, y, 161);
        const vig = 1 - Math.hypot((x / cw - 0.5) * 1.1, (y / ch - 0.5) * 1.1) * 0.34;
        const v = clamp(Math.round((54 + n1 * 48 + tooth * 22) * vig), 26, 138);
        const i = (y * cw + x) * 4;
        d[i] = v + 3;
        d[i + 1] = v + 1;
        d[i + 2] = v - 2;
        d[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });

  if (smokyBase) ctx.drawImage(smokyBase, 0, 0, w, h);
  else {
    ctx.fillStyle = '#484540';
    ctx.fillRect(0, 0, w, h);
  }

  // Sculptural geometric bust / faceted head built via reductive erasure (bright chalky planes) + deep compressed charcoal
  const cx = w * 0.52;
  const cy = h * 0.52;
  const s = Math.min(w, h) * 0.36;

  // Deep compressed charcoal shadow core (right side)
  const coreShadow = ctx.createRadialGradient(cx + s * 0.28, cy + s * 0.12, 4, cx + s * 0.24, cy + s * 0.12, s * 1.05);
  coreShadow.addColorStop(0, 'rgba(14, 13, 12, 0.86)');
  coreShadow.addColorStop(0.65, 'rgba(20, 19, 17, 0.42)');
  coreShadow.addColorStop(1, 'rgba(20, 19, 17, 0)');
  ctx.fillStyle = coreShadow;
  ctx.beginPath();
  ctx.ellipse(cx + s * 0.18, cy + s * 0.1, s * 0.72, s * 0.92, 0.12, 0, TWO_PI);
  ctx.fill();

  // Animated erasure lift factor
  const eraseProg = 0.58 + 0.42 * easeInOutCubic(0.5 + 0.5 * Math.sin(t * 1.1 - 0.3));

  // Classical Greco-Roman plaster bust silhouette emerging from smoky willow charcoal
  // Dark shadowed right cranium & neck
  ctx.fillStyle = 'rgba(16, 15, 14, 0.82)';
  ctx.beginPath();
  ctx.ellipse(cx + s * 0.04, cy - s * 0.12, s * 0.52, s * 0.68, 0.06, 0, TWO_PI);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.28, cy + s * 0.35);
  ctx.lineTo(cx + s * 0.32, cy + s * 0.35);
  ctx.lineTo(cx + s * 0.78, cy + s * 0.86);
  ctx.lineTo(cx - s * 0.82, cy + s * 0.86);
  ctx.closePath();
  ctx.fill();

  // Soft kneaded-eraser lifted sculptural light planes (organic classical curves!)
  const drawErasedShape = (drawPath, alpha, blur = 10) => {
    ctx.save();
    ctx.beginPath();
    drawPath();
    ctx.fillStyle = `rgba(244, 238, 226, ${alpha * eraseProg})`;
    ctx.shadowColor = 'rgba(244, 238, 226, 0.55)';
    ctx.shadowBlur = blur;
    ctx.fill();
    ctx.restore();
  };

  // Lit side of brow & forehead dome
  drawErasedShape(() => {
    ctx.moveTo(cx - s * 0.44, cy - s * 0.28);
    ctx.bezierCurveTo(cx - s * 0.48, cy - s * 0.68, cx - s * 0.14, cy - s * 0.84, cx + s * 0.12, cy - s * 0.74);
    ctx.bezierCurveTo(cx + s * 0.02, cy - s * 0.52, cx - s * 0.04, cy - s * 0.36, cx - s * 0.44, cy - s * 0.28);
    ctx.closePath();
  }, 0.84, 11);

  // Soft luminous cheekbone & jaw crescent
  drawErasedShape(() => {
    ctx.moveTo(cx - s * 0.45, cy - s * 0.14);
    ctx.quadraticCurveTo(cx - s * 0.12, cy - s * 0.18, cx - s * 0.1, cy + s * 0.18);
    ctx.quadraticCurveTo(cx - s * 0.24, cy + s * 0.34, cx - s * 0.42, cy + s * 0.12);
    ctx.closePath();
  }, 0.76, 9);

  // Crisp classical nose bridge & chin highlight
  drawErasedShape(() => {
    ctx.ellipse(cx - s * 0.05, cy - s * 0.06, s * 0.055, s * 0.21, 0.08, 0, TWO_PI);
  }, 0.9, 6);
  drawErasedShape(() => {
    ctx.ellipse(cx - s * 0.12, cy + s * 0.34, s * 0.14, s * 0.085, 0.1, 0, TWO_PI);
  }, 0.72, 7);

  // Lit draped shoulder & collarbone sweep
  drawErasedShape(() => {
    ctx.moveTo(cx - s * 0.8, cy + s * 0.82);
    ctx.quadraticCurveTo(cx - s * 0.56, cy + s * 0.5, cx - s * 0.18, cy + s * 0.52);
    ctx.quadraticCurveTo(cx - s * 0.22, cy + s * 0.72, cx - s * 0.4, cy + s * 0.86);
    ctx.closePath();
  }, 0.68, 12);

  // Expressive compressed-charcoal shadow accents (eye socket, under-nose, jaw core shadow)
  ctx.fillStyle = 'rgba(12, 11, 10, 0.72)';
  ctx.beginPath();
  ctx.ellipse(cx - s * 0.22, cy - s * 0.2, s * 0.12, s * 0.065, -0.1, 0, TWO_PI);
  ctx.ellipse(cx + s * 0.14, cy - s * 0.18, s * 0.14, s * 0.08, 0.08, 0, TWO_PI);
  ctx.fill();

  // Live kneaded eraser rubbing bright trail at pointer
  const ex = ptr.x * w;
  const ey = ptr.y * h;
  const erGrad = ctx.createRadialGradient(ex, ey, 2, ex, ey, s * 0.44);
  erGrad.addColorStop(0, 'rgba(248, 243, 232, 0.64)');
  erGrad.addColorStop(0.55, 'rgba(244, 238, 226, 0.22)');
  erGrad.addColorStop(1, 'rgba(244, 238, 226, 0)');
  ctx.fillStyle = erGrad;
  ctx.beginPath();
  ctx.arc(ex, ey, s * 0.44, 0, TWO_PI);
  ctx.fill();

  // Molded grey kneaded-eraser putty nub at pointer
  ctx.save();
  ctx.translate(ex + 6, ey + 6);
  ctx.rotate(-0.4);
  ctx.fillStyle = '#c8c4bc';
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 5.5, 0, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,28,25,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'dark', alpha: 0.16, seed: 164 });
  labelIfFull(ctx, state, w, 'KNEADED ERASER LIFT', 12, 12, {
    kicker: 'REDUCTIVE CHARCOAL',
    accent: '#e7e5e4',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 17. gesture-drawing-flow — 动态速写概括律动
// ============================================================================
function drawGestureDrawingFlow(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.28 * Math.sin(t * 1.15), 0.5);
  const twist = (ptr.x - 0.5) * 0.7;

  // Warm newsprint sketchpad paper
  ctx.fillStyle = '#f3ebd8';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.18, seed: 171 });

  const cx = w * 0.5;
  const cy = h * 0.52;
  const s = Math.min(w, h) * 0.39;

  // Rhythmic charcoal tapering sweep helper
  const drawSweepArc = (p0, p1, p2, col, maxW, prog = 1) => {
    const steps = 26;
    const endStep = Math.max(2, Math.floor(steps * clamp(prog, 0, 1)));
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    for (let i = 0; i < endStep; i++) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;
      const q = (u) => [
        (1 - u) * (1 - u) * p0[0] + 2 * (1 - u) * u * p1[0] + u * u * p2[0],
        (1 - u) * (1 - u) * p0[1] + 2 * (1 - u) * u * p1[1] + u * u * p2[1],
      ];
      const a = q(u0);
      const b = q(u1);
      ctx.lineWidth = Math.max(0.7, maxW * Math.sin(u0 * Math.PI));
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
  };

  // Smooth energetic drawing cadence (all 9 strokes cycle & breathe dynamically)
  const phase = (t * 0.85) % 2.4;
  const drawProg = (idx) => clamp(phase * 1.6 - idx * 0.14 + 0.35, 0.18, 1);

  const sway = Math.sin(t * 1.8) * s * 0.08 + twist * s * 0.28;

  // 1. Primary Sanguine Red "Line of Action" — head through spine to leaping toe
  drawSweepArc(
    [cx - s * 0.16 + sway * 0.8, cy - s * 0.84],
    [cx + s * 0.24 + sway * 0.3, cy - s * 0.12],
    [cx - s * 0.24 - sway * 0.4, cy + s * 0.88],
    'rgba(196, 62, 44, 0.88)',
    4.6,
    drawProg(0)
  );

  // 2–9. Eight sweeping charcoal gesture arcs (ribcage, torso echo, trailing arms, sweeping skirt/legs, head tilt)
  const strokes = [
    // Torso stretch side
    [[cx - s * 0.08 + sway * 0.7, cy - s * 0.56], [cx + s * 0.32 + sway * 0.25, cy - s * 0.1], [cx + s * 0.04, cy + s * 0.26], 3.8],
    // Torso pinch side
    [[cx - s * 0.2 + sway * 0.6, cy - s * 0.48], [cx - s * 0.02 + sway * 0.2, cy - s * 0.16], [cx - s * 0.14, cy + s * 0.2], 2.8],
    // Sweeping raised arm arc
    [[cx - s * 0.62 + sway * 0.9, cy - s * 0.64], [cx - s * 0.24 + sway * 0.5, cy - s * 0.6], [cx + s * 0.56 + sway * 0.4, cy - s * 0.34], 3.4],
    // Counter-gesture ribbon arm echo
    [[cx - s * 0.54 + sway * 0.8, cy - s * 0.54], [cx - s * 0.1, cy - s * 0.48], [cx + s * 0.48 + sway * 0.3, cy - s * 0.22], 1.8],
    // Leading extended leg
    [[cx + s * 0.06, cy + s * 0.16], [cx + s * 0.42, cy + s * 0.44], [cx + s * 0.58 - sway * 0.3, cy + s * 0.82], 3.6],
    // Grounded trailing leg flow
    [[cx - s * 0.12, cy + s * 0.18], [cx - s * 0.1, cy + s * 0.52], [cx - s * 0.28 - sway * 0.3, cy + s * 0.88], 3.2],
    // Flowing drapery / momentum echo
    [[cx - s * 0.28, cy + s * 0.14], [cx - s * 0.54, cy + s * 0.36], [cx - s * 0.64, cy + s * 0.66], 2.2],
    // Head oval gesture loop
    [[cx - s * 0.26 + sway * 0.8, cy - s * 0.72], [cx - s * 0.14 + sway * 0.85, cy - s * 0.96], [cx + s * 0.02 + sway * 0.8, cy - s * 0.72], 2.9],
  ];

  strokes.forEach((st, idx) => {
    drawSweepArc(st[0], st[1], st[2], 'rgba(26, 24, 22, 0.86)', st[3], drawProg(idx + 1));
  });

  // Expressive subtle ribcage & pelvis tilt axis bars
  ctx.strokeStyle = 'rgba(196, 62, 44, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.22 + sway * 0.5, cy - s * 0.44);
  ctx.lineTo(cx + s * 0.24 + sway * 0.5, cy - s * 0.28);
  ctx.moveTo(cx - s * 0.24, cy + s * 0.24);
  ctx.lineTo(cx + s * 0.22, cy + s * 0.1);
  ctx.stroke();
  ctx.setLineDash([]);

  labelIfFull(ctx, state, w, '9 STROKES · LINE OF ACTION', 12, 12, {
    kicker: '3-SEC GESTURE',
    accent: '#c43e2c',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 18. blind-contour-line — 盲画单线连续轮廓
// ============================================================================
function drawBlindContourLine(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5, 0.5);
  // Progress scrubber: pointer X scrubs entire unbroken line; auto plays with organic breathing pauses
  const autoP = (t * 0.32) % 1.25;
  const prog = ptr.inside
    ? clamp(ptr.x, 0.06, 1)
    : clamp(autoP < 1 ? easeInOutCubic(autoP) : 1, 0.08, 1);

  // Warm archival sketchbook paper
  ctx.fillStyle = '#faf6ed';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.16, seed: 181 });

  // Restrained Picasso/Paris-editorial floating terracotta & sage blocks behind the single line
  ctx.fillStyle = 'rgba(218, 132, 102, 0.26)';
  ctx.beginPath();
  ctx.ellipse(w * 0.56, h * 0.56, Math.min(w, h) * 0.22, Math.min(w, h) * 0.17, 0.25, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(134, 166, 146, 0.22)';
  ctx.beginPath();
  ctx.arc(w * 0.38, h * 0.34, Math.min(w, h) * 0.14, 0, TWO_PI);
  ctx.fill();

  // Single unbroken continuous blind-contour portrait path (normalized around center)
  const rawNodes = [
    [-0.28, 0.36], [-0.26, 0.16], [-0.29, -0.02], [-0.24, -0.18], [-0.14, -0.34],
    [0.02, -0.38], [0.18, -0.33], [0.27, -0.18], [0.24, -0.04], [0.16, -0.01],
    // Wandering loop into right eye (never lifting pen!)
    [0.12, -0.09], [0.05, -0.07], [0.09, -0.02], [0.16, -0.06], [0.07, -0.14],
    // Across brow to nose bridge
    [-0.03, -0.14], [-0.12, -0.1], [-0.16, -0.04], [-0.09, -0.03], [-0.06, -0.09],
    // Down elongated poetic nose
    [-0.02, -0.02], [-0.04, 0.11], [-0.09, 0.15], [0.01, 0.16], [0.04, 0.13],
    // Unbroken detour to playful off-kilter lips
    [-0.01, 0.21], [-0.09, 0.22], [-0.02, 0.25], [0.08, 0.23], [0.01, 0.28], [-0.07, 0.25],
    // Down to chin, jaw & sweeping hair curl to shoulder
    [-0.04, 0.34], [0.09, 0.36], [0.21, 0.26], [0.27, 0.1], [0.33, -0.08],
    [0.36, -0.26], [0.22, -0.41], [-0.02, -0.43], [-0.26, -0.32], [-0.36, -0.08],
    [-0.35, 0.18], [-0.42, 0.38], [-0.2, 0.42], [0.08, 0.42], [0.34, 0.37],
  ];

  // Interpolate smooth Catmull-Rom spline densely once
  const s = Math.min(w, h) * 0.96;
  const cx = w * 0.5;
  const cy = h * 0.52;
  const sampled = [];
  const sub = 8;
  for (let i = 0; i < rawNodes.length - 1; i++) {
    const p0 = rawNodes[Math.max(0, i - 1)];
    const p1 = rawNodes[i];
    const p2 = rawNodes[i + 1];
    const p3 = rawNodes[Math.min(rawNodes.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const u = k / sub;
      const u2 = u * u;
      const u3 = u2 * u;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3);
      const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
      sampled.push([cx + x * s, cy + y * s]);
    }
  }

  const maxIdx = Math.max(2, Math.floor(sampled.length * prog));

  // Faint ghost of full path when scrubbing
  ctx.strokeStyle = 'rgba(28, 25, 22, 0.1)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  sampled.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Drawn single unbroken ink line with subtle human hand micro-tremor
  ctx.strokeStyle = '#191714';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < maxIdx; i++) {
    const [x, y] = sampled[i];
    const tremor = Math.sin(i * 0.45) * 0.45;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x + tremor, y - tremor * 0.6);
  }
  ctx.stroke();

  // Glowing pen nib at active drawing tip
  const tip = sampled[maxIdx - 1];
  if (tip) {
    ctx.fillStyle = '#c84b31';
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 3.8, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 75, 49, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 7 + Math.sin(t * 5) * 1.5, 0, TWO_PI);
    ctx.stroke();
  }

  // Minimal progress hairline at bottom
  if (!isCardMode(state, w)) {
    const barW = w * 0.36;
    const bx = w - barW - 14;
    const by = h - 16;
    ctx.fillStyle = 'rgba(28, 25, 22, 0.14)';
    ctx.fillRect(bx, by, barW, 2.5);
    ctx.fillStyle = '#c84b31';
    ctx.fillRect(bx, by, barW * prog, 2.5);
  }

  labelIfFull(ctx, state, w, `SINGLE PATH ${Math.round(prog * 100)}%`, 12, 12, {
    kicker: 'BLIND CONTOUR',
    accent: '#c84b31',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 19. ben-day-comic-dots — 美漫本戴复古网点
// ============================================================================
function drawBenDayComicDots(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.32 * Math.sin(t * 0.85), 0.46 + 0.28 * Math.cos(t * 0.7));
  const dotPitch = lerp(6.2, 11.5, ptr.y);
  const dotAngle = lerp(0.18, 0.95, ptr.x);

  // Cream vintage 1960s newsprint comic page base
  ctx.fillStyle = '#f8f0dc';
  ctx.fillRect(0, 0, w, h);

  // Uniform mechanical Ben-Day dot field helper
  const fillBenDayDots = (col, pitch, angle, radiusRatio) => {
    ctx.save();
    ctx.fillStyle = col;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const diag = Math.hypot(w, h) * 0.65;
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const r = pitch * radiusRatio;
    for (let y = -diag; y <= diag; y += pitch) {
      for (let x = -diag; x <= diag; x += pitch) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  const pad = Math.min(w, h) * 0.055;
  const px = pad;
  const py = pad;
  const pw = w - pad * 2;
  const ph = h - pad * 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();

  // Left cyan Ben-Day comic sky panel
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + pw * 0.62, py);
  ctx.lineTo(px + pw * 0.44, py + ph);
  ctx.lineTo(px, py + ph);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#eaf6fc';
  ctx.fillRect(px, py, pw, ph);
  fillBenDayDots('#0098d4', dotPitch, dotAngle, 0.32);
  ctx.restore();

  // Right magenta-pink Ben-Day comic panel
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(px + pw * 0.62, py);
  ctx.lineTo(px + pw, py);
  ctx.lineTo(px + pw, py + ph);
  ctx.lineTo(px + pw * 0.44, py + ph);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#fdf2f6';
  ctx.fillRect(px, py, pw, ph);
  fillBenDayDots('#e6006e', dotPitch, dotAngle + 0.52, 0.31);
  ctx.restore();

  // Bold Pop-Art jagged starburst explosion with bright yellow solid + red Ben-Day rim
  const sx = w * 0.52;
  const sy = h * 0.52;
  const baseR = Math.min(w, h) * 0.36;
  const spikes = 14;
  const burstPulse = 1 + 0.045 * Math.sin(t * 2.8);

  const traceStarburst = (scale) => {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * TWO_PI + 0.12;
      const rad = (i % 2 === 0 ? baseR * 1.08 : baseR * 0.58) * scale;
      const x = sx + Math.cos(a) * rad * 1.18;
      const y = sy + Math.sin(a) * rad * 0.92;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // Offset solid black comic shadow
  ctx.save();
  ctx.translate(5, 5);
  traceStarburst(burstPulse);
  ctx.fillStyle = '#141311';
  ctx.fill();
  ctx.restore();

  // Yellow Pop starburst + subtle red Ben-Day overlay on lower half
  traceStarburst(burstPulse);
  ctx.fillStyle = '#ffdf00';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.rect(0, sy + baseR * 0.04, w, h);
  ctx.clip();
  fillBenDayDots('rgba(229, 36, 33, 0.72)', dotPitch * 0.85, dotAngle + 0.25, 0.27);
  ctx.restore();

  traceStarburst(burstPulse);
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'miter';
  ctx.stroke();

  // Iconic comic lightning bolt in crisp crimson + thick black ink border
  ctx.beginPath();
  ctx.moveTo(sx + 8, sy - baseR * 0.56);
  ctx.lineTo(sx - 20, sy + 2);
  ctx.lineTo(sx + 2, sy + 2);
  ctx.lineTo(sx - 10, sy + baseR * 0.54);
  ctx.lineTo(sx + 24, sy - 6);
  ctx.lineTo(sx + 2, sy - 6);
  ctx.closePath();
  ctx.fillStyle = '#e52421';
  ctx.fill();
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Diagonal comic gutter ink line
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(px + pw * 0.62, py);
  ctx.lineTo(px + pw * 0.44, py + ph);
  ctx.stroke();
  ctx.restore();

  // Thick black comic book panel border
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = 4.2;
  ctx.strokeRect(px, py, pw, ph);

  labelIfFull(ctx, state, w, `${Math.round((dotAngle * 180) / Math.PI)}° · ${dotPitch.toFixed(1)}px`, 14, 14, {
    kicker: 'BEN-DAY POP',
    accent: '#e6006e',
    dark: true,
    fontSize: 9,
    pill: true,
  });
}

// ============================================================================
// 20. scratchboard-white-on-black — 刮墨板黑底白线
// ============================================================================
function drawScratchboardWhiteOnBlack(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.26 * Math.cos(t * 0.95), 0.48 + 0.18 * Math.sin(t * 1.15));

  // Deep matte India-ink black clayboard
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;
  const r = Math.min(w, h) * 0.36;

  // Nocturnal owl facial disc & layered luminous white-etched feather clusters
  const rng = mulberry32(2020);
  const needleX = ptr.x * w;
  const needleY = ptr.y * h;

  // Radial etched fine white owl feathers around eyes & crown
  ctx.lineCap = 'round';
  const eyeOffset = r * 0.36;
  const eyeY = cy - r * 0.08;

  // Outer crown & body plumage clusters
  for (let i = 0; i < 280; i++) {
    const a = rng() * TWO_PI;
    const band = 0.28 + rng() * 0.92;
    const px = cx + Math.cos(a) * r * band * 1.12;
    const py = cy + Math.sin(a) * r * band * 0.96;
    // Skip eye sockets
    if (Math.hypot(px - (cx - eyeOffset), py - eyeY) < r * 0.24) continue;
    if (Math.hypot(px - (cx + eyeOffset), py - eyeY) < r * 0.24) continue;

    // Feather flow direction radiates outward & sweeps downward on lower plumage
    const flowA = Math.atan2(py - eyeY, px - cx) + (py > cy ? 0.38 * Math.sign(px - cx) : 0);
    const len = r * (0.09 + rng() * 0.14);
    const distNeedle = Math.hypot(px - needleX, py - needleY);
    const glow = Math.exp(-(distNeedle * distNeedle) / (r * r * 0.38));
    const shimmer = 0.62 + 0.38 * Math.sin(t * 1.8 + i * 0.31);
    const alpha = clamp(0.28 + (1 - Math.abs(band - 0.65)) * 0.52 + glow * 0.45, 0.2, 0.98) * (0.72 + 0.28 * shimmer);

    ctx.strokeStyle = `rgba(248, 250, 252, ${alpha})`;
    ctx.lineWidth = 0.6 + glow * 0.85 + rng() * 0.45;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(
      px + Math.cos(flowA + 0.14) * len * 0.5,
      py + Math.sin(flowA + 0.14) * len * 0.5,
      px + Math.cos(flowA) * len,
      py + Math.sin(flowA) * len
    );
    ctx.stroke();
  }

  // Tightly etched bright concentric facial-disc feather rings around both eyes
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeOffset;
    for (let k = 0; k < 44; k++) {
      const a = (k / 44) * TWO_PI;
      const r0 = r * 0.22;
      const r1 = r * (0.38 + 0.08 * Math.sin(k * 3 + side));
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.42 + 0.42 * (0.5 + 0.5 * Math.cos(a - side * 0.6))})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(a) * r0, eyeY + Math.sin(a) * r0);
      ctx.lineTo(ex + Math.cos(a) * r1, eyeY + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Piercing glowing amber owl eye in pitch darkness
    const irisG = ctx.createRadialGradient(ex, eyeY, 1, ex, eyeY, r * 0.19);
    irisG.addColorStop(0, '#111111');
    irisG.addColorStop(0.45, '#111111');
    irisG.addColorStop(0.52, '#f59e0b');
    irisG.addColorStop(0.84, '#b45309');
    irisG.addColorStop(1, '#09090b');
    ctx.fillStyle = irisG;
    ctx.beginPath();
    ctx.arc(ex, eyeY, r * 0.19, 0, TWO_PI);
    ctx.fill();
    // Crisp etched white catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - r * 0.055, eyeY - r * 0.055, r * 0.042, 0, TWO_PI);
    ctx.fill();
  }

  // Sharp etched white beak
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, eyeY + r * 0.06);
  ctx.lineTo(cx - r * 0.07, eyeY + r * 0.22);
  ctx.lineTo(cx, eyeY + r * 0.34);
  ctx.lineTo(cx + r * 0.07, eyeY + r * 0.22);
  ctx.closePath();
  ctx.stroke();

  // Live scratchboard needle etching fine sparks at pointer
  ctx.save();
  ctx.translate(needleX, needleY);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const sa = (i / 6) * TWO_PI + t * 2.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(sa) * 3, Math.sin(sa) * 3);
    ctx.lineTo(Math.cos(sa) * 9, Math.sin(sa) * 9);
    ctx.stroke();
  }
  // Fine steel nib tip
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(18, -14);
  ctx.stroke();
  ctx.restore();

  labelIfFull(ctx, state, w, 'WHITE-ON-BLACK ETCH', 12, 12, {
    kicker: 'SCRATCHBOARD',
    accent: '#f59e0b',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 21. paper-collage-torn-edge — 撕纸拼贴毛边层次
// ============================================================================
function drawPaperCollageTornEdge(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.28 * Math.sin(t * 0.9), 0.5 + 0.2 * Math.cos(t * 0.75));
  const dx = (ptr.x - 0.5) * 18;
  const dy = (ptr.y - 0.5) * 14;

  // Warm cream journal backdrop
  ctx.fillStyle = '#efe8d8';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.2, seed: 211 });

  // Helper to build deterministic jagged torn-paper polygon + fuzzy white fiber deckle rim + cast shadow
  const drawTornScrap = (x, y, rw, rh, rot, fillCol, seed, depth, patternFn) => {
    const rng = mulberry32(seed);
    const pts = [];
    const steps = 16;
    // Top edge
    for (let i = 0; i <= steps; i++) pts.push([-rw / 2 + (rw * i) / steps, -rh / 2 + (rng() - 0.5) * 7.5]);
    // Right edge
    for (let i = 1; i <= steps; i++) pts.push([rw / 2 + (rng() - 0.5) * 7.5, -rh / 2 + (rh * i) / steps]);
    // Bottom edge
    for (let i = 1; i <= steps; i++) pts.push([rw / 2 - (rw * i) / steps, rh / 2 + (rng() - 0.5) * 7.5]);
    // Left edge
    for (let i = 1; i < steps; i++) pts.push([-rw / 2 + (rng() - 0.5) * 7.5, rh / 2 - (rh * i) / steps]);

    ctx.save();
    ctx.translate(x + dx * depth, y + dy * depth);
    ctx.rotate(rot + Math.sin(t * 1.1 + seed) * 0.018);

    const trace = (scale = 1) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px * scale, py * scale) : ctx.lineTo(px * scale, py * scale)));
      ctx.closePath();
    };

    // Soft floating drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(28, 22, 16, 0.26)';
    ctx.shadowBlur = 7 + depth * 5;
    ctx.shadowOffsetX = 2 + depth * 3;
    ctx.shadowOffsetY = 3 + depth * 4;
    trace(1.025);
    // Exposed fuzzy white paper-core torn fiber border (deckle fringe!)
    ctx.fillStyle = '#f8f5ec';
    ctx.fill();
    ctx.restore();

    // Inner colored paper surface
    trace(0.965);
    ctx.fillStyle = fillCol;
    ctx.fill();
    if (patternFn) {
      ctx.save();
      ctx.clip();
      patternFn(rw, rh);
      ctx.restore();
    }
    ctx.restore();
  };

  // Scrap 1: Deep cobalt cotton paper
  drawTornScrap(w * 0.3, h * 0.45, w * 0.44, h * 0.62, -0.1, '#264b7a', 31, 0.25, (rw, rh) => {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = -rw; i < rw; i += 9) ctx.fillRect(i, -rh, 2, rh * 2);
  });

  // Scrap 2: Warm kraft paper strip
  drawTornScrap(w * 0.64, h * 0.58, w * 0.48, h * 0.54, 0.08, '#c59b6d', 47, 0.55, (rw, rh) => {
    ctx.strokeStyle = 'rgba(92, 62, 34, 0.14)';
    ctx.lineWidth = 1;
    for (let y = -rh / 2; y < rh / 2; y += 6) {
      ctx.beginPath();
      ctx.moveTo(-rw / 2, y);
      ctx.lineTo(rw / 2, y + 3);
      ctx.stroke();
    }
  });

  // Scrap 3: Vintage newspaper print column
  drawTornScrap(w * 0.52, h * 0.36, w * 0.36, h * 0.46, -0.04, '#e5decb', 63, 0.85, (rw, rh) => {
    ctx.fillStyle = 'rgba(42, 38, 34, 0.42)';
    ctx.fillRect(-rw * 0.38, -rh * 0.34, rw * 0.72, 4.5);
    ctx.fillStyle = 'rgba(42, 38, 34, 0.26)';
    for (let row = 0; row < 11; row++) {
      const lw = rw * (0.58 + ((row * 17) % 24) * 0.01);
      ctx.fillRect(-rw * 0.38, -rh * 0.22 + row * 7, lw, 2.2);
    }
  });

  // Scrap 4: Terracotta vermilion accent swatch
  drawTornScrap(w * 0.44, h * 0.64, w * 0.24, h * 0.28, 0.15, '#d65a3e', 89, 1.15);

  // Translucent ochre washi masking tape holding top-right corner
  ctx.save();
  ctx.translate(w * 0.66 + dx * 1.1, h * 0.25 + dy * 1.1);
  ctx.rotate(0.46);
  ctx.fillStyle = 'rgba(242, 206, 108, 0.68)';
  ctx.fillRect(-26, -8, 52, 16);
  ctx.restore();

  labelIfFull(ctx, state, w, 'DECKLE FIBER EDGE', 12, 12, {
    kicker: 'TORN COLLAGE',
    accent: '#d65a3e',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 22. papercut-lightbox-layers — 多层剪纸纸雕光箱
// ============================================================================
function drawPapercutLightboxLayers(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.35 * Math.sin(t * 0.9), 0.5 + 0.22 * Math.cos(t * 0.7));
  const px = (ptr.x - 0.5) * 2; // -1..1 parallax
  const py = (ptr.y - 0.5) * 2;

  // Backlit warm golden LED glow behind layer 6
  const bg = ctx.createRadialGradient(w * 0.5 - px * 10, h * 0.34 - py * 6, 4, w * 0.5, h * 0.46, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#fffbeb');
  bg.addColorStop(0.28, '#fde68a');
  bg.addColorStop(0.62, '#f59e0b');
  bg.addColorStop(1, '#92400e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Luminous glowing moon disc on deepest layer
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w * 0.5 - px * 4, h * 0.32 - py * 3, Math.min(w, h) * 0.13, 0, TWO_PI);
  ctx.fill();

  // 6 stacked laser-cut cardstock layers from far (bright warm cream) to near (cool deep twilight)
  const layers = [
    { depth: 0.18, col: '#fef3c7', rim: 'rgba(255,255,255,0.7)', baseY: 0.64, amp: 0.14, freq: 2.2, trees: 0, stag: false },
    { depth: 0.34, col: '#fcd38d', rim: 'rgba(255,244,210,0.55)', baseY: 0.68, amp: 0.12, freq: 3.1, trees: 7, stag: false },
    { depth: 0.52, col: '#d99864', rim: 'rgba(254,225,172,0.4)', baseY: 0.72, amp: 0.1, freq: 3.6, trees: 9, stag: true },
    { depth: 0.7, col: '#8d646b', rim: 'rgba(244,186,156,0.32)', baseY: 0.78, amp: 0.08, freq: 2.8, trees: 8, stag: false },
    { depth: 0.88, col: '#48415a', rim: 'rgba(196,178,205,0.22)', baseY: 0.85, amp: 0.06, freq: 2.1, trees: 6, stag: false },
    { depth: 1.08, col: '#222233', rim: 'rgba(148,148,176,0.16)', baseY: 0.92, amp: 0.04, freq: 1.7, trees: 0, frame: true },
  ];

  layers.forEach((L, idx) => {
    const ox = -px * L.depth * 18;
    const oy = -py * L.depth * 9;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.shadowColor = 'rgba(26, 12, 8, 0.34)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;

    ctx.beginPath();
    if (L.frame) {
      // Foreground arched papercut woodland frame window
      ctx.rect(-30, -30, w + 60, h + 60);
      ctx.ellipse(w * 0.5, h * 0.52, w * 0.43, h * 0.43, 0, 0, TWO_PI, true);
      ctx.fillStyle = L.col;
      ctx.fill('evenodd');
    } else {
      ctx.moveTo(-30, h + 30);
      for (let x = -30; x <= w + 30; x += 6) {
        const u = x / w;
        const ridge = Math.sin(u * Math.PI * L.freq + idx * 1.4) * h * L.amp
          + Math.cos(u * Math.PI * L.freq * 1.7 + idx) * h * L.amp * 0.35;
        ctx.lineTo(x, h * L.baseY - ridge);
      }
      ctx.lineTo(w + 30, h + 30);
      ctx.closePath();
      ctx.fillStyle = L.col;
      ctx.fill();
      ctx.strokeStyle = L.rim;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Silhouetted laser-cut pine trees on intermediate hills
      if (L.trees > 0) {
        const rng = mulberry32(220 + idx * 31);
        for (let i = 0; i < L.trees; i++) {
          const tx = w * (0.08 + (i / L.trees) * 0.84 + (rng() - 0.5) * 0.06);
          const u = tx / w;
          const ty = h * L.baseY - Math.sin(u * Math.PI * L.freq + idx * 1.4) * h * L.amp;
          const th = h * (0.12 + rng() * 0.12) * (0.65 + L.depth * 0.5);
          const tw = th * 0.42;
          ctx.fillStyle = L.col;
          for (let tier = 0; tier < 3; tier++) {
            const yy = ty - tier * th * 0.28;
            const ww = tw * (1 - tier * 0.24);
            ctx.beginPath();
            ctx.moveTo(tx, yy - th * 0.42);
            ctx.lineTo(tx - ww, yy + 4);
            ctx.lineTo(tx + ww, yy + 4);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // Delicate papercut stag silhouette on mid-glow layer
      if (L.stag) {
        const sx = w * 0.52;
        const sy = h * 0.68;
        const sc = Math.min(w, h) * 0.0042;
        ctx.fillStyle = L.col;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 14 * sc, 16 * sc, 8 * sc, -0.1, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = L.col;
        ctx.lineWidth = 3 * sc;
        ctx.beginPath();
        // Legs & proud neck
        ctx.moveTo(sx - 10 * sc, sy - 8 * sc);
        ctx.lineTo(sx - 13 * sc, sy + 12 * sc);
        ctx.moveTo(sx + 10 * sc, sy - 8 * sc);
        ctx.lineTo(sx + 12 * sc, sy + 12 * sc);
        ctx.moveTo(sx + 10 * sc, sy - 16 * sc);
        ctx.lineTo(sx + 16 * sc, sy - 34 * sc);
        ctx.stroke();
        // Antlers
        ctx.lineWidth = 1.6 * sc;
        ctx.beginPath();
        ctx.moveTo(sx + 16 * sc, sy - 34 * sc);
        ctx.lineTo(sx + 10 * sc, sy - 46 * sc);
        ctx.moveTo(sx + 16 * sc, sy - 34 * sc);
        ctx.lineTo(sx + 24 * sc, sy - 45 * sc);
        ctx.stroke();
      }
    }
    ctx.restore();
  });

  // Outer shadowbox wooden bezel
  ctx.strokeStyle = '#18141c';
  ctx.lineWidth = 8;
  ctx.strokeRect(0, 0, w, h);

  labelIfFull(ctx, state, w, '6-LAYER BACKLIT PARALLAX', 12, 12, {
    kicker: 'PAPERCUT LIGHTBOX',
    accent: '#fbbf24',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 23. stained-glass-leadline — 哥特彩绘玻璃铅条
// ============================================================================
function drawStainedGlassLeadline(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.34 * Math.cos(t * 0.85), 0.45 + 0.25 * Math.sin(t * 0.7));
  const beamX = ptr.x * w;
  const beamY = ptr.y * h;

  // Dark cathedral stone surround
  ctx.fillStyle = '#101014';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const R = Math.min(w, h) * 0.45;
  const leadW = Math.max(2.2, R * 0.036);

  // Jewel-tone glass palette [r, g, b]
  const jewels = [
    [206, 28, 52],   // Ruby
    [24, 92, 198],   // Cobalt Sapphire
    [234, 162, 16],  // Amber Gold
    [22, 148, 98],   // Emerald
    [138, 42, 168],  // Amethyst
    [24, 152, 196],  // Turquoise
  ];

  // Fill jewel pane with backlit beam response & subtle hand-blown glass bubble variation
  const paintGlassPane = (pathFn, rgb, px, py, seed) => {
    const dist = Math.hypot(px - beamX, py - beamY);
    const boost = 0.52 + 0.82 * Math.exp(-(dist * dist) / (R * R * 0.68));
    const r = clamp(Math.round(rgb[0] * boost), 0, 255);
    const g = clamp(Math.round(rgb[1] * boost), 0, 255);
    const b = clamp(Math.round(rgb[2] * boost), 0, 255);

    ctx.save();
    pathFn();
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fill();

    // Subtle hand-blown glass thickness ripple & light refraction highlight
    ctx.clip();
    const rg = ctx.createRadialGradient(px - 6, py - 6, 1, px, py, R * 0.38);
    rg.addColorStop(0, `rgba(255, 250, 235, ${0.38 * boost})`);
    rg.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = rg;
    ctx.fill();

    // Tiny trapped glass air bubbles
    const rng = mulberry32(seed);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + (rng() - 0.5) * 18, py + (rng() - 0.5) * 18, 0.9 + rng() * 1.2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // Thick matte-black H-profile lead came border
    pathFn();
    ctx.strokeStyle = '#111114';
    ctx.lineWidth = leadW;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  // Outer rectangular corner lancet panes framing the rose window
  const corners = [
    [0, 0, cx, cy, jewels[1], 11],
    [cx, 0, cx, cy, jewels[4], 12],
    [0, cy, cx, cy, jewels[3], 13],
    [cx, cy, cx, cy, jewels[1], 14],
  ];
  corners.forEach(([x, y, cw, ch, col, seed]) => {
    paintGlassPane(() => {
      ctx.beginPath();
      ctx.rect(x, y, cw, ch);
    }, col.map((v) => v * 0.58), x + cw * 0.5, y + ch * 0.5, seed);
  });

  // Rose Window: 3 concentric tiers of 12 Gothic radial stained-glass petals
  const petals = 12;
  const tiers = [
    { r0: R * 0.62, r1: R, colShift: 0 },
    { r0: R * 0.28, r1: R * 0.62, colShift: 2 },
    { r0: 0, r1: R * 0.28, colShift: 4 },
  ];

  tiers.forEach((tr, tIdx) => {
    for (let i = 0; i < petals; i++) {
      const a0 = (i / petals) * TWO_PI;
      const a1 = ((i + 1) / petals) * TWO_PI;
      const am = (a0 + a1) * 0.5;
      const rm = (tr.r0 + tr.r1) * 0.5;
      const px = cx + Math.cos(am) * rm;
      const py = cy + Math.sin(am) * rm;
      const col = jewels[(i + tr.colShift) % jewels.length];
      paintGlassPane(() => {
        ctx.beginPath();
        ctx.arc(cx, cy, tr.r1, a0, a1);
        ctx.arc(cx, cy, tr.r0, a1, a0, true);
        ctx.closePath();
      }, col, px, py, 300 + tIdx * 40 + i);
    }
  });

  // Center golden medallion rosette
  paintGlassPane(() => {
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.14, 0, TWO_PI);
  }, [252, 198, 42], cx, cy, 999);

  // Sweeping luminous sunlight caustic flare across the glass
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beam = ctx.createRadialGradient(beamX, beamY, 2, beamX, beamY, R * 0.78);
  beam.addColorStop(0, 'rgba(255, 248, 214, 0.42)');
  beam.addColorStop(0.5, 'rgba(255, 210, 142, 0.12)');
  beam.addColorStop(1, 'rgba(255, 210, 142, 0)');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  labelIfFull(ctx, state, w, 'LEAD CAME · ROSE WINDOW', 12, 12, {
    kicker: 'STAINED GLASS',
    accent: '#f59e0b',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 24. mosaic-tesserae-flow — 马赛克嵌片顺流排布
// ============================================================================
function drawMosaicTesseraeFlow(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.28 * Math.cos(t * 0.8), 0.5 + 0.2 * Math.sin(t * 0.95));
  const vx = ptr.x * w;
  const vy = ptr.y * h;

  // Recessed warm stone mortar grout bed
  ctx.fillStyle = '#312e2a';
  ctx.fillRect(0, 0, w, h);

  // Subtle grout sand texture
  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'dark', alpha: 0.16, seed: 241 });

  // Flowing andamento rows of glazed ceramic & gold tesserae aligned smoothly along wave curves
  const rows = 15;
  const rowGap = h / rows;
  const tileW = Math.max(7, w / 28);
  const tileH = Math.max(5.5, rowGap * 0.74);

  const palettes = [
    ['#1d4e89', '#2563a6', '#2e7db8', '#48a4cc'], // Deep sea cobalt
    ['#0f766e', '#149087', '#26aba0', '#58c7bc'], // Mediterranean turquoise
    ['#c85a32', '#d97042', '#e89352', '#e5b84b'], // Terracotta & Byzantine gold
  ];

  for (let r = 0; r < rows; r++) {
    const baseY = (r + 0.5) * rowGap;
    const band = r < 6 ? 0 : r < 11 ? 1 : 2;
    const cols = Math.ceil(w / (tileW + 2.2)) + 2;

    for (let c = -1; c < cols; c++) {
      const tx = c * (tileW + 2.2) + ((r % 2) * tileW * 0.35);
      // Undulating wave andamento curve
      const waveY = Math.sin(tx * 0.022 + r * 0.42 + t * 0.85) * 14
        + Math.cos(tx * 0.011 - t * 0.5) * 8;
      let ty = baseY + waveY;
      // Tangent angle of the wave flow
      let ang = Math.atan(Math.cos(tx * 0.022 + r * 0.42 + t * 0.85) * 14 * 0.022);

      // Pointer swirl steers local tesserae orientation smoothly!
      const dx = tx - vx;
      const dy = ty - vy;
      const dist = Math.hypot(dx, dy);
      const influence = Math.exp(-(dist * dist) / (Math.min(w, h) * Math.min(w, h) * 0.11));
      if (influence > 0.01) {
        const swirlAng = Math.atan2(dy, dx) + Math.PI * 0.5;
        ang = lerp(ang, swirlAng, influence * 0.85);
        ty += Math.sin(swirlAng) * influence * 6;
      }

      const hVal = hash2D(c, r, 245);
      const pal = palettes[band];
      const isGoldAccent = (r === 5 || r === 10) && hVal > 0.58;
      const col = isGoldAccent ? '#e8bd4c' : pal[Math.floor(hVal * pal.length) % pal.length];

      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(ang);

      // Hand-cut ceramic tessera with slight bevel light variation
      roundRect(ctx, -tileW * 0.46, -tileH * 0.46, tileW * 0.92, tileH * 0.92, 1.3);
      ctx.fillStyle = col;
      ctx.fill();

      // Subtle glossy top-edge specular catching angle
      const glint = 0.14 + 0.24 * Math.pow(Math.max(0, Math.cos(ang - 0.5 + t * 0.4)), 2);
      ctx.fillStyle = `rgba(255, 250, 235, ${glint})`;
      ctx.fillRect(-tileW * 0.42, -tileH * 0.42, tileW * 0.84, tileH * 0.28);
      ctx.restore();
    }
  }

  labelIfFull(ctx, state, w, 'ANDAMENTO FLOW', 12, 12, {
    kicker: 'MOSAIC TESSERAE',
    accent: '#e8bd4c',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 25. low-poly-faceted-art — 低多边形晶面切块
// ============================================================================
function drawLowPolyFacetedArt(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.36 * Math.cos(t * 1.05), 0.34 + 0.22 * Math.sin(t * 0.8));
  // Directional 3D light vector steered by pointer
  const lx = (ptr.x - 0.5) * 2.2;
  const ly = (ptr.y - 0.5) * 2.0;
  const lz = 1.1;
  const ll = Math.hypot(lx, ly, lz);
  const L = [lx / ll, ly / ll, lz / ll];

  // Low-poly faceted dusk background triangles
  ctx.fillStyle = '#141e33';
  ctx.fillRect(0, 0, w, h);

  const bgVerts = [
    [0, 0], [0.32, 0], [0.68, 0], [1, 0],
    [0, 0.48], [0.24, 0.42], [0.54, 0.36], [0.82, 0.44], [1, 0.5],
    [0, 1], [0.35, 1], [0.7, 1], [1, 1],
  ];
  const bgTris = [
    [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 8, 7],
    [4, 5, 9], [5, 10, 9], [5, 6, 10], [6, 11, 10], [6, 7, 11], [7, 8, 12], [7, 12, 11],
  ];
  bgTris.forEach(([a, b, c], i) => {
    const shade = 0.72 + 0.35 * ((i % 4) / 3) + 0.18 * L[0] * (bgVerts[a][0] - 0.5);
    ctx.fillStyle = `rgb(${Math.round(18 * shade)}, ${Math.round(30 * shade)}, ${Math.round(56 * shade)})`;
    ctx.beginPath();
    ctx.moveTo(bgVerts[a][0] * w, bgVerts[a][1] * h);
    ctx.lineTo(bgVerts[b][0] * w, bgVerts[b][1] * h);
    ctx.lineTo(bgVerts[c][0] * w, bgVerts[c][1] * h);
    ctx.closePath();
    ctx.fill();
  });

  // Leaping Low-Poly Red Fox mesh: [x, y, z] in normalized local coordinates + palette tag
  const cx = w * 0.5;
  const cy = h * 0.53 + Math.sin(t * 1.9) * 3.5;
  const s = Math.min(w, h) * 0.44;

  const V = [
    /*0 nose*/ [0.88, -0.18, 0.12],
    /*1 forehead*/ [0.56, -0.34, 0.28],
    /*2 cheek*/ [0.58, -0.06, 0.3],
    /*3 earL*/ [0.46, -0.62, 0.14],
    /*4 earR*/ [0.64, -0.56, 0.08],
    /*5 neckTop*/ [0.3, -0.26, 0.24],
    /*6 chest*/ [0.34, 0.12, 0.32],
    /*7 shoulder*/ [0.16, -0.04, 0.38],
    /*8 backMid*/ [-0.08, -0.28, 0.26],
    /*9 belly*/ [-0.06, 0.16, 0.28],
    /*10 hip*/ [-0.36, -0.16, 0.24],
    /*11 rump*/ [-0.46, 0.08, 0.18],
    /*12 frontPaw*/ [0.56, 0.44, 0.14],
    /*13 frontKnee*/ [0.36, 0.28, 0.22],
    /*14 hindPaw*/ [-0.52, 0.48, 0.12],
    /*15 hindKnee*/ [-0.38, 0.26, 0.2],
    /*16 tailMidTop*/ [-0.66, -0.14, 0.28],
    /*17 tailMidBot*/ [-0.64, 0.12, 0.26],
    /*18 tailTip*/ [-0.96, -0.06, 0.12],
    /*19 snoutWhite*/ [0.74, -0.08, 0.22],
  ];

  // Triangles: [a, b, c, colorType] ('orange' | 'amber' | 'white' | 'dark')
  const F = [
    [0, 1, 19, 'orange'], [0, 19, 2, 'white'], [1, 2, 19, 'amber'],
    [1, 3, 5, 'dark'], [1, 4, 3, 'orange'], [1, 5, 2, 'orange'],
    [2, 5, 6, 'white'], [5, 7, 6, 'orange'], [5, 8, 7, 'amber'],
    [6, 7, 9, 'white'], [7, 8, 9, 'orange'], [8, 10, 9, 'amber'],
    [9, 10, 11, 'orange'], [6, 13, 12, 'dark'], [6, 9, 13, 'orange'],
    [10, 11, 15, 'orange'], [11, 15, 14, 'dark'], [9, 15, 11, 'amber'],
    [10, 16, 11, 'orange'], [11, 16, 17, 'amber'], [16, 18, 17, 'white'],
  ];

  const baseColors = {
    orange: [236, 96, 38],
    amber: [248, 146, 46],
    white: [248, 240, 224],
    dark: [56, 38, 36],
  };

  F.forEach(([ia, ib, ic, type]) => {
    const A = V[ia];
    const B = V[ib];
    const C = V[ic];
    // Compute crisp flat 3D facet normal
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    if (nz < 0) {
      nx = -nx; ny = -ny; nz = -nz;
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    const ndotl = (nx / nl) * L[0] + (ny / nl) * L[1] + (nz / nl) * L[2];
    // Quantized jewel-like crisp step shading so facets pop cleanly!
    const lit = 0.42 + clamp(ndotl * 0.72 + 0.25, 0, 1.05) * 0.78;
    const base = baseColors[type];
    const r = clamp(Math.round(base[0] * lit), 0, 255);
    const g = clamp(Math.round(base[1] * lit), 0, 255);
    const b = clamp(Math.round(base[2] * lit), 0, 255);

    ctx.beginPath();
    ctx.moveTo(cx + A[0] * s, cy + A[1] * s);
    ctx.lineTo(cx + B[0] * s, cy + B[1] * s);
    ctx.lineTo(cx + C[0] * s, cy + C[1] * s);
    ctx.closePath();
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(${r},${g},${b},0.65)`;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  });

  // Tiny light indicator sun dot
  ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
  ctx.beginPath();
  ctx.arc(ptr.x * w, ptr.y * h, 3.5, 0, TWO_PI);
  ctx.fill();

  labelIfFull(ctx, state, w, 'FLAT FACET NORMALS', 12, 12, {
    kicker: 'LOW-POLY GEM',
    accent: '#fb923c',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 26. pixel-art-dither-cluster — 像素艺术聚类与抖动
// ============================================================================
function drawPixelArtDitherCluster(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.48 + 0.34 * Math.sin(t * 0.9), 0.5);
  const splitX = clamp(ptr.x, 0.12, 0.88) * w;

  const PW = 64;
  const PH = 40;
  const bayer4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  // 12-color curated 16-bit cyberpunk rainy street palette
  const PAL = [
    [14, 13, 28],   // 0 deep midnight
    [28, 24, 54],   // 1 indigo sky
    [54, 38, 88],   // 2 dusk violet
    [102, 54, 118], // 3 plum glow
    [232, 68, 136], // 4 neon magenta
    [255, 168, 198],// 5 magenta highlight
    [22, 152, 192], // 6 cyan mid
    [104, 232, 248],// 7 neon cyan
    [248, 212, 82], // 8 warm window yellow
    [42, 46, 68],   // 9 wet asphalt
    [22, 24, 40],   // 10 building dark
    [248, 248, 255],// 11 pure rain glint
  ];

  const pxBuf = getCustom(state, 'pixel_art_buf', () => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = PW;
    c.height = PH;
    return c;
  });

  if (pxBuf) {
    const pc = pxBuf.getContext('2d');
    const img = pc.createImageData(PW, PH);
    const d = img.data;
    const splitPx = Math.round((splitX / w) * PW);
    const flicker = Math.sin(t * 7.5) > -0.75 ? 1 : 0.4;
    const rainTick = Math.floor(t * 14);

    for (let y = 0; y < PH; y++) {
      for (let x = 0; x < PW; x++) {
        const isCraft = x >= splitPx;
        const bVal = bayer4[y & 3][x & 3] / 16;
        let ci = 0;

        // Sky gradient (y: 0..27) with ordered Bayer dithering on right vs raw noisy banding on left
        if (y < 28) {
          const grad = y / 27;
          if (isCraft) {
            const gScaled = grad * 3.1;
            const base = Math.floor(gScaled);
            ci = clamp(base + (gScaled - base > bVal ? 1 : 0), 0, 3);
          } else {
            // Raw naive scaling artifacts + ugly orphan noise pixels
            ci = clamp(Math.floor(grad * 3.1), 0, 3);
            if (hash2D(x, y, 261) > 0.84) ci = (ci + 1) % 4;
          }

          // Moon / distant neon spire glow
          const dm = Math.hypot(x - 46, y - 9);
          if (dm < 6.5) {
            if (isCraft) ci = dm < 3.4 ? 5 : dm - 3.4 < bVal * 3.1 ? 4 : ci;
            else ci = dm < 4.5 ? 4 : ci;
          }

          // Skyline buildings (clean clustered blocks)
          const bldH = x < 16 ? 12 : x < 28 ? 18 : x > 50 ? 14 : 99;
          if (y >= bldH) {
            ci = 10;
            // Lit windows
            if (y % 4 === 1 && x % 4 === 2 && y < 25) {
              ci = (x + y) % 3 === 0 ? 8 : 6;
            }
          }

          // Vertical Neon Cyan Sign on left-mid building
          if (x >= 18 && x <= 23 && y >= 15 && y <= 25) {
            ci = flicker > 0.5 ? (x === 20 || x === 21 ? 7 : 6) : 1;
          }
          // Horizontal Neon Magenta Sign on right building
          if (x >= 44 && x <= 58 && y >= 17 && y <= 21) {
            ci = y === 19 ? 5 : 4;
          }
        } else {
          // Wet street reflection (y: 28..39)
          const ry = y - 28;
          ci = 9;
          if (x >= 16 && x <= 25) {
            const wave = Math.sin(ry * 1.4 + t * 4) * 1.5;
            if (Math.abs(x - (20.5 + wave)) < 3.5) {
              ci = isCraft ? (bVal < 0.62 ? 6 : 7) : 6;
            }
          }
          if (x >= 42 && x <= 59) {
            const wave = Math.cos(ry * 1.2 + t * 3.5) * 1.6;
            if (Math.abs(x - (51 + wave)) < 7.5) {
              ci = isCraft ? (bVal < 0.58 ? 4 : 3) : 4;
            }
          }
          // Orphan noise clutter on left naive side
          if (!isCraft && hash2D(x, y, 265) > 0.78) ci = 10;
        }

        // Animated pixel rain streaks on crafted side
        if (isCraft && ((x * 7 + y - rainTick) & 15) === 0 && (x % 5 === 1)) {
          ci = y < 28 ? 7 : 11;
        }

        const rgb = PAL[ci];
        const i = (y * PW + x) * 4;
        d[i] = rgb[0];
        d[i + 1] = rgb[1];
        d[i + 2] = rgb[2];
        d[i + 3] = 255;
      }
    }
    pc.putImageData(img, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pxBuf, 0, 0, w, h);
    ctx.restore();
  }

  // Split comparison divider
  ctx.strokeStyle = '#68e8f8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, h);
  ctx.stroke();

  labelIfFull(ctx, state, w, 'RAW ORPHANS', 12, 12, { fontSize: 9, pill: true });
  labelIfFull(ctx, state, w, 'CLUSTER + BAYER 4×4', w - 12, 12, {
    align: 'right',
    accent: '#68e8f8',
    fontSize: 9,
    pill: true,
  });
}

// ============================================================================
// 27. vector-flat-grain-shading — 扁平矢量噪点阴影
// ============================================================================
function drawVectorFlatGrainShading(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.45 + 0.32 * Math.sin(t * 0.9 - 1.55), 0.5);
  const splitX = clamp(ptr.x, 0.1, 0.9) * w;

  // Cached airbrush stipple grain tile for crisp 60fps tactile editorial shading
  const grainDark = getCachedCanvas('vec_grain_dark_v1', 128, 128, (c, cw, ch) => {
    const rng = mulberry32(271);
    for (let i = 0; i < 4200; i++) {
      const x = rng() * cw;
      const y = rng() * ch;
      // Vertically fading airbrush stipple density
      if (rng() < Math.pow(y / ch, 0.72)) {
        c.fillStyle = `rgba(28, 22, 32, ${0.18 + rng() * 0.44})`;
        c.fillRect(x, y, 1.35, 1.35);
      }
    }
  });

  const grainWarm = getCachedCanvas('vec_grain_warm_v1', 128, 128, (c, cw, ch) => {
    const rng = mulberry32(277);
    for (let i = 0; i < 3600; i++) {
      const x = rng() * cw;
      const y = rng() * ch;
      if (rng() < Math.pow(x / cw, 0.8)) {
        c.fillStyle = `rgba(255, 240, 212, ${0.16 + rng() * 0.36})`;
        c.fillRect(x, y, 1.35, 1.35);
      }
    }
  });

  const drawEditorialScene = (withGrain) => {
    // Warm cream sky
    ctx.fillStyle = '#f5ede0';
    ctx.fillRect(0, 0, w, h);

    // Floating warm golden moon/sun
    const sx = w * 0.68;
    const sy = h * 0.28;
    const sr = Math.min(w, h) * 0.15;
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, TWO_PI);
    ctx.fillStyle = '#f2b84b';
    ctx.fill();
    if (withGrain && grainDark) {
      ctx.clip();
      ctx.drawImage(grainDark, sx - sr, sy - sr * 0.2, sr * 2, sr * 1.4);
    }
    ctx.restore();

    // Back terracotta rolling hill
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.quadraticCurveTo(w * 0.34, h * 0.38, w * 0.72, h * 0.62);
    ctx.quadraticCurveTo(w * 0.88, h * 0.7, w, h * 0.58);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = '#d96b43';
    ctx.fill();
    if (withGrain && grainDark) {
      ctx.clip();
      ctx.drawImage(grainDark, 0, h * 0.45, w, h * 0.55);
    }
    ctx.restore();

    // Central deep-pine geometric architectural arch
    const ax = w * 0.34;
    const aw = w * 0.32;
    const ay = h * 0.34;
    const ah = h * 0.66;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax, h);
    ctx.lineTo(ax, ay + aw * 0.5);
    ctx.arc(ax + aw * 0.5, ay + aw * 0.5, aw * 0.5, Math.PI, 0, false);
    ctx.lineTo(ax + aw, h);
    ctx.closePath();
    ctx.fillStyle = '#1f4e52';
    ctx.fill();
    if (withGrain && grainDark) {
      ctx.clip();
      ctx.save();
      ctx.translate(ax + aw, ay);
      ctx.rotate(Math.PI * 0.5);
      ctx.drawImage(grainDark, 0, 0, ah, aw * 0.85);
      ctx.restore();
    }
    ctx.restore();

    // Inner warm peach doorway cutout
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax + aw * 0.26, h);
    ctx.lineTo(ax + aw * 0.26, ay + aw * 0.64);
    ctx.arc(ax + aw * 0.5, ay + aw * 0.64, aw * 0.24, Math.PI, 0, false);
    ctx.lineTo(ax + aw * 0.74, h);
    ctx.closePath();
    ctx.fillStyle = '#f4cca4';
    ctx.fill();
    if (withGrain && grainDark) {
      ctx.clip();
      ctx.drawImage(grainDark, ax, ay + aw * 0.4, aw, ah * 0.65);
    }
    ctx.restore();

    // Foreground sweeping deep-ochre hill
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.quadraticCurveTo(w * 0.48, h * 0.66, w, h * 0.84);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = '#2d3b4e';
    ctx.fill();
    if (withGrain && grainWarm) {
      ctx.clip();
      ctx.drawImage(grainWarm, 0, h * 0.64, w, h * 0.36);
    }
    ctx.restore();
  };

  // Left: Sterile flat corporate vector
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  drawEditorialScene(false);
  ctx.restore();

  // Right: Warm noise-grain editorial illustration
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  drawEditorialScene(true);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.11, seed: 278 });
  ctx.restore();

  // Interactive grain slider bar
  ctx.strokeStyle = '#f2b84b';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, h);
  ctx.stroke();

  labelIfFull(ctx, state, w, 'FLAT VECTOR', 12, 12, { dark: false, fontSize: 9, pill: true });
  labelIfFull(ctx, state, w, '+ NOISE GRAIN', w - 12, 12, {
    align: 'right',
    accent: '#d96b43',
    dark: false,
    fontSize: 9,
    pill: true,
  });
}

// ============================================================================
// 28. cyanotype-prussian-blueprint — 蓝晒法铁盐植物印痕
// ============================================================================
function drawCyanotypePrussianBlueprint(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.38 * Math.sin(t * 0.85), 0.5);
  // UV exposure development progress (0 = yellow-green unexposed iron salt, 1 = deep Prussian blue washed print)
  const exp = ptr.inside
    ? clamp(ptr.x, 0.08, 1)
    : clamp(0.28 + 0.72 * (0.5 + 0.5 * Math.sin(t * 0.9 - 0.5)), 0.14, 1);

  // Raw cotton rag paper margin
  ctx.fillStyle = '#f5f2e9';
  ctx.fillRect(0, 0, w, h);

  // Interpolated ferric sensitizer -> deep Prussian blue chemistry
  const r = Math.round(lerp(168, 13, exp));
  const g = Math.round(lerp(184, 58, exp));
  const b = Math.round(lerp(132, 108, exp));

  // Hand-coated brush-edge emulsion patch inside paper borders
  const pad = Math.min(w, h) * 0.075;
  ctx.save();
  ctx.beginPath();
  const rng = mulberry32(280);
  // Rough brush-stroke top & bottom emulsion edges
  ctx.moveTo(pad, pad);
  for (let x = pad; x <= w - pad; x += 12) ctx.lineTo(x, pad + (rng() - 0.5) * 6);
  for (let y = pad; y <= h - pad; y += 10) ctx.lineTo(w - pad + (rng() - 0.5) * 7, y);
  for (let x = w - pad; x >= pad; x -= 12) ctx.lineTo(x, h - pad + (rng() - 0.5) * 6);
  for (let y = h - pad; y >= pad; y -= 10) ctx.lineTo(pad + (rng() - 0.5) * 7, y);
  ctx.closePath();

  const prussGrad = ctx.createRadialGradient(w * 0.48, h * 0.46, 12, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
  prussGrad.addColorStop(0, `rgb(${Math.min(255, r + 14)}, ${Math.min(255, g + 22)}, ${Math.min(255, b + 28)})`);
  prussGrad.addColorStop(1, `rgb(${Math.max(4, r - 6)}, ${Math.max(18, g - 12)}, ${Math.max(42, b - 18)})`);
  ctx.fillStyle = prussGrad;
  ctx.fill();

  // Delicate multi-frond botanical fern silhouette exposed in ghostly frost-white & pale cyan translucency
  const drawFernFrond = (ox, oy, len, angle, curl, opacity) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    // Main rachis stem
    ctx.strokeStyle = `rgba(242, 248, 255, ${opacity * (0.45 + 0.55 * exp)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(curl * len * 0.25, -len * 0.5, curl * len * 0.4, -len);
    ctx.stroke();

    // Paired pinnae leaflets tapering gracefully toward tip
    const pairs = 15;
    for (let i = 1; i <= pairs; i++) {
      const u = i / (pairs + 1);
      const sx = curl * len * 0.4 * u * u;
      const sy = -len * u;
      const leafLen = len * 0.22 * Math.sin(Math.pow(u, 0.72) * Math.PI);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(side * (1.05 - u * 0.25) + curl * 0.2);
        // Translucent outer cyan-white halo (thin leaflet edges let some UV through!)
        ctx.fillStyle = `rgba(186, 224, 246, ${opacity * 0.46 * exp})`;
        ctx.beginPath();
        ctx.ellipse(0, -leafLen * 0.5, leafLen * 0.28, leafLen * 0.56, 0, 0, TWO_PI);
        ctx.fill();
        // Opaque frost-white inner vein core
        ctx.fillStyle = `rgba(248, 251, 255, ${opacity * (0.32 + 0.66 * exp)})`;
        ctx.beginPath();
        ctx.ellipse(0, -leafLen * 0.48, leafLen * 0.14, leafLen * 0.46, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  };

  drawFernFrond(w * 0.44, h * 0.88, h * 0.74, 0.14, 0.16, 1.0);
  drawFernFrond(w * 0.36, h * 0.88, h * 0.56, -0.32, -0.22, 0.82);
  drawFernFrond(w * 0.62, h * 0.86, h * 0.62, 0.36, 0.25, 0.72);
  ctx.restore();

  // Gentle UV sunbeam shimmer while developing
  if (exp < 0.96) {
    const uvX = w * exp;
    const uv = ctx.createLinearGradient(uvX - 24, 0, uvX + 24, 0);
    uv.addColorStop(0, 'rgba(186, 226, 255, 0)');
    uv.addColorStop(0.5, 'rgba(218, 240, 255, 0.24)');
    uv.addColorStop(1, 'rgba(186, 226, 255, 0)');
    ctx.fillStyle = uv;
    ctx.fillRect(uvX - 24, 0, 48, h);
  }

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.16, seed: 288 });
  labelIfFull(ctx, state, w, `UV EXPOSE ${Math.round(exp * 100)}%`, 12, 12, {
    kicker: 'PRUSSIAN CYANOTYPE',
    accent: '#7dd3fc',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 29. photomontage-surreal-cut — 超现实达达蒙太奇拼贴
// ============================================================================
function drawPhotomontageSurrealCut(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.3 * Math.cos(t * 0.85), 0.5 + 0.22 * Math.sin(t * 0.7));
  const ox = (ptr.x - 0.5) * 20;
  const oy = (ptr.y - 0.5) * 14;

  // Vintage sepia-teal archival photo backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#16252c');
  bg.addColorStop(0.55, '#253942');
  bg.addColorStop(1, '#1a2026');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle vintage star chart grid & halftone dots
  ctx.strokeStyle = 'rgba(228, 214, 186, 0.12)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.45, Math.min(w, h) * 0.38, 0, TWO_PI);
  ctx.moveTo(w * 0.08, h * 0.45);
  ctx.lineTo(w * 0.92, h * 0.45);
  ctx.stroke();

  // Cutout Layer 1: Cosmic swirl nebula & ringed Saturn erupting from the sliced classical bust!
  ctx.save();
  ctx.translate(w * 0.52 + ox * 0.5, h * 0.33 + oy * 0.4);
  const nebR = Math.min(w, h) * 0.3;
  // Crisp paper-cut drop shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 5;

  const neb = ctx.createRadialGradient(-nebR * 0.2, -nebR * 0.15, 2, 0, 0, nebR);
  neb.addColorStop(0, '#fff7ed');
  neb.addColorStop(0.28, '#f472b6');
  neb.addColorStop(0.62, '#6366f1');
  neb.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = neb;
  ctx.beginPath();
  ctx.arc(0, 0, nebR, 0, TWO_PI);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Ringed Saturn tilted across nebula
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.85)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, nebR * 1.32, nebR * 0.28, -0.3 + Math.sin(t * 0.9) * 0.06, 0, TWO_PI);
  ctx.stroke();

  // Twinkling clipped vintage stars
  const rngS = mulberry32(290);
  ctx.fillStyle = '#fffbeb';
  for (let i = 0; i < 18; i++) {
    const a = rngS() * TWO_PI;
    const d = rngS() * nebR * 0.88;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 0.8 + rngS() * 1.1, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();

  // Cutout Layer 2: Sliced Monochrome Classical Marble Bust (clean scissor cut at forehead!)
  ctx.save();
  ctx.translate(w * 0.48 - ox * 0.35, h * 0.68 - oy * 0.25);
  const bs = Math.min(w, h) * 0.34;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetX = 5;
  ctx.shadowOffsetY = 5;

  const marble = ctx.createLinearGradient(-bs * 0.6, -bs * 0.6, bs * 0.6, bs * 0.6);
  marble.addColorStop(0, '#f0ece1');
  marble.addColorStop(0.5, '#c4beb2');
  marble.addColorStop(1, '#78736a');
  ctx.fillStyle = marble;
  ctx.beginPath();
  // Clean horizontal surreal scissor-cut top rim
  ctx.moveTo(-bs * 0.44, -bs * 0.62);
  ctx.lineTo(bs * 0.44, -bs * 0.62);
  // Classical profile: cheek, nose silhouette, lips, chin, neck & draped pedestal shoulders
  ctx.lineTo(bs * 0.46, -bs * 0.3);
  ctx.lineTo(bs * 0.56, -bs * 0.14);
  ctx.lineTo(bs * 0.43, -bs * 0.08);
  ctx.lineTo(bs * 0.45, bs * 0.06);
  ctx.lineTo(bs * 0.34, bs * 0.22);
  ctx.lineTo(bs * 0.28, bs * 0.44);
  ctx.lineTo(bs * 0.78, bs * 0.72);
  ctx.lineTo(bs * 0.72, bs * 0.96);
  ctx.lineTo(-bs * 0.72, bs * 0.96);
  ctx.lineTo(-bs * 0.78, bs * 0.72);
  ctx.lineTo(-bs * 0.34, bs * 0.44);
  ctx.lineTo(-bs * 0.48, -bs * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Crisp paper scissor-cut white edge hairline + hollow elliptical rim on top
  ctx.strokeStyle = 'rgba(255, 250, 240, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#2a2634';
  ctx.beginPath();
  ctx.ellipse(0, -bs * 0.62, bs * 0.44, bs * 0.11, 0, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Cutout Layer 3: Oversized Vintage Brass Spyglass Telescope cutting diagonally across foreground!
  ctx.save();
  ctx.translate(w * 0.34 + ox * 0.9, h * 0.56 + oy * 0.85);
  ctx.rotate(-0.48 + Math.sin(t * 0.95) * 0.05);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
  ctx.shadowBlur = 11;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 7;

  const brass = ctx.createLinearGradient(0, -14, 0, 14);
  brass.addColorStop(0, '#fef08a');
  brass.addColorStop(0.35, '#ca8a04');
  brass.addColorStop(0.75, '#713f12');
  brass.addColorStop(1, '#d97706');
  const tLen = Math.min(w, h) * 0.62;
  ctx.fillStyle = brass;
  roundRect(ctx, -tLen * 0.5, -11, tLen * 0.45, 22, 2);
  ctx.fill();
  roundRect(ctx, -tLen * 0.06, -8, tLen * 0.36, 16, 2);
  ctx.fill();
  roundRect(ctx, tLen * 0.29, -5.5, tLen * 0.22, 11, 2);
  ctx.fill();
  // Teal telescope objective lens
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(-tLen * 0.5, 0, 4, 11, 0, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.14, seed: 299 });
  labelIfFull(ctx, state, w, 'DADA SCALE JUXTAPOSITION', 12, 12, {
    kicker: 'PHOTOMONTAGE',
    accent: '#f472b6',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 30. embroidery-thread-direction — 刺绣针脚走丝光泽
// ============================================================================
function drawEmbroideryThreadDirection(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.38 * Math.cos(t * 0.95), 0.5 + 0.34 * Math.sin(t * 0.95));
  const lightAng = Math.atan2(ptr.y - 0.5, ptr.x - 0.5);

  // Deep indigo silk satin embroidery hoop fabric
  const silkBg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  silkBg.addColorStop(0, '#1d2d44');
  silkBg.addColorStop(0.65, '#121d2e');
  silkBg.addColorStop(1, '#0b121e');
  ctx.fillStyle = silkBg;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven silk-cloth diagonal twill lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let i = -h; i < w + h; i += 5) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - h * 0.4, h);
    ctx.stroke();
  }

  const cx = w * 0.5;
  const cy = h * 0.52;
  const R = Math.min(w, h) * 0.38;

  // Draw a Suzhou-style satin-stitch embroidered petal where each thread reflects light anisotropically!
  // Specular highlight peaks when thread direction is perpendicular to light azimuth: |sin(threadAng - lightAng)|
  const drawSatinPetal = (angle, len, width, baseRgb, innerRgb, stitchCount) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    for (let i = 0; i < stitchCount; i++) {
      const u = (i / (stitchCount - 1)) * 2 - 1; // -1..1 across petal width
      const edgeFade = Math.sqrt(Math.max(0.05, 1 - u * u));
      const yStart = len * 0.12;
      const yEnd = len * (0.35 + 0.65 * edgeFade);
      const xStart = u * width * 0.22;
      const xMid = u * width * 0.54;
      const xEnd = u * width * 0.36;

      // Global orientation of this individual silk stitch
      const localDir = Math.atan2(yEnd - yStart, xEnd - xStart);
      const worldDir = angle + localDir;
      // Anisotropic silk specular sheen!
      const aniso = Math.pow(Math.abs(Math.sin(worldDir - lightAng)), 3.2);
      const blend = 0.25 + 0.75 * edgeFade;

      const r = clamp(Math.round(lerp(innerRgb[0], baseRgb[0], blend) + aniso * 96), 0, 255);
      const g = clamp(Math.round(lerp(innerRgb[1], baseRgb[1], blend) + aniso * 88), 0, 255);
      const b = clamp(Math.round(lerp(innerRgb[2], baseRgb[2], blend) + aniso * 84), 0, 255);

      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = Math.max(1.35, (width / stitchCount) * 1.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xStart, -yStart);
      ctx.quadraticCurveTo(xMid, -(yStart + yEnd) * 0.52, xEnd, -yEnd);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Back jade-emerald silk leaves (5 leaves)
  for (let i = 0; i < 5; i++) {
    const la = (i / 5) * TWO_PI + 0.32;
    drawSatinPetal(la, R * 1.08, R * 0.42, [46, 134, 112], [22, 74, 68], 22);
  }

  // Outer crimson-coral peony petals (8 petals)
  for (let i = 0; i < 8; i++) {
    const pa = (i / 8) * TWO_PI;
    drawSatinPetal(pa, R * 0.92, R * 0.5, [224, 92, 108], [148, 36, 58], 26);
  }

  // Inner blush-rose petals (6 petals, shifted angle so silk sheen contrasts crisply!)
  for (let i = 0; i < 6; i++) {
    const pa = (i / 6) * TWO_PI + 0.26;
    drawSatinPetal(pa, R * 0.58, R * 0.38, [248, 178, 186], [206, 86, 108], 20);
  }

  // Golden French-knot stamen cluster at center
  const rngK = mulberry32(303);
  for (let i = 0; i < 24; i++) {
    const a = rngK() * TWO_PI;
    const rad = rngK() * R * 0.16;
    const kx = cx + Math.cos(a) * rad;
    const ky = cy + Math.sin(a) * rad;
    ctx.fillStyle = i % 2 === 0 ? '#f6c453' : '#fde68a';
    ctx.beginPath();
    ctx.arc(kx, ky, 2.2, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 82, 16, 0.55)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // Virtual rotating light indicator dot
  const indR = R * 1.15;
  ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(lightAng) * indR, cy + Math.sin(lightAng) * indR, 3.2, 0, TWO_PI);
  ctx.fill();

  labelIfFull(ctx, state, w, `LIGHT ${Math.round(((lightAng * 180) / Math.PI + 360) % 360)}°`, 12, 12, {
    kicker: 'SILK ANISOTROPY',
    accent: '#f472b6',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 31. chalk-blackboard-handletter — 黑板粉笔手绘肌理
// ============================================================================
function drawChalkBlackboardHandletter(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.32 * Math.sin(t * 0.9), 0.5 + 0.18 * Math.cos(t * 0.7));

  // Cached deep slate-green chalkboard with organic chalk-eraser ghosting clouds
  const slateBase = getCachedCanvas('chalk_slate_v1', 256, 160, (c, cw, ch) => {
    const img = c.createImageData(cw, ch);
    const d = img.data;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        // Diagonal eraser wipe haze + fine slate tooth
        const wipe = fbm2D((x + y * 0.6) * 0.028, (y - x * 0.3) * 0.05, 4, 2.0, 0.55, 311);
        const grit = hash2D(x, y, 312);
        const vig = 1 - Math.hypot((x / cw - 0.5) * 1.15, (y / ch - 0.5) * 1.15) * 0.32;
        const haze = Math.pow(wipe, 1.5) * 34 + grit * 9;
        const i = (y * cw + x) * 4;
        d[i] = clamp(Math.round((24 + haze) * vig), 14, 96);
        d[i + 1] = clamp(Math.round((46 + haze * 1.05) * vig), 26, 124);
        d[i + 2] = clamp(Math.round((36 + haze * 0.95) * vig), 20, 108);
        d[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });

  if (slateBase) ctx.drawImage(slateBase, 0, 0, w, h);
  else {
    ctx.fillStyle = '#1b3026';
    ctx.fillRect(0, 0, w, h);
  }

  // Helper to stroke dry porous chalk lines (dotted rough chalk grains + dust halo)
  const chalkStroke = (pts, color, width, seed) => {
    const rng = mulberry32(seed);
    ctx.fillStyle = color;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.max(3, Math.ceil(len * 0.85));
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const px = lerp(x0, x1, u);
        const py = lerp(y0, y1, u);
        for (let k = 0; k < 4; k++) {
          const rx = px + (rng() - 0.5) * width;
          const ry = py + (rng() - 0.5) * width;
          ctx.globalAlpha = 0.25 + rng() * 0.58;
          ctx.fillRect(rx, ry, 1.2 + rng() * 1.4, 1.2 + rng() * 1.4);
        }
      }
    }
    ctx.globalAlpha = 1;
  };

  // Ornate cafe menu corner border flourishes
  const pad = Math.min(w, h) * 0.08;
  chalkStroke([[pad, pad], [w - pad, pad], [w - pad, h - pad], [pad, h - pad], [pad, pad]], '#f2efe6', 2.4, 315);

  // Hand-drawn steaming cafe latte cup on left
  const cupX = w * 0.31;
  const cupY = h * 0.58;
  const s = Math.min(w, h) * 0.24;
  // Cup body silhouette
  chalkStroke([
    [cupX - s * 0.62, cupY - s * 0.35],
    [cupX - s * 0.48, cupY + s * 0.45],
    [cupX + s * 0.48, cupY + s * 0.45],
    [cupX + s * 0.62, cupY - s * 0.35],
    [cupX - s * 0.62, cupY - s * 0.35],
  ], '#faf6eb', 3.4, 316);
  // Saucer & handle
  chalkStroke([[cupX - s * 0.86, cupY + s * 0.52], [cupX + s * 0.86, cupY + s * 0.52]], '#fde68a', 3.2, 317);
  chalkStroke([
    [cupX + s * 0.58, cupY - s * 0.22],
    [cupX + s * 0.88, cupY - s * 0.1],
    [cupX + s * 0.84, cupY + s * 0.22],
    [cupX + s * 0.52, cupY + s * 0.25],
  ], '#faf6eb', 3.0, 318);

  // Gently drifting animated chalk steam curls above cup
  for (let k = 0; k < 3; k++) {
    const sx = cupX + (k - 1) * s * 0.34;
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const sway = Math.sin(u * 4.5 - t * 2.2 + k * 1.4) * 5.5;
      pts.push([sx + sway, cupY - s * 0.5 - u * s * 0.92]);
    }
    chalkStroke(pts, k === 1 ? '#fde68a' : '#d8f3dc', 2.4, 320 + k);
  }

  // Hand-lettered chalk typography banner on right ("CAFE · BREW")
  ctx.save();
  ctx.translate(w * 0.67, h * 0.46);
  ctx.rotate(-0.04);
  const fSize = Math.max(18, Math.round(Math.min(w, h) * 0.14));
  ctx.font = `700 ${fSize}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Chalk outline + dusty chalk body
  ctx.fillStyle = 'rgba(250, 246, 235, 0.88)';
  ctx.fillText('CAFE', 0, -fSize * 0.48);
  ctx.fillStyle = 'rgba(253, 224, 138, 0.9)';
  ctx.fillText('BREW', 0, fSize * 0.52);
  ctx.restore();

  // Hand-drawn chalk ribbon divider & stars
  chalkStroke([[w * 0.51, h * 0.46], [w * 0.84, h * 0.44]], '#a7f3d0', 2.2, 330);

  // Interactive soft eraser haze / chalk smudge following pointer
  const ex = ptr.x * w;
  const ey = ptr.y * h;
  const hazeG = ctx.createRadialGradient(ex, ey, 2, ex, ey, Math.min(w, h) * 0.2);
  hazeG.addColorStop(0, 'rgba(244, 248, 242, 0.24)');
  hazeG.addColorStop(0.55, 'rgba(210, 228, 218, 0.1)');
  hazeG.addColorStop(1, 'rgba(27, 48, 38, 0)');
  ctx.fillStyle = hazeG;
  ctx.beginPath();
  ctx.arc(ex, ey, Math.min(w, h) * 0.2, 0, TWO_PI);
  ctx.fill();

  // Floating fine chalk dust motes drifting softly downward
  const rngD = mulberry32(341);
  ctx.fillStyle = 'rgba(250, 248, 240, 0.52)';
  for (let i = 0; i < 28; i++) {
    const dx = (rngD() * w + Math.sin(t * 0.8 + i) * 8 + w) % w;
    const dy = (rngD() * h + t * (6 + rngD() * 8)) % h;
    ctx.fillRect(dx, dy, 1.3, 1.3);
  }

  labelIfFull(ctx, state, w, 'SLATE DUST + GHOSTING', 12, 12, {
    kicker: 'CHALK HANDCRAFT',
    accent: '#fde68a',
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// 32. generative-flow-field — 生成艺术流场绘线
// ============================================================================
function drawGenerativeFlowField(ctx, w, h, t, state) {
  const ptr = getPointer(state, 0.5 + 0.28 * Math.cos(t * 0.75), 0.5 + 0.22 * Math.sin(t * 0.9));
  const vx = ptr.x * w;
  const vy = ptr.y * h;

  // Warm cream Xuan / cotton plotter paper
  ctx.fillStyle = '#f6f1e6';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.18, seed: 320 });

  // Plotter artwork subtle margin
  const pad = Math.min(w, h) * 0.055;
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.clip();

  // Smooth continuous noise vector field + live pointer vortex perturbation!
  const scale = 0.0068;
  const phase = t * 0.22;
  const fieldAngle = (x, y) => {
    const n = fbm2D(x * scale + phase, y * scale - phase * 0.5, 3, 2.0, 0.5, 323);
    let ang = n * TWO_PI * 1.45;

    // Live vortex swirl around pointer
    const dx = x - vx;
    const dy = y - vy;
    const dist2 = dx * dx + dy * dy;
    const rad = Math.min(w, h) * 0.26;
    const infl = Math.exp(-dist2 / (rad * rad));
    if (infl > 0.01) {
      const swirl = Math.atan2(dy, dx) + Math.PI * 0.56;
      // Smooth angular blend
      const diff = Math.atan2(Math.sin(swirl - ang), Math.cos(swirl - ang));
      ang += diff * infl * 0.92;
    }
    return ang;
  };

  // Seeded even grid with slight jitter for elegant non-clumping pen-plotter streamlines
  const cols = isCardMode(state, w) ? 14 : 18;
  const rows = isCardMode(state, w) ? 9 : 12;
  const rng = mulberry32(328);
  const stepLen = Math.max(3.2, Math.min(w, h) * 0.022);
  const maxSteps = 22;

  const inks = [
    'rgba(22, 48, 86, 0.72)',   // Deep indigo ink
    'rgba(32, 86, 108, 0.64)',  // Slate teal
    'rgba(52, 74, 106, 0.56)',  // Prussian mid
    'rgba(198, 68, 46, 0.78)',  // Restrained vermilion plotter accent
  ];

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let x = pad + ((c + 0.5 + (rng() - 0.5) * 0.65) / cols) * (w - pad * 2);
      let y = pad + ((r + 0.5 + (rng() - 0.5) * 0.65) / rows) * (h - pad * 2);
      const isAccent = ((r * 7 + c * 13) % 19) === 0;
      const col = isAccent ? inks[3] : inks[(r + c) % 3];

      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < maxSteps; s++) {
        const a = fieldAngle(x, y);
        x += Math.cos(a) * stepLen;
        y += Math.sin(a) * stepLen;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = isAccent ? 1.45 : 0.95;
      ctx.stroke();
    }
  }

  // Subtle vortex core indicator ring
  ctx.strokeStyle = 'rgba(198, 68, 46, 0.42)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(vx, vy, 12 + Math.sin(t * 2.5) * 2, 0, TWO_PI);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Crisp archival print border
  ctx.strokeStyle = 'rgba(28, 36, 52, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  labelIfFull(ctx, state, w, 'CURL-NOISE PLOTTER', 12, 12, {
    kicker: 'FLOW FIELD',
    accent: '#c6442e',
    dark: false,
    fontSize: 9.5,
    pill: true,
  });
}

// ============================================================================
// Export Registry & Golden Reference Timestamps
// ============================================================================
export const DEMOS = {
  'salt-crystal-burst': drawSaltCrystalBurst,
  'masking-fluid-preserve': drawMaskingFluidPreserve,
  'drybrush-sparkle-water': drawDrybrushSparkleWater,
  'wax-crayon-resist': drawWaxCrayonResist,
  'soft-pastel-velvet': drawSoftPastelVelvet,
  'alcohol-ink-cellular': drawAlcoholInkCellular,
  'cross-hatching-volume': drawCrossHatchingVolume,
  'stippling-ink-density': drawStipplingInkDensity,
  'line-weight-hierarchy': drawLineWeightHierarchy,
  'ligne-claire-clean': drawLigneClaireClean,
  'risograph-misregistration': drawRisographMisregistration,
  'linocut-gouge-chatter': drawLinocutGougeChatter,
  'copperplate-engraving': drawCopperplateEngraving,
  'mezzotint-velvet-dark': drawMezzotintVelvetDark,
  'screenprint-flat-stencil': drawScreenprintFlatStencil,
  'charcoal-reductive-erase': drawCharcoalReductiveErase,
  'gesture-drawing-flow': drawGestureDrawingFlow,
  'blind-contour-line': drawBlindContourLine,
  'ben-day-comic-dots': drawBenDayComicDots,
  'scratchboard-white-on-black': drawScratchboardWhiteOnBlack,
  'paper-collage-torn-edge': drawPaperCollageTornEdge,
  'papercut-lightbox-layers': drawPapercutLightboxLayers,
  'stained-glass-leadline': drawStainedGlassLeadline,
  'mosaic-tesserae-flow': drawMosaicTesseraeFlow,
  'low-poly-faceted-art': drawLowPolyFacetedArt,
  'pixel-art-dither-cluster': drawPixelArtDitherCluster,
  'vector-flat-grain-shading': drawVectorFlatGrainShading,
  'cyanotype-prussian-blueprint': drawCyanotypePrussianBlueprint,
  'photomontage-surreal-cut': drawPhotomontageSurrealCut,
  'embroidery-thread-direction': drawEmbroideryThreadDirection,
  'chalk-blackboard-handletter': drawChalkBlackboardHandletter,
  'generative-flow-field': drawGenerativeFlowField,
};

export const META = {
  'salt-crystal-burst': { goldenTime: 1.55 },
  'masking-fluid-preserve': { goldenTime: 1.4 },
  'drybrush-sparkle-water': { goldenTime: 1.6 },
  'wax-crayon-resist': { goldenTime: 1.5 },
  'soft-pastel-velvet': { goldenTime: 1.45 },
  'alcohol-ink-cellular': { goldenTime: 1.7 },
  'cross-hatching-volume': { goldenTime: 1.35 },
  'stippling-ink-density': { goldenTime: 1.5 },
  'line-weight-hierarchy': { goldenTime: 1.65 },
  'ligne-claire-clean': { goldenTime: 1.55 },
  'risograph-misregistration': { goldenTime: 1.45 },
  'linocut-gouge-chatter': { goldenTime: 1.6 },
  'copperplate-engraving': { goldenTime: 1.5 },
  'mezzotint-velvet-dark': { goldenTime: 1.7 },
  'screenprint-flat-stencil': { goldenTime: 5.7 },
  'charcoal-reductive-erase': { goldenTime: 1.6 },
  'gesture-drawing-flow': { goldenTime: 1.45 },
  'blind-contour-line': { goldenTime: 2.35 },
  'ben-day-comic-dots': { goldenTime: 1.55 },
  'scratchboard-white-on-black': { goldenTime: 1.6 },
  'paper-collage-torn-edge': { goldenTime: 1.5 },
  'papercut-lightbox-layers': { goldenTime: 1.45 },
  'stained-glass-leadline': { goldenTime: 1.55 },
  'mosaic-tesserae-flow': { goldenTime: 1.6 },
  'low-poly-faceted-art': { goldenTime: 1.5 },
  'pixel-art-dither-cluster': { goldenTime: 1.65 },
  'vector-flat-grain-shading': { goldenTime: 1.6 },
  'cyanotype-prussian-blueprint': { goldenTime: 1.8 },
  'photomontage-surreal-cut': { goldenTime: 1.5 },
  'embroidery-thread-direction': { goldenTime: 1.6 },
  'chalk-blackboard-handletter': { goldenTime: 1.55 },
  'generative-flow-field': { goldenTime: 1.65 },
};

export default DEMOS;
