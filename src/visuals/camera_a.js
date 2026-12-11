// Camera & Editing Live Visuals — Part A (8 terms)
// 1:1 reference-grounded 60fps Canvas demos for Yihui Atlas:
// dolly-in-out, orbit-shot, parallax, dolly-zoom, tracking-shot, rack-focus, long-take, match-cut

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';

// ── Shared Cinema Rendering Helpers ─────────────────────────────────────────

const DARK_BG = '#121110';
const AMBER = '#e5a94c';
const AMBER_SOFT = 'rgba(229, 169, 76, 0.28)';
const CRIMSON = '#e05a47';
const PAPER = '#f6f3ec';

function drawLoadingSlate(ctx, w, h, label) {
  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(246, 243, 236, 0.35)';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label || 'LOADING FRAME…', w / 2, h / 2);
}

// Draw a normalized sub-rect { sx, sy, sw, sh } from img with cover-fit inside (w, h),
// plus optional zoom scale, pixel pan (panX, panY), alignX/alignY, and opacity.
function drawCropCover(ctx, img, crop, w, h, opts = {}) {
  if (!img || !img.naturalWidth) return;
  const scale = opts.scale ?? 1;
  const panX = opts.panX ?? 0;
  const panY = opts.panY ?? 0;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.002) return;

  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.translate(w / 2 + panX, h / 2 + panY);
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -h / 2);
  drawImageFit(ctx, img, 0, 0, w, h, {
    sx: crop.sx,
    sy: crop.sy,
    sw: crop.sw,
    sh: crop.sh,
    fit: opts.fit || 'cover',
    alignX: opts.alignX ?? 0.5,
    alignY: opts.alignY ?? 0.5,
  });
  ctx.restore();
}

