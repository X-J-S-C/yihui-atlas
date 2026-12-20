// High-craft 60fps Canvas demos for Motion & Lighting expansion terms:
//   magnetic-hover, parallax-tilt, inertia-scroll, caustics, gobo-shadow, split-lighting
// Integrates authentic offline reference imagery (`state.img`) with live optical / physics overlays.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  springEval,
  roundRect,
  drawBadge,
  drawImageFit,
} from './engine.js';

const TAU = Math.PI * 2;
const PAPER = '#f4efe6';
const INK = '#191715';
const VERMILION = '#b83b2a';
const VERMILION_BRIGHT = '#e05b47';
const MONO = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '"Noto Sans SC", "PingFang SC", system-ui, sans-serif';

const isCompact = (state, w) => Boolean(state?.isCard) || w < 290;

function getPointer(state, w, h, t, rx = 0.28, ry = 0.22, sx = 0.85, sy = 0.62) {
  if (state?.pointer?.inside && typeof state.pointer.x === 'number') {
    return { x: clamp(state.pointer.x, 0.04, 0.96) * w, y: clamp(state.pointer.y, 0.06, 0.94) * h, live: true };
  }
  return {
    x: w * (0.5 + rx * Math.sin(t * sx)),
    y: h * (0.5 + ry * Math.cos(t * sy)),
    live: false,
  };
}

