// Editorial frame, camera & typography visual demos for Yihui Atlas.
// Zero external dependencies; renders pure 60fps Canvas 2D procedurally.

import {
  clamp,
  lerp,
  smoothstep,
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

// 1. Golden Spiral — 黄金螺旋构图 (logarithmic spiral in a golden rectangle)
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

  // One quarter turn rotates clockwise and divides the radius by phi.
  // The spiral starts at the lower left and passes through the first square's upper right.
  const q = 1 / PHI;
  const dx = rw / (1 + q * q);
  const fx = rx0 + dx, fy = ry0 + dx * q;
  function point(turns) {
    const angle = turns * Math.PI / 2;
    const c = Math.cos(angle), s = Math.sin(angle), scale = q ** turns;
    const dy = ry0 + rh - fy;
    return [fx - scale * (dx * c + dy * s), fy + scale * (dy * c - dx * s)];
  }
  const progress = state.isCleanThumb ? .28 : state.pointer.inside
    ? clamp((state.pointer.x - .08) / .84) : (t % 6) / 6;
  const turns = 8 * progress;
  ctx.save();
  ctx.strokeStyle = '#f6e0b246';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx0, ry0, rw, rh);
  // Consecutive corners are opposite vertices of each inscribed square.
  for (let i = 0; i < 8; i++) {
    const [x, y] = point(i), [endX, endY] = point(i + 1);
    ctx.fillStyle = i === Math.floor(turns) ? '#f8c97724' : '#f8c97705';
    ctx.fillRect(x, y, endX - x, endY - y);
    ctx.strokeRect(x, y, endX - x, endY - y);
  }
  ctx.lineWidth = isCard ? 1.6 : 2.2;
  ctx.lineCap = 'round';
  for (const end of [8, turns]) {
    ctx.strokeStyle = end === turns ? '#fff0ce' : '#cfb89093';
    ctx.beginPath();
    for (let i = 0; i < end * 32; i++) ctx.lineTo(...point(i / 32));
    ctx.lineTo(...point(end));
    ctx.stroke();
  }
  ctx.fillStyle = '#fff6e6';
  ctx.beginPath(); ctx.arc(fx, fy, 2, 0, Math.PI * 2); ctx.fill();
  const [tx, ty] = point(turns);
  ctx.fillStyle = VERMILION_BRIGHT;
  ctx.beginPath(); ctx.arc(tx, ty, isCard ? 3.2 : 4.4, 0, Math.PI * 2); ctx.fill();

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
    ctx.fillText('PANEL A · LEFT WING', lx, py - 5);
    ctx.fillStyle = rightHighlight > 0.5 ? VERMILION : 'rgba(28, 26, 23, 0.56)';
    ctx.fillText('PANEL B · RIGHT WING', rx, py - 5);
    drawBadge(ctx, `DIPTYCH · GUTTER ${Math.round(gutter)}px`, w, h, false);
  }
  ctx.restore();
}

// 3. Anamorphic Lens Flare — 变形宽银幕眩光 (Real 2x Anamorphic Cinema Photograph + Interactive Optical Axis Study)
function drawAnamorphicFlare(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillInk(ctx, w, h);

  const hasImg = Boolean(state?.img && (state.img.naturalWidth || state.img.width));
  const hasPointer = Boolean(state?.pointer?.inside);
  const sweep = hasPointer
    ? clamp(state.pointer.x, 0.06, 0.94)
    : 0.5 + 0.36 * Math.sin(t * 0.78);
  const breath = 0.88 + 0.12 * Math.sin(t * 2.1);

  if (hasImg) {
    // Render the authentic 2x anamorphic photograph cleanly across the stage
    drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });

    // Subtle real-time optical flare modulation synchronized with the real sun/cobalt streak axis
    const streakY = h * 0.505;
    const sunX = lerp(w * 0.76, w * 0.84, sweep);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Gentle cobalt cylindrical-element shimmer along the real horizontal streak plane
    const bandH = isCard ? 10 : 16;
    const streakGrad = ctx.createLinearGradient(0, streakY, w, streakY);
    streakGrad.addColorStop(0, `rgba(62, 168, 255, ${0.20 * breath * sweep})`);
    streakGrad.addColorStop(0.28, `rgba(92, 192, 255, ${0.14 * breath})`);
    streakGrad.addColorStop(0.55, `rgba(120, 206, 255, ${0.09 * breath})`);
    streakGrad.addColorStop(0.80, `rgba(218, 240, 255, ${0.24 * breath})`);
    streakGrad.addColorStop(1, `rgba(90, 178, 255, ${0.12 * breath})`);
    ctx.fillStyle = streakGrad;
    ctx.fillRect(0, streakY - bandH / 2, w, bandH);

    // Subtle moving optical inspection highlight tracking pointer / gentle wave
    const lx = w * sweep;
    const glowR = Math.max(12, w * 0.18);
    const glow = ctx.createRadialGradient(lx, streakY, 1, lx, streakY, glowR);
    glow.addColorStop(0, `rgba(176, 228, 255, ${0.24 * breath})`);
    glow.addColorStop(0.45, `rgba(74, 162, 255, ${0.10 * breath})`);
    glow.addColorStop(1, 'rgba(30, 80, 180, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - glowR, streakY - glowR * 0.4, glowR * 2, glowR * 0.8);
    ctx.restore();

    if (!isCard && w >= 320) {
      // Restrained optical axis guide marking sun source -> horizontal cylindrical streak
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 212, 255, 0.36)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(14, streakY);
      ctx.lineTo(w - 14, streakY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(sunX, streakY, 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 244, 214, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(202, 228, 255, 0.78)';
      ctx.textBaseline = 'top';
      ctx.fillText('2× ANAMORPHIC · CYLINDRICAL STREAK AXIS', 14, 12);
      ctx.restore();
      drawBadge(ctx, '变形宽银幕 · 实拍柱面横向眩光', w, h, true);
    }
    return;
  }

  // Fallback only when image has not loaded yet
  const barH = Math.max(isCard ? 8 : 16, (h - Math.min(h * 0.78, w / 2.39)) / 2);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillRect(0, h - barH, w, barH);
}