function drawVignette(ctx, w, h, strength = 0.42) {
  const g = ctx.createRadialGradient(
    w * 0.5, h * 0.5, Math.min(w, h) * 0.28,
    w * 0.5, h * 0.5, Math.max(w, h) * 0.74
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(10,9,8,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawViewfinder(ctx, w, h, pad = 12, len = 12, color = 'rgba(246, 243, 236, 0.5)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(pad, pad + len); ctx.lineTo(pad, pad); ctx.lineTo(pad + len, pad);
  // Top-right
  ctx.moveTo(w - pad - len, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + len);
  // Bottom-left
  ctx.moveTo(pad, h - pad - len); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + len, h - pad);
  // Bottom-right (inset slightly so it stays elegant around visual-tabs)
  ctx.moveTo(w - pad - len, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - len);
  ctx.stroke();
  ctx.restore();
}

function drawTopPill(ctx, x, y, text, opts = {}) {
  ctx.save();
  const fontSize = opts.fontSize || 10;
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const tw = ctx.measureText(text).width;
  const padX = opts.padX ?? 7;
  const bh = opts.height ?? 19;
  const dotR = opts.dotColor ? 3 : 0;
  const extra = opts.dotColor ? 10 : 0;
  const totalW = tw + padX * 2 + extra;
  const rx = opts.alignRight ? x - totalW : x;

  roundRect(ctx, rx, y, totalW, bh, 5);
  ctx.fillStyle = opts.bg || 'rgba(16, 15, 13, 0.72)';
  ctx.fill();
  ctx.strokeStyle = opts.border || 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (opts.dotColor) {
    ctx.beginPath();
    ctx.arc(rx + padX + dotR, y + bh / 2, dotR, 0, Math.PI * 2);
    ctx.fillStyle = opts.dotColor;
    ctx.fill();
  }

  ctx.fillStyle = opts.color || 'rgba(246, 243, 236, 0.9)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rx + padX + extra, y + bh / 2 + 0.5);
  ctx.restore();
  return totalW;
}

// Smooth ping-pong 0 -> 1 -> 0 with gentle dwells at ends
function pingPongDwell(t, period = 6.4, dwell = 0.12) {
  const phase = ((t % period) + period) % period / period; // 0..1
  const half = phase < 0.5 ? phase * 2 : (1 - phase) * 2; // 0..1..0
  const mapped = clamp((half - dwell) / (1 - dwell * 2));
  return easeInOutCubic(mapped);
}

// Blend across N ordered crops using continuous u in [0, 1]
function drawMultiFrameSequence(ctx, img, frames, u, w, h, getFrameOpts) {
  const n = frames.length;
  const pos = clamp(u) * (n - 1);
  const idx0 = Math.min(Math.floor(pos), n - 2);
  const idx1 = idx0 + 1;
  const localT = smoothstep(0.08, 0.92, pos - idx0);

  const o0 = getFrameOpts ? getFrameOpts(idx0, localT, false) : {};
  const o1 = getFrameOpts ? getFrameOpts(idx1, localT, true) : {};

  drawCropCover(ctx, img, frames[idx0], w, h, { ...o0, alpha: 1 });
  if (localT > 0.002) {
    drawCropCover(ctx, img, frames[idx1], w, h, { ...o1, alpha: localT });
  }
}

// ── 1. DOLLY IN / OUT (推拉镜头) ────────────────────────────────────────────
// Ref: 3-frame DJI rock-ridge pullback (0.0s close -> 2.7s mid -> 5.8s far)
const DOLLY_FRAMES = [
  { sx: 0.002, sy: 0.152, sw: 0.326, sh: 0.630 },
  { sx: 0.336, sy: 0.152, sw: 0.326, sh: 0.630 },
  { sx: 0.672, sy: 0.152, sw: 0.326, sh: 0.630 },
];

// Normalized hiker position & box height inside each crop (tracked from ref)
const DOLLY_SUBJECT = [
  { cx: 0.56, cy: 0.77, bh: 0.36, bw: 0.14 }, // 0.0s: close, tall
  { cx: 0.68, cy: 0.58, bh: 0.16, bw: 0.08 }, // 2.7s: mid, smaller
  { cx: 0.57, cy: 0.45, bh: 0.08, bw: 0.05 }, // 5.8s: far, tiny on ridge
];

function drawDollyInOut(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'DOLLY IN / OUT');
  }
  const compact = state.isCard || w < 275;
  const period = 7.2;
  const rawPhase = ((t % period) + period) % period / period;
  const autoU = pingPongDwell(t, period, 0.10);
  const u = state.pointer.inside ? clamp(state.pointer.x) : autoU;
  const pullingOut = state.pointer.inside ? true : rawPhase < 0.5;

  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  // Continuous pullback illusion: each frame gently scales down as we pull out
  drawMultiFrameSequence(ctx, state.img, DOLLY_FRAMES, u, w, h, (idx, localT, isNext) => {
    const segScale = isNext
      ? lerp(1.14, 1.0, localT)
      : lerp(1.06, 0.96, localT);
    return { scale: segScale, alignY: 0.58 };
  });

  drawVignette(ctx, w, h, 0.38);
  drawViewfinder(ctx, w, h, compact ? 8 : 12, compact ? 9 : 13, 'rgba(246, 243, 236, 0.45)');

  // Interpolate subject tracking bracket so viewer sees the hiker shrink as ridge expands
  const pos = u * 2;
  const i0 = Math.min(Math.floor(pos), 1);
  const lt = smoothstep(0.05, 0.95, pos - i0);
  const s0 = DOLLY_SUBJECT[i0];
  const s1 = DOLLY_SUBJECT[i0 + 1];
  const sx = lerp(s0.cx, s1.cx, lt) * w;
  const sy = lerp(s0.cy, s1.cy, lt) * h;
  const bw = Math.max(14, lerp(s0.bw, s1.bw, lt) * w);
  const bh = Math.max(18, lerp(s0.bh, s1.bh, lt) * h);

  // Subject size bracket
  ctx.save();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.4;
  const x0 = sx - bw / 2, y0 = sy - bh / 2;
  const cLen = Math.min(7, bw * 0.32, bh * 0.25);
  ctx.beginPath();
  ctx.moveTo(x0, y0 + cLen); ctx.lineTo(x0, y0); ctx.lineTo(x0 + cLen, y0);
  ctx.moveTo(x0 + bw - cLen, y0); ctx.lineTo(x0 + bw, y0); ctx.lineTo(x0 + bw, y0 + cLen);
  ctx.moveTo(x0, y0 + bh - cLen); ctx.lineTo(x0, y0 + bh); ctx.lineTo(x0 + cLen, y0 + bh);
  ctx.moveTo(x0 + bw - cLen, y0 + bh); ctx.lineTo(x0 + bw, y0 + bh); ctx.lineTo(x0 + bw, y0 + bh - cLen);
  ctx.stroke();

  // Expanding peripheral FOV arrows when pulling out
  if (!compact) {
    const pulse = (t * 0.8) % 1;
    const arrowAlpha = (1 - pulse) * 0.45;
    ctx.strokeStyle = `rgba(246, 243, 236, ${arrowAlpha})`;
    ctx.lineWidth = 1.2;
    const expand = pullingOut ? lerp(0.18, 0.36, pulse) : lerp(0.36, 0.18, pulse);
    const rx = w * expand, ry = h * expand;
    ctx.setLineDash([3, 4]);
    ctx.strokeRect(w / 2 - rx, h / 2 - ry, rx * 2, ry * 2);
    ctx.setLineDash([]);
  }
  ctx.restore();

  // Top-left distance gauge
  const distM = lerp(2.0, 18.0, u);
  const sec = lerp(0.0, 5.8, u);
  const dirLabel = pullingOut ? '◀ DOLLY OUT' : 'DOLLY IN ▶';
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 12, `${dirLabel}  ${sec.toFixed(1)}s`, {
    dotColor: AMBER,
    fontSize: compact ? 9 : 10,
  });

  // Top-right compact distance bar (safe from bottom-right)
  if (!compact) {
    const barW = 84, barH = 4;
    const bx = w - barW - 14, by = 20;
    ctx.save();
    roundRect(ctx, bx, by, barW, barH, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fill();
    roundRect(ctx, bx, by, Math.max(4, barW * u), barH, 2);
    ctx.fillStyle = AMBER;
    ctx.fill();
    ctx.fillStyle = 'rgba(246,243,236,0.78)';
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('2m ⇄ 18m', w - 14, by - 4);
    ctx.restore();
  }

  drawBadge(ctx, `DOLLY · ${distM.toFixed(1)}m · SUBJECT ${Math.round(lerp(100, 24, u))}%`, w, h, true);
}

