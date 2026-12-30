// Yihui Atlas B-1229 Isolated Visual Motion Modules (7 verified & fixed entries).
// Reuses audited open-source algorithms from ./vendor/:
//   - bezier-easing@2.1.0 (MIT)
//   - d3-interpolate@3.0.1: zoom.js, basis.js, discrete.js (ISC)
//   - d3-ease@3.0.1: sin.js (BSD-3-Clause)
//   - d3-shape@3.2.0: monotone.js (ISC)
// Pure Canvas 2D, compatible with src/visuals/engine.js & src/visuals/index.js mountVisual().
// Supports auto-play, pointer hover/scrubbing, dual sizes (248x156 & 512x320), and prefers-reduced-motion.

import bezier from './vendor/bezier-easing.js';
import interpolateBasis from './vendor/d3-basis.js';
import interpolateDiscrete from './vendor/d3-discrete.js';
import { sinIn, sinOut } from './vendor/d3-ease-sin.js';
import { monotoneX as curveMonotoneX } from './vendor/d3-monotone.js';
import interpolateZoom from './vendor/d3-zoom-interpolator.js';

const clamp = (v, min = 0, max = 1) => (v < min ? min : v > max ? max : v);
const easeSinInOut = (t) => {
  t = clamp(t);
  return t < 0.5 ? 0.5 * sinIn(t * 2) : 0.5 + 0.5 * sinOut((t - 0.5) * 2);
};
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function roundRect(ctx, x, y, w, h, r) {
  const sw = Math.max(0, w), sh = Math.max(0, h);
  const rad = Math.max(0, Math.min(r, sw / 2, sh / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, sw, sh, rad);
  else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + sw, y, x + sw, y + sh, rad);
    ctx.arcTo(x + sw, y + sh, x, y + sh, rad);
    ctx.arcTo(x, y + sh, x, y, rad);
    ctx.arcTo(x, y, x + sw, y, rad);
    ctx.closePath();
  }
}

function drawMonotonePath(ctx, pts) {
  const curve = curveMonotoneX(ctx);
  curve.lineStart();
  for (const [x, y] of pts) curve.point(x, y);
  curve.lineEnd();
}

function drawContain(ctx, img, dx, dy, dw, dh) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const sc = Math.min(dw / iw, dh / ih);
  const rw = iw * sc, rh = ih * sc;
  const rx = dx + (dw - rw) / 2, ry = dy + (dh - rh) / 2;
  ctx.drawImage(img, 0, 0, iw, ih, rx, ry, rw, rh);
  return { x: rx, y: ry, w: rw, h: rh };
}

function d3CameraPose(img, from, to, v) {
  const aspect = (img.naturalHeight || img.height) / (img.naturalWidth || img.width);
  const toIso = ([cx, cy, span]) => [cx, cy * aspect, span];
  const [x, y, span] = interpolateZoom.rho(1.15)(toIso(from), toIso(to))(clamp(v));
  return [x, y / aspect, Math.min(1, span)];
}

function drawCameraView(ctx, img, dx, dy, dw, dh, cx, cy, spanW) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const dstAspect = dw / dh;
  const sw = clamp(spanW, 0.12, 1) * iw;
  const sh = Math.min(ih, sw / dstAspect);
  const effW = Math.min(iw, sh * dstAspect);
  const sx = clamp(cx * iw - effW / 2, 0, Math.max(0, iw - effW));
  const sy = clamp(cy * ih - sh / 2, 0, Math.max(0, ih - sh));
  ctx.drawImage(img, sx, sy, effW, sh, dx, dy, dw, dh);
  return {
    sx, sy, sw: effW, sh,
    toX: (u) => dx + ((u * iw - sx) / effW) * dw,
    toY: (v) => dy + ((v * ih - sy) / sh) * dh,
  };
}

function drawPill(ctx, text, x, y, bg, fg, align = 'left', compact = false) {
  ctx.save();
  ctx.font = `600 ${compact ? 8.5 : 10}px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif`;
  const tw = ctx.measureText(text).width;
  const px = compact ? 5 : 7, bh = compact ? 15 : 18;
  const bx = align === 'right' ? x - tw - px * 2 : align === 'center' ? x - (tw + px * 2) / 2 : x;
  roundRect(ctx, bx, y, tw + px * 2, bh, 4);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + px, y + bh / 2 + 0.5);
  ctx.restore();
}

// ============================================================================
// 1. ORBIT SHOT (环绕运镜) — NASA STS-119 ISS Flyaround (12 real frames, 6x2)
// ============================================================================
const ORBIT_EASE = bezier(0.36, 0.04, 0.64, 0.96);
// Estimated camera elevation/azimuth progression across the 12 STS-119 flyaround frames (0..180 deg)
const ORBIT_ANGLES = [0, 15, 32, 50, 72, 92, 112, 128, 144, 158, 170, 180];
const orbitAngleBasis = interpolateBasis(ORBIT_ANGLES);