// 4. SnorriCam — 胸挂锁定镜头 (Real 3-Shot Body-Mounted Rig Sequence + Rigid Subject Lock Axis)
function drawSnorricam(ctx, w, h, t, state) {
  const isCard = Boolean(state?.isCard) || w < 290;
  fillInk(ctx, w, h);

  const img = state?.img;
  const hasImg = Boolean(img && (img.naturalWidth || img.width));
  const isStrip = hasImg && (img.naturalWidth / Math.max(1, img.naturalHeight)) > 4.0;
  const totalFrames = isStrip ? 3 : 1;

  const period = 5.4;
  const phase = state?.pointer?.inside
    ? clamp(state.pointer.x, 0, 0.999) * totalFrames
    : (((t % period) + period) % period / period) * totalFrames;
  const idx0 = Math.floor(phase) % totalFrames;
  const idx1 = (idx0 + 1) % totalFrames;
  const frac = phase - Math.floor(phase);
  const blend = smoothstep(0.76, 0.96, frac);

  const stageH = isCard ? h : h - 30;
  const cx = w * 0.52;
  const cy = stageH * 0.48;
  // Subtle micro body-rig vibration while subject stays anchored at exact screen center
  const microX = Math.sin(t * 7.2) * (isCard ? 0.6 : 1.0);
  const microY = Math.cos(t * 9.6) * (isCard ? 0.8 : 1.3);

  const drawShot = (idx, alpha) => {
    if (!hasImg || alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    if (isStrip) {
      drawImageFit(ctx, img, microX, microY, w, stageH, {
        sx: idx / 3,
        sy: 0,
        sw: 1 / 3,
        sh: 1,
        fit: 'cover',
      });
    } else {
      drawImageFit(ctx, img, microX, microY, w, stageH, { fit: 'cover' });
    }
    ctx.restore();
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, stageH);
  ctx.clip();
  drawShot(idx0, 1);
  if (totalFrames > 1 && blend > 0.01) drawShot(idx1, blend);

  // Subtle editorial vignette
  const vig = ctx.createRadialGradient(cx, cy, Math.min(w, stageH) * 0.28, cx, cy, Math.max(w, stageH) * 0.72);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(8, 10, 14, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, stageH);

  // Restrained crimson subject-lock reticle proving face stays pinned to rig center across tilted rooms
  const lockW = Math.min(w * 0.30, isCard ? 74 : 118);
  const lockH = Math.min(stageH * 0.56, isCard ? 82 : 124);
  const lx = cx - lockW / 2;
  const ly = cy - lockH / 2;
  const bl = isCard ? 8 : 12;

  ctx.strokeStyle = 'rgba(224, 90, 71, 0.88)';
  ctx.lineWidth = isCard ? 1.4 : 1.7;
  ctx.beginPath();
  ctx.moveTo(lx, ly + bl); ctx.lineTo(lx, ly); ctx.lineTo(lx + bl, ly);
  ctx.moveTo(lx + lockW - bl, ly); ctx.lineTo(lx + lockW, ly); ctx.lineTo(lx + lockW, ly + bl);
  ctx.moveTo(lx, ly + lockH - bl); ctx.lineTo(lx, ly + lockH); ctx.lineTo(lx + bl, ly + lockH);
  ctx.moveTo(lx + lockW - bl, ly + lockH); ctx.lineTo(lx + lockW, ly + lockH); ctx.lineTo(lx + lockW, ly + lockH - bl);
  ctx.stroke();

  if (!isCard) {
    ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(252, 180, 168, 0.92)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('RIG LOCKED · SUBJECT AXIS', cx, ly - 5);
  }
  ctx.restore();

  if (!isCard) {
    // Clean bottom shot strip
    ctx.fillStyle = '#0d0e11';
    ctx.fillRect(0, stageH, w, h - stageH);
    const labels = ['ROOM A · RIGHT TILT', 'ROOM B · LEFT TILT', 'BED · SIDEWAYS ROLL'];
    const active = blend > 0.5 ? idx1 : idx0;
    const padL = Math.min(w * 0.52, 188);
    const barW = Math.max(48, w - padL - 12);
    const gap = 4;
    const cw = (barW - gap * 2) / 3;
    const barY = stageH + Math.round((h - stageH - 8) / 2);
    for (let i = 0; i < 3; i++) {
      roundRect(ctx, padL + i * (cw + gap), barY, cw, 8, 2);
      ctx.fillStyle = i === active ? '#e05a47' : 'rgba(255,255,255,0.16)';
      ctx.fill();
    }
    if (w >= 320) {
      drawBadge(ctx, `SNORRICAM · ${labels[active]}`, w, h, true);
    }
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
  // The triangle spans [-R/2, R] about its centroid; its bounding box is centred at R/4.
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
    const tx = isOptical ? cx : cx - triR / 4;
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
    drawBadge(ctx, `双轴示意 · wght ${wght} / wdth ${wdth}%`, w, h, false);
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