function drawCursor(ctx, x, y, scale = 1, active = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 14);
  ctx.lineTo(3.8, 10.6);
  ctx.lineTo(6.6, 15.6);
  ctx.lineTo(8.7, 14.5);
  ctx.lineTo(5.9, 9.5);
  ctx.lineTo(10.6, 9.5);
  ctx.closePath();
  ctx.fillStyle = active ? VERMILION : INK;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#faf6ee';
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 1. Magnetic Hover — 磁吸交互
// ---------------------------------------------------------------------------
function drawMagneticHover(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  ctx.fillStyle = '#efe9de';
  ctx.fillRect(0, 0, w, h);

  // Subtle photographic magnetic iron-filings field texture if reference image loaded
  if (state?.img && (state.img.naturalWidth || state.img.width)) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });
    ctx.restore();
  }

  // Editorial warm vignette
  const bgVig = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
  bgVig.addColorStop(0, 'rgba(250, 246, 238, 0.58)');
  bgVig.addColorStop(1, 'rgba(218, 206, 188, 0.42)');
  ctx.fillStyle = bgVig;
  ctx.fillRect(0, 0, w, h);

  const p = getPointer(state, w, h, t + 0.6, 0.30, 0.24, 1.05, 0.78);
  const cx = w * 0.5;
  const cy = h * 0.48;
  const fieldR = Math.min(w, h) * 0.42;

  const dx = p.x - cx;
  const dy = p.y - cy;
  const dist = Math.hypot(dx, dy);
  const pull = smoothstep(fieldR * 1.15, 0, dist);
  const offsetX = dx * 0.34 * pull;
  const offsetY = dy * 0.34 * pull;
  const bx = cx + offsetX;
  const by = cy + offsetY;

  // Magnetic field vector grid (tiny needles orienting toward cursor!)
  const cols = compact ? 9 : 13;
  const rows = compact ? 5 : 7;
  const padX = w * 0.1;
  const padY = h * 0.14;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = lerp(padX, w - padX, c / (cols - 1));
      const gy = lerp(padY, h - padY, r / (rows - 1));
      const dToCenter = Math.hypot(gx - bx, gy - by);
      if (dToCenter < (compact ? 38 : 54)) continue;
      const vx = p.x - gx;
      const vy = p.y - gy;
      const vd = Math.hypot(vx, vy) || 1;
      const ang = Math.atan2(vy, vx);
      const strength = smoothstep(fieldR * 1.35, 16, vd);
      const needleLen = lerp(3.5, compact ? 7 : 10, strength);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(ang);
      ctx.strokeStyle = strength > 0.35
        ? `rgba(184, 59, 42, ${lerp(0.22, 0.78, strength)})`
        : 'rgba(28, 26, 23, 0.18)';
      ctx.lineWidth = strength > 0.4 ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(-needleLen * 0.5, 0);
      ctx.lineTo(needleLen * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Concentric magnetic capture zones
  ctx.save();
  for (let i = 1; i <= 3; i++) {
    const rr = fieldR * (0.38 + i * 0.22);
    ctx.setLineDash(i === 1 ? [] : [3, 5]);
    ctx.strokeStyle = i === 1
      ? `rgba(184, 59, 42, ${0.22 + pull * 0.48})`
      : `rgba(28, 26, 23, ${0.1 + pull * 0.12})`;
    ctx.lineWidth = i === 1 ? 1.4 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, TAU);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Elastic tether line from home center -> displaced button -> pointer
  if (pull > 0.04) {
    ctx.save();
    ctx.strokeStyle = `rgba(184, 59, 42, ${0.35 + pull * 0.45})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(bx, by);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Home origin crosshair
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy);
  ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
  ctx.stroke();

  // Tactile magnetic pill button
  const btnW = compact ? 92 : 124;
  const btnH = compact ? 36 : 46;
  ctx.save();
  ctx.shadowColor = `rgba(28, 20, 16, ${0.22 + pull * 0.16})`;
  ctx.shadowBlur = 16 + pull * 10;
  ctx.shadowOffsetX = -offsetX * 0.25;
  ctx.shadowOffsetY = 7 - pull * 2;
  const grad = ctx.createLinearGradient(bx - btnW / 2, by - btnH / 2, bx + btnW / 2, by + btnH / 2);
  grad.addColorStop(0, pull > 0.45 ? '#2c1e1b' : '#1b1917');
  grad.addColorStop(1, pull > 0.45 ? '#8f3024' : '#3a2a24');
  ctx.fillStyle = grad;
  roundRect(ctx, bx - btnW / 2, by - btnH / 2, btnW, btnH, btnH / 2);
  ctx.fill();
  ctx.restore();

  // Inner specular border
  roundRect(ctx, bx - btnW / 2 + 1, by - btnH / 2 + 1, btnW - 2, btnH - 2, btnH / 2 - 1);
  ctx.strokeStyle = `rgba(255, 244, 230, ${0.18 + pull * 0.28})`;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Button label (moves with subtle extra parallax inside button!)
  ctx.save();
  ctx.font = `600 ${compact ? 12 : 14}px ${SANS}`;
  ctx.fillStyle = '#f8f2e8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('意会 · 吸附', bx + offsetX * 0.14, by + offsetY * 0.14);
  ctx.restore();

  // Pointer cursor + magnetic halo
  if (pull > 0.15) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10 + pull * 8, 0, TAU);
    ctx.strokeStyle = `rgba(184, 59, 42, ${pull * 0.55})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  drawCursor(ctx, p.x, p.y, compact ? 0.85 : 1.0, pull > 0.4);

  if (!compact) {
    drawBadge(ctx, `MAGNETIC · Δ(${Math.round(offsetX)}px, ${Math.round(offsetY)}px)`, w, h, false);
  }
}

// ---------------------------------------------------------------------------
// 2. 3D Tilt & Glare — 3D 倾斜视差
// ---------------------------------------------------------------------------
function drawParallaxTilt(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  ctx.fillStyle = '#141517';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid on dark stage
  ctx.strokeStyle = 'rgba(244, 239, 230, 0.045)';
  ctx.lineWidth = 1;
  const step = compact ? 18 : 24;
  for (let x = 0; x < w; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const p = getPointer(state, w, h, t + 0.4, 0.34, 0.26, 0.9, 0.65);
  const nx = (p.x / w - 0.5) * 2; // -1..1
  const ny = (p.y / h - 0.5) * 2; // -1..1
  const rotY = nx * 16; // degrees
  const rotX = -ny * 13;

  const cw = Math.min(w * 0.68, compact ? 190 : 280);
  const ch = Math.min(h * 0.68, compact ? 118 : 174);
  const cx = w * 0.5;
  const cy = h * 0.48;

  // Perspective corner distortion (simulated 3D quad projection)
  const skX = nx * (compact ? 7 : 12);
  const skY = ny * (compact ? 5 : 9);
  const x0 = cx - cw / 2;
  const y0 = cy - ch / 2;

  // Dynamic cast drop shadow shifting opposite to tilt
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = compact ? 22 : 34;
  ctx.shadowOffsetX = -nx * 18;
  ctx.shadowOffsetY = 14 - ny * 12;
  roundRect(ctx, x0 + skX * 0.25, y0 + skY * 0.25, cw, ch, 10);
  ctx.fillStyle = '#0d0e10';
  ctx.fill();
  ctx.restore();

  // Extruded card thickness edge (gives real physical 3D slab feel)
  ctx.save();
  roundRect(ctx, x0 + skX * 0.25 - nx * 3.5, y0 + skY * 0.25 - ny * 3.5, cw, ch, 10);
  ctx.fillStyle = '#5c4b3c';
  ctx.fill();
  ctx.restore();

  // Main card surface clipped
  const cardX = x0 + skX * 0.3;
  const cardY = y0 + skY * 0.3;
  ctx.save();
  roundRect(ctx, cardX, cardY, cw, ch, 10);
  ctx.clip();

  // Warm paper base + subtle lenticular reference photo sheen
  const surfGrad = ctx.createLinearGradient(cardX, cardY, cardX + cw, cardY + ch);
  surfGrad.addColorStop(0, '#f3eadb');
  surfGrad.addColorStop(0.5, '#e7dbc6');
  surfGrad.addColorStop(1, '#d8c7ad');
  ctx.fillStyle = surfGrad;
  ctx.fillRect(cardX, cardY, cw, ch);

  if (state?.img && (state.img.naturalWidth || state.img.width)) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    drawImageFit(ctx, state.img, cardX - 10 + nx * 10, cardY - 6 + ny * 6, cw + 20, ch + 12, { fit: 'cover' });
    ctx.restore();
  }

  // Layer 1 (mid depth): fine architectural diagonal texture shifting with tilt
  ctx.strokeStyle = 'rgba(42, 34, 28, 0.09)';
  ctx.lineWidth = 1;
  for (let i = -ch; i < cw + ch; i += 12) {
    ctx.beginPath();
    ctx.moveTo(cardX + i + nx * 5, cardY);
    ctx.lineTo(cardX + i + ch + nx * 5, cardY + ch);
    ctx.stroke();
  }

  // Layer 2 (elevated Z): Vermilion stamp + specimen typography with crisp parallax shift
  const sealX = cardX + cw * 0.23 + nx * 13;
  const sealY = cardY + ch * 0.36 + ny * 10;
  const sealR = compact ? 18 : 26;

  // Floating shadow of stamp onto card surface
  ctx.beginPath();
  ctx.arc(sealX - nx * 4, sealY - ny * 4 + 3, sealR, 0, TAU);
  ctx.fillStyle = 'rgba(28, 20, 16, 0.2)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(sealX, sealY, sealR, 0, TAU);
  ctx.fillStyle = VERMILION;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 245, 235, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = `600 ${compact ? 16 : 22}px serif`;
  ctx.fillStyle = '#faf3e8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('意', sealX, sealY + 1);

  ctx.font = `600 ${compact ? 8.5 : 10}px ui-monospace, monospace`;
  ctx.fillStyle = '#5c4d40';
  ctx.textAlign = 'right';
  ctx.fillText('SPECIMEN · Z+24', cardX + cw - 14 + nx * 7, cardY + 20 + ny * 5);

  ctx.font = `700 ${compact ? 10.5 : 13}px ui-monospace, monospace`;
  ctx.fillStyle = '#241e1a';
  ctx.textAlign = 'left';
  ctx.fillText('3D PARALLAX FOIL', cardX + 16 + nx * 8, cardY + ch - (compact ? 18 : 24) + ny * 6);

  // Layer 3 (topmost): Dynamic specular glare band sweeping inversely to pointer
  const glareX = cardX + cw * (0.5 - nx * 0.52);
  const glareY = cardY + ch * (0.5 - ny * 0.45);
  const glare = ctx.createRadialGradient(glareX, glareY, 2, glareX, glareY, cw * 0.65);
  glare.addColorStop(0, 'rgba(255, 253, 245, 0.62)');
  glare.addColorStop(0.35, 'rgba(255, 244, 214, 0.22)');
  glare.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(cardX, cardY, cw, ch);
  ctx.restore();

  // Crisp metallic card rim
  roundRect(ctx, cardX, cardY, cw, ch, 10);
  ctx.strokeStyle = 'rgba(255, 248, 232, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (!compact) {
    drawBadge(ctx, `TILT · rx ${rotX.toFixed(0)}° ry ${rotY.toFixed(0)}°`, w, h, true);
  }
}