function drawOrbitShot(ctx, w, h, t, state) {
  const { img, pointer } = state;
  ctx.fillStyle = '#0e1116';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;

  const isSheet = img.naturalWidth === 1680 && img.naturalHeight === 316;
  if (!isSheet) {
    drawContain(ctx, img, 0, 0, w, h);
    return;
  }

  const compact = w < 320;
  const period = 6.4;
  const rawU = state.isCleanThumb
    ? 0.42
    : pointer?.inside
      ? clamp(pointer.x)
      : easeSinInOut((t % period) / period < 0.5 ? ((t % period) / period) * 2 : (1 - (t % period) / period) * 2);
  const u = ORBIT_EASE(rawU);
  const fPos = u * 11;
  const idx0 = Math.floor(fPos);
  const idx1 = Math.min(11, idx0 + 1);
  const frac = fPos - idx0;
  const angleDeg = Math.round(orbitAngleBasis(u));

  const pad = compact ? 7 : 12;
  const hudH = compact ? 30 : 46;
  const stageW = w - pad * 2;
  const stageH = h - hudH - pad * 2;

  const drawCell = (idx, dx, dy, dw, dh, alpha = 1) => {
    const col = idx % 6, row = Math.floor(idx / 6);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, col * 280 + 1, row * 158 + 1, 278, 156, dx, dy, dw, dh);
    ctx.restore();
  };

  // Main locked-subject orbital viewport
  const aspect = 280 / 158;
  let vw = stageW, vh = vw / aspect;
  if (vh > stageH) { vh = stageH; vw = vh * aspect; }
  const vx = (w - vw) / 2;
  const vy = pad + (stageH - vh) / 2;

  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.clip();
  drawCell(idx0, vx, vy, vw, vh, 1);
  if (idx1 !== idx0 && frac > 0.02) drawCell(idx1, vx, vy, vw, vh, frac);

  // Subtle fixed-subject reticle on ISS center confirming orbit-around-subject (not pan)
  const cx = vx + vw / 2, cy = vy + vh * 0.48;
  ctx.strokeStyle = 'rgba(255, 226, 158, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, compact ? 10 : 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.strokeStyle = 'rgba(148, 197, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (!state.isCleanThumb) {
    drawPill(ctx, `绕飞角 ${String(angleDeg).padStart(3, '0')}°`, vx + 6, vy + 6, 'rgba(12,16,22,0.78)', '#93c5fd', 'left', compact);
  }

  // Bottom orbital arc compass + 12-frame progress strip
  const hudY = h - hudH - pad + 4;
  const arcR = compact ? 13 : 19;
  const arcCx = pad + arcR + 6;
  const arcCy = hudY + hudH - (compact ? 6 : 8);

  // 180-deg orbital track
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(arcCx, arcCy, arcR, Math.PI, 0, false);
  ctx.stroke();

  // Traversed arc
  const rad = Math.PI + (angleDeg / 180) * Math.PI;
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(arcCx, arcCy, arcR, Math.PI, rad, false);
  ctx.stroke();

  // Fixed subject dot (ISS)
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(arcCx, arcCy - 1, compact ? 2.4 : 3, 0, Math.PI * 2);
  ctx.fill();

  // Moving camera dot on orbital path
  const camX = arcCx + Math.cos(rad) * arcR;
  const camY = arcCy + Math.sin(rad) * arcR;
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(camX, camY);
  ctx.lineTo(arcCx, arcCy - 1);
  ctx.stroke();
  ctx.fillStyle = '#60a5fa';
  ctx.beginPath();
  ctx.arc(camX, camY, compact ? 3 : 3.8, 0, Math.PI * 2);
  ctx.fill();

  // 12-step frame scrub track on right of compass
  const trackX = arcCx + arcR + (compact ? 12 : 18);
  const trackW = w - pad - trackX;
  const trackY = hudY + hudH * 0.52;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(trackX, trackY);
  ctx.lineTo(trackX + trackW, trackY);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const px = trackX + (i / 11) * trackW;
    const active = Math.abs(fPos - i) < 0.6;
    ctx.fillStyle = active ? '#60a5fa' : i <= fPos ? 'rgba(147,197,253,0.55)' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(px, trackY, active ? (compact ? 3 : 3.8) : 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!compact) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = '500 9px ui-monospace, monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText('0° 腹面', trackX, trackY + 7);
    ctx.textAlign = 'center';
    ctx.fillText('90° 顶视地球', trackX + trackW / 2, trackY + 7);
    ctx.textAlign = 'right';
    ctx.fillText('180° 背面', trackX + trackW, trackY + 7);
  }
}

// ============================================================================
// 2. SPLIT SCREEN (分屏叙事) — NASA NBL 4-Way Synchronized Underwater Feed (4x3)
// ============================================================================
const SPLIT_EASE = bezier(0.4, 0.0, 0.2, 1.0);