// ── 2. ORBIT SHOT (环绕运镜) ────────────────────────────────────────────────
// Ref: 3-frame DJI circular orbit around woman at center (0.0s, 2.7s, 5.8s)
const ORBIT_FRAMES = [
  { sx: 0.002, sy: 0.155, sw: 0.326, sh: 0.630 },
  { sx: 0.336, sy: 0.155, sw: 0.326, sh: 0.630 },
  { sx: 0.672, sy: 0.155, sw: 0.326, sh: 0.630 },
];
// Align woman horizontally dead-center across all 3 frames
const ORBIT_ALIGN_X = [0.47, 0.52, 0.55];

function drawOrbitShot(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'ORBIT SHOT');
  }
  const compact = state.isCard || w < 275;
  const period = 7.6;
  const u = state.pointer.inside ? clamp(state.pointer.x) : pingPongDwell(t, period, 0.08);
  const angleDeg = lerp(0, 180, u);

  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal background sweep while keeping subject anchored at center
  drawMultiFrameSequence(ctx, state.img, ORBIT_FRAMES, u, w, h, (idx, localT, isNext) => {
    const panShift = isNext ? lerp(10, 0, localT) : lerp(0, -10, localT);
    return {
      scale: 1.07,
      panX: panShift,
      alignX: ORBIT_ALIGN_X[idx],
      alignY: 0.55,
    };
  });

  drawVignette(ctx, w, h, 0.36);

  // Center-lock subject reticle (woman stays locked on vertical axis)
  ctx.save();
  const cx = w * 0.5, cy = h * 0.54;
  ctx.strokeStyle = 'rgba(229, 169, 76, 0.45)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(cx, compact ? 14 : 22);
  ctx.lineTo(cx, h - (compact ? 26 : 34));
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle target ring around woman's torso/head
  const rLock = compact ? 14 : 20;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy - rLock * 0.25, rLock, -0.35, 0.35);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - rLock * 0.25, rLock, Math.PI - 0.35, Math.PI + 0.35);
  ctx.stroke();
  ctx.restore();

  // Top-right mini top-down Orbital Radar HUD
  const radR = compact ? 18 : 25;
  const rcx = w - radR - (compact ? 12 : 16);
  const rcy = radR + (compact ? 10 : 14);
  ctx.save();
  ctx.beginPath();
  ctx.arc(rcx, rcy, radR + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16, 15, 13, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Orbit track circle
  ctx.beginPath();
  ctx.arc(rcx, rcy, radR - 3, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.22)';
  ctx.setLineDash([2, 2.5]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Swept arc
  const startRad = Math.PI * 0.5;
  const camRad = startRad + (angleDeg * Math.PI) / 180;
  ctx.beginPath();
  ctx.arc(rcx, rcy, radR - 3, startRad, camRad);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Camera position & inward FOV cone
  const camX = rcx + Math.cos(camRad) * (radR - 3);
  const camY = rcy + Math.sin(camRad) * (radR - 3);
  const toCenter = Math.atan2(rcy - camY, rcx - camX);
  ctx.beginPath();
  ctx.moveTo(camX, camY);
  ctx.arc(camX, camY, radR * 0.95, toCenter - 0.32, toCenter + 0.32);
  ctx.closePath();
  ctx.fillStyle = 'rgba(229, 169, 76, 0.24)';
  ctx.fill();

  // Center subject dot
  ctx.beginPath();
  ctx.arc(rcx, rcy, 3, 0, Math.PI * 2);
  ctx.fillStyle = PAPER;
  ctx.fill();

  // Camera dot
  ctx.beginPath();
  ctx.arc(camX, camY, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = AMBER;
  ctx.fill();
  ctx.restore();

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 12, `ORBIT  ${Math.round(angleDeg)}°`, {
    dotColor: AMBER,
    fontSize: compact ? 9 : 10,
  });

  drawBadge(ctx, `ORBIT · ${Math.round(angleDeg)}° · SUBJECT LOCK`, w, h, true);
}

// ── 3. PARALLAX (视差) ──────────────────────────────────────────────────────
// Ref: 1906 San Francisco Market Street tram (2 frames: 00:19 and 00:29)
const PARALLAX_FRAMES = [
  { sx: 0.002, sy: 0.175, sw: 0.494, sh: 0.590 }, // 00:19
  { sx: 0.504, sy: 0.175, sw: 0.494, sh: 0.590 }, // 00:29
];

function drawParallax(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'PARALLAX');
  }
  const compact = state.isCard || w < 275;
  const period = 6.2;
  const u = state.pointer.inside ? clamp(state.pointer.x) : pingPongDwell(t, period, 0.12);

  ctx.fillStyle = '#181613';
  ctx.fillRect(0, 0, w, h);

  // Subtle forward push anchored near the distant Market St. vanishing tower
  const pushScale0 = lerp(1.0, 1.07, u);
  const pushScale1 = lerp(0.97, 1.04, u);
  drawCropCover(ctx, state.img, PARALLAX_FRAMES[0], w, h, {
    scale: pushScale0,
    alpha: 1,
    alignX: 0.5,
    alignY: 0.5,
  });
  drawCropCover(ctx, state.img, PARALLAX_FRAMES[1], w, h, {
    scale: pushScale1,
    alpha: smoothstep(0.08, 0.92, u),
    alignX: 0.5,
    alignY: 0.5,
  });

  drawVignette(ctx, w, h, 0.34);

  // Vanishing point anchor (distant ferry tower almost stationary: FAR 0.2x)
  const vpX = w * 0.50;
  const vpY = h * 0.37;
  ctx.save();
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(vpX, vpY, compact ? 6 : 8, 0, Math.PI * 2);
  ctx.moveTo(vpX - 11, vpY); ctx.lineTo(vpX - 4, vpY);
  ctx.moveTo(vpX + 4, vpY); ctx.lineTo(vpX + 11, vpY);
  ctx.moveTo(vpX, vpY - 11); ctx.lineTo(vpX, vpY - 4);
  ctx.moveTo(vpX, vpY + 4); ctx.lineTo(vpX, vpY + 11);
  ctx.stroke();

  if (!compact) {
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(16, 15, 13, 0.72)';
    roundRect(ctx, vpX + 12, vpY - 9, 58, 17, 4);
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('FAR 0.2×', vpX + 17, vpY);
  }

  // Overhead cross-wire velocity indicator (in 00:19 wire is mid-facade ~y=0.25, in 00:29 wire rises to rooftop ~y=0.05)
  const wireY = lerp(h * 0.26, h * 0.06, u);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(w * 0.10, wireY + 3);
  ctx.lineTo(w * 0.90, wireY - 3);
  ctx.stroke();
  ctx.setLineDash([]);

  // Upward velocity chevron on overhead wire
  const arrowX = w * 0.78;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(arrowX, wireY + 14);
  ctx.lineTo(arrowX, wireY + 2);
  ctx.moveTo(arrowX - 4, wireY + 6);
  ctx.lineTo(arrowX, wireY + 1);
  ctx.lineTo(arrowX + 4, wireY + 6);
  ctx.stroke();

  if (!compact) {
    roundRect(ctx, arrowX + 7, wireY + 1, 64, 17, 4);
    ctx.fillStyle = 'rgba(16, 15, 13, 0.76)';
    ctx.fill();
    ctx.strokeStyle = AMBER_SOFT;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEAR 1.6×', arrowX + 12, wireY + 9.5);
  }
  ctx.restore();

  const secStr = `00:${Math.round(lerp(19, 29, u))}`;
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 12, `1906 SF TRAM · ${secStr}`, {
    dotColor: AMBER,
    fontSize: compact ? 9 : 10,
  });

  drawBadge(ctx, 'PARALLAX · FAR 0.2× vs NEAR 1.6×', w, h, true);
}

