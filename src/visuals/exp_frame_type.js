// Editorial frame, camera & typography visual demos for Yihui Atlas.
// Zero external dependencies; renders pure 60fps Canvas 2D procedurally.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  springEval,
  roundRect,
  drawBadge,
  drawImageFit,
} from './engine.js';

const PAPER = '#f4efe6';
const INK_DARK = '#161513';
const INK_LINE = '#1c1a17';
const VERMILION = '#b83b2a';
const VERMILION_BRIGHT = '#d85a47';
const PHI = (1 + Math.sqrt(5)) / 2;

function fillPaper(ctx, w, h) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 1, w * 0.5, h * 0.5, Math.max(1, Math.max(w, h) * 0.72));
  g.addColorStop(0, 'rgba(255, 252, 246, 0.48)');
  g.addColorStop(1, 'rgba(182, 169, 146, 0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function fillInk(ctx, w, h) {
  ctx.fillStyle = INK_DARK;
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 1, w * 0.5, h * 0.5, Math.max(1, Math.max(w, h) * 0.75));
  g.addColorStop(0, 'rgba(46, 42, 38, 0.34)');
  g.addColorStop(1, 'rgba(10, 9, 8, 0.52)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// 1. Golden Spiral — 黄金螺旋构图 (Nautilus Shell + Luminous φ = 1.618 Fibonacci Overlay)
function drawGoldenSpiral(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillInk(ctx, w, h);

  const padX = isCard ? w * 0.06 : w * 0.08;
  const padY = isCard ? h * 0.10 : h * 0.12;
  let rw = Math.max(10, w - padX * 2);
  let rh = rw / PHI;
  if (rh > h - padY * 2) {
    rh = Math.max(10, h - padY * 2);
    rw = rh * PHI;
  }
  const rx0 = (w - rw) / 2;
  const ry0 = (h - rh) / 2;

  // Draw authentic Nautilus shell photograph clipped inside the Golden Rectangle
  ctx.save();
  roundRect(ctx, rx0, ry0, rw, rh, 4);
  ctx.clip();
  if (state?.img && (state.img.naturalWidth || state.img.width)) {
    drawImageFit(ctx, state.img, rx0, ry0, rw, rh, { fit: 'cover' });
    ctx.fillStyle = 'rgba(14, 13, 12, 0.34)';
    ctx.fillRect(rx0, ry0, rw, rh);
  } else {
    const g = ctx.createRadialGradient(rx0 + rw * 0.65, ry0 + rh * 0.52, 4, rx0 + rw * 0.5, ry0 + rh * 0.5, rw * 0.7);
    g.addColorStop(0, '#3a3228');
    g.addColorStop(1, '#151311');
    ctx.fillStyle = g;
    ctx.fillRect(rx0, ry0, rw, rh);
  }
  ctx.restore();

  // Build Fibonacci subdivision rectangles and quarter-arc specs
  const steps = isCard ? 7 : 9;
  let x = rx0;
  let y = ry0;
  let bw = rw;
  let bh = rh;
  const rects = [];
  const arcs = [];

  for (let i = 0; i < steps; i++) {
    const dir = i % 4;
    let sq = 0, cx = 0, cy = 0, a0 = 0, a1 = 0;
    if (dir === 0) {
      sq = bh; rects.push({ x, y, w: sq, h: sq });
      cx = x + sq; cy = y + sq; a0 = Math.PI; a1 = Math.PI * 1.5;
      x += sq; bw -= sq;
    } else if (dir === 1) {
      sq = bw; rects.push({ x, y, w: sq, h: sq });
      cx = x; cy = y + sq; a0 = Math.PI * 1.5; a1 = Math.PI * 2;
      y += sq; bh -= sq;
    } else if (dir === 2) {
      sq = bh; rects.push({ x: x + bw - sq, y, w: sq, h: sq });
      cx = x + bw - sq; cy = y; a0 = 0; a1 = Math.PI * 0.5;
      bw -= sq;
    } else {
      sq = bw; rects.push({ x, y: y + bh - sq, w: sq, h: sq });
      cx = x + sq; cy = y + bh - sq; a0 = Math.PI * 0.5; a1 = Math.PI;
      bh -= sq;
    }
    arcs.push({ cx, cy, r: Math.max(0.5, sq), a0, a1 });
  }

  // Outer golden frame
  ctx.save();
  ctx.strokeStyle = 'rgba(246, 224, 178, 0.55)';
  ctx.lineWidth = isCard ? 1 : 1.3;
  ctx.strokeRect(rx0, ry0, rw, rh);

  // Always show base Fibonacci grid clearly, pulsing highlight wave inward
  const cycle = ((t + 1.8) * 0.16) % 1;
  const drawProg = 0.35 + 0.65 * smoothstep(0, 0.72, cycle);
  for (let i = 0; i < rects.length; i++) {
    const segAlpha = clamp(drawProg * rects.length - i * 0.45, 0.25, 1);
    const rc = rects[i];
    ctx.strokeStyle = `rgba(246, 224, 178, ${lerp(0.16, 0.42, segAlpha)})`;
    ctx.lineWidth = 0.85;
    ctx.strokeRect(rc.x, rc.y, rc.w, rc.h);
  }

  // Smooth luminous Fibonacci spiral
  const totalArc = arcs.length;
  const revealed = easeInOutCubic(drawProg) * totalArc;
  ctx.strokeStyle = 'rgba(255, 240, 206, 0.92)';
  ctx.lineWidth = isCard ? 1.6 : 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < totalArc; i++) {
    const f = clamp(revealed - i, 0, 1);
    if (f <= 0.001) continue;
    const arc = arcs[i];
    ctx.beginPath();
    ctx.arc(arc.cx, arc.cy, arc.r, arc.a0, lerp(arc.a0, arc.a1, f), false);
    ctx.stroke();
  }

  // Focus point (convergence center)
  const fx = x + bw * 0.5;
  const fy = y + bh * 0.5;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);

  const fRingR = (isCard ? 7 : 12) + pulse * (isCard ? 2 : 3.5);
  ctx.strokeStyle = 'rgba(216, 90, 71, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(fx, fy, fRingR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fff6e6';
  ctx.beginPath();
  ctx.arc(fx, fy, isCard ? 2.5 : 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Vermilion tracer dot gliding along the spiral toward focus
  const tracerPos = clamp(easeInOutCubic((t * 0.24) % 1), 0, 0.999) * totalArc;
  const tIdx = Math.min(totalArc - 1, Math.floor(tracerPos));
  const tFrac = tracerPos - tIdx;
  const tArc = arcs[tIdx];
  const ang = lerp(tArc.a0, tArc.a1, tFrac);
  const tx = tArc.cx + Math.cos(ang) * tArc.r;
  const ty = tArc.cy + Math.sin(ang) * tArc.r;

  const halo = ctx.createRadialGradient(tx, ty, 1, tx, ty, isCard ? 12 : 18);
  halo.addColorStop(0, 'rgba(224, 96, 74, 0.72)');
  halo.addColorStop(1, 'rgba(224, 96, 74, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(tx, ty, isCard ? 12 : 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = VERMILION_BRIGHT;
  ctx.beginPath();
  ctx.arc(tx, ty, isCard ? 3.2 : 4.4, 0, Math.PI * 2);
  ctx.fill();

  if (!isCard && w >= 320) {
    ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(246, 224, 178, 0.8)';
    ctx.textBaseline = 'bottom';
    ctx.fillText('1 : 1.618', rx0, ry0 - 5);
    ctx.textAlign = 'right';
    ctx.fillText('φ GOLDEN SPIRAL', rx0 + rw, ry0 - 5);
    ctx.textAlign = 'left';
    drawBadge(ctx, '黄金螺旋 · φ = 1.618', w, h, true);
  }
  ctx.restore();
}

// 2. Diptych — 双联画构图 (Museum-Matted Wilton Diptych + Breathing Gutter Dialogue)
function drawDiptych(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillPaper(ctx, w, h);

  const marginX = isCard ? w * 0.06 : w * 0.08;
  const marginY = isCard ? h * 0.12 : h * 0.14;
  const gutterBreath = Math.sin(t * 1.25) * (isCard ? 1.5 : 3.0);
  const gutter = Math.max(6, (isCard ? 10 : 16) + gutterBreath);
  const panelW = Math.max(10, (w - marginX * 2 - gutter) / 2);
  const panelH = Math.max(10, h - marginY * 2 - (isCard ? 0 : 12));
  const lx = marginX;
  const rx = marginX + panelW + gutter;
  const py = marginY;

  const focus = state?.pointer?.inside
    ? clamp(state.pointer.x, 0, 1)
    : 0.5 + 0.5 * Math.sin(t * 1.15);
  const leftHighlight = 1 - smoothstep(0.35, 0.75, focus);
  const rightHighlight = smoothstep(0.25, 0.65, focus);

  const hasImg = Boolean(state?.img && (state.img.naturalWidth || state.img.width));

  const drawPanel = (px, isRight, hi) => {
    ctx.save();
    ctx.shadowColor = 'rgba(28, 26, 23, 0.16)';
    ctx.shadowBlur = isCard ? 8 : 14;
    ctx.shadowOffsetY = 4;
    roundRect(ctx, px, py, panelW, panelH, 4);
    ctx.fillStyle = '#1b1815';
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, px, py, panelW, panelH, 4);
    ctx.clip();
    if (hasImg) {
      drawImageFit(ctx, state.img, px, py, panelW, panelH, {
        sx: isRight ? 0.505 : 0.0,
        sy: 0,
        sw: 0.495,
        sh: 1,
        fit: 'cover',
      });
      const dim = lerp(0.30, 0.02, hi);
      ctx.fillStyle = `rgba(18, 16, 14, ${dim})`;
      ctx.fillRect(px, py, panelW, panelH);
    } else {
      const g = ctx.createLinearGradient(px, py, px + panelW, py + panelH);
      g.addColorStop(0, isRight ? '#1e2c44' : '#3d2c1b');
      g.addColorStop(1, isRight ? '#121a2a' : '#1b140d');
      ctx.fillStyle = g;
      ctx.fillRect(px, py, panelW, panelH);
    }
    ctx.restore();

    roundRect(ctx, px, py, panelW, panelH, 4);
    ctx.strokeStyle = hi > 0.55 ? 'rgba(184, 59, 42, 0.78)' : 'rgba(28, 26, 23, 0.24)';
    ctx.lineWidth = hi > 0.55 ? 1.8 : 1;
    ctx.stroke();
  };

  drawPanel(lx, false, leftHighlight);
  drawPanel(rx, true, rightHighlight);

  const midX = lx + panelW + gutter / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(184, 59, 42, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(midX, py + 8);
  ctx.lineTo(midX, py + panelH - 8);
  ctx.stroke();
  ctx.setLineDash([]);

  if (!isCard && w >= 320) {
    ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = leftHighlight > 0.5 ? VERMILION : 'rgba(28, 26, 23, 0.56)';
    ctx.fillText('PANEL A · WARM GOLD', lx, py - 5);
    ctx.fillStyle = rightHighlight > 0.5 ? VERMILION : 'rgba(28, 26, 23, 0.56)';
    ctx.fillText('PANEL B · LAPIS BLUE', rx, py - 5);
    drawBadge(ctx, `DIPTYCH · GUTTER ${Math.round(gutter)}px`, w, h, false);
  }
  ctx.restore();
}

// 3. Anamorphic Lens Flare — 变形宽银幕眩光
function drawAnamorphicFlare(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillInk(ctx, w, h);

  // Restrained 2.39:1 scope bars
  const scopeH = Math.min(h * 0.78, w / 2.39);
  const barH = Math.max(isCard ? 8 : 16, (h - scopeH) / 2);
  const innerH = Math.max(1, h - barH * 2);
  const cx = w * 0.5;
  const cy = h * 0.5;

  // Light source follows pointer or gently sweeps horizontally
  const hasPointer = Boolean(state?.pointer?.inside);
  const px = hasPointer
    ? clamp(state.pointer.x, 0.08, 0.92) * w
    : w * (0.5 + 0.34 * Math.sin(t * 0.72));
  const py = hasPointer
    ? clamp(state.pointer.y, 0.25, 0.75) * h
    : h * (0.5 + 0.035 * Math.cos(t * 0.82));
  const dx = px - cx;
  const dy = py - cy;
  const breath = 0.92 + 0.08 * Math.sin(t * 1.9);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, barH, w, innerH);
  ctx.clip();

  // Authentic anamorphic photograph blended under the optical streak when available
  if (state?.img && (state.img.naturalWidth || state.img.width)) {
    drawImageFit(ctx, state.img, 0, barH, w, innerH, { fit: 'cover' });
    ctx.fillStyle = 'rgba(6, 10, 18, 0.54)';
    ctx.fillRect(0, barH, w, innerH);
  } else {
    const bg = ctx.createLinearGradient(0, barH, 0, barH + innerH);
    bg.addColorStop(0, '#090c12');
    bg.addColorStop(0.55, '#0e131c');
    bg.addColorStop(1, '#08090c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, barH, w, innerH);
  }

  // Subtle ambient cyan/cobalt optical scatter
  const hazeR = Math.max(1, w * 0.52);
  const haze = ctx.createRadialGradient(px, py, 1, px, py, hazeR);
  haze.addColorStop(0, `rgba(116, 192, 255, ${0.26 * breath})`);
  haze.addColorStop(0.28, `rgba(56, 118, 204, ${0.12 * breath})`);
  haze.addColorStop(0.65, 'rgba(30, 58, 108, 0.04)');
  haze.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, barH, w, innerH);

  // Additive optical layers
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Wide soft horizontal wash band
  const washHalfW = w * 0.78;
  const washH = isCard ? 16 : 28;
  const washGrad = ctx.createLinearGradient(px - washHalfW, py, px + washHalfW, py);
  washGrad.addColorStop(0, 'rgba(42, 112, 224, 0)');
  washGrad.addColorStop(0.32, `rgba(68, 148, 248, ${0.09 * breath})`);
  washGrad.addColorStop(0.5, `rgba(128, 208, 255, ${0.22 * breath})`);
  washGrad.addColorStop(0.68, `rgba(68, 148, 248, ${0.09 * breath})`);
  washGrad.addColorStop(1, 'rgba(42, 112, 224, 0)');
  ctx.fillStyle = washGrad;
  ctx.fillRect(px - washHalfW, py - washH / 2, washHalfW * 2, washH);

  // Primary cold-blue anamorphic streak
  const streakHalfW = w * 0.72;
  const streakH = isCard ? 4.2 : 6.0;
  const streakGrad = ctx.createLinearGradient(px - streakHalfW, py, px + streakHalfW, py);
  streakGrad.addColorStop(0, 'rgba(54, 132, 255, 0)');
  streakGrad.addColorStop(0.28, `rgba(76, 162, 255, ${0.22 * breath})`);
  streakGrad.addColorStop(0.45, `rgba(164, 220, 255, ${0.68 * breath})`);
  streakGrad.addColorStop(0.5, 'rgba(248, 252, 255, 0.96)');
  streakGrad.addColorStop(0.55, `rgba(164, 220, 255, ${0.68 * breath})`);
  streakGrad.addColorStop(0.72, `rgba(76, 162, 255, ${0.22 * breath})`);
  streakGrad.addColorStop(1, 'rgba(54, 132, 255, 0)');
  ctx.fillStyle = streakGrad;
  ctx.fillRect(px - streakHalfW, py - streakH / 2, streakHalfW * 2, streakH);

  // Razor-thin cyan-white center filament
  const thinHalfW = w * 0.88;
  const thinGrad = ctx.createLinearGradient(px - thinHalfW, py, px + thinHalfW, py);
  thinGrad.addColorStop(0, 'rgba(130, 214, 255, 0)');
  thinGrad.addColorStop(0.42, `rgba(168, 228, 255, ${0.44 * breath})`);
  thinGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.98)');
  thinGrad.addColorStop(0.58, `rgba(168, 228, 255, ${0.44 * breath})`);
  thinGrad.addColorStop(1, 'rgba(130, 214, 255, 0)');
  ctx.fillStyle = thinGrad;
  ctx.fillRect(px - thinHalfW, py - 0.75, thinHalfW * 2, 1.5);

  // Subtle iridescent/amber secondary micro-filament
  const amberY = py + (isCard ? 1.2 : 1.8);
  const amberHalfW = w * 0.44;
  const amberGrad = ctx.createLinearGradient(px - amberHalfW, amberY, px + amberHalfW, amberY);
  amberGrad.addColorStop(0, 'rgba(232, 152, 78, 0)');
  amberGrad.addColorStop(0.45, `rgba(246, 188, 118, ${0.28 * breath})`);
  amberGrad.addColorStop(0.5, `rgba(255, 224, 178, ${0.42 * breath})`);
  amberGrad.addColorStop(0.55, `rgba(182, 128, 240, ${0.22 * breath})`);
  amberGrad.addColorStop(1, 'rgba(140, 110, 232, 0)');
  ctx.fillStyle = amberGrad;
  ctx.fillRect(px - amberHalfW, amberY - 0.65, amberHalfW * 2, 1.3);

  // Elliptical anamorphic ghost bokeh chain mirrored across optical center
  const ghosts = [
    { f: -0.34, rx: 0.032, ry: 0.072, c: 'rgba(110, 186, 255, 0.12)', ring: 'rgba(168, 220, 255, 0.18)' },
    { f: 0.28, rx: 0.024, ry: 0.056, c: 'rgba(92, 206, 220, 0.10)', ring: '' },
    { f: 0.58, rx: 0.048, ry: 0.108, c: 'rgba(104, 168, 248, 0.11)', ring: 'rgba(160, 212, 255, 0.16)' },
    { f: 0.86, rx: 0.022, ry: 0.05, c: 'rgba(224, 148, 96, 0.12)', ring: '' },
    { f: 1.12, rx: 0.056, ry: 0.128, c: 'rgba(118, 182, 255, 0.09)', ring: 'rgba(188, 222, 255, 0.12)' },
  ];
  const baseUnit = Math.min(w, h);
  for (let i = 0; i < ghosts.length; i++) {
    const g = ghosts[i];
    const gx = cx - dx * g.f;
    const gy = cy - dy * g.f;
    const grx = Math.max(2, baseUnit * g.rx * (isCard ? 0.9 : 1.05));
    const gry = Math.max(3, baseUnit * g.ry * (isCard ? 0.9 : 1.05));
    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(grx, gry);
    const gg = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    gg.addColorStop(0, g.c);
    gg.addColorStop(0.76, g.ring || 'rgba(0, 0, 0, 0)');
    gg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Primary bright lens core with soft halo
  const coreOuterR = Math.max(1, isCard ? 28 : 44);
  const core = ctx.createRadialGradient(px, py, 1, px, py, coreOuterR);
  core.addColorStop(0, 'rgba(255, 254, 250, 1)');
  core.addColorStop(0.16, 'rgba(226, 244, 255, 0.86)');
  core.addColorStop(0.42, 'rgba(98, 178, 255, 0.34)');
  core.addColorStop(1, 'rgba(48, 118, 224, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(px, py, coreOuterR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore(); // end lighter blend

  // Restrained optical vignette inside the 2.39:1 frame
  const vig = ctx.createRadialGradient(cx, cy, Math.max(1, w * 0.24), cx, cy, Math.max(2, w * 0.68));
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(4, 5, 8, 0.56)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, barH, w, innerH);
  ctx.restore();

  // 2.39:1 matte letterbox bars
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillRect(0, h - barH, w, barH);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, barH + 0.5);
  ctx.lineTo(w, barH + 0.5);
  ctx.moveTo(0, h - barH - 0.5);
  ctx.lineTo(w, h - barH - 0.5);
  ctx.stroke();

  if (!isCard && w >= 320) {
    ctx.save();
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(182, 214, 248, 0.52)';
    ctx.textBaseline = 'top';
    ctx.fillText('ANAMORPHIC · 2.39:1', 16, barH + 10);
    ctx.restore();
    drawBadge(ctx, '变形宽银幕 · 2.39:1 光学眩光', w, h, true);
  }
}