function drawSplitScreen(ctx, w, h, t, state) {
  const { img, pointer } = state;
  ctx.fillStyle = '#0b1015';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;

  const isSheet = img.naturalWidth === 1440 && img.naturalHeight === 606;
  if (!isSheet) {
    drawContain(ctx, img, 0, 0, w, h);
    return;
  }

  const compact = w < 320;
  const pad = compact ? 6 : 11;
  const barH = compact ? 18 : 24;
  const availW = w - pad * 2;
  const availH = h - pad * 2 - barH;

  // Continuous live multi-frame playback across the 12 synchronized 4-split frames
  const loopDur = 4.8;
  const playU = state.isCleanThumb ? 0.36 : (t % loopDur) / loopDur;
  const fIdx = Math.floor(playU * 12) % 12;
  const col = fIdx % 4, row = Math.floor(fIdx / 4);

  // Focus mode: 0 = all 4 equal, 1 = Top Wide A+B, 2 = Bottom Helmet POV A+B, 3 = Astronaut A (Left Col), 4 = Astronaut B (Right Col)
  const focusU = state.isCleanThumb
    ? 0.1
    : pointer?.inside
      ? clamp(pointer.x)
      : (t % 9.6) / 9.6;
  const mode = focusU < 0.24 ? 0 : focusU < 0.44 ? 1 : focusU < 0.64 ? 2 : focusU < 0.82 ? 3 : 4;

  const aspect = 360 / 202;
  let vw = availW, vh = vw / aspect;
  if (vh > availH) { vh = availH; vw = vh * aspect; }
  const vx = (w - vw) / 2, vy = pad + (availH - vh) / 2;

  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, 4);
  ctx.clip();
  ctx.drawImage(img, col * 360, row * 202, 360, 202, vx, vy, vw, vh);

  // Dim non-highlighted quadrants to make parallel multi-camera relationships legible
  const hw = vw / 2, hh = vh / 2;
  const quads = [
    { x: vx, y: vy, active: mode === 0 || mode === 1 || mode === 3, tag: 'A 广角' },
    { x: vx + hw, y: vy, active: mode === 0 || mode === 1 || mode === 4, tag: 'B 广角' },
    { x: vx, y: vy + hh, active: mode === 0 || mode === 2 || mode === 3, tag: 'A 头盔POV' },
    { x: vx + hw, y: vy + hh, active: mode === 0 || mode === 2 || mode === 4, tag: 'B 头盔POV' },
  ];
  for (const q of quads) {
    if (!q.active) {
      ctx.fillStyle = 'rgba(8, 12, 18, 0.56)';
      ctx.fillRect(q.x, q.y, hw, hh);
    }
    if (!compact && !state.isCleanThumb) {
      drawPill(ctx, q.tag, q.x + 5, q.y + 5, q.active ? 'rgba(11,18,28,0.8)' : 'rgba(11,18,28,0.45)', q.active ? '#67e8f9' : '#94a3b8', 'left', true);
    }
  }

  // Crisp synchronized split-screen hairline crosshair
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = compact ? 1.5 : 2;
  ctx.beginPath();
  ctx.moveTo(vx + hw, vy); ctx.lineTo(vx + hw, vy + vh);
  ctx.moveTo(vx, vy + hh); ctx.lineTo(vx + vw, vy + hh);
  ctx.stroke();

  // Active group highlight border
  if (mode !== 0) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = compact ? 1.8 : 2.4;
    if (mode === 1) ctx.strokeRect(vx + 1, vy + 1, vw - 2, hh - 2);
    else if (mode === 2) ctx.strokeRect(vx + 1, vy + hh + 1, vw - 2, hh - 2);
    else if (mode === 3) ctx.strokeRect(vx + 1, vy + 1, hw - 2, vh - 2);
    else ctx.strokeRect(vx + hw + 1, vy + 1, hw - 2, vh - 2);
  }
  ctx.restore();

  // Bottom synchronized timecode bar
  const by = h - barH - pad + 4;
  const labels = ['四视角同步', '横向对比：双广角', '横向对比：双头盔POV', '纵向联动：A 组', '纵向联动：B 组'];
  const sec = 219 + fIdx * 3;
  const tc = `03:${String(sec - 180).padStart(2, '0')}`;
  ctx.fillStyle = 'rgba(226,232,240,0.85)';
  ctx.font = `600 ${compact ? 8.5 : 10}px ui-monospace, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(labels[mode], vx, by + barH / 2);
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'right';
  ctx.fillText(`SYNC ${tc} · 4-CAM`, vx + vw, by + barH / 2);
}

// ============================================================================
// 3. KINETIC TYPOGRAPHY (动态排版) — 'Trick or Treat' (24 real frames, 6x4)
// ============================================================================
// Visual accent energy curve across the 24 real frames (peaks at TRICK pop, invert, TREAT slam, lockup)
const KINETIC_ENERGY = [
  0.18, 0.72, 0.76, 0.74, 0.88, 0.90,
  0.84, 0.34, 0.30, 0.25, 0.56, 0.44,
  0.48, 0.62, 0.66, 0.96, 0.94, 0.92,
  0.82, 0.70, 0.78, 0.52, 0.80, 0.85,
];
const kineticDiscreteIdx = interpolateDiscrete(Array.from({ length: 24 }, (_, i) => i));
const KINETIC_PACE = bezier(0.32, 0.0, 0.22, 1.0);

function drawKineticTypography(ctx, w, h, t, state) {
  const { img, pointer } = state;
  ctx.fillStyle = '#0d0d0f';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;

  const isSheet = img.naturalWidth === 1620 && img.naturalHeight === 720;
  if (!isSheet) {
    drawContain(ctx, img, 0, 0, w, h);
    return;
  }

  const compact = w < 320;
  const pad = compact ? 7 : 12;
  const plotH = compact ? 28 : 42;
  const availW = w - pad * 2;
  const availH = h - pad * 2 - plotH - 6;

  const period = 5.2;
  const u = state.isCleanThumb
    ? 0.68
    : pointer?.inside
      ? clamp(pointer.x)
      : KINETIC_PACE((t % period) / period);
  const idx = kineticDiscreteIdx(u);
  const col = idx % 6, row = Math.floor(idx / 6);
  const energy = KINETIC_ENERGY[idx];

  const aspect = 270 / 180;
  let vw = availW, vh = vw / aspect;
  if (vh > availH) { vh = availH; vw = vh * aspect; }
  const vx = (w - vw) / 2, vy = pad + (availH - vh) / 2;

  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.clip();
  ctx.drawImage(img, col * 270, row * 180, 270, 180, vx, vy, vw, vh);
  ctx.restore();

  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.strokeStyle = energy > 0.82 ? 'rgba(249, 115, 22, 0.78)' : 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = energy > 0.82 ? 1.8 : 1;
  ctx.stroke();

  // Bottom monotone typographic rhythm curve (d3-shape monotone)
  const py = h - plotH - pad + 2;
  roundRect(ctx, vx, py, vw, plotH, 4);
  ctx.fillStyle = '#17171b';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const ix0 = vx + 8, ix1 = vx + vw - 8;
  const iyTop = py + (compact ? 6 : 10), iyBot = py + plotH - (compact ? 6 : 12);
  const pts = KINETIC_ENERGY.map((e, i) => [lerp(ix0, ix1, i / 23), lerp(iyBot, iyTop, e)]);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = compact ? 1.4 : 1.8;
  ctx.beginPath();
  drawMonotonePath(ctx, pts);
  ctx.stroke();

  // Live playhead
  const curX = lerp(ix0, ix1, idx / 23);
  const curY = lerp(iyBot, iyTop, energy);
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(curX, py + 3); ctx.lineTo(curX, py + plotH - 3);
  ctx.stroke();
  ctx.fillStyle = '#fb923c';
  ctx.beginPath();
  ctx.arc(curX, curY, compact ? 2.8 : 3.5, 0, Math.PI * 2);
  ctx.fill();

  if (!compact) {
    const beatTag = idx <= 0 ? '引入' : idx <= 6 ? '重音放大 TRICK' : idx <= 14 ? '黑白反转 OR' : idx <= 20 ? '倾角撞击 TREAT' : '收束落版';
    ctx.fillStyle = 'rgba(248,250,252,0.78)';
    ctx.font = '600 9px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`F${String(idx + 1).padStart(2, '0')}/24 · ${beatTag}`, ix0, py + plotH - 2);
  }
}

// ============================================================================
// 4. VISUAL HIERARCHY (视觉层级) — Theo van Doesburg 1920 La Section d'Or
// ============================================================================
// Normalized artwork boxes measured directly on trimmed 840x870 poster:
const VH_TIERS = [
  {
    key: 'L1', label: 'L1 主标题 · LA SECTION D’OR', color: '#f59e0b',
    cam: [0.5, 0.5, 1.0],
    rects: [[0.10, 0.105, 0.24, 0.165], [0.135, 0.28, 0.72, 0.115], [0.135, 0.60, 0.72, 0.11], [0.465, 0.735, 0.415, 0.15]],
  },
  {
    key: 'L2', label: 'L2 次级展讯 · INTERNATIONALE', color: '#38bdf8',
    cam: [0.5, 0.50, 0.86],
    rects: [[0.13, 0.395, 0.72, 0.215]],
  },
  {
    key: 'L3', label: 'L3 外框流派 · KUBISTEN', color: '#34d399',
    cam: [0.5, 0.5, 1.0],
    rects: [[0.33, 0.02, 0.64, 0.10], [0.87, 0.12, 0.10, 0.22], [0.02, 0.70, 0.10, 0.19], [0.02, 0.87, 0.45, 0.10]],
  },
  {
    key: 'L4', label: 'L4 角落署名 · THEO.V.D', color: '#f472b6',
    cam: [0.83, 0.88, 0.42],
    rects: [[0.89, 0.945, 0.10, 0.045]],
  },
];

function drawVisualHierarchy(ctx, w, h, t, state) {
  const { img, pointer } = state;
  ctx.fillStyle = '#191714';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;

  const compact = w < 320;
  const pad = compact ? 7 : 12;
  const barH = compact ? 20 : 28;
  const availH = h - pad * 2 - barH;
  const availW = w - pad * 2;

  const period = 9.6;
  const u = state.isCleanThumb
    ? 0.28
    : pointer?.inside
      ? clamp(pointer.x)
      : (t % period) / period;

  // Stage breakdown: 0..0.18 squint-blur weight proof, then L1 -> L2 -> L3 -> L4
  const isSquint = u < 0.18;
  const tierIdx = isSquint ? -1 : u < 0.44 ? 0 : u < 0.66 ? 1 : u < 0.84 ? 2 : 3;

  // Compute smooth D3 camera pose
  let cam = [0.5, 0.5, 1.0];
  if (tierIdx === 1) {
    const k = easeSinInOut(smoothstep(0.44, 0.54, u) * (1 - smoothstep(0.60, 0.66, u)));
    cam = d3CameraPose(img, [0.5, 0.5, 1.0], VH_TIERS[1].cam, k);
  } else if (tierIdx === 3) {
    const k = easeSinInOut(smoothstep(0.84, 0.93, u));
    cam = d3CameraPose(img, [0.5, 0.5, 1.0], VH_TIERS[3].cam, k);
  }

  const aspect = img.naturalWidth / img.naturalHeight;
  let vh = availH, vw = vh * aspect;
  if (vw > availW) { vw = availW; vh = vw / aspect; }
  const vx = (w - vw) / 2, vy = pad + (availH - vh) / 2;

  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, 4);
  ctx.clip();

  if (isSquint) {
    const blurK = Math.sin((u / 0.18) * Math.PI);
    ctx.filter = `blur(${(blurK * (compact ? 3.2 : 5.5)).toFixed(2)}px) contrast(${(1 + blurK * 0.35).toFixed(2)})`;
    drawCameraView(ctx, img, vx, vy, vw, vh, 0.5, 0.5, 1.0);
    ctx.filter = 'none';
  } else {
    const m = drawCameraView(ctx, img, vx, vy, vw, vh, cam[0], cam[1], cam[2]);
    const tier = VH_TIERS[tierIdx];
    // Dim everything outside the active tier's real poster bands using evenodd clip
    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, vw, vh);
    for (const [rx, ry, rw, rh] of tier.rects) {
      ctx.rect(m.toX(rx), m.toY(ry), rw * img.naturalWidth * (vw / m.sw), rh * img.naturalHeight * (vh / m.sh));
    }
    ctx.clip('evenodd');
    ctx.fillStyle = 'rgba(18, 15, 12, 0.62)';
    ctx.fillRect(vx, vy, vw, vh);
    ctx.restore();

    // Crisp editorial border around highlighted tier blocks
    ctx.strokeStyle = tier.color;
    ctx.lineWidth = compact ? 1.3 : 1.8;
    for (const [rx, ry, rw, rh] of tier.rects) {
      ctx.strokeRect(m.toX(rx), m.toY(ry), rw * img.naturalWidth * (vw / m.sw), rh * img.naturalHeight * (vh / m.sh));
    }
  }
  ctx.restore();

  // Bottom 4-tier visual reading order bar
  const by = h - barH - pad + 4;
  if (isSquint) {
    drawPill(ctx, '眯眼权重测试：最大黑块先入眼', w / 2, by + 2, 'rgba(38,34,28,0.9)', '#fde68a', 'center', compact);
  } else {
    const tier = VH_TIERS[tierIdx];
    const segW = Math.min(w - pad * 2, compact ? 228 : 420);
    const sx = (w - segW) / 2;
    const stepW = segW / 4;
    for (let i = 0; i < 4; i++) {
      const active = i === tierIdx;
      const bx = sx + i * stepW + 2;
      roundRect(ctx, bx, by + 2, stepW - 4, barH - 4, 4);
      ctx.fillStyle = active ? VH_TIERS[i].color : 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.fillStyle = active ? '#141210' : 'rgba(235,228,215,0.65)';
      ctx.font = `700 ${compact ? 8 : 9.5}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(compact ? VH_TIERS[i].key : `${VH_TIERS[i].key} ${['主标题', '展讯', '流派', '署名'][i]}`, bx + (stepW - 4) / 2, by + barH / 2);
    }
  }
}

