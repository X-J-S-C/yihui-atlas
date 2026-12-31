// 4 Real Sequence-Frame Camera & Editing Visual Demos (Resume Priority Scope; B's 7 items excluded)
// Slugs: dolly-in-out, rack-focus, long-take, match-cut
// OSS Reuse: bezier-easing v2.1.0 (MIT), d3-interpolate v3.0.1 basis & discrete (ISC).

import { clamp, lerp, smoothstep, roundRect, drawImageFit, drawBadge } from '../engine.js';
import bezier from '../vendor/bezier-easing.js';
import interpolateBasis from '../vendor/d3-basis.js';
import interpolateDiscrete from '../vendor/d3-discrete.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const DARK_BG = '#111110';
const AMBER = '#e8a848';
const CYAN = '#38bdf8';
const MINT = '#4cd98a';
const CRIMSON = '#e05a47';

const CINEMA_EASE = bezier(0.38, 0.04, 0.24, 1.0);
const RACK_EASE = bezier(0.45, 0.02, 0.20, 1.0);

function drawSlate(ctx, w, h, label) {
  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(246, 243, 236, 0.4)';
  ctx.font = `600 11px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2);
}

function drawTopPill(ctx, x, y, text, opts = {}) {
  ctx.save();
  const fs = opts.fontSize || 10;
  ctx.font = `600 ${fs}px ${MONO}`;
  const tw = ctx.measureText(text).width;
  const padX = opts.padX ?? 7;
  const bh = opts.height ?? 19;
  const extra = opts.dotColor ? 10 : 0;
  const totalW = tw + padX * 2 + extra;
  const rx = opts.alignRight ? x - totalW : x;
  roundRect(ctx, rx, y, totalW, bh, 5);
  ctx.fillStyle = opts.bg || 'rgba(15, 14, 13, 0.76)';
  ctx.fill();
  ctx.strokeStyle = opts.border || 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (opts.dotColor) {
    ctx.beginPath();
    ctx.arc(rx + padX + 3, y + bh / 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = opts.dotColor;
    ctx.fill();
  }
  ctx.fillStyle = opts.color || 'rgba(246, 243, 236, 0.92)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rx + padX + extra, y + bh / 2 + 0.5);
  ctx.restore();
}

function drawVignette(ctx, w, h, strength = 0.34) {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(10,9,8,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function detectGrid(img, expectedSheetAspect) {
  const ratio = (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1);
  if (ratio >= expectedSheetAspect * 0.88) return { cols: 4, rows: 3, total: 12 };
  if (img.naturalWidth >= 1100 && ratio > 1.2 && expectedSheetAspect > 2.2) return { cols: 2, rows: 2, total: 4 };
  return { cols: 1, rows: 1, total: 1 };
}

function drawSheetFrame(ctx, img, idx, cols, rows, dx, dy, dw, dh, alpha = 1, fit = 'cover') {
  if (alpha <= 0.002) return;
  const c = idx % cols;
  const r = Math.floor(idx / cols);
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  drawImageFit(ctx, img, dx, dy, dw, dh, {
    sx: c / cols,
    sy: r / rows,
    sw: 1 / cols,
    sh: 1 / rows,
    fit,
  });
  ctx.restore();
}

function drawFrameStrip(ctx, w, stageH, h, activeIdx, total, accent = AMBER) {
  ctx.fillStyle = '#0d0e11';
  ctx.fillRect(0, stageH, w, h - stageH);
  const padL = Math.min(w * 0.48, 166);
  const padR = 12;
  const barY = stageH + Math.round((h - stageH - 9) / 2);
  const barW = Math.max(44, w - padL - padR);
  const gap = 3;
  const cw = (barW - gap * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    const x = padL + i * (cw + gap);
    roundRect(ctx, x, barY, Math.max(2, cw), 9, 2);
    ctx.fillStyle = i === activeIdx ? accent : (i < activeIdx ? `${accent}59` : 'rgba(255,255,255,0.14)');
    ctx.fill();
  }
}

// ── 1. DOLLY IN / OUT (推拉镜头) ────────────────────────────────────────────
// Real 12-frame sequence from Blender Studio "Spring" (2019, CC BY 4.0), 30.2s–39.8s.
const DOLLY_CLIFF_X = interpolateBasis([0.33, 0.30, 0.27, 0.24, 0.21, 0.17, 0.14, 0.10, 0.06, 0.03, 0.01, 0.0]);
const DOLLY_PEAK_W = interpolateBasis([0.10, 0.12, 0.14, 0.17, 0.20, 0.24, 0.28, 0.33, 0.37, 0.41, 0.45, 0.48]);

function drawDollyInOut(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'DOLLY IN / OUT');
  const compact = state.isCard || w < 280;
  const grid = detectGrid(img, 3.17);

  const period = 7.4;
  const raw = ((t % period) + period) % period / period;
  const pushingIn = state.pointer.inside ? true : raw < 0.5;
  const half = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  const u = state.pointer.inside ? clamp(state.pointer.x) : CINEMA_EASE(clamp((half - 0.08) / 0.84));

  const stageH = compact ? h : h - 32;
  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  const pos = u * (grid.total - 1);
  const f0 = Math.min(grid.total - 1, Math.floor(pos));
  const f1 = Math.min(grid.total - 1, f0 + 1);
  const mix = smoothstep(0.15, 0.85, pos - f0);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, stageH);
  ctx.clip();
  drawSheetFrame(ctx, img, f0, grid.cols, grid.rows, 0, 0, w, stageH, 1);
  if (f1 !== f0 && mix > 0.02) drawSheetFrame(ctx, img, f1, grid.cols, grid.rows, 0, 0, w, stageH, mix);
  drawVignette(ctx, w, stageH, 0.30);

  const cliffX = DOLLY_CLIFF_X(u) * w;
  const peakW = DOLLY_PEAK_W(u) * w;
  if (!compact && cliffX > 8) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(cliffX, stageH * 0.14);
    ctx.lineTo(cliffX, stageH * 0.88);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const px = lerp(w * 0.44, w * 0.28, u);
  const py = lerp(stageH * 0.48, stageH * 0.40, u);
  const ph = peakW * 0.44;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.4;
  const cl = Math.min(9, peakW * 0.18);
  ctx.beginPath();
  ctx.moveTo(px - peakW / 2, py - ph / 2 + cl); ctx.lineTo(px - peakW / 2, py - ph / 2); ctx.lineTo(px - peakW / 2 + cl, py - ph / 2);
  ctx.moveTo(px + peakW / 2 - cl, py - ph / 2); ctx.lineTo(px + peakW / 2, py - ph / 2); ctx.lineTo(px + peakW / 2, py - ph / 2 + cl);
  ctx.moveTo(px - peakW / 2, py + ph / 2 - cl); ctx.lineTo(px - peakW / 2, py + ph / 2); ctx.lineTo(px - peakW / 2 + cl, py + ph / 2);
  ctx.moveTo(px + peakW / 2 - cl, py + ph / 2); ctx.lineTo(px + peakW / 2, py + ph / 2); ctx.lineTo(px + peakW / 2, py + ph / 2 - cl);
  ctx.stroke();
  ctx.restore();

  if (!compact) drawFrameStrip(ctx, w, stageH, h, f0, grid.total, AMBER);
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `${pushingIn ? 'DOLLY IN ▶' : '◀ DOLLY OUT'} · SPRING`, {
    dotColor: AMBER,
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `DOLLY · F${String(f0 + 1).padStart(2, '0')}/${grid.total}`, w, h, true);
}

// ── 2. RACK FOCUS (移焦) ────────────────────────────────────────────────────
// Real 12-frame single-shot optical rack focus from Blender Studio "Spring" (2019, CC BY 4.0), 402.8s–406.4s.
const FOCUS_PLANE_M = interpolateBasis([0.60, 0.62, 0.65, 0.72, 0.96, 1.38, 1.66, 1.78, 1.80, 1.80, 1.80, 1.80]);

function drawRackFocus(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'RACK FOCUS');
  const compact = state.isCard || w < 280;
  const grid = detectGrid(img, 3.17);

  const period = 6.0;
  const raw = ((t % period) + period) % period / period;
  const half = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  const u = state.pointer.inside ? clamp(state.pointer.x) : RACK_EASE(clamp((half - 0.14) / 0.72));

  const stageH = compact ? h : h - 32;
  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  const pos = u * (grid.total - 1);
  const f0 = Math.min(grid.total - 1, Math.floor(pos));
  const f1 = Math.min(grid.total - 1, f0 + 1);
  const mix = smoothstep(0.18, 0.82, pos - f0);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, stageH);
  ctx.clip();
  drawSheetFrame(ctx, img, f0, grid.cols, grid.rows, 0, 0, w, stageH, 1);
  if (f1 !== f0 && mix > 0.02) drawSheetFrame(ctx, img, f1, grid.cols, grid.rows, 0, 0, w, stageH, mix);
  drawVignette(ctx, w, stageH, 0.28);

  const focusAmt = smoothstep(0.28, 0.62, u);
  const fx = lerp(w * 0.54, w * 0.42, focusAmt);
  const fy = lerp(stageH * 0.44, stageH * 0.40, focusAmt);
  const bw = compact ? 38 : 66;
  const bh = compact ? 28 : 48;
  const locked = u < 0.25 || u > 0.62;
  const col = locked ? MINT : AMBER;
  ctx.strokeStyle = col;
  ctx.lineWidth = locked ? 1.8 : 1.3;
  const x0 = fx - bw / 2, y0 = fy - bh / 2, cl = compact ? 7 : 10;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + cl); ctx.lineTo(x0, y0); ctx.lineTo(x0 + cl, y0);
  ctx.moveTo(x0 + bw - cl, y0); ctx.lineTo(x0 + bw, y0); ctx.lineTo(x0 + bw, y0 + cl);
  ctx.moveTo(x0, y0 + bh - cl); ctx.lineTo(x0, y0 + bh); ctx.lineTo(x0 + cl, y0 + bh);
  ctx.moveTo(x0 + bw - cl, y0 + bh); ctx.lineTo(x0 + bw, y0 + bh); ctx.lineTo(x0 + bw, y0 + bh - cl);
  ctx.stroke();
  ctx.restore();

  const dist = FOCUS_PLANE_M(u);
  if (!compact) drawFrameStrip(ctx, w, stageH, h, f0, grid.total, col);
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `${focusAmt < 0.5 ? 'NEAR · FOREGROUND' : 'FAR · WOOD CHIME'} · ${dist.toFixed(2)}m`, {
    dotColor: col,
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `RACK FOCUS · F${String(f0 + 1).padStart(2, '0')}/${grid.total}`, w, h, true);
}

// ── 3. LONG TAKE (一镜到底) ─────────────────────────────────────────────────
// Real 12-frame continuous uncut journey: Miles Brothers "A Trip Down Market Street" (1906, Public Domain).
function drawLongTake(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'LONG TAKE');
  const compact = state.isCard || w < 280;
  const grid = detectGrid(img, 1.77);

  const u = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : ((t / 6.8) % 1);
  const stageH = compact ? h : h - 32;
  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  const pos = u * (grid.total - 1);
  const f0 = Math.min(grid.total - 1, Math.floor(pos));
  const f1 = Math.min(grid.total - 1, f0 + 1);
  const mix = smoothstep(0.35, 0.95, pos - f0);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, stageH);
  ctx.clip();
  drawSheetFrame(ctx, img, f0, grid.cols, grid.rows, 0, 0, w, stageH, 1);
  if (f1 !== f0 && mix > 0.02) drawSheetFrame(ctx, img, f1, grid.cols, grid.rows, 0, 0, w, stageH, mix);
  drawVignette(ctx, w, stageH, 0.32);

  if (!compact) {
    const vx = w * 0.50, vy = stageH * 0.42;
    ctx.strokeStyle = 'rgba(232, 168, 72, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(vx - 10, vy); ctx.lineTo(vx - 3, vy);
    ctx.moveTo(vx + 3, vy); ctx.lineTo(vx + 10, vy);
    ctx.moveTo(vx, vy - 10); ctx.lineTo(vx, vy - 3);
    ctx.moveTo(vx, vy + 3); ctx.lineTo(vx, vy + 10);
    ctx.stroke();
  }
  ctx.restore();

  if (!compact) {
    ctx.fillStyle = '#0d0e11';
    ctx.fillRect(0, stageH, w, h - stageH);
    const padL = Math.min(w * 0.48, 166);
    const barW = Math.max(44, w - padL - 12);
    const barY = stageH + 12;
    roundRect(ctx, padL, barY, barW, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, padL, barY, Math.max(6, barW * u), 8, 4);
    ctx.fillStyle = MINT;
    ctx.fill();
  }

  const totalSec = Math.round(lerp(120, 560, u));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `REC 1906 · ${mm}:${ss} · 0 CUTS`, {
    dotColor: CRIMSON,
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `LONG TAKE · UNCUT`, w, h, true);
}

// ── 4. MATCH CUT (匹配剪辑) ─────────────────────────────────────────────────
// Real 12-frame sequence: Buster Keaton "Sherlock Jr." (1924, Public Domain), 36.8s–41.5s.
const MATCH_STEP = interpolateDiscrete([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

function drawMatchCut(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'MATCH CUT');
  const compact = state.isCard || w < 280;
  const grid = detectGrid(img, 1.66);

  const u = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : ((t / 5.4) % 1);
  const fIdx = grid.total === 12 ? MATCH_STEP(u) : Math.min(grid.total - 1, Math.floor(u * grid.total));
  const isShotB = grid.total === 12 ? fIdx >= 7 : fIdx >= 2;
  const onCut = grid.total === 12 && (fIdx === 6 || fIdx === 7);

  const stageH = compact ? h : h - 32;
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, stageH);
  ctx.clip();
  drawSheetFrame(ctx, img, fIdx, grid.cols, grid.rows, 0, 0, w, stageH, 1, 'cover');
  drawVignette(ctx, w, stageH, 0.30);

  const ax = w * 0.495, ay = stageH * 0.56;
  const r = compact ? 16 : 26;
  ctx.strokeStyle = onCut ? '#facc15' : (isShotB ? CYAN : AMBER);
  ctx.lineWidth = onCut ? 2.2 : 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(ax, ay, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = onCut ? 'rgba(250, 204, 21, 0.75)' : 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ax, stageH * 0.22);
  ctx.lineTo(ax, stageH * 0.78);
  ctx.stroke();
  ctx.restore();

  if (!compact) drawFrameStrip(ctx, w, stageH, h, fIdx, grid.total, isShotB ? CYAN : AMBER);
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, onCut ? '⚡ POSITION MATCH CUT!' : (isShotB ? 'SHOT B · STREET (1924)' : 'SHOT A · GARDEN (1924)'), {
    dotColor: onCut ? '#facc15' : (isShotB ? CYAN : AMBER),
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `MATCH CUT · F${String(fIdx + 1).padStart(2, '0')}/${grid.total}`, w, h, true);
}

// ── 5. DOLLY ZOOM (希区柯克变焦) ───────────────────────────────────────────
// Real 12-frame sequence from Alfred Hitchcock's "Vertigo" (1958) Public Domain theatrical trailer (130.42s–132.04s).
function drawDollyZoom(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'DOLLY ZOOM');
  const compact = state.isCard || w < 280;
  const grid = detectGrid(img, 2.31);

  const period = 6.2;
  const raw = ((t % period) + period) % period / period;
  const half = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  const u = state.pointer.inside ? clamp(state.pointer.x) : CINEMA_EASE(clamp((half - 0.08) / 0.84));

  const stageH = compact ? h : h - 32;
  ctx.fillStyle = DARK_BG;
  ctx.fillRect(0, 0, w, h);

  const pos = u * (grid.total - 1);
  const f0 = Math.min(grid.total - 1, Math.floor(pos));
  const f1 = Math.min(grid.total - 1, f0 + 1);
  const mix = smoothstep(0.14, 0.86, pos - f0);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, stageH);
  ctx.clip();
  drawSheetFrame(ctx, img, f0, grid.cols, grid.rows, 0, 0, w, stageH, 1, 'cover');
  if (f1 !== f0 && mix > 0.02) drawSheetFrame(ctx, img, f1, grid.cols, grid.rows, 0, 0, w, stageH, mix, 'cover');
  drawVignette(ctx, w, stageH, 0.30);

  if (!compact) {
    // Subtle foreground-anchor bracket (constant width) vs converging abyss guides
    const lockY = stageH * 0.54;
    const inset = lerp(w * 0.06, w * 0.19, u);
    ctx.strokeStyle = 'rgba(232, 168, 72, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(inset, stageH * 0.16);
    ctx.lineTo(inset, stageH * 0.86);
    ctx.moveTo(w - inset, stageH * 0.16);
    ctx.lineTo(w - inset, stageH * 0.86);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.24, lockY);
    ctx.lineTo(w * 0.30, lockY);
    ctx.moveTo(w * 0.70, lockY);
    ctx.lineTo(w * 0.76, lockY);
    ctx.stroke();
  }
  ctx.restore();

  if (!compact) drawFrameStrip(ctx, w, stageH, h, Math.round(pos), grid.total, AMBER);
  const focalMm = Math.round(lerp(28, 85, u));
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `VERTIGO (1958) · ~${focalMm}mm`, {
    dotColor: AMBER,
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `DOLLY ZOOM · F${String(Math.round(pos) + 1).padStart(2, '0')}/${grid.total}`, w, h, true);
}

export const CAMERA_SEQUENCE_DEMOS = {
  'dolly-in-out': drawDollyInOut,
  'dolly-zoom': drawDollyZoom,
  'rack-focus': drawRackFocus,
  'long-take': drawLongTake,
  'match-cut': drawMatchCut,
};