// 4. SnorriCam — 胸挂锁定镜头 (Real Set Photo Rolling World + Rock-Steady Locked Center Subject)
function drawSnorricam(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillInk(ctx, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const pace = t * 5.0;
  const roll = Math.sin(pace * 0.5) * 0.18 + Math.sin(pace * 1.1) * 0.04;
  const rollDeg = Math.round((roll * 180) / Math.PI);
  const swayX = Math.sin(pace * 0.5) * (isCard ? 16 : 26);
  const bobY = Math.abs(Math.sin(pace * 0.5)) * (isCard ? 10 : 18);
  const hasImg = Boolean(state?.img && (state.img.naturalWidth || state.img.width));

  // LAYER 1: Violently swaying & rolling outer environment world
  ctx.save();
  ctx.translate(cx + swayX, cy + bobY);
  ctx.rotate(roll);
  const overscan = Math.max(w, h) * 0.28;
  if (hasImg) {
    drawImageFit(ctx, state.img, -w * 0.5 - overscan, -h * 0.5 - overscan, w + overscan * 2, h + overscan * 2, { fit: 'cover' });
    ctx.fillStyle = 'rgba(10, 14, 20, 0.42)';
    ctx.fillRect(-w * 0.5 - overscan, -h * 0.5 - overscan, w + overscan * 2, h + overscan * 2);
  }
  ctx.strokeStyle = 'rgba(180, 224, 255, 0.22)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + roll * 0.4;
    const r0 = Math.min(w, h) * 0.34;
    const r1 = Math.max(w, h) * 0.72;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    ctx.stroke();
  }
  ctx.restore();

  // LAYER 2: Rock-steady locked center subject portal (anchored rigidly to chest rig!)
  const lockW = Math.min(w * 0.46, isCard ? 112 : 176);
  const lockH = Math.min(h * 0.74, isCard ? 116 : 168);
  const lx = cx - lockW / 2;
  const ly = cy - lockH / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 24;
  roundRect(ctx, lx, ly, lockW, lockH, 6);
  ctx.fillStyle = '#0d1014';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, lx, ly, lockW, lockH, 6);
  ctx.clip();
  if (hasImg) {
    const microY = Math.cos(pace) * 0.8;
    drawImageFit(ctx, state.img, lx, ly + microY, lockW, lockH, { sx: 0.26, sy: 0.14, sw: 0.48, sh: 0.72, fit: 'cover' });
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(216, 90, 71, 0.92)';
  ctx.lineWidth = 1.8;
  const bl = isCard ? 10 : 14;
  ctx.beginPath();
  ctx.moveTo(lx, ly + bl); ctx.lineTo(lx, ly); ctx.lineTo(lx + bl, ly);
  ctx.moveTo(lx + lockW - bl, ly); ctx.lineTo(lx + lockW, ly); ctx.lineTo(lx + lockW, ly + bl);
  ctx.moveTo(lx, ly + lockH - bl); ctx.lineTo(lx, ly + lockH); ctx.lineTo(lx + bl, ly + lockH);
  ctx.moveTo(lx + lockW - bl, ly + lockH); ctx.lineTo(lx + lockW, ly + lockH); ctx.lineTo(lx + lockW, ly + lockH - bl);
  ctx.stroke();

  if (!isCard) {
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'center';
    ctx.fillText('RIG LOCKED · 0°', cx, ly - 7);

    ctx.fillStyle = 'rgba(214, 228, 244, 0.76)';
    ctx.textAlign = 'right';
    ctx.fillText(`BG ROLL ${rollDeg >= 0 ? '+' : ''}${rollDeg}°`, w - 12, 18);
  }
  ctx.restore();

  if (!isCard && w >= 320) {
    drawBadge(ctx, `SNORRICAM · SUBJECT LOCKED | BG ${rollDeg >= 0 ? '+' : ''}${rollDeg}°`, w, h, true);
  }
}