// ── 4. DOLLY ZOOM (希区柯克变焦 / Vertigo Effect) ───────────────────────────
// Ref: 3 real focal-length photos (28mm, 50mm, 100mm) of the yellow sculpture
const DOLLY_ZOOM_FRAMES = [
  { sx: 0.002, sy: 0.298, sw: 0.326, sh: 0.340 }, // 28mm
  { sx: 0.336, sy: 0.298, sw: 0.326, sh: 0.340 }, // 50mm
  { sx: 0.672, sy: 0.298, sw: 0.326, sh: 0.340 }, // 100mm
];

function drawDollyZoom(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'DOLLY ZOOM');
  }
  const compact = state.isCard || w < 275;
  const period = 6.8;
  const u = state.pointer.inside ? clamp(state.pointer.x) : pingPongDwell(t, period, 0.12);

  // Focal length curve: 28 -> 50 -> 100mm
  const focalMm = u < 0.5
    ? lerp(28, 50, u * 2)
    : lerp(50, 100, (u - 0.5) * 2);

  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  // Crossfade 28mm -> 50mm -> 100mm while keeping yellow sculpture locked in frame
  drawMultiFrameSequence(ctx, state.img, DOLLY_ZOOM_FRAMES, u, w, h, (idx, localT, isNext) => {
    // Micro breathing keeps the vertigo push/pull fluid between the 3 discrete focal lengths
    const micro = isNext ? lerp(0.985, 1.0, localT) : lerp(1.0, 1.015, localT);
    return { scale: micro, alignX: 0.5, alignY: 0.5 };
  });

  drawVignette(ctx, w, h, 0.32);

  // Golden height-lock bracket showing the yellow sculpture stays constant height
  ctx.save();
  const topY = h * 0.14;
  const botY = h * 0.88;
  const brX = w * 0.14;
  const brW = w * 0.72;
  ctx.strokeStyle = 'rgba(247, 210, 82, 0.72)';
  ctx.lineWidth = 1.4;
  // Top lock bar ticks
  ctx.beginPath();
  ctx.moveTo(brX, topY + 6); ctx.lineTo(brX, topY); ctx.lineTo(brX + 26, topY);
  ctx.moveTo(brX + brW - 26, topY); ctx.lineTo(brX + brW, topY); ctx.lineTo(brX + brW, topY + 6);
  // Bottom lock bar ticks
  ctx.moveTo(brX, botY - 6); ctx.lineTo(brX, botY); ctx.lineTo(brX + 26, botY);
  ctx.moveTo(brX + brW - 26, botY); ctx.lineTo(brX + brW, botY); ctx.lineTo(brX + brW, botY - 6);
  ctx.stroke();
  ctx.restore();

  // Top-left opposing Focal vs Dolly HUD (teaches the physics immediately!)
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 12, `${Math.round(focalMm)} mm`, {
    dotColor: '#f7d252',
    fontSize: compact ? 9 : 10,
  });

  if (!compact) {
    const gx = w - 118, gy = 12, gw = 106, gh = 34;
    ctx.save();
    roundRect(ctx, gx, gy, gw, gh, 6);
    ctx.fillStyle = 'rgba(16, 15, 13, 0.76)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // Row 1: ZOOM (left -> right)
    ctx.fillStyle = 'rgba(246,243,236,0.75)';
    ctx.fillText('ZOOM', gx + 7, gy + 11);
    const barX = gx + 42, barW = 56;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, barX, gy + 9, barW, 3.5, 2); ctx.fill();
    ctx.fillStyle = '#f7d252';
    ctx.beginPath(); ctx.arc(barX + barW * u, gy + 10.75, 3.2, 0, Math.PI * 2); ctx.fill();

    // Row 2: DOLLY (opposite direction: right -> left)
    ctx.fillStyle = 'rgba(246,243,236,0.75)';
    ctx.fillText('DOLLY', gx + 7, gy + 24);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, barX, gy + 22, barW, 3.5, 2); ctx.fill();
    ctx.fillStyle = '#5ec2b7';
    ctx.beginPath(); ctx.arc(barX + barW * (1 - u), gy + 23.75, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const bgPct = Math.round(lerp(100, 260, u));
  drawBadge(ctx, `DOLLY ZOOM · ${Math.round(focalMm)}mm · BG ${bgPct}%`, w, h, true);
}