// ============================================================================
// 5. USER FLOW (用户流程) — WMF Official Subscription Workflow (6 cropped steps)
// ============================================================================
const UF_STEPS = [
  { short: '1 触发', title: '1. 点击 Subscribe', role: 'Jorm', focus: [0.40, 0.25, 0.62], branch: false },
  { short: '2 弹窗', title: '2. 确认并提交请求', role: 'Jorm', focus: [0.49, 0.44, 0.56], branch: false },
  { short: '3 反馈', title: '3. 系统回执 Done', role: 'Jorm', focus: [0.55, 0.36, 0.58], branch: false },
  { short: '4 通知', title: '4. 对方收到红点通知', role: 'Werdna', focus: [0.56, 0.33, 0.60], branch: false },
  { short: '5 分支', title: '5. 审批分支 Allow/Deny', role: 'Werdna', focus: [0.43, 0.66, 0.58], branch: true },
  { short: '6 闭环', title: '6. 批准生效回流', role: 'Jorm', focus: [0.46, 0.58, 0.64], branch: false },
];
const UF_EASE = bezier(0.25, 0.1, 0.25, 1.0);

function drawUserFlow(ctx, w, h, t, state) {
  const { img, pointer } = state;
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;

  const isSheet = img.naturalWidth === 1680 && img.naturalHeight === 800;
  if (!isSheet) {
    drawContain(ctx, img, 0, 0, w, h);
    return;
  }

  const compact = w < 320;
  const pad = compact ? 7 : 12;
  const mapH = compact ? 30 : 48;
  const availW = w - pad * 2;
  const availH = h - pad * 2 - mapH - 6;

  const period = 9.0;
  const u = state.isCleanThumb
    ? 0.74
    : pointer?.inside
      ? clamp(pointer.x)
      : (t % period) / period;

  const stepFloat = clamp(u * 5.999, 0, 5.999);
  const stepIdx = Math.floor(stepFloat);
  const localU = stepFloat - stepIdx;
  const step = UF_STEPS[stepIdx];
  const col = stepIdx % 3, row = Math.floor(stepIdx / 3);

  // Compute zoom-in emphasis on the active UI trigger inside the high-res 560x400 cell
  const zoomK = UF_EASE(Math.sin(Math.min(1, localU / 0.85) * Math.PI)) * 0.65;
  const cellAspect = 560 / 400;
  let vw = availW, vh = vw / cellAspect;
  if (vh > availH) { vh = availH; vw = vh * aspectSafe(cellAspect); }
  const vx = (w - vw) / 2, vy = pad + (availH - vh) / 2;

  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.clip();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(vx, vy, vw, vh);

  // D3 zoom smoothly between full step screen and active interaction focus zone
  const [cx, cy, span] = interpolateZoom.rho(1.1)([0.5, 0.5, 1.0], step.focus)(zoomK);
  const sw = span * 560, sh = span * 400;
  const sx = col * 560 + clamp(cx * 560 - sw / 2, 0, 560 - sw);
  const sy = row * 400 + clamp(cy * 400 - sh / 2, 0, 400 - sh);
  ctx.drawImage(img, sx, sy, sw, sh, vx, vy, vw, vh);
  ctx.restore();

  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.strokeStyle = step.branch ? '#f59e0b' : '#38bdf8';
  ctx.lineWidth = compact ? 1.4 : 1.8;
  ctx.stroke();

  if (!state.isCleanThumb) {
    drawPill(ctx, compact ? step.short : `${step.title} (${step.role})`, vx + 6, vy + 6, 'rgba(15,23,42,0.84)', step.branch ? '#fcd34d' : '#7dd3fc', 'left', compact);
  }

  // Bottom 6-node User Flow state diagram with explicit decision diamond at Step 5
  const my = h - mapH - pad + 4;
  roundRect(ctx, vx, my, vw, mapH, 4);
  ctx.fillStyle = '#21252e';
  ctx.fill();

  const nx0 = vx + (compact ? 14 : 26), nx1 = vx + vw - (compact ? 14 : 26);
  const ny = my + (compact ? mapH * 0.5 : mapH * 0.42);
  const xs = UF_STEPS.map((_, i) => lerp(nx0, nx1, i / 5));

  // Connecting flow arrows
  ctx.strokeStyle = 'rgba(148,163,184,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(xs[0], ny); ctx.lineTo(xs[5], ny);
  ctx.stroke();

  // Traversed flow highlight
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(xs[0], ny); ctx.lineTo(xs[stepIdx], ny);
  ctx.stroke();

  // Branch indicator from Step 5 (Deny Access alternate path)
  if (!compact) {
    const bx = xs[4], byBot = my + mapH - 9;
    ctx.strokeStyle = stepIdx === 4 ? '#f59e0b' : 'rgba(245,158,11,0.38)';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(bx, ny + 6); ctx.lineTo(bx, byBot); ctx.lineTo(bx + 30, byBot);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = stepIdx === 4 ? '#fcd34d' : 'rgba(252,211,77,0.55)';
    ctx.font = '600 8px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Deny 退回', bx + 33, byBot);
  }

  for (let i = 0; i < 6; i++) {
    const active = i === stepIdx;
    const passed = i < stepIdx;
    const x = xs[i];
    if (UF_STEPS[i].branch) {
      // Diamond decision node
      const r = active ? (compact ? 5.5 : 7) : (compact ? 4 : 5);
      ctx.beginPath();
      ctx.moveTo(x, ny - r); ctx.lineTo(x + r, ny); ctx.lineTo(x, ny + r); ctx.lineTo(x - r, ny); ctx.closePath();
      ctx.fillStyle = active ? '#f59e0b' : passed ? '#38bdf8' : '#334155';
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = active ? 1.5 : 0.8;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, ny, active ? (compact ? 4.5 : 5.5) : (compact ? 3 : 3.8), 0, Math.PI * 2);
      ctx.fillStyle = active ? '#38bdf8' : passed ? '#0ea5e9' : '#334155';
      ctx.fill();
      if (active) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke(); }
    }
    if (!compact) {
      ctx.fillStyle = active ? '#f8fafc' : 'rgba(203,213,225,0.62)';
      ctx.font = '600 8.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(UF_STEPS[i].short, x, ny + 9);
    }
  }
}
function aspectSafe(a) { return a; }