// 5. Optical Alignment — 视觉对齐
function drawOpticalAlignment(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillPaper(ctx, w, h);

  const r = isCard ? Math.min(w, h) * 0.21 : Math.min(w * 0.145, h * 0.22);
  const gap = isCard ? w * 0.14 : w * 0.12;
  const cy = isCard ? h * 0.48 : h * 0.41;
  const lx = w * 0.5 - r - gap * 0.5;
  const rx = w * 0.5 + r + gap * 0.5;

  const triR = r * 0.44;
  const opticalShift = r * 0.11; // ~1.5px+ visually proportional shift
  const guidePulse = 0.5 + 0.5 * Math.sin(t * 2.0);

  const drawPlayCircle = (cx, isOptical) => {
    // Circle button
    ctx.save();
    ctx.fillStyle = isOptical ? '#1c1a17' : 'rgba(28, 26, 23, 0.86)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle vermilion ring on optical-aligned circle
    if (isOptical) {
      ctx.strokeStyle = `rgba(184, 59, 42, ${lerp(0.35, 0.72, guidePulse)})`;
      ctx.lineWidth = isCard ? 1.5 : 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + (isCard ? 4 : 6), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Play triangle (geometric center vs optical center)
    const shift = isOptical ? opticalShift : 0;
    const tx = cx + shift;
    const p0x = tx + triR;
    const p0y = cy;
    const p1x = tx - triR * 0.5;
    const p1y = cy - triR * Math.sin(Math.PI / 3);
    const p2x = tx - triR * 0.5;
    const p2y = cy + triR * Math.sin(Math.PI / 3);

    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.closePath();
    ctx.fill();

    // Fine vermilion reference axis
    ctx.strokeStyle = `rgba(184, 59, 42, ${isCard ? 0.5 : 0.78})`;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r - (isCard ? 10 : 12));
    ctx.lineTo(cx, cy + r + (isCard ? 10 : 10));
    ctx.stroke();
    ctx.setLineDash([]);

    if (!isCard) {
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isOptical ? VERMILION : 'rgba(28, 26, 23, 0.56)';
      ctx.fillText(isOptical ? 'OPTICAL (+Δx)' : 'MATHEMATICAL (0)', cx, cy + r + 14);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  };

  drawPlayCircle(lx, false);
  drawPlayCircle(rx, true);

  if (!isCard && w >= 320) {
    drawBadge(ctx, '视觉对齐 · 打破几何偏左错觉', w, h, false);
  }
}

// 6. Variable Font Axis — 可变字体轴 (双轴动态标本卡)
function drawVariableFontAxis(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillPaper(ctx, w, h);

  const hasPointer = Boolean(state?.pointer?.inside);
  const wNorm = hasPointer
    ? clamp((state.pointer.x - 0.14) / 0.72, 0, 1)
    : 0.5 + 0.46 * Math.sin(t * 0.85);
  const wdNorm = hasPointer
    ? clamp((state.pointer.y - 0.18) / 0.64, 0, 1)
    : 0.5 + 0.42 * Math.sin(t * 0.54 + 1.15);

  const wght = Math.round(lerp(100, 900, wNorm));
  const wdth = Math.round(lerp(75, 125, wdNorm));
  const widthScale = wdth / 100;
  const strokeW = lerp(isCard ? 1.2 : 1.6, isCard ? 10.5 : 15.0, easeOutCubic(wNorm));

  const cx = w * 0.5;
  const cy = isCard ? h * 0.42 : h * 0.36;
  const size = isCard ? Math.min(w, h) * 0.50 : Math.min(w * 0.30, h * 0.40);
  const guidePadX = isCard ? w * 0.1 : Math.max(24, w * 0.12);
  const gx0 = guidePadX;
  const gx1 = w - guidePadX;

  ctx.save();

  // Foundry typographic reference lines
  const baselineY = cy + size * 0.28;
  const lines = [
    { label: 'ASCENDER', y: baselineY - size * 0.78, alpha: 0.14, dash: [2, 3] },
    { label: 'CAP HEIGHT', y: baselineY - size * 0.68, alpha: 0.22, dash: [] },
    { label: 'X-HEIGHT', y: baselineY - size * 0.44, alpha: 0.18, dash: [3, 3] },
    { label: 'BASELINE', y: baselineY, alpha: 0.38, dash: [] },
    { label: 'DESCENDER', y: baselineY + size * 0.18, alpha: 0.14, dash: [2, 3] },
  ];

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    ctx.strokeStyle = `rgba(28, 26, 23, ${ln.alpha})`;
    ctx.lineWidth = ln.label === 'BASELINE' ? 1 : 0.75;
    ctx.setLineDash(ln.dash);
    ctx.beginPath();
    ctx.moveTo(gx0, ln.y);
    ctx.lineTo(gx1, ln.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  if (!isCard && w >= 320) {
    ctx.font = '500 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(28, 26, 23, 0.42)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i].label, gx0, lines[i].y - 3);
    }
  }

  // Measure glyph width for live caliper guides
  ctx.font = `400 ${size.toFixed(1)}px Georgia, "Times New Roman", serif`;
  const baseWidth = ctx.measureText('Aa').width;
  const scaledHalfW = (baseWidth * widthScale) * 0.5 + strokeW * 0.32;
  const calTop = baselineY - size * 0.78 - (isCard ? 6 : 12);
  const calBot = baselineY + size * 0.18 + (isCard ? 4 : 8);

  // Caliper vertical rails & top width indicator
  ctx.strokeStyle = 'rgba(184, 59, 42, 0.32)';
  ctx.lineWidth = 0.85;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(cx - scaledHalfW, calTop);
  ctx.lineTo(cx - scaledHalfW, calBot);
  ctx.moveTo(cx + scaledHalfW, calTop);
  ctx.lineTo(cx + scaledHalfW, calBot);
  ctx.stroke();
  ctx.setLineDash([]);

  if (!isCard && w >= 320) {
    const dimY = calTop + 3;
    ctx.strokeStyle = 'rgba(184, 59, 42, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - scaledHalfW, dimY);
    ctx.lineTo(cx + scaledHalfW, dimY);
    ctx.moveTo(cx - scaledHalfW, dimY - 3);
    ctx.lineTo(cx - scaledHalfW, dimY + 3);
    ctx.moveTo(cx + scaledHalfW, dimY - 3);
    ctx.lineTo(cx + scaledHalfW, dimY + 3);
    ctx.stroke();

    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = VERMILION;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`wdth ${wdth}%  ·  wght ${wght}`, cx, dimY - 4);
  }

  // Specimen "Aa" modulated on both wght and wdth axes
  ctx.save();
  ctx.translate(cx, baselineY);
  ctx.scale(widthScale, 1);
  ctx.font = `700 ${Math.round(Math.min(w * (isCard ? 0.3 : 0.25), h * 0.42))}px Georgia, "Times New Roman", "Songti SC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Faint hairline skeleton outline
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
  ctx.lineWidth = 0.9;
  ctx.strokeText('Aa', 0, 0);

  // Continuous weight modulation
  ctx.fillStyle = INK_LINE;
  ctx.strokeStyle = INK_LINE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = strokeW * 0.6;
  ctx.strokeText('Aa', 0, 0);
  ctx.fillText('Aa', 0, 0);
  ctx.restore();

  // Dual thin foundry sliders below (clear of bottom HUD badge at all heights)
  const axisW = Math.min(w * (isCard ? 0.78 : 0.62), 340);
  const ax0 = cx - axisW / 2;
  const ax1 = cx + axisW / 2;
  const ay1 = isCard ? h * 0.76 : h * 0.65;
  const ay2 = isCard ? h * 0.88 : h * 0.76;

  const drawAxisSlider = (y, norm, label, valueText, minText, maxText) => {
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.22)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(ax0, y);
    ctx.lineTo(ax1, y);
    ctx.stroke();

    const thumbX = lerp(ax0, ax1, norm);
    ctx.strokeStyle = 'rgba(184, 59, 42, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ax0, y);
    ctx.lineTo(thumbX, y);
    ctx.stroke();

    for (let i = 0; i <= 8; i++) {
      const tx = lerp(ax0, ax1, i / 8);
      const major = i % 2 === 0;
      ctx.strokeStyle = major ? 'rgba(28, 26, 23, 0.42)' : 'rgba(28, 26, 23, 0.18)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(tx, y - (major ? 4 : 2.5));
      ctx.lineTo(tx, y + (major ? 4 : 2.5));
      ctx.stroke();
    }

    ctx.fillStyle = VERMILION;
    ctx.beginPath();
    ctx.arc(thumbX, y, isCard ? 3.5 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (!isCard && w >= 320) {
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(28, 26, 23, 0.56)';
      ctx.fillText(label, ax0 - 12, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = VERMILION;
      ctx.fillText(valueText, ax1 + 12, y);
      ctx.font = '500 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(28, 26, 23, 0.36)';
      ctx.textBaseline = 'top';
      ctx.fillText(minText, ax0, y + 6);
      ctx.textAlign = 'right';
      ctx.fillText(maxText, ax1, y + 6);
    }
  };

  drawAxisSlider(ay1, wNorm, 'wght', String(wght), '100', '900');
  drawAxisSlider(ay2, wdNorm, 'wdth', `${wdth}%`, '75', '125');

  if (!isCard && w >= 320) {
    drawBadge(ctx, `双轴字体标本 · wght ${wght} / wdth ${wdth}%`, w, h, false);
  }
  ctx.restore();
}

export const DEMOS = {
  'golden-spiral': drawGoldenSpiral,
  'diptych': drawDiptych,
  'anamorphic-flare': drawAnamorphicFlare,
  'snorricam': drawSnorricam,
  'optical-margin-alignment': drawOpticalAlignment,
  'variable-font-axis': drawVariableFontAxis,
};