// ── 5. TRACKING SHOT (跟拍镜头) ─────────────────────────────────────────────
// Ref: Single photo of camera operator on Onewheel tracking runner on steel arch bridge
function drawTrackingShot(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'TRACKING SHOT');
  }
  const compact = state.isCard || w < 275;

  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  // Subtle gimbal-stabilized glide (gentle rhythmic stride + pointer steer)
  const stride = Math.sin(t * 5.2) * 1.6;
  const glideX = state.pointer.inside
    ? (state.pointer.x - 0.5) * -14
    : Math.sin(t * 0.9) * 5;
  const glideY = state.pointer.inside
    ? (state.pointer.y - 0.5) * -8
    : stride;

  drawCropCover(ctx, state.img, { sx: 0, sy: 0, sw: 1, sh: 1 }, w, h, {
    scale: 1.07,
    panX: glideX,
    panY: glideY,
    alignX: 0.48,
    alignY: 0.55,
  });

  drawVignette(ctx, w, h, 0.34);

  // Moving speed-streaks along the bridge arch & road edge to convey forward velocity
  ctx.save();
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.28)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const p = ((t * 0.65 + i * 0.17) % 1);
    const sx = lerp(w * 0.88, w * 0.08, p);
    const sy = lerp(h * 0.24, h * 0.11, p) + (i % 3) * 10;
    const len = lerp(22, 8, p);
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - len, sy - len * 0.16);
    ctx.stroke();
  }
  ctx.restore();

  // Anchors on the real photo: camera rig (left) & runner (right)
  const camX = w * 0.385 + glideX * 0.9;
  const camY = h * 0.655 + glideY * 0.9;
  const runX = w * 0.585 + glideX * 0.9;
  const runY = h * 0.515 + glideY * 0.9;

  ctx.save();
  // Constant-distance coupling line between camera lens & runner
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -t * 28;
  ctx.beginPath();
  ctx.moveTo(camX, camY);
  ctx.lineTo(runX, runY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Camera lens node
  ctx.beginPath();
  ctx.arc(camX, camY, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = AMBER;
  ctx.fill();
  ctx.strokeStyle = DARK_BG;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Runner locked tracking box
  const rbw = compact ? 28 : 42;
  const rbh = compact ? 52 : 76;
  const rx0 = runX - rbw / 2;
  const ry0 = runY - rbh * 0.45;
  const cl = compact ? 6 : 9;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rx0, ry0 + cl); ctx.lineTo(rx0, ry0); ctx.lineTo(rx0 + cl, ry0);
  ctx.moveTo(rx0 + rbw - cl, ry0); ctx.lineTo(rx0 + rbw, ry0); ctx.lineTo(rx0 + rbw, ry0 + cl);
  ctx.moveTo(rx0, ry0 + rbh - cl); ctx.lineTo(rx0, ry0 + rbh); ctx.lineTo(rx0 + cl, ry0 + rbh);
  ctx.moveTo(rx0 + rbw - cl, ry0 + rbh); ctx.lineTo(rx0 + rbw, ry0 + rbh); ctx.lineTo(rx0 + rbw, ry0 + rbh - cl);
  ctx.stroke();

  // Distance lock pill along the beam
  if (!compact) {
    const mx = (camX + runX) / 2;
    const my = (camY + runY) / 2 - 14;
    roundRect(ctx, mx - 32, my - 9, 64, 17, 4);
    ctx.fillStyle = 'rgba(16, 15, 13, 0.8)';
    ctx.fill();
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Δd 2.4m', mx, my);
  }
  ctx.restore();

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 12, 'SYNC TRACK · 14.2 km/h', {
    dotColor: '#4cd98a',
    fontSize: compact ? 9 : 10,
  });

  drawBadge(ctx, 'TRACKING · Δd 2.4m LOCKED', w, h, true);
}