// ============================================================================
// 6. J-CUT & L-CUT (J 剪辑与 L 剪辑) — CMA CC0 Corridor + Spinet Dual Timeline
// ============================================================================
const J_AUDIO_START = 0.16;
const V_CUT_IN = 0.36;
const V_CUT_OUT = 0.70;
const L_AUDIO_END = 0.88;
const JL_ENV_Y = [0, 0, 0.25, 0.62, 0.86, 0.92, 0.78, 0.95, 0.88, 0.72, 0.42, 0.14, 0];

function drawJCutLCut(ctx, w, h, t, state) {
  const { img, pointer } = state;
  ctx.fillStyle = '#141210';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;

  const isSheet = img.naturalWidth === 1280 && img.naturalHeight === 480;
  if (!isSheet) {
    drawContain(ctx, img, 0, 0, w, h);
    return;
  }

  const compact = w < 320;
  const pad = compact ? 7 : 12;
  const tlH = compact ? 48 : 74;
  const availW = w - pad * 2;
  const availH = h - pad * 2 - tlH - 6;

  const period = 7.2;
  const u = state.isCleanThumb
    ? 0.27
    : pointer?.inside
      ? clamp(pointer.x)
      : (t % period) / period;

  const inPianoVideo = u >= V_CUT_IN && u < V_CUT_OUT;
  const inJZone = u >= J_AUDIO_START && u < V_CUT_IN;
  const inLZone = u >= V_CUT_OUT && u <= L_AUDIO_END;
  const audioLevel = u < J_AUDIO_START || u > L_AUDIO_END
    ? 0
    : u < V_CUT_IN
      ? easeSinInOut((u - J_AUDIO_START) / (V_CUT_IN - J_AUDIO_START))
      : u <= V_CUT_OUT
        ? 1
        : 1 - easeSinInOut((u - V_CUT_OUT) / (L_AUDIO_END - V_CUT_OUT));

  // Upper cinema monitor (real CMA CC0 etching corridor <-> CMA CC0 spinet room)
  const aspect = 640 / 480;
  let vw = availW, vh = vw / aspect;
  if (vh > availH) { vh = availH; vw = vh * aspect; }
  const vx = (w - vw) / 2, vy = pad + (availH - vh) / 2;

  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.clip();
  ctx.drawImage(img, inPianoVideo ? 640 : 0, 0, 640, 480, vx, vy, vw, vh);

  // Subtle off-screen acoustic cue during J-Cut (sound entering corridor) & L-Cut (sound lingering)
  if ((inJZone || inLZone) && audioLevel > 0.04) {
    const gx = vx + vw * 0.88, gy = vy + vh * 0.56;
    const rad = vw * (0.28 + 0.35 * audioLevel);
    const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, rad);
    g.addColorStop(0, `rgba(251, 191, 36, ${(0.34 * audioLevel).toFixed(3)})`);
    g.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(vx, vy, vw, vh);

    // Delicate concentric sound ripples entering from off-screen doorway
    ctx.strokeStyle = `rgba(253, 224, 130, ${(0.62 * audioLevel).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const rr = ((k * 0.33 + (u * 5) % 1) % 1) * vw * 0.32 + 8;
      ctx.beginPath();
      ctx.arc(gx, gy, rr, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
    }
  }
  ctx.restore();

  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.strokeStyle = inJZone ? '#f59e0b' : inLZone ? '#38bdf8' : 'rgba(240,232,216,0.22)';
  ctx.lineWidth = (inJZone || inLZone) ? 1.8 : 1;
  ctx.stroke();

  if (!state.isCleanThumb) {
    const tag = inJZone
      ? 'J-Cut · 走廊画面 + 琴声先入'
      : inLZone
        ? 'L-Cut · 切回走廊 + 琴声余韵'
        : inPianoVideo
          ? '镜头 B · 琴房实景'
          : '镜头 A · 安静走廊';
    const colTag = inJZone ? '#fcd34d' : inLZone ? '#7dd3fc' : '#e7e0d2';
    drawPill(ctx, compact ? tag.split(' · ')[0] : tag, vx + 6, vy + 6, 'rgba(16,14,12,0.82)', colTag, 'left', compact);
  }

  // Lower NLE Dual-Track Timeline (V track vs staggered A track)
  const ty = h - tlH - pad + 4;
  const tx = pad, tw = w - pad * 2;
  roundRect(ctx, tx, ty, tw, tlH, 5);
  ctx.fillStyle = '#1d1b18';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const lblW = compact ? 18 : 30;
  const rx0 = tx + lblW + 4, rx1 = tx + tw - 8;
  const rw = rx1 - rx0;
  const trackH = compact ? 14 : 18;
  const vY = ty + (compact ? 6 : 8);
  const aY = vY + trackH + (compact ? 5 : 6);
  const uX = (p) => rx0 + p * rw;

  // Track labels
  ctx.fillStyle = 'rgba(235,228,215,0.75)';
  ctx.font = `700 ${compact ? 8 : 9.5}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('V', tx + lblW / 2 + 2, vY + trackH / 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('A', tx + lblW / 2 + 2, aY + trackH / 2);

  // V Track: A (Corridor) | B (Piano) | A (Corridor)
  roundRect(ctx, uX(0), vY, uX(V_CUT_IN) - uX(0) - 1, trackH, 3);
  ctx.fillStyle = '#3f3b35'; ctx.fill();
  roundRect(ctx, uX(V_CUT_IN) + 1, vY, uX(V_CUT_OUT) - uX(V_CUT_IN) - 2, trackH, 3);
  ctx.fillStyle = '#8b5e34'; ctx.fill();
  roundRect(ctx, uX(V_CUT_OUT) + 1, vY, uX(1) - uX(V_CUT_OUT) - 1, trackH, 3);
  ctx.fillStyle = '#3f3b35'; ctx.fill();

  // A Track: Quiet | Spinet Audio (starts EARLY at J_AUDIO_START, ends LATE at L_AUDIO_END) | Quiet
  roundRect(ctx, uX(0), aY, rw, trackH, 3);
  ctx.fillStyle = '#292622'; ctx.fill();
  const ax0 = uX(J_AUDIO_START), ax1 = uX(L_AUDIO_END);
  roundRect(ctx, ax0, aY, ax1 - ax0, trackH, 3);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.28)'; ctx.fill();
  ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.2; ctx.stroke();

  // Monotone-smoothed spinet audio waveform inside A clip
  const wavePts = JL_ENV_Y.map((val, i) => [lerp(ax0 + 3, ax1 - 3, i / (JL_ENV_Y.length - 1)), aY + trackH - 3 - val * (trackH - 6)]);
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  drawMonotonePath(ctx, wavePts);
  ctx.stroke();

  // Highlight J-Cut & L-Cut stagger zones
  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.fillRect(uX(J_AUDIO_START), ty + 2, uX(V_CUT_IN) - uX(J_AUDIO_START), tlH - 4);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.20)';
  ctx.fillRect(uX(V_CUT_OUT), ty + 2, uX(L_AUDIO_END) - uX(V_CUT_OUT), tlH - 4);

  if (!compact) {
    ctx.font = '700 8.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5efe2';
    ctx.fillText('走廊 A', (uX(0) + uX(V_CUT_IN)) / 2, vY + trackH / 2);
    ctx.fillText('琴房 B', (uX(V_CUT_IN) + uX(V_CUT_OUT)) / 2, vY + trackH / 2);
    ctx.fillText('走廊 A', (uX(V_CUT_OUT) + uX(1)) / 2, vY + trackH / 2);
    ctx.fillStyle = '#fcd34d';
    ctx.fillText('J 剪', (uX(J_AUDIO_START) + uX(V_CUT_IN)) / 2, ty + tlH - 10);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('L 剪', (uX(V_CUT_OUT) + uX(L_AUDIO_END)) / 2, ty + tlH - 10);
  }

  // Live playhead across both tracks
  const phX = uX(u);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(phX, ty + 2); ctx.lineTo(phX, ty + tlH - 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(phX - 4, ty + 2); ctx.lineTo(phX + 4, ty + 2); ctx.lineTo(phX, ty + 7); ctx.closePath();
  ctx.fill();
}

