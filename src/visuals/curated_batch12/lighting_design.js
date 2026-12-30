// 5 Lighting, Typography, Layout & Product Visual Demos (Resume Priority Scope; B's 7 items excluded)
// Slugs: subsurface-scattering, editorial-grid, responsive-layout, bento-grid, wireframe
// OSS Reuse: d3-interpolate v3.0.1 zoom & discrete (ISC), bezier-easing v2.1.0 (MIT),
//            d3-ease v3.0.1 sin (BSD-3-Clause).

import { clamp, lerp, smoothstep, roundRect, drawImageFit, drawBadge } from '../engine.js';
import interpolateZoom from '../vendor/d3-zoom-interpolator.js';
import interpolateDiscrete from '../vendor/d3-discrete.js';
import bezier from '../vendor/bezier-easing.js';
import { sinOut } from '../vendor/d3-ease-sin.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const AMBER = '#e8a848';
const CYAN = '#38bdf8';
const MINT = '#4cd98a';

const SMOOTH_UI = bezier(0.42, 0.0, 0.20, 1.0);

function drawSlate(ctx, w, h, label) {
  ctx.fillStyle = '#141312';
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
  const padX = 7, bh = 19, extra = opts.dotColor ? 10 : 0;
  roundRect(ctx, x, y, tw + padX * 2 + extra, bh, 5);
  ctx.fillStyle = opts.bg || 'rgba(15, 14, 13, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (opts.dotColor) {
    ctx.beginPath(); ctx.arc(x + padX + 3, y + bh / 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = opts.dotColor; ctx.fill();
  }
  ctx.fillStyle = 'rgba(246, 243, 236, 0.92)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + extra, y + bh / 2 + 0.5);
  ctx.restore();
}

function drawD3ZoomImage(ctx, img, w, h, view0, view1, p, bg = '#151412') {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const [vx, vy, span] = interpolateZoom(view0, view1)(clamp(p));
  const sw = clamp(span, 0.15, 1.0);
  const sh = clamp(sw * (h / w) * (iw / ih), 0.15, 1.0);
  const sx = clamp(vx - sw / 2, 0, Math.max(0, 1 - sw));
  const sy = clamp(vy - sh / 2, 0, Math.max(0, 1 - sh));
  ctx.drawImage(img, sx * iw, sy * ih, sw * iw, sh * ih, 0, 0, w, h);
  return { sx, sy, sw, sh };
}

// ── 1. SUBSURFACE SCATTERING (次表面散射) ───────────────────────────────────
// Ref: Jenny Downing "leaf structure" (2011, Flickr CC BY 2.0) — backlit translucent autumn leaf.
function drawSubsurfaceScattering(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'SUBSURFACE SCATTERING');
  const compact = state.isCard || w < 280;
  const period = 6.4;
  const raw = ((t % period) + period) % period / period;
  const half = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  const u = state.pointer.inside ? clamp(state.pointer.x) : sinOut(clamp((half - 0.10) / 0.80));

  drawD3ZoomImage(ctx, img, w, h, [0.56, 0.52, 0.96], [0.59, 0.58, 0.44], u, '#1b140d');

  const splitX = state.pointer.inside ? w * clamp(state.pointer.x, 0.12, 0.88) : w * lerp(0.22, 0.78, u);
  ctx.save();
  ctx.fillStyle = 'rgba(18, 12, 6, 0.52)';
  ctx.fillRect(0, 0, splitX * 0.35, h);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(splitX * 0.35, 0); ctx.lineTo(splitX * 0.35, h); ctx.stroke();

  if (!compact) {
    const gx = w * 0.62, gy = h * 0.54;
    const g = ctx.createRadialGradient(gx, gy, 4, gx, gy, 48 + u * 24);
    g.addColorStop(0, 'rgba(254, 215, 102, 0.28)');
    g.addColorStop(1, 'rgba(254, 215, 102, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(gx, gy, 72, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, u > 0.45 ? 'INTERNAL VEIN SCATTER' : 'BACKLIT TRANSLUCENCY', {
    dotColor: '#fbbf24',
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `SUBSURFACE SCATTERING · REAL LEAF`, w, h, true);
}