// ── 6. RACK FOCUS (移焦) ────────────────────────────────────────────────────
// Ref: Nikon 2-frame side-by-side macro beetle (Left: head sharp / Right: paper label sharp)
const RACK_LEFT = { sx: 0.000, sy: 0.0, sw: 0.498, sh: 1.0 };
const RACK_RIGHT = { sx: 0.502, sy: 0.0, sw: 0.498, sh: 1.0 };

function drawRackFocus(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'RACK FOCUS');
  }
  const compact = state.isCard || w < 275;
  const period = 5.6;
  const u = state.pointer.inside ? clamp(state.pointer.x) : pingPongDwell(t, period, 0.16);

  ctx.fillStyle = '#f5f5f3';
  ctx.fillRect(0, 0, w, h);

  // Superimpose exact left & right Nikon macro frames 1:1 in the same viewport!
  // Slight horizontal alignment nudge keeps the beetle silhouette super cohesive during focus pull.
  drawCropCover(ctx, state.img, RACK_LEFT, w, h, {
    scale: 1.02,
    panX: w * 0.04,
    alpha: 1,
    alignX: 0.45,
    alignY: 0.52,
  });
  drawCropCover(ctx, state.img, RACK_RIGHT, w, h, {
    scale: 1.02,
    panX: -w * 0.05,
    alpha: smoothstep(0.05, 0.95, u),
    alignX: 0.55,
    alignY: 0.52,
  });

  // Animated AF Focus Peaking Box gliding from Beetle Head (near) -> Paper Label (far)
  const headX = w * 0.34, headY = h * 0.70, headR = compact ? 22 : 34;
  const lblX = w * 0.45, lblY = h * 0.76, lblR = compact ? 24 : 38;
  const fx = lerp(headX, lblX, u);
  const fy = lerp(headY, lblY, u);
  const fr = lerp(headR, lblR, u);
  const locked = u < 0.12 || u > 0.88;
  const boxColor = locked ? '#1f9d68' : AMBER;

  ctx.save();
  ctx.strokeStyle = boxColor;
  ctx.lineWidth = locked ? 2 : 1.5;
  const bx0 = fx - fr, by0 = fy - fr * 0.72;
  const bw = fr * 2, bh = fr * 1.44;
  const cl = compact ? 7 : 10;
  ctx.beginPath();
  ctx.moveTo(bx0, by0 + cl); ctx.lineTo(bx0, by0); ctx.lineTo(bx0 + cl, by0);
  ctx.moveTo(bx0 + bw - cl, by0); ctx.lineTo(bx0 + bw, by0); ctx.lineTo(bx0 + bw, by0 + cl);
  ctx.moveTo(bx0, by0 + bh - cl); ctx.lineTo(bx0, by0 + bh); ctx.lineTo(bx0 + cl, by0 + bh);
  ctx.moveTo(bx0 + bw - cl, by0 + bh); ctx.lineTo(bx0 + bw, by0 + bh); ctx.lineTo(bx0 + bw, by0 + bh - cl);
  ctx.stroke();

  if (!compact) {
    const tag = u < 0.5 ? 'NEAR · BEETLE HEAD' : 'FAR · PAPER LABEL';
    drawTopPill(ctx, bx0, by0 - 22, tag, {
      dotColor: boxColor,
      fontSize: 9,
      height: 17,
    });
  }

  // Cinema Follow-Focus Distance Tape at top-center
  const tapeW = compact ? w * 0.56 : 168;
  const tapeH = compact ? 20 : 24;
  const tx = (w - tapeW) / 2;
  const ty = compact ? 8 : 11;
  roundRect(ctx, tx, ty, tapeW, tapeH, 6);
  ctx.fillStyle = 'rgba(18, 17, 15, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, tx + 2, ty + 2, tapeW - 4, tapeH - 4, 4);
  ctx.clip();
  const scrollOffset = lerp(26, -26, u);
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.35)';
  ctx.lineWidth = 1;
  for (let i = -8; i <= 8; i++) {
    const tickX = w / 2 + i * 11 + scrollOffset;
    const tall = i % 2 === 0;
    ctx.beginPath();
    ctx.moveTo(tickX, ty + tapeH - 3);
    ctx.lineTo(tickX, ty + tapeH - (tall ? 10 : 6));
    ctx.stroke();
  }
  ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillStyle = 'rgba(246, 243, 236, 0.85)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('0.18m', w / 2 - 26 + scrollOffset, ty + 3);
  ctx.fillText('0.35m', w / 2 + 26 + scrollOffset, ty + 3);
  ctx.restore();

  // Fixed orange index triangle on follow-focus ring
  ctx.fillStyle = CRIMSON;
  ctx.beginPath();
  ctx.moveTo(w / 2, ty + tapeH - 7);
  ctx.lineTo(w / 2 - 4, ty + tapeH);
  ctx.lineTo(w / 2 + 4, ty + tapeH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const focusM = lerp(0.18, 0.35, u);
  drawBadge(ctx, `RACK FOCUS · ${focusM.toFixed(2)}m · f/2.8`, w, h, true);
}