// ---------------------------------------------------------------------------
// 3. Inertia Scroll — 惯性阻尼滚动
// ---------------------------------------------------------------------------
function drawInertiaScroll(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  ctx.fillStyle = '#ebe4d8';
  ctx.fillRect(0, 0, w, h);

  const pad = compact ? 10 : 16;
  const listW = Math.min(w * 0.60, 260);
  const listH = h - pad * 2 - (compact ? 6 : 18);
  const listX = pad;
  const listY = pad;

  // Cycle 5.6s: flick launch -> inertial glide -> overscroll rubber-band stretch -> spring settle
  const cycle = 5.6;
  const u = ((t + 0.6) % cycle) / cycle;
  let scroll = 0;
  let stretch = 0;
  let vel = 0;
  if (u < 0.52) {
    const p = u / 0.52;
    scroll = 138 * easeOutCubic(p);
    vel = Math.pow(1 - p, 1.8);
  } else if (u < 0.72) {
    const p = (u - 0.52) / 0.20;
    const band = Math.sin(p * Math.PI);
    scroll = 138 + band * 24;
    stretch = band * 1.0;
    vel = Math.cos(p * Math.PI) * 0.45;
  } else {
    const p = (u - 0.72) / 0.28;
    const sp = springEval(p * 1.4, 150, 14);
    scroll = lerp(138, 0, clamp(sp, 0, 1.12));
    vel = -Math.sin(p * Math.PI) * 0.65;
  }

  // Phone/viewport frame
  ctx.save();
  ctx.shadowColor = 'rgba(28, 26, 23, 0.12)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, listX, listY, listW, listH, 10);
  ctx.fillStyle = '#f8f4ec';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, listX, listY, listW, listH, 10);
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const items = [
    ['01 · 宣纸肌理', '#7d5c51', 'paper / 01'],
    ['02 · 焦散折射', '#46747d', 'optics / 02'],
    ['03 · 黄金螺旋', '#b0865c', 'frame / 03'],
    ['04 · 印泥朱砂', '#a83b31', 'ink / 04'],
    ['05 · 清水混凝', '#5b6661', 'space / 05'],
    ['06 · 泛音叠层', '#4d5d73', 'sound / 06'],
  ];

  ctx.save();
  roundRect(ctx, listX + 2, listY + 2, listW - 4, listH - 4, 8);
  ctx.clip();
  const rowH = compact ? 32 : 38;
  const rowGap = compact ? 6 : 8;
  items.forEach((it, i) => {
    const gapBoost = stretch * (i * 2.2);
    const ry = listY + 10 + i * (rowH + rowGap) + gapBoost - scroll;
    roundRect(ctx, listX + 9, ry, listW - 22, rowH, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    roundRect(ctx, listX + 15, ry + 6, compact ? 18 : 24, rowH - 12, 4);
    ctx.fillStyle = it[1];
    ctx.fill();

    ctx.font = `600 ${compact ? 9.5 : 11}px ${SANS}`;
    ctx.fillStyle = '#24201c';
    ctx.textBaseline = 'middle';
    ctx.fillText(it[0], listX + (compact ? 40 : 48), ry + rowH * 0.38);

    ctx.font = `500 ${compact ? 7.5 : 8.5}px ui-monospace, monospace`;
    ctx.fillStyle = '#8a7d70';
    ctx.fillText(it[2], listX + (compact ? 40 : 48), ry + rowH * 0.72);
  });

  // Scrollbar thumb
  const thumbH = Math.max(18, listH * 0.32 - stretch * 8);
  const thumbY = listY + 8 + clamp(scroll / 145) * (listH - thumbH - 16);
  roundRect(ctx, listX + listW - 7, thumbY, 3.5, thumbH, 2);
  ctx.fillStyle = stretch > 0.1 ? VERMILION : 'rgba(28, 26, 23, 0.32)';
  ctx.fill();
  ctx.restore();

  // Right-side physics telemetry panel
  const gx = listX + listW + (compact ? 10 : 18);
  const gw = Math.max(40, w - gx - pad);
  const gMidY = listY + listH * 0.48;

  ctx.font = `700 ${compact ? 8 : 9.5}px ui-monospace, monospace`;
  ctx.fillStyle = '#5c5248';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('VELOCITY v(t)', gx, listY + 6);

  // Axis + reference grid
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx, gMidY); ctx.lineTo(gx + gw, gMidY);
  ctx.stroke();

  // Exponential decay + rubber-band spring curve
  ctx.strokeStyle = VERMILION;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const px = gx + s * gw;
    const decay = Math.exp(-s * 3.1) * Math.cos(s * 9.5 - u * 6.5);
    const py = gMidY - decay * (listH * 0.28);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Live velocity dot
  const dotX = gx + u * gw;
  const dotY = gMidY - vel * (listH * 0.25);
  ctx.beginPath();
  ctx.arc(dotX, dotY, 4, 0, TAU);
  ctx.fillStyle = VERMILION;
  ctx.fill();

  ctx.font = `600 ${compact ? 8 : 9.5}px ui-monospace, monospace`;
  ctx.fillStyle = stretch > 0.1 ? VERMILION : '#5c5248';
  ctx.fillText(stretch > 0.1 ? 'RUBBER-BAND' : `DAMP ζ=0.82`, gx, listY + listH - 22);

  if (!compact) {
    drawBadge(ctx, stretch > 0.1 ? 'OVERSCROLL · RUBBER-BAND' : 'INERTIA · EXPONENTIAL DAMP', w, h, false);
  }
}