// ── 2. EDITORIAL GRID (瑞士网格排版) ────────────────────────────────────────
// Ref: Theo van Doesburg "De Stijl, Vijfde Jaargang 1922, Nummer 8" (1922, Public Domain).
function drawEditorialGrid(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'EDITORIAL GRID');
  const compact = state.isCard || w < 280;
  const period = 6.0;
  const raw = ((t % period) + period) % period / period;
  const half = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  const reveal = state.pointer.inside ? clamp(state.pointer.x) : SMOOTH_UI(clamp((half - 0.12) / 0.76));

  ctx.fillStyle = '#f4f2ec';
  ctx.fillRect(0, 0, w, h);
  drawImageFit(ctx, img, 0, 0, w, h, { fit: 'contain' });

  const iw = img.naturalWidth, ih = img.naturalHeight;
  const sc = Math.min(w / iw, h / ih);
  const rw = iw * sc, rh = ih * sc;
  const rx = (w - rw) / 2, ry = (h - rh) / 2;

  // Measured orthogonal De Stijl grid axes aligned cleanly to cover typography edges (refined 0.422 top of giant '8')
  const vAxes = [0.095, 0.445, 0.562, 0.655, 0.782, 0.855];
  const hAxes = [0.108, 0.418, 0.762, 0.805, 0.912];

  if (reveal > 0.02) {
    ctx.save();
    ctx.globalAlpha = reveal * 0.85;
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([4, 3]);
    for (const vx of vAxes) {
      const x = rx + vx * rw;
      ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x, ry + rh * reveal); ctx.stroke();
    }
    ctx.strokeStyle = '#e11d48';
    for (const hy of hAxes) {
      const y = ry + hy * rh;
      ctx.beginPath(); ctx.moveTo(rx, y); ctx.lineTo(rx + rw * reveal, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `DE STIJL 1922 · GRID ${Math.round(reveal * 100)}%`, {
    dotColor: '#e11d48',
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `EDITORIAL GRID · DE STIJL NO. 8`, w, h, true);
}

// ── 3. RESPONSIVE LAYOUT (响应式布局) ───────────────────────────────────────
// Ref: PMC13226825 Fig. 2 (Desktop 3-col) & Supplemental Fig. I (Mobile 1-col) (CC BY 4.0).
function drawResponsiveLayout(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'RESPONSIVE LAYOUT');
  const compact = state.isCard || w < 280;
  const period = 6.2;
  const raw = ((t % period) + period) % period / period;
  const half = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  const u = state.pointer.inside ? clamp(state.pointer.x) : SMOOTH_UI(clamp((half - 0.14) / 0.72));

  ctx.fillStyle = '#e9e5dc';
  ctx.fillRect(0, 0, w, h);

  const vpW = lerp(w * 0.92, w * 0.42, u);
  const vpH = h - (compact ? 26 : 36);
  const vpX = (w - vpW) / 2;
  const vpY = compact ? 10 : 14;

  ctx.save();
  roundRect(ctx, vpX - 2, vpY - 2, vpW + 4, vpH + 4, lerp(6, 14, u));
  ctx.fillStyle = '#1e242c';
  ctx.fill();
  roundRect(ctx, vpX, vpY, vpW, vpH, lerp(4, 12, u));
  ctx.clip();

  const mobMix = smoothstep(0.42, 0.62, u);
  if (mobMix < 0.99) {
    ctx.globalAlpha = 1 - mobMix;
    drawImageFit(ctx, img, vpX, vpY, vpW, vpH, { sx: 0.01, sy: 0.02, sw: 0.66, sh: 0.96, fit: 'cover', alignY: 0 });
  }
  if (mobMix > 0.01) {
    ctx.globalAlpha = mobMix;
    drawImageFit(ctx, img, vpX, vpY, vpW, vpH, { sx: 0.68, sy: 0.02, sw: 0.31, sh: 0.96, fit: 'cover', alignY: 0 });
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  const pxWidth = Math.round(lerp(1280, 375, u));
  const mode = mobMix > 0.5 ? 'MOBILE · 1-COL' : 'DESKTOP · 3-COL';
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `${pxWidth}px · ${mode}`, {
    dotColor: mobMix > 0.5 ? CYAN : MINT,
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `RESPONSIVE · BREAKPOINT REFLOW`, w, h, true);
}

// ── 4. BENTO GRID (便当盒布局) ──────────────────────────────────────────────
// Ref: aruntemme/bento-generator (MIT License, commit 5919573845a0) public/og-image.png.
const BENTO_CELLS = [
  { name: '2×2 HERO TILE', x: 0.026, y: 0.355, w: 0.308, h: 0.598, col: MINT },
  { name: '2×1 FEATURE CARD', x: 0.345, y: 0.355, w: 0.308, h: 0.285, col: CYAN },
  { name: '2×1 LICENSE CARD', x: 0.666, y: 0.048, w: 0.308, h: 0.285, col: AMBER },
  { name: '1×1 UTILITY TILE', x: 0.184, y: 0.048, w: 0.150, h: 0.285, col: '#f472b6' },
  { name: '2×1 FOOTER BANNER', x: 0.666, y: 0.664, w: 0.308, h: 0.288, col: '#a78bfa' },
];
const BENTO_PICK = interpolateDiscrete([0, 1, 2, 3, 4]);

function drawBentoGrid(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'BENTO GRID');
  const compact = state.isCard || w < 280;
  const u = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : ((t / 6.5) % 1);
  const idx = BENTO_PICK(u);
  const cell = BENTO_CELLS[idx];

  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, w, h);
  drawImageFit(ctx, img, 0, 0, w, h, { fit: 'contain' });

  const iw = img.naturalWidth, ih = img.naturalHeight;
  const sc = Math.min(w / iw, h / ih);
  const rw = iw * sc, rh = ih * sc;
  const rx = (w - rw) / 2, ry = (h - rh) / 2;

  const bx = rx + cell.x * rw, by = ry + cell.y * rh;
  const bw = cell.w * rw, bh = cell.h * rh;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 8, 10, 0.42)';
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.rect(bx + bw, by, -bw, bh);
  ctx.fill('evenodd');

  roundRect(ctx, bx, by, bw, bh, 8);
  ctx.strokeStyle = cell.col;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `BENTO · ${cell.name}`, { dotColor: cell.col, fontSize: compact ? 9 : 10 });
  drawBadge(ctx, `BENTO GRID · ASYMMETRIC SPANS`, w, h, true);
}