// ── 7. LONG TAKE (一镜到底) ─────────────────────────────────────────────────
// Ref: 2x2 grid of Edison's 1893 Blacksmith Scene (00:04, 00:13, 00:18, 00:23)
const LONG_TAKE_FRAMES = [
  { sx: 0.00, sy: 0.00, sw: 0.50, sh: 0.50 }, // 00:04 hammering
  { sx: 0.50, sy: 0.00, sw: 0.50, sh: 0.50 }, // 00:13 drinking
  { sx: 0.00, sy: 0.50, sw: 0.50, sh: 0.50 }, // 00:18 passing bottle
  { sx: 0.50, sy: 0.50, sw: 0.50, sh: 0.50 }, // 00:23 hammering again
];
const LONG_TAKE_BEATS = [
  { sec: 4, label: '打铁' },
  { sec: 13, label: '递酒' },
  { sec: 18, label: '共饮' },
  { sec: 23, label: '再打铁' },
];

function drawLongTake(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'LONG TAKE');
  }
  const compact = state.isCard || w < 275;
  const period = 9.6;
  const u = state.pointer.inside
    ? clamp(state.pointer.x)
    : (((t % period) + period) % period) / period;

  ctx.fillStyle = '#0d0c0b';
  ctx.fillRect(0, 0, w, h);

  // Subtle authentic 1893 camera gate-weave while anvil stays locked in same single take
  const weaveX = Math.sin(t * 7.3) * 0.6;
  const weaveY = Math.cos(t * 5.9) * 0.6;

  drawMultiFrameSequence(ctx, state.img, LONG_TAKE_FRAMES, u, w, h, () => ({
    scale: 1.03,
    panX: weaveX,
    panY: weaveY,
    alignX: 0.5,
    alignY: 0.5,
  }));

  // Subtle warm archival flicker
  const flicker = 0.03 + 0.025 * Math.sin(t * 24.0);
  ctx.fillStyle = `rgba(255, 240, 210, ${flicker})`;
  ctx.fillRect(0, 0, w, h);

  drawVignette(ctx, w, h, 0.45);

  // Live continuous timecode (00:04 -> 00:23)
  const totalSec = lerp(4, 23, u);
  const wholeSec = Math.floor(totalSec);
  const frames24 = Math.floor((totalSec - wholeSec) * 24);
  const tc = `00:00:${String(wholeSec).padStart(2, '0')}:${String(frames24).padStart(2, '0')}`;

  // Top-right REC tally + continuous timecode
  const recPulse = Math.sin(t * 4.5) > -0.2 ? CRIMSON : 'rgba(224, 90, 71, 0.35)';
  drawTopPill(ctx, w - (compact ? 8 : 12), compact ? 8 : 12, `REC ${tc}`, {
    dotColor: recPulse,
    alignRight: true,
    fontSize: compact ? 9 : 10,
  });

  // Unbroken single-clip timeline bar near bottom (kept cleanly above bottom-left badge & away from bottom-right tabs)
  const barX = compact ? 10 : 12;
  const barW = w - (compact ? 20 : 148);
  const barY = h - (compact ? 42 : 44);
  const barH = compact ? 7 : 9;

  ctx.save();
  // Continuous single uncut clip track
  roundRect(ctx, barX, barY, barW, barH, 3);
  ctx.fillStyle = 'rgba(224, 90, 71, 0.28)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 90, 71, 0.72)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Filled elapsed portion
  roundRect(ctx, barX, barY, Math.max(4, barW * u), barH, 3);
  ctx.fillStyle = 'rgba(224, 90, 71, 0.72)';
  ctx.fill();

  // 4 beat markers along the single unbroken clip
  for (let i = 0; i < 4; i++) {
    const mx = barX + (i / 3) * barW;
    ctx.beginPath();
    ctx.arc(mx, barY + barH / 2, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = PAPER;
    ctx.fill();
  }

  // Live playhead needle
  const px = barX + barW * u;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(px, barY - 4);
  ctx.lineTo(px, barY + barH + 4);
  ctx.stroke();
  ctx.restore();

  const beatIdx = Math.min(3, Math.round(u * 3));
  drawBadge(ctx, `LONG TAKE · 0 CUTS · ${LONG_TAKE_BEATS[beatIdx].label}`, w, h, true);
}

// ── 8. MATCH CUT (匹配剪辑) ─────────────────────────────────────────────────
// Ref: Side-by-side Clock (left half, center 0.2492,0.506, dia 263px) & Moon (right half, center 0.7484,0.499, dia 252px)
const MATCH_CLOCK = { sx: 0.0, sy: 0.0, sw: 0.5, sh: 1.0 };
const MATCH_MOON = { sx: 0.5, sy: 0.0, sw: 0.5, sh: 1.0 };