// ---------------------------------------------------------------------------
// 4. Caustics — 焦散光影 (Integrates real glass caustics photo + refractive web!)
// ---------------------------------------------------------------------------
function drawCaustics(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  const p = getPointer(state, w, h, t + 0.5, 0.25, 0.18, 0.72, 0.54);

  // Base: real glass/water caustics photograph when available, else rich deep aqua pool
  if (state?.img && (state.img.naturalWidth || state.img.width)) {
    drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });
    // Subtle dark amber-teal cinema grade so animated caustic filaments pop cleanly
    const grade = ctx.createLinearGradient(0, 0, w, h);
    grade.addColorStop(0, 'rgba(18, 22, 24, 0.36)');
    grade.addColorStop(0.55, 'rgba(20, 32, 34, 0.24)');
    grade.addColorStop(1, 'rgba(12, 16, 18, 0.48)');
    ctx.fillStyle = grade;
    ctx.fillRect(0, 0, w, h);
  } else {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#163842');
    bg.addColorStop(0.5, '#2b6b76');
    bg.addColorStop(1, '#0e2830');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  // Animated refractive caustic web (additive screen blend)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const shiftX = (p.x / w - 0.5) * 28;
  const shiftY = (p.y / h - 0.5) * 18;

  // Intersecting dual-wave refractive filaments
  const lines = compact ? 10 : 14;
  for (let k = 0; k < lines; k++) {
    const baseY = h * (0.08 + (k / (lines - 1)) * 0.84);
    ctx.beginPath();
    for (let x = -12; x <= w + 12; x += 6) {
      const w1 = Math.sin(x * 0.022 + t * 1.35 + k * 0.85) * 11;
      const w2 = Math.cos(x * 0.048 - t * 0.92 + k * 1.4) * 6;
      const y = baseY + w1 + w2 + shiftY * 0.4;
      if (x === -12) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const warm = k % 3 === 0;
    ctx.strokeStyle = warm ? 'rgba(255, 226, 168, 0.24)' : 'rgba(168, 244, 238, 0.20)';
    ctx.lineWidth = warm ? 1.8 : 1.2;
    ctx.stroke();
  }

  // Shimmering focused caustic nodes (high-intensity convergence spots)
  const nodes = compact ? 6 : 10;
  for (let i = 0; i < nodes; i++) {
    const nx = ((i * 0.37 + 0.14) % 0.84 + 0.08) * w + Math.sin(t * 1.2 + i * 2.1) * 18 + shiftX * 0.5;
    const ny = ((i * 0.53 + 0.18) % 0.72 + 0.14) * h + Math.cos(t * 0.95 + i * 1.7) * 12 + shiftY * 0.5;
    const r = (compact ? 16 : 26) + Math.sin(t * 2.4 + i) * 6;
    const g = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, Math.max(2, r));
    g.addColorStop(0, 'rgba(255, 250, 224, 0.55)');
    g.addColorStop(0.35, 'rgba(255, 214, 146, 0.22)');
    g.addColorStop(1, 'rgba(255, 214, 146, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(nx, ny, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  if (!compact) {
    drawBadge(ctx, 'CAUSTICS · REFRACTED LIGHT WEB', w, h, true);
  }
}

// ---------------------------------------------------------------------------
// 5. Gobo Shadow — 光影投射 (Integrates real architectural breeze-block photo + moving sunbeam!)
// ---------------------------------------------------------------------------
function drawGoboShadow(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  const p = getPointer(state, w, h, t + 0.5, 0.38, 0.12, 0.65, 0.45);
  const sunNorm = clamp(p.x / w, 0.08, 0.92);
  const azDeg = Math.round(lerp(22, 68, sunNorm));

  if (state?.img && (state.img.naturalWidth || state.img.width)) {
    // Draw authentic sunlit breeze-block gobo facade with subtle parallax shift
    const shift = (sunNorm - 0.5) * 18;
    drawImageFit(ctx, state.img, -12 + shift, -6, w + 24, h + 12, { fit: 'cover' });
    // Deepen moody wall shadows so gobo slats carve cleanly
    ctx.fillStyle = 'rgba(18, 14, 10, 0.34)';
    ctx.fillRect(0, 0, w, h);
  } else {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#362d24');
    bg.addColorStop(1, '#1a1612');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  // Animated diagonal Venetian-louver gobo light/shadow bars gliding across the facade
  const angle = lerp(-0.46, -0.18, sunNorm);
  const sway = (sunNorm - 0.5) * 46;
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(angle);

  // Dark carved louver shadow bands
  const pitch = compact ? 24 : 34;
  for (let i = -8; i <= 8; i++) {
    const x = i * pitch + sway;
    ctx.fillStyle = 'rgba(12, 10, 8, 0.44)';
    ctx.fillRect(x, -h, pitch * 0.46, h * 2);

    // Warm sunlit golden slit right beside each shadow bar
    const slitGrad = ctx.createLinearGradient(x - pitch * 0.42, 0, x, 0);
    slitGrad.addColorStop(0, 'rgba(255, 224, 162, 0)');
    slitGrad.addColorStop(0.5, 'rgba(255, 220, 152, 0.30)');
    slitGrad.addColorStop(1, 'rgba(255, 224, 162, 0)');
    ctx.fillStyle = slitGrad;
    ctx.fillRect(x - pitch * 0.48, -h, pitch * 0.48, h * 2);
  }
  ctx.restore();

  // Floating sunlit dust motes catching the gobo beams
  ctx.save();
  for (let i = 0; i < (compact ? 12 : 22); i++) {
    const mx = ((i * 83.7 + t * 8) % w);
    const my = ((i * 47.3 + Math.sin(t * 0.9 + i) * 14 + h) % h);
    const alpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.3));
    ctx.fillStyle = `rgba(255, 232, 182, ${alpha})`;
    ctx.beginPath();
    ctx.arc(mx, my, 1 + (i % 3) * 0.45, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  if (!compact) {
    drawBadge(ctx, `GOBO PROJECTION · ANGLE ${azDeg}°`, w, h, true);
  }
}

// ---------------------------------------------------------------------------
// 6. Split Lighting — 半侧光 (COMPLETELY FIXED: Live 90° Key-Light Sweep + Real Photo!)
// ---------------------------------------------------------------------------
function drawSplitLighting(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  // Azimuth sweeps smoothly across 48° -> 90° -> 124° (distinct at 0.4s, 1.5s, 2.8s!)
  const azNorm = state?.pointer?.inside
    ? clamp(state.pointer.x, 0, 1)
    : 0.5 + 0.48 * Math.sin(t * 0.72 - 1.1);
  const keyDeg = Math.round(lerp(48, 124, azNorm));
  const splitX = w * lerp(0.68, 0.30, azNorm);

  ctx.fillStyle = '#0c0d0f';
  ctx.fillRect(0, 0, w, h);

  if (state?.img && (state.img.naturalWidth || state.img.width)) {
    drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });
  } else {
    // Sculpted 3D sphere fallback
    const cx = w * 0.5, cy = h * 0.5, r = Math.min(w, h) * 0.3;
    const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.2, 2, cx, cy, r);
    g.addColorStop(0, '#f4ecdf');
    g.addColorStop(0.55, '#8a7e72');
    g.addColorStop(1, '#121316');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
  }

  // Animated directional split lighting falloff mask (bright tungsten left -> deep dark shadow right)
  const falloffW = w * 0.12;
  const splitMask = ctx.createLinearGradient(splitX - falloffW, 0, splitX + falloffW, 0);
  splitMask.addColorStop(0, 'rgba(255, 224, 170, 0.18)');
  splitMask.addColorStop(0.42, 'rgba(18, 14, 10, 0.04)');
  splitMask.addColorStop(0.58, 'rgba(6, 7, 10, 0.74)');
  splitMask.addColorStop(1, 'rgba(4, 5, 8, 0.94)');
  ctx.fillStyle = splitMask;
  ctx.fillRect(0, 0, w, h);

  // Visible warm tungsten key-light beam entering from the key side up to the terminator
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const keyGlow = ctx.createRadialGradient(
    -w * 0.04,
    h * lerp(0.32, 0.58, azNorm),
    6,
    splitX * 0.42,
    h * 0.46,
    Math.max(w * 0.35, splitX * 1.15)
  );
  keyGlow.addColorStop(0, `rgba(255, 224, 168, ${lerp(0.44, 0.28, azNorm)})`);
  keyGlow.addColorStop(0.55, 'rgba(255, 198, 124, 0.12)');
  keyGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = keyGlow;
  ctx.fillRect(0, 0, splitX + falloffW * 0.4, h);
  ctx.restore();

  // Crisp midline shadow terminator guide
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(255, 218, 160, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(splitX, compact ? 10 : 18);
  ctx.lineTo(splitX, h - (compact ? 10 : 38));
  ctx.stroke();
  ctx.setLineDash([]);

  // Top-right mini top-down lighting diagram showing 90° side key position
  if (!compact) {
    const diagX = w - 48;
    const diagY = 38;
    const dr = 20;
    ctx.fillStyle = 'rgba(14, 15, 18, 0.72)';
    ctx.beginPath();
    ctx.arc(diagX, diagY, dr + 8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subject head icon at center of radar
    ctx.fillStyle = '#e8dfd2';
    ctx.beginPath();
    ctx.arc(diagX, diagY, 4.5, 0, TAU);
    ctx.fill();

    // Orbiting key lamp icon at keyDeg
    const rad = Math.PI - (keyDeg * Math.PI) / 180;
    const lx = diagX + Math.cos(rad) * dr;
    const ly = diagY - Math.sin(rad) * dr;
    ctx.strokeStyle = 'rgba(255, 214, 146, 0.65)';
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(diagX, diagY);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.6, 0, TAU);
    ctx.fill();

    ctx.font = '700 8.5px ui-monospace, monospace';
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'center';
    ctx.fillText(`${keyDeg}°`, diagX, diagY + dr + 15);
  }
  ctx.restore();

  if (!compact) {
    drawBadge(ctx, `SPLIT KEY · ${keyDeg}° · 12:1 RATIO`, w, h, true);
  }
}

export const DEMOS = {
  'magnetic-hover': drawMagneticHover,
  'parallax-tilt': drawParallaxTilt,
  'inertia-scroll': drawInertiaScroll,
  caustics: drawCaustics,
  'gobo-shadow': drawGoboShadow,
  'split-lighting': drawSplitLighting,
};