// ── 5. WIREFRAME (线框图) ───────────────────────────────────────────────────
// Ref: PMC11773278 Fig. 4 (JMIR Form Res 2025, CC BY 4.0) — Left: Wireframes, Right: Low-fidelity prototype.
// Upgraded framing: displays the full upper-to-lower skeleton (hero circle, dark banner, crossed media box & 3-col cards)
// using matched contain geometry so left wireframe and right prototype align pixel-for-pixel across the split curtain.
function drawWireframe(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'WIREFRAME');
  const compact = state.isCard || w < 280;
  const period = 6.0;
  const raw = ((t % period) + period) % period / period;
  const half = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
  const u = state.pointer.inside ? clamp(state.pointer.x) : SMOOTH_UI(clamp((half - 0.08) / 0.84));

  ctx.fillStyle = '#eceae4';
  ctx.fillRect(0, 0, w, h);

  // Source strips in PMC11773278 Fig. 4: left wireframe (0.273..0.488), right prototype (0.509..0.724), y: 0.025..0.905
  // Keep authentic page aspect inside centered framed sheet so all skeleton blocks remain visible!
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const swNorm = 0.215, shNorm = 0.855;
  const stripAspect = (swNorm * iw) / (shNorm * ih);
  const padY = compact ? 8 : 12;
  const dstH = h - padY * 2;
  const dstW = Math.min(w - (compact ? 24 : 44), Math.round(dstH * stripAspect * 1.38));
  const dstX = Math.round((w - dstW) / 2);
  const dstY = padY;
  const splitX = dstX + dstW * clamp(u, 0.12, 0.88);

  // Paper card backdrop
  ctx.save();
  roundRect(ctx, dstX - 2, dstY - 2, dstW + 4, dstH + 4, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 32, 40, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Left half: crossed-box Wireframe
  ctx.save();
  ctx.beginPath(); ctx.rect(dstX, dstY, splitX - dstX, dstH); ctx.clip();
  drawImageFit(ctx, img, dstX, dstY, dstW, dstH, { sx: 0.273, sy: 0.028, sw: swNorm, sh: shNorm, fit: 'contain' });
  ctx.restore();

  // Right half: Low-fidelity prototype with real text
  ctx.save();
  ctx.beginPath(); ctx.rect(splitX, dstY, dstX + dstW - splitX, dstH); ctx.clip();
  drawImageFit(ctx, img, dstX, dstY, dstW, dstH, { sx: 0.509, sy: 0.028, sw: swNorm, sh: shNorm, fit: 'contain' });
  ctx.restore();

  // Curtain divider handle
  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(splitX, dstY); ctx.lineTo(splitX, dstY + dstH); ctx.stroke();
  ctx.fillStyle = '#6366f1';
  ctx.beginPath(); ctx.arc(splitX, h / 2, compact ? 4.5 : 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, u >= 0.45 ? 'WIREFRAME ⇄ LOW-FI COPY' : 'LOW-FI PROTOTYPE · COPY', {
    dotColor: '#6366f1',
    fontSize: compact ? 9 : 10,
  });
  drawBadge(ctx, `WIREFRAME · SKELETON BOXES`, w, h, true);
}

export const LIGHTING_DESIGN_DEMOS = {
  'subsurface-scattering': drawSubsurfaceScattering,
  'editorial-grid': drawEditorialGrid,
  'responsive-layout': drawResponsiveLayout,
  'bento-grid': drawBentoGrid,
  'wireframe': drawWireframe,
};