function drawMatchCut(ctx, w, h, t, state) {
  if (!state.img || !state.img.naturalWidth) {
    return drawLoadingSlate(ctx, w, h, 'MATCH CUT');
  }
  const compact = state.isCard || w < 275;
  const period = 5.6;
  const phase = state.pointer.inside
    ? clamp(state.pointer.x)
    : (((t % period) + period) % period) / period;

  // Phase 0..0.5 = Scene A (Wall Clock); Phase 0.5..1.0 = Scene B (Full Moon)
  const isMoon = phase >= 0.5;
  const localP = isMoon ? (phase - 0.5) * 2 : phase * 2; // 0..1 within current scene

  // Geometry-lock ring glows brightly right before & right after the match cut!
  const distToCut = Math.min(
    Math.abs(phase - 0.5),
    Math.abs(phase),
    Math.abs(phase - 1.0)
  );
  const cutProximity = 1 - smoothstep(0.0, 0.14, distToCut);
  const spliceFlash = 1 - smoothstep(0.0, 0.045, distToCut);

  // Subtle slow breathing push on each scene
  const breath = 1.0 + Math.sin(localP * Math.PI) * 0.025;

  // Fill appropriate backdrop so contain-fit is seamless on any aspect ratio
  ctx.fillStyle = isMoon ? '#000000' : '#f4f4f2';
  ctx.fillRect(0, 0, w, h);

  // Pixel-exact circle alignment: Moon diameter is ~4.4% smaller than Clock in ref,
  // so scaling Moon by 1.044 locks their circular silhouettes 1:1!
  const activeCrop = isMoon ? MATCH_MOON : MATCH_CLOCK;
  const alignScale = isMoon ? 1.044 * breath : 1.0 * breath;

  // Draw with contain fit so full circle is ALWAYS preserved in both drawer and card
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(alignScale, alignScale);
  ctx.translate(-w / 2, -h / 2);
  drawImageFit(ctx, state.img, 0, 0, w, h, {
    sx: activeCrop.sx,
    sy: activeCrop.sy,
    sw: activeCrop.sw,
    sh: activeCrop.sh,
    fit: 'contain',
  });
  ctx.restore();

  // Compute exact rendered circle radius (clock dia = 263/400 = 0.6575 of half-frame height)
  // Half-frame aspect is 320/400 = 0.8
  const dstRatio = w / h;
  const renderedH = dstRatio > 0.8 ? h : w / 0.8;
  const circleR = renderedH * 0.328 * breath;
  const cx = w / 2;
  const cy = h / 2 + renderedH * (isMoon ? -0.001 : 0.006) * breath;

  // Geometric Match-Cut Ring & Center Crosshair
  ctx.save();
  const ringAlpha = 0.24 + cutProximity * 0.72;
  ctx.strokeStyle = `rgba(229, 169, 76, ${ringAlpha})`;
  ctx.lineWidth = 1.5 + cutProximity * 1.2;
  ctx.setLineDash([6, 5]);
  ctx.lineDashOffset = -t * 22;
  ctx.beginPath();
  ctx.arc(cx, cy, circleR + 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center crosshair proving concentric alignment
  const cr = compact ? 6 : 9;
  ctx.strokeStyle = `rgba(229, 169, 76, ${0.35 + cutProximity * 0.6})`;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx - cr, cy); ctx.lineTo(cx + cr, cy);
  ctx.moveTo(cx, cy - cr); ctx.lineTo(cx, cy + cr);
  ctx.stroke();

  // Crisp splice pulse right at the exact cut frame
  if (spliceFlash > 0.02) {
    ctx.strokeStyle = `rgba(229, 169, 76, ${spliceFlash * 0.85})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, circleR + 2 + (1 - spliceFlash) * 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Scene A / Scene B top-left indicator
  const sceneText = isMoon ? 'SCENE B · MOON' : 'SCENE A · CLOCK';
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 12, sceneText, {
    dotColor: isMoon ? '#e5a94c' : '#2c2925',
    bg: isMoon ? 'rgba(24, 23, 21, 0.82)' : 'rgba(28, 26, 23, 0.82)',
    fontSize: compact ? 9 : 10,
  });

  // Cut splice indicator pill at top-right right when crossing the cut
  if (cutProximity > 0.35 && !compact) {
    drawTopPill(ctx, w - 12, 12, '✂ SHAPE MATCH', {
      alignRight: true,
      bg: 'rgba(229, 169, 76, 0.92)',
      color: '#161411',
      border: 'rgba(229, 169, 76, 1)',
      fontSize: 9.5,
    });
  }

  drawBadge(ctx, `MATCH CUT · ○ ${isMoon ? 'MOON' : 'CLOCK'} LOCK`, w, h, true);
}

export const DEMOS = {
  'dolly-in-out': drawDollyInOut,
  'orbit-shot': drawOrbitShot,
  'parallax': drawParallax,
  'dolly-zoom': drawDollyZoom,
  'tracking-shot': drawTrackingShot,
  'rack-focus': drawRackFocus,
  'long-take': drawLongTake,
  'match-cut': drawMatchCut,
};