// ============================================================================
// 7. THREE-POINT LIGHTING (三点布光) — CMA 1978.22 Chantrey Marble Bust (CC0)
// ============================================================================
const TPL_ZONES = [
  { key: 'KEY', label: '1 主光 Key · 左前塑形', color: '#fbbf24', cam: [0.43, 0.39, 0.56], spot: [0.42, 0.39, 0.16, 0.15], lamps: [1, 0, 0] },
  { key: 'FILL', label: '2 补光 Fill · 柔化右侧暗部', color: '#60a5fa', cam: [0.57, 0.50, 0.56], spot: [0.57, 0.50, 0.14, 0.16], lamps: [1, 1, 0] },
  { key: 'RIM', label: '3 轮廓光 Rim · 发顶肩缘分离', color: '#34d399', cam: [0.50, 0.31, 0.60], spot: [0.50, 0.29, 0.21, 0.12], lamps: [1, 1, 1] },
  { key: 'ALL', label: '4 三光合流 · 立体与背景分离', color: '#e2e8f0', cam: [0.50, 0.50, 1.00], spot: null, lamps: [1, 1, 1] },
];

function drawThreePointLighting(ctx, w, h, t, state) {
  const { img, pointer } = state;
  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;

  const compact = w < 320;
  const pad = compact ? 7 : 12;
  const rightW = compact ? 0 : Math.min(156, Math.round(w * 0.33));
  const barH = compact ? 20 : 0;
  const stageW = w - pad * 2 - (compact ? 0 : rightW + 10);
  const stageH = h - pad * 2 - barH;

  const period = 9.2;
  const u = state.isCleanThumb
    ? 0.14
    : pointer?.inside
      ? clamp(pointer.x)
      : (t % period) / period;

  const seg = clamp(u * 3.999, 0, 3.999);
  const zIdx = Math.floor(seg);
  const zLocal = seg - zIdx;
  const curZ = TPL_ZONES[zIdx];
  const nextZ = TPL_ZONES[(zIdx + 1) % 4];
  const blend = smoothstep(0.76, 1.0, zLocal);
  const cam = d3CameraPose(img, curZ.cam, nextZ.cam, easeSinInOut(blend));

  const aspect = img.naturalWidth / img.naturalHeight;
  let vh = stageH, vw = vh * aspect;
  if (vw > stageW) { vw = stageW; vh = vw / aspect; }
  const vx = compact ? (w - vw) / 2 : pad + (stageW - vw) / 2;
  const vy = pad + (stageH - vh) / 2;

  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.clip();
  const m = drawCameraView(ctx, img, vx, vy, vw, vh, cam[0], cam[1], cam[2]);

  // Soft photographic spotlight vignette on the active real lighting zone (never fabricating light)
  if (curZ.spot && blend < 0.7) {
    const alpha = (1 - blend / 0.7) * 0.52;
    const [sx, sy, rx, ry] = curZ.spot;
    const cx = m.toX(sx), cy = m.toY(sy);
    const erx = rx * img.naturalWidth * (vw / m.sw);
    const ery = ry * img.naturalHeight * (vh / m.sh);
    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, vw, vh);
    ctx.ellipse(cx, cy, erx, ery, 0, 0, Math.PI * 2);
    ctx.clip('evenodd');
    ctx.fillStyle = `rgba(10, 11, 14, ${alpha.toFixed(3)})`;
    ctx.fillRect(vx, vy, vw, vh);
    ctx.restore();

    ctx.strokeStyle = curZ.color;
    ctx.lineWidth = compact ? 1.3 : 1.7;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, erx, ery, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  roundRect(ctx, vx, vy, vw, vh, 5);
  ctx.strokeStyle = curZ.color;
  ctx.lineWidth = compact ? 1.2 : 1.6;
  ctx.stroke();

  if (compact) {
    drawPill(ctx, curZ.label.split(' · ')[0], w / 2, h - barH - pad + 4, 'rgba(24,26,31,0.9)', curZ.color, 'center', true);
    return;
  }

  // Right studio top-down 3-point lighting diagram (synchronized with real sculpture inspection)
  const rx = pad + stageW + 10;
  const ry = pad;
  const rh = h - pad * 2;
  roundRect(ctx, rx, ry, rightW, rh, 5);
  ctx.fillStyle = '#1b1d22';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Top-down lighting rig map
  const dCx = rx + rightW / 2;
  const dCy = ry + rh * 0.36;
  const dR = Math.min(rightW * 0.34, rh * 0.22);

  // Subject circle (marble bust)
  ctx.fillStyle = '#e5e0d5';
  ctx.beginPath(); ctx.arc(dCx, dCy, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(226,232,240,0.65)';
  ctx.font = '600 8px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('主体', dCx, dCy + 18);

  const lamps = [
    { name: 'Key 主光', ang: Math.PI * 0.72, color: '#fbbf24', on: curZ.lamps[0], hi: zIdx === 0 },
    { name: 'Fill 补光', ang: Math.PI * 0.26, color: '#60a5fa', on: curZ.lamps[1], hi: zIdx === 1 },
    { name: 'Rim 轮廓', ang: -Math.PI * 0.32, color: '#34d399', on: curZ.lamps[2], hi: zIdx === 2 },
  ];
  for (const l of lamps) {
    const lx = dCx + Math.cos(l.ang) * dR;
    const ly = dCy + Math.sin(l.ang) * dR;
    ctx.strokeStyle = l.hi ? l.color : l.on ? `${l.color}88` : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = l.hi ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(dCx, dCy); ctx.stroke();
    ctx.fillStyle = l.on ? l.color : '#334155';
    ctx.beginPath(); ctx.arc(lx, ly, l.hi ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
    if (l.hi) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke(); }
  }

  // 4-step legend rows below studio map
  const listY = ry + rh * 0.62;
  const rowH = Math.floor((rh * 0.34) / 4);
  for (let i = 0; i < 4; i++) {
    const active = i === zIdx;
    const ly = listY + i * rowH;
    roundRect(ctx, rx + 8, ly, rightW - 16, rowH - 4, 4);
    ctx.fillStyle = active ? 'rgba(255,255,255,0.11)' : 'transparent';
    ctx.fill();
    ctx.fillStyle = active ? TPL_ZONES[i].color : 'rgba(203,213,225,0.58)';
    ctx.font = `${active ? '700' : '500'} 9px ui-monospace, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(TPL_ZONES[i].label.split(' · ')[0], rx + 14, ly + (rowH - 4) / 2);
  }
}

export const B1229_DEMOS = {
  'orbit-shot': drawOrbitShot,
  'split-screen': drawSplitScreen,
  'kinetic-typography': drawKineticTypography,
  'visual-hierarchy': drawVisualHierarchy,
  'user-flow': drawUserFlow,
  'j-cut-l-cut': drawJCutLCut,
  'three-point-lighting': drawThreePointLighting,
};

export const B1229_META = {
  'orbit-shot': { goldenTime: 1.55, frameSheet: true },
  'split-screen': { goldenTime: 1.80, frameSheet: true },
  'kinetic-typography': { goldenTime: 3.40, frameSheet: true },
  'visual-hierarchy': { goldenTime: 2.80, frameSheet: false },
  'user-flow': { goldenTime: 6.40, frameSheet: true },
  'j-cut-l-cut': { goldenTime: 1.95, frameSheet: true },
  'three-point-lighting': { goldenTime: 1.20, frameSheet: false },
};
