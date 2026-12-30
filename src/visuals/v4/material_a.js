// High-craft 60fps Canvas live visual demos for Yihui Atlas v4.0 — Wave 1 `material` slice A (38 terms).
// Covers:
//   1–12: 物理光学与表面反射 (Physical Optics & Surface Reflection)
//  13–24: 金属与时光包浆 (Metals, Minerals & Patina)
//  25–34: 陶瓷与釉面工艺 (Ceramics, Glazes & Glasscraft)
//  35–38: 纸张织物与有机肌理 (Papers & Organic Grain)
// Pure Canvas 2D, deterministic, cached procedural textures, interactive pointer light-steering.

import {
  drawPhotoBase,
  drawGradedPhoto,
  drawLightSweep25D,
  drawSplitWipe,
  drawOpticalLoupe,
  clamp,
  lerp,
  smoothstep,
  roundRect,
  drawBadge,
  mulberry32,
  valueNoise2D,
  fbm2D,
  drawPrismDispersion,
  drawSpherePBR,
  drawEditorialLabel,
} from '../engine.js';

const TWO_PI = Math.PI * 2;
const texCache = new Map();

function getCachedCanvas(key, w, h, builder) {
  if (texCache.has(key)) return texCache.get(key);
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cctx = c.getContext('2d');
  if (cctx) builder(cctx, w, h);
  if (texCache.size > 48) {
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

function drawStudioStage(ctx, w, h, topCol = '#18191d', botCol = '#0b0c0f') {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawVignette(ctx, w, h, strength = 0.38) {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(6,6,8,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawLightOrb(ctx, x, y, color = '#fff4d6', r = 5) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0.5, x, y, r * 3.4);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color + '88');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.4, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.65, 0, TWO_PI);
  ctx.fill();
  ctx.restore();
}

// Convert wavelength (380..750 nm) or optical path difference (nm) to smooth spectral RGB
function thinFilmRGB(opdNm) {
  // Smooth physical interference spectrum for 3 RGB wavelengths (R=630, G=540, B=460 nm)
  const r = 0.5 + 0.5 * Math.cos((TWO_PI * opdNm) / 630 - 0.2);
  const g = 0.5 + 0.5 * Math.cos((TWO_PI * opdNm) / 540 - 0.1);
  const b = 0.5 + 0.5 * Math.cos((TWO_PI * opdNm) / 460);
  // Subtle damping at high orders for authentic pearlescent realism
  const damp = Math.exp(-Math.max(0, opdNm - 900) / 2400);
  return [
    Math.round(lerp(145, 255 * Math.pow(r, 0.85), 0.3 + 0.7 * damp)),
    Math.round(lerp(150, 255 * Math.pow(g, 0.85), 0.3 + 0.7 * damp)),
    Math.round(lerp(160, 255 * Math.pow(b, 0.85), 0.3 + 0.7 * damp)),
  ];
}

// ============================================================================
// GROUP 1: 物理光学与表面反射 (1–12)
// ============================================================================

// Photo details: keep the lens on the original image, not the simulated light layer.
function renderMacroInspect(ctx, w, h, t, state, { cy, ax, ay, zoom, color, intensity }) {
  const p = getPointer(state, 0.5 + Math.sin(t * 0.68 + 0.4) * ax, cy + Math.cos(t * 1.02) * ay);
  const img = state?.img;
  const mapper = drawLightSweep25D(ctx, img, w, h, Math.max(0, p.x - 0.12), Math.max(0, p.y - 0.14), {
    zoom: 1.04, color, intensity, shadowStrength: intensity, vignette: 0.22,
  });
  const r = Math.min(Math.min(w, h) * 0.22, 58);
  const x = clamp(p.x * w, r + 6, w - r - 6);
  const y = clamp(p.y * h, r + 6, h - r - 6);
  drawOpticalLoupe(ctx, img, w, h, x, y, r, zoom, { mapper, showZoomLabel: false });
}

function compareFinish(ctx, w, h, t, state, grade, left, right) {
  const img = state?.img;
  const lx = 0.5 + Math.cos(t * 0.95) * 0.24;
  drawSplitWipe(ctx, w, h, undefined, () => {
    const mapper = drawGradedPhoto(ctx, img, w, h, grade, { zoom: 1.05 });
    drawLightSweep25D(ctx, img, w, h, lx, 0.4, { ...left, drawBase: false, mapper });
  }, () => {
    drawLightSweep25D(ctx, img, w, h, lx, 0.4, { ...right, zoom: 1.05 });
  }, { state, t });
}

// 1. fresnel-reflection — 菲涅耳掠射反射
function drawFresnelReflection(ctx, w, h, t, state) {
  const p = getPointer(state, 0.5 + Math.sin(t * 0.9) * 0.49, 0.5);
  const angle = lerp(12, 88, p.x) * Math.PI / 180;
  const fresnel = 0.04 + 0.96 * Math.pow(1 - Math.cos(angle), 5);
  const m = drawPhotoBase(ctx, state?.img, w, h);
  if (!m.ready) return;

  // Trace the two curved walls between the gold bands in source-image coordinates.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = fresnel;
  for (const [x, control, foot] of [[0.26, 0.38, 0.35], [0.76, 0.65, 0.71]]) {
    ctx.beginPath();
    ctx.moveTo(m.mx(x), m.my(0.36));
    ctx.quadraticCurveTo(m.mx(control), m.my(0.7), m.mx(foot), m.my(0.83));
    ctx.lineCap = 'round';
    for (let i = 5; i > 0; i--) {
      ctx.lineWidth = m.ms(i * 0.008);
      ctx.strokeStyle = `rgba(198, 228, 245, ${0.34 / i})`;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 2. anisotropic-brushed — 各向异性拉丝高光
function drawAnisotropicBrushed(ctx, w, h, t, state) {
  const autoAngle = t * 0.85;
  const p = getPointer(state, 0.5 + 0.34 * Math.cos(autoAngle), 0.5 + 0.34 * Math.sin(autoAngle));
  const cx = w * 0.5;
  const cy = h * 0.5;
  const R = Math.min(w, h) * 0.40;
  const lightAngle = Math.atan2(p.y * h - cy, p.x * w - cx);

  drawStudioStage(ctx, w, h, '#16171a', '#0c0d10');

  // Cached concentric lathe-groove disc texture
  const tex = getCachedCanvas('aniso_disc_v1', 220, 220, (tctx, tw, th) => {
    const tc = tw / 2;
    const rng = mulberry32(4211);
    tctx.fillStyle = '#7a808a';
    tctx.fillRect(0, 0, tw, th);
    for (let rad = 6; rad < tc; rad += 0.9) {
      const v = 104 + Math.round((rng() - 0.5) * 44);
      tctx.strokeStyle = `rgba(${v},${v + 3},${v + 8},0.55)`;
      tctx.lineWidth = 0.7 + rng() * 0.55;
      tctx.beginPath();
      tctx.arc(tc, tc, rad, 0, TWO_PI);
      tctx.stroke();
    }
  });

  // Drop shadow
  ctx.save();
  const sh = ctx.createRadialGradient(cx, cy + R * 0.14, R * 0.72, cx, cy + R * 0.14, R * 1.15);
  sh.addColorStop(0, 'rgba(0,0,0,0.72)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(cx, cy + R * 0.14, R * 1.15, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Clip to platter
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TWO_PI);
  ctx.clip();

  if (tex) ctx.drawImage(tex, cx - R, cy - R, R * 2, R * 2);

  // Iconic dual-wing bowtie anisotropic highlight wedges (perpendicular to grooves)
  const sectors = 120;
  for (let i = 0; i < sectors; i++) {
    const a0 = (i / sectors) * TWO_PI;
    const a1 = ((i + 1) / sectors) * TWO_PI + 0.012;
    const am = (a0 + a1) * 0.5;
    // Perpendicular to tangent => cosine of angle difference doubled -> 2 symmetric lobes
    const d = am - lightAngle;
    const mainLobe = Math.pow(Math.abs(Math.cos(d)), 7);
    const broadLobe = Math.pow(Math.abs(Math.cos(d)), 2.2);
    const darkCross = Math.pow(Math.abs(Math.sin(d)), 3);

    const lum = clamp(0.18 + broadLobe * 0.42 + mainLobe * 0.55 - darkCross * 0.16, 0.06, 1);
    const rC = Math.round(lerp(28, 248, lum) + mainLobe * 14);
    const gC = Math.round(lerp(32, 250, lum) + mainLobe * 10);
    const bC = Math.round(lerp(38, 255, lum) + darkCross * 12);

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R + 2, a0, a1);
    ctx.closePath();
    ctx.fillStyle = `rgba(${clamp(rC, 0, 255)},${clamp(gC, 0, 255)},${clamp(bC, 0, 255)},0.78)`;
    ctx.fill();
  }

  // Fine bright brushed streaks strictly inside the bowtie fans
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let k = 0; k < 22; k++) {
    const rr = R * (0.18 + (k / 22) * 0.78);
    const spread = 0.28 + (k % 3) * 0.09;
    ctx.strokeStyle = `rgba(255,255,255,${(0.16 + 0.14 * Math.sin(k * 2.7)).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, lightAngle - spread, lightAngle + spread);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rr, lightAngle + Math.PI - spread, lightAngle + Math.PI + spread);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle radial darkening towards center spindle
  const spindleShadow = ctx.createRadialGradient(cx, cy, R * 0.12, cx, cy, R * 0.45);
  spindleShadow.addColorStop(0, 'rgba(10,12,16,0.55)');
  spindleShadow.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = spindleShadow;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();

  // Chamfered steel rim bevel
  const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  rimG.addColorStop(0, 'rgba(255,255,255,0.65)');
  rimG.addColorStop(0.5, 'rgba(120,130,145,0.3)');
  rimG.addColorStop(1, 'rgba(230,240,255,0.55)');
  ctx.strokeStyle = rimG;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TWO_PI);
  ctx.stroke();

  // Center brushed spindle hub
  ctx.fillStyle = '#1c1f25';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.14, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(235,242,255,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#cfd8e6';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.045, 0, TWO_PI);
  ctx.fill();

  // Light source indicator
  const lx = cx + Math.cos(lightAngle) * (R + 18);
  const ly = cy + Math.sin(lightAngle) * (R + 18);
  drawLightOrb(ctx, clamp(lx, 18, w - 18), clamp(ly, 18, h - 18), '#e0f2fe', 4);

  const deg = Math.round(((lightAngle * 180) / Math.PI + 360) % 360);
  drawEditorialLabel(ctx, `AZIMUTH ${deg}°`, 12, 12, { kicker: 'αx≠αy', accent: '#cbd5e1', fontSize: 9.5 });
  drawBadge(ctx, '各向异性同心拉丝 · 蝴蝶结高光', w, h, true);
}

// 3. clearcoat-dual-lobe — 清漆双层高光
function drawClearcoatDualLobe(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.36 * Math.sin(t * 1.15);
  const p = getPointer(state, autoX, 0.38);

  drawStudioStage(ctx, w, h, '#151214', '#090708');

  // Sculpted car door slice panel
  const px = w * 0.09;
  const py = h * 0.13;
  const pw = w * 0.82;
  const ph = h * 0.48;

  ctx.save();
  roundRect(ctx, px, py, pw, ph, 14);
  ctx.clip();

  // Layer 1: Deep crimson metallic basecoat gradient
  const baseG = ctx.createLinearGradient(px, py, px, py + ph);
  baseG.addColorStop(0, '#4f0915');
  baseG.addColorStop(0.45, '#8f1125');
  baseG.addColorStop(0.75, '#590814');
  baseG.addColorStop(1, '#260309');
  ctx.fillStyle = baseG;
  ctx.fillRect(px, py, pw, ph);

  // Subtle metallic micro-flakes in basecoat
  const rng = mulberry32(309);
  for (let i = 0; i < 110; i++) {
    const fx = px + rng() * pw;
    const fy = py + rng() * ph;
    const distToLight = Math.abs(fx - (px + p.x * pw)) / pw;
    const glow = clamp(1 - distToLight * 2.4, 0, 1);
    if (glow > 0.05) {
      ctx.fillStyle = `rgba(255, 130, 140, ${(glow * 0.45).toFixed(3)})`;
      ctx.fillRect(fx, fy, 1.3, 1.3);
    }
  }

  // Sculpted body crease horizontal shading
  const creaseY = py + ph * 0.52;
  const creaseG = ctx.createLinearGradient(0, creaseY - 14, 0, creaseY + 18);
  creaseG.addColorStop(0, 'rgba(255, 95, 110, 0)');
  creaseG.addColorStop(0.45, 'rgba(255, 110, 125, 0.22)');
  creaseG.addColorStop(0.55, 'rgba(15, 2, 5, 0.45)');
  creaseG.addColorStop(1, 'rgba(15, 2, 5, 0)');
  ctx.fillStyle = creaseG;
  ctx.fillRect(px, creaseY - 14, pw, 32);

  // LOBE A (Basecoat): Wide soft colored crimson specular lobe (lags slightly in parallax)
  const baseSpecX = px + lerp(0.18, 0.82, p.x) * pw;
  const baseSpecY = py + ph * 0.44 + (p.y - 0.5) * 14;
  const broadG = ctx.createRadialGradient(baseSpecX, baseSpecY, 4, baseSpecX, baseSpecY, pw * 0.44);
  broadG.addColorStop(0, 'rgba(255, 98, 112, 0.78)');
  broadG.addColorStop(0.35, 'rgba(232, 42, 66, 0.46)');
  broadG.addColorStop(0.7, 'rgba(165, 18, 38, 0.16)');
  broadG.addColorStop(1, 'rgba(165, 18, 38, 0)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = broadG;
  ctx.fillRect(px, py, pw, ph);

  // LOBE B (Clearcoat): Razor-sharp neutral pure-white specular ribbon gliding faster on top
  const coatX = px + lerp(0.10, 0.90, p.x) * pw;
  ctx.beginPath();
  ctx.moveTo(coatX - 24, py);
  ctx.bezierCurveTo(coatX - 10, py + ph * 0.35, coatX + 6, py + ph * 0.65, coatX - 12, py + ph);
  ctx.lineTo(coatX + 10, py + ph);
  ctx.bezierCurveTo(coatX + 26, py + ph * 0.65, coatX + 12, py + ph * 0.35, coatX - 2, py);
  ctx.closePath();
  const coatRibbon = ctx.createLinearGradient(coatX - 26, py, coatX + 26, py);
  coatRibbon.addColorStop(0, 'rgba(255,255,255,0)');
  coatRibbon.addColorStop(0.35, 'rgba(255,255,255,0.48)');
  coatRibbon.addColorStop(0.5, 'rgba(255,255,255,0.96)');
  coatRibbon.addColorStop(0.65, 'rgba(255,255,255,0.42)');
  coatRibbon.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = coatRibbon;
  ctx.fill();

  // Sharp hairline catch along body crease
  const sparkG = ctx.createRadialGradient(coatX + 4, creaseY - 2, 1, coatX + 4, creaseY - 2, 26);
  sparkG.addColorStop(0, 'rgba(255,255,255,0.98)');
  sparkG.addColorStop(0.35, 'rgba(255,235,240,0.42)');
  sparkG.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sparkG;
  ctx.fillRect(px, py, pw, ph);
  ctx.restore();

  ctx.restore();

  // Outer panel rim sheen
  roundRect(ctx, px, py, pw, ph, 14);
  ctx.strokeStyle = 'rgba(255,220,225,0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Bottom cutaway diagram showing Clearcoat over Metallic Basecoat
  const dx = px + 6;
  const dy = py + ph + 9;
  const dw = pw - 12;
  roundRect(ctx, dx, dy, dw, 10, 3);
  ctx.fillStyle = 'rgba(220, 240, 255, 0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  roundRect(ctx, dx, dy + 11, dw, 10, 3);
  ctx.fillStyle = 'rgba(180, 26, 48, 0.82)';
  ctx.fill();

  ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(245, 242, 235, 0.9)';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('CLEARCOAT (IOR 1.5 · r=0.04) → 锐利白光', dx + 6, dy + 5.5);
  ctx.fillStyle = 'rgba(255, 210, 215, 0.92)';
  ctx.fillText('METALLIC BASE (r=0.38) → 宽柔红晕', dx + 6, dy + 16.5);

  drawEditorialLabel(ctx, 'DUAL-LOBE BRDF', 12, 10, { kicker: 'COAT 1.0', accent: '#fb7185', fontSize: 9 });
  drawBadge(ctx, '清漆白光 + 底漆红晕分层滑行', w, h, true);
}

// 4. thin-film-iridescence — 薄膜干涉珠光
function drawThinFilmIridescence(ctx, w, h, t, state) {
  const autoD = 0.5 + 0.45 * Math.sin(t * 0.9);
  const p = getPointer(state, autoD, 0.45);
  const filmNm = lerp(240, 740, p.x);

  drawStudioStage(ctx, w, h, '#0c0f18', '#06070c');

  // Iridescent oil-slick water surface at bottom
  const horizonY = h * 0.67;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizonY, w, h - horizonY);
  ctx.clip();

  const cols = 48;
  const rows = 14;
  const cw = w / cols;
  const ch = (h - horizonY) / rows;
  for (let ry = 0; ry < rows; ry++) {
    const v = ry / rows;
    for (let cxI = 0; cxI < cols; cxI++) {
      const u = cxI / cols;
      const n = valueNoise2D(u * 4.5 + t * 0.35, v * 3.2 - t * 0.2, 71);
      const opd = filmNm * (0.75 + n * 0.85) * (0.65 + v * 0.55);
      const rgb = thinFilmRGB(opd);
      const alpha = (0.18 + 0.34 * (1 - Math.abs(u - 0.5) * 1.4)) * smoothstep(0, 0.25, v);
      ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha, 0.04, 0.65).toFixed(3)})`;
      ctx.fillRect(cxI * cw, horizonY + ry * ch, cw + 1, ch + 1);
    }
  }
  ctx.restore();

  // Horizon shimmer line
  ctx.strokeStyle = 'rgba(200, 230, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(w, horizonY);
  ctx.stroke();

  // Floating translucent soap bubble with swirling physical interference bands
  const bx = w * 0.5 + Math.sin(t * 1.1) * 7;
  const by = h * 0.39 + Math.cos(t * 1.45) * 4;
  const br = Math.min(w, h) * 0.27;

  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, TWO_PI);
  ctx.clip();

  // Translucent dark-glass base
  ctx.fillStyle = 'rgba(14, 18, 30, 0.42)';
  ctx.fillRect(bx - br, by - br, br * 2, br * 2);

  // Concentric + swirling thickness interference rings
  const ringSteps = 26;
  for (let i = ringSteps; i >= 1; i--) {
    const frac = i / ringSteps;
    const rr = br * frac;
    const cosT = Math.sqrt(Math.max(0.05, 1 - frac * frac * 0.92));
    // Gravity drainage makes bubble thicker at bottom, plus swirling Marangoni flow
    const swirl = Math.sin(t * 1.4 + frac * 5.2) * 55;
    const opd = 2 * 1.33 * filmNm * cosT + swirl;
    const rgb = thinFilmRGB(opd);
    const rimAlpha = 0.08 + Math.pow(frac, 2.6) * 0.72;
    ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${rimAlpha.toFixed(3)})`;
    ctx.lineWidth = (br / ringSteps) * 1.8;
    ctx.beginPath();
    ctx.arc(bx + Math.sin(t * 0.9 + i * 0.25) * 1.6, by + (1 - frac) * 3, rr, 0, TWO_PI);
    ctx.stroke();
  }

  // Organic swirling Marangoni ribbons across bubble dome
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let k = 0; k < 5; k++) {
    const a = t * 0.6 + k * 1.25;
    const sx = bx + Math.cos(a) * br * 0.35;
    const sy = by + Math.sin(a * 0.8) * br * 0.32;
    const rgb = thinFilmRGB(filmNm * (1.1 + k * 0.26) + t * 80);
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, br * 0.58);
    sg.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.42)`);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(bx - br, by - br, br * 2, br * 2);
  }

  // Crisp curved window reflections on bubble skin
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.ellipse(bx - br * 0.38, by - br * 0.36, br * 0.2, br * 0.09, -0.68, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(220,245,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(bx + br * 0.42, by + br * 0.38, br * 0.11, br * 0.05, -0.62, 0, TWO_PI);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Crisp iridescent bubble rim
  const rimRgb = thinFilmRGB(filmNm * 1.85);
  ctx.strokeStyle = `rgba(${rimRgb[0]},${rimRgb[1]},${rimRgb[2]},0.85)`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, TWO_PI);
  ctx.stroke();

  // Interactive film thickness bar at top-right
  const barW = 76;
  const barX = w - barW - 12;
  const barY = 14;
  for (let i = 0; i < barW; i += 2) {
    const nm = lerp(240, 740, i / barW);
    const rgb = thinFilmRGB(nm * 2.1);
    ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    ctx.fillRect(barX + i, barY, 2.5, 5);
  }
  const thumbX = barX + p.x * barW;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(thumbX, barY + 2.5, 3.8, 0, TWO_PI);
  ctx.fill();

  drawEditorialLabel(ctx, `d = ${Math.round(filmNm)} nm`, 12, 12, { kicker: '2nd·cosθ', accent: `rgb(${rimRgb[0]},${rimRgb[1]},${rimRgb[2]})`, fontSize: 9.5 });
  drawBadge(ctx, `薄膜干涉珠光 · ${Math.round(filmNm)}nm 阶次`, w, h, true);
}

// 5. velvet-sheen-fuzz — 丝绒逆毛微光
function drawVelvetSheenFuzz(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.38 * Math.sin(t * 0.95);
  const autoY = 0.42 + 0.22 * Math.cos(t * 0.7);
  const p = getPointer(state, autoX, autoY);
  const lx = p.x * w;
  const ly = p.y * h;

  ctx.fillStyle = '#140307';
  ctx.fillRect(0, 0, w, h);

  // Draped burgundy velvet vertical folds rendered column-by-column with Charlie Sheen grazing scatter
  const cols = Math.min(180, Math.round(w * 0.6));
  const colW = w / cols;
  const phase = t * 0.35;

  for (let i = 0; i < cols; i++) {
    const u = (i + 0.5) / cols;
    const x = u * w;

    // 4.5 lush vertical drapery folds
    const foldArg = u * Math.PI * 5.2 + Math.sin(u * 4.0 + phase * 0.4) * 0.35;
    const height = Math.sin(foldArg); // -1 valley, +1 crest
    const slope = Math.cos(foldArg);  // 0 at front-facing crest/valley, ±1 at grazing turn-edge!

    // Normal vector (nx, nz)
    const nx = clamp(slope * 0.92, -0.96, 0.96);
    const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx));

    // Light direction from pointer
    const dx = (lx - x) / w;
    const dy = (ly - h * 0.5) / h;
    const dLen = Math.hypot(dx, dy, 0.55) || 1;
    const ndl = clamp((nx * dx + nz * 0.55) / dLen, 0, 1);

    // Velvet optical secret: front-facing (nz -> 1) is deeply dark & saturated;
    // grazing edges (1 - nz) catch luminous silvery-rose microfiber sheen!
    const grazing = Math.pow(1 - nz, 1.35);
    const foldAO = 0.38 + 0.62 * smoothstep(-1, 0.75, height);
    const sheen = grazing * (0.28 + 0.88 * Math.pow(ndl, 0.65)) * foldAO;

    // Deep wine burgundy base + velvety silver-pink sheen
    const baseR = lerp(24, 108, ndl * foldAO * (1 - grazing * 0.35));
    const baseG = lerp(4, 14, ndl * foldAO);
    const baseB = lerp(10, 32, ndl * foldAO);

    const rC = clamp(Math.round(baseR + sheen * 218), 0, 255);
    const gC = clamp(Math.round(baseG + sheen * 168), 0, 255);
    const bC = clamp(Math.round(baseB + sheen * 186), 0, 255);

    // Subtle vertical gradient along drapery curtain
    const vg = ctx.createLinearGradient(0, 0, 0, h);
    const topBoost = 1 + 0.18 * (1 - Math.abs(p.y - 0.2));
    vg.addColorStop(0, `rgb(${clamp(Math.round(rC * 0.78 * topBoost), 0, 255)},${clamp(Math.round(gC * 0.75), 0, 255)},${clamp(Math.round(bC * 0.78), 0, 255)})`);
    vg.addColorStop(clamp(p.y, 0.15, 0.85), `rgb(${rC},${gC},${bC})`);
    vg.addColorStop(1, `rgb(${Math.round(rC * 0.58)},${Math.round(gC * 0.55)},${Math.round(bC * 0.62)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(i * colW, 0, colW + 1.1, h);
  }

  // Fine directional velvet micro-nap fuzz along grazing contours
  const rng = mulberry32(5502);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 240; i++) {
    const u = rng();
    const x = u * w;
    const y = rng() * h;
    const slope = Math.abs(Math.cos(u * Math.PI * 5.2 + Math.sin(u * 4.0 + phase * 0.4) * 0.35));
    if (slope > 0.65) {
      const dist = Math.hypot(x - lx, y - ly) / Math.max(w, h);
      const a = clamp((slope - 0.65) * 0.9 * (1 - dist * 0.9), 0, 0.42);
      ctx.strokeStyle = `rgba(252, 224, 236, ${a.toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 3.5, y - 2.5 - rng() * 2.5);
      ctx.stroke();
    }
  }
  ctx.restore();

  drawLightOrb(ctx, lx, ly, '#ffdce8', 4.5);
  drawVignette(ctx, w, h, 0.34);
  drawEditorialLabel(ctx, 'CHARLIE SHEEN', 12, 12, { kicker: 'VELVET', accent: '#f4b6c8', fontSize: 9.5 });
  drawBadge(ctx, '丝绒逆毛微光 · 正暗边亮绒晕', w, h, true);
}

// 6. frosted-transmission — 磨砂透射散光
function drawFrostedTransmission(ctx, w, h, t, state) {
  const img = state?.img;
  drawSplitWipe(ctx, w, h, undefined, () => {
    drawPhotoBase(ctx, img, w, h, { zoom: 1.05 });
  }, () => {
    drawGradedPhoto(ctx, img, w, h, 'tilt-shift', {
      focusY: 0, bandHalf: 0.05, feather: 0.1, blurRadius: 11, zoom: 1.05,
    });
    ctx.fillStyle = 'rgba(220, 242, 248, 0.22)';
    ctx.fillRect(0, 0, w, h);
  }, { state, t });
}

// 7. refraction-ior — 折射率光学弯折
function drawRefractionIOR(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.45 * Math.sin(t * 0.95);
  const p = getPointer(state, autoX, 0.5);
  const ior = lerp(1.33, 2.42, p.x);

  let mediumName = 'WATER 水';
  let liquidTint = [110, 200, 255];
  if (ior > 2.1) {
    mediumName = 'DIAMOND 钻石';
    liquidTint = [190, 232, 255];
  } else if (ior > 1.68) {
    mediumName = 'FLINT 铅晶';
    liquidTint = [145, 215, 255];
  } else if (ior > 1.46) {
    mediumName = 'GLASS 玻璃';
    liquidTint = [125, 210, 240];
  }

  drawStudioStage(ctx, w, h, '#101520', '#07090f');

  // Beaker geometry
  const bx = w * 0.22;
  const bw = w * 0.56;
  const topY = h * 0.24;
  const botY = h * 0.84;
  const surfaceY = h * 0.46;

  // Incident glass rod angle (measured from vertical normal)
  const theta1 = 0.62; // ~35.5°
  const sinT2 = Math.sin(theta1) / ior;
  const theta2 = Math.asin(clamp(sinT2, -0.98, 0.98));

  // Entry point at liquid surface
  const entryX = w * 0.46;
  const entryY = surfaceY;

  // Liquid volume inside beaker
  ctx.save();
  roundRect(ctx, bx, surfaceY, bw, botY - surfaceY, [0, 0, 12, 12]);
  const liqG = ctx.createLinearGradient(bx, surfaceY, bx + bw, botY);
  liqG.addColorStop(0, `rgba(${liquidTint[0]},${liquidTint[1]},${liquidTint[2]},0.22)`);
  liqG.addColorStop(0.55, `rgba(${liquidTint[0]},${liquidTint[1]},${liquidTint[2]},0.12)`);
  liqG.addColorStop(1, `rgba(${liquidTint[0]},${liquidTint[1]},${liquidTint[2]},0.28)`);
  ctx.fillStyle = liqG;
  ctx.fill();
  ctx.restore();

  // Dashed vertical normal reference line
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(entryX, topY - 12);
  ctx.lineTo(entryX, botY - 8);
  ctx.stroke();

  // Faint unbent straight-line ghost of the rod to dramatize optical offset!
  const rodLenDown = (botY - entryY - 10) / Math.cos(theta1);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.setLineDash([2, 3]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(entryX, entryY);
  ctx.lineTo(entryX + Math.sin(theta1) * rodLenDown, entryY + Math.cos(theta1) * rodLenDown);
  ctx.stroke();
  ctx.restore();

  // Helper to draw sleek glass stirring rod segment
  function drawRod(x0, y0, x1, y1, width = 8) {
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const len = Math.hypot(x1 - x0, y1 - y0);
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(ang);
    const rg = ctx.createLinearGradient(0, -width / 2, 0, width / 2);
    rg.addColorStop(0, 'rgba(255,255,255,0.92)');
    rg.addColorStop(0.28, 'rgba(195,235,255,0.55)');
    rg.addColorStop(0.65, 'rgba(95,145,185,0.38)');
    rg.addColorStop(1, 'rgba(235,248,255,0.78)');
    roundRect(ctx, 0, -width / 2, len, width, width * 0.45);
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  // Upper rod in air
  const rodLenUp = (entryY - (topY - 16)) / Math.cos(theta1);
  const upX = entryX - Math.sin(theta1) * rodLenUp;
  const upY = entryY - Math.cos(theta1) * rodLenUp;
  drawRod(upX, upY, entryX, entryY, 8);

  // Lower refracted rod inside liquid — visibly offset & bent by Snell's law!
  const lateralShift = (ior - 1.0) * 14;
  const subStartX = entryX - lateralShift;
  const subLen = (botY - entryY - 10) / Math.cos(theta2);
  const subEndX = subStartX + Math.sin(theta2) * subLen;
  const subEndY = entryY + Math.cos(theta2) * subLen;
  drawRod(subStartX, entryY + 1, subEndX, subEndY, 8.5);

  // Spectral dispersion fire increases strongly as IOR approaches diamond (2.42)
  const fireStrength = smoothstep(1.42, 2.38, ior);
  if (fireStrength > 0.03) {
    const dispAngle = Math.PI * 0.5 - theta2;
    drawPrismDispersion(ctx, subStartX, entryY + 4, 88 * (0.45 + fireStrength * 0.7), dispAngle, 0.12 + fireStrength * 0.32, {
      alpha: 0.25 + fireStrength * 0.68,
      widthStart: 4,
      t,
    });
  }

  // Liquid meniscus ellipse
  ctx.save();
  ctx.strokeStyle = 'rgba(210, 244, 255, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(bx + bw / 2, surfaceY, bw / 2, 5.5, 0, 0, TWO_PI);
  ctx.stroke();
  ctx.fillStyle = 'rgba(180, 234, 255, 0.16)';
  ctx.fill();
  ctx.restore();

  // Glass beaker walls & highlights
  ctx.strokeStyle = 'rgba(220, 240, 255, 0.52)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bx, topY);
  ctx.lineTo(bx, botY - 12);
  ctx.quadraticCurveTo(bx, botY, bx + 12, botY);
  ctx.lineTo(bx + bw - 12, botY);
  ctx.quadraticCurveTo(bx + bw, botY, bx + bw, botY - 12);
  ctx.lineTo(bx + bw, topY);
  ctx.stroke();

  // Specular vertical streak on beaker wall
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(bx + 7, topY + 6, 4, botY - topY - 22);

  // Angle telemetry tags
  const deg1 = Math.round((theta1 * 180) / Math.PI);
  const deg2 = Math.round((theta2 * 180) / Math.PI);
  drawEditorialLabel(ctx, `IOR ${ior.toFixed(2)}`, 12, 12, { kicker: mediumName, accent: '#38bdf8', fontSize: 9.5 });
  drawEditorialLabel(ctx, `θ₁ ${deg1}° → θ₂ ${deg2}°`, w - 12, 12, { align: 'right', accent: '#fbbf24', fontSize: 9 });
  drawBadge(ctx, `折射率 IOR ${ior.toFixed(2)} · 斯涅尔弯折与色散`, w, h, true);
}

// 8. metallic-conductor — 金属导电着色反射
function drawMetallicConductor(ctx, w, h, t, state) {
  compareFinish(ctx, w, h, t, state, 'desaturate',
    { intensity: 0.36, shadowStrength: 0.24, color: [255, 255, 255] },
    { intensity: 0.52, shadowStrength: 0.44, color: [255, 212, 108] });
}

// 9. wet-surface-darkening — 湿润变暗增亮效应
function drawWetSurfaceDarkening(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.34 * Math.cos(t * 1.05);
  const autoY = 0.52 + 0.24 * Math.sin(t * 1.45);
  const p = getPointer(state, autoX, autoY);

  // Cached light-gray dry porous stone slab
  const stoneTex = getCachedCanvas('dry_stone_slab', 200, 140, (sctx, sw, sh) => {
    const rng = mulberry32(9012);
    const id = sctx.createImageData(sw, sh);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const n1 = fbm2D(x * 0.06, y * 0.06, 3, 2, 0.5, 13);
        const n2 = rng();
        const v = Math.round(138 + (n1 - 0.5) * 44 + (n2 - 0.5) * 26);
        const idx = (y * sw + x) * 4;
        id.data[idx] = v;
        id.data[idx + 1] = v + 2;
        id.data[idx + 2] = v + 6;
        id.data[idx + 3] = 255;
      }
    }
    sctx.putImageData(id, 0, 0);
  });

  // Draw dry porous gray stone base
  if (stoneTex) ctx.drawImage(stoneTex, 0, 0, w, h);
  else {
    ctx.fillStyle = '#92969c';
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle paving slab joints
  ctx.strokeStyle = 'rgba(40, 44, 52, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.52, 0);
  ctx.lineTo(w * 0.48, h);
  ctx.moveTo(0, h * 0.54);
  ctx.lineTo(w, h * 0.50);
  ctx.stroke();

  // Persistent evaporating wet trail in state.custom
  const wetState = getCustom(state, 'wetTrail', () => ({ pts: [], lastT: -1 }));
  // Generate deterministic ribbon of wet spots so even single-frame static sampling (t=0.25/1.0/1.65) shows a gorgeous wet streak!
  const trailPts = [];
  if (p.inside) {
    if (Math.abs(t - wetState.lastT) > 0.015) {
      wetState.pts.push({ x: p.x * w, y: p.y * h, born: t });
      wetState.lastT = t;
      if (wetState.pts.length > 26) wetState.pts.shift();
    }
    for (const pt of wetState.pts) {
      const life = clamp(1 - (t - pt.born) * 0.28, 0, 1);
      if (life > 0.04) trailPts.push({ x: pt.x, y: pt.y, r: 22 + life * 16, life });
    }
  }
  // Always include smooth autonomous rain-wiper sweep if trail is sparse
  if (trailPts.length < 6) {
    for (let i = 0; i < 16; i++) {
      const dt = i * 0.12;
      const tt = t - dt;
      const sx = (0.5 + 0.34 * Math.cos(tt * 1.05)) * w;
      const sy = (0.52 + 0.24 * Math.sin(tt * 1.45)) * h;
      const life = clamp(1 - i / 16, 0.1, 1);
      trailPts.push({ x: sx, y: sy, r: 16 + life * 22, life });
    }
  }

  // Clip wetted puddle region and render darkened albedo + crisp neon reflections!
  ctx.save();
  ctx.beginPath();
  for (const pt of trailPts) {
    ctx.moveTo(pt.x + pt.r, pt.y);
    ctx.arc(pt.x, pt.y, pt.r, 0, TWO_PI);
  }
  ctx.clip();

  // 1. Wet surface darkening (~48% luminance drop + richer cool slate tone)
  ctx.fillStyle = 'rgba(18, 24, 34, 0.72)';
  ctx.fillRect(0, 0, w, h);

  // 2. Sharp neon street sign mirror reflections ONLY visible inside the wet water film!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // Cyan vertical neon reflection
  const cyX = w * 0.34 + Math.sin(t * 0.6) * 8;
  const g1 = ctx.createLinearGradient(cyX - 28, 0, cyX + 28, 0);
  g1.addColorStop(0, 'rgba(34, 211, 238, 0)');
  g1.addColorStop(0.45, 'rgba(56, 189, 248, 0.68)');
  g1.addColorStop(0.55, 'rgba(224, 248, 255, 0.92)');
  g1.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(cyX - 28, 0, 56, h);

  // Magenta/amber neon reflection
  const mgX = w * 0.66 + Math.cos(t * 0.7) * 10;
  const g2 = ctx.createLinearGradient(mgX - 34, 0, mgX + 34, 0);
  g2.addColorStop(0, 'rgba(244, 63, 94, 0)');
  g2.addColorStop(0.45, 'rgba(236, 72, 153, 0.72)');
  g2.addColorStop(0.55, 'rgba(255, 220, 240, 0.92)');
  g2.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(mgX - 34, 0, 68, h);

  // Warm amber streetlight bokeh streak
  const amG = ctx.createRadialGradient(w * 0.5, h * 0.38, 2, w * 0.5, h * 0.38, 62);
  amG.addColorStop(0, 'rgba(255, 214, 120, 0.78)');
  amG.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = amG;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  ctx.restore();

  // Capillary wet-edge meniscus outline
  ctx.strokeStyle = 'rgba(210, 242, 255, 0.32)';
  ctx.lineWidth = 1;
  const head = trailPts[0];
  if (head) {
    ctx.beginPath();
    ctx.arc(head.x, head.y, head.r, 0, TWO_PI);
    ctx.stroke();
  }

  drawEditorialLabel(ctx, 'ALBEDO -45% · ROUGH 0.08', 12, 12, { kicker: 'WET FILM', accent: '#38bdf8', fontSize: 9, pill: true });
  drawBadge(ctx, '湿润变暗增亮 · 干石板遇水映霓虹', w, h, true);
}

// 10. retroreflective-microbead — 逆向回归反光
function drawRetroreflectiveMicrobead(ctx, w, h, t, state) {
  // Pointer X moves flashlight/eye alignment (center = 0° coaxial = blazing retroreflection!)
  const autoX = 0.5 + 0.42 * Math.sin(t * 1.25);
  const p = getPointer(state, autoX, 0.5);
  const offAxis = Math.abs(p.x - 0.5) * 2; // 0 = coaxial, 1 = far off-axis
  const angleDeg = Math.round(offAxis * 45);
  const retroGain = Math.pow(clamp(1 - offAxis * 1.15, 0, 1), 2.4);

  drawStudioStage(ctx, w, h, '#080b12', '#030407');

  // Night road subtle horizon
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(0, h * 0.76, w, h * 0.24);

  // Flashlight cone aiming at road sign
  const signCx = w * 0.36;
  const signCy = h * 0.45;
  const lampX = lerp(w * 0.06, w * 0.68, p.x);
  const lampY = h * 0.90;

  ctx.save();
  const coneG = ctx.createLinearGradient(lampX, lampY, signCx, signCy);
  coneG.addColorStop(0, 'rgba(255, 250, 220, 0.38)');
  coneG.addColorStop(1, 'rgba(255, 250, 220, 0.04)');
  ctx.fillStyle = coneG;
  ctx.beginPath();
  ctx.moveTo(lampX, lampY);
  ctx.lineTo(signCx - 48, signCy - 38);
  ctx.lineTo(signCx + 48, signCy - 38);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Signpost pole
  ctx.fillStyle = '#252a33';
  ctx.fillRect(signCx - 3, signCy + 28, 6, h - signCy - 28);

  // Diamond highway warning sign
  const sz = Math.min(w, h) * 0.24;

  // Blazing retroreflective bloom halo when coaxial!
  if (retroGain > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bloom = ctx.createRadialGradient(signCx, signCy, sz * 0.2, signCx, signCy, sz * (1.3 + retroGain * 1.2));
    bloom.addColorStop(0, `rgba(255, 238, 130, ${(retroGain * 0.78).toFixed(3)})`);
    bloom.addColorStop(0.5, `rgba(255, 200, 60, ${(retroGain * 0.32).toFixed(3)})`);
    bloom.addColorStop(1, 'rgba(255, 190, 40, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(signCx - sz * 2.5, signCy - sz * 2.5, sz * 5, sz * 5);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(signCx, signCy);
  ctx.rotate(Math.PI / 4);
  roundRect(ctx, -sz, -sz, sz * 2, sz * 2, 7);
  const yR = Math.round(lerp(66, 255, retroGain));
  const yG = Math.round(lerp(56, 238, retroGain));
  const yB = Math.round(lerp(20, 120, retroGain));
  ctx.fillStyle = `rgb(${yR},${yG},${yB})`;
  ctx.fill();

  // Honeycomb micro-prism grid pattern on sign face
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = `rgba(255,255,255,${(0.08 + retroGain * 0.35).toFixed(3)})`;
  ctx.lineWidth = 0.7;
  for (let gx = -sz; gx <= sz; gx += 7) {
    ctx.beginPath();
    ctx.moveTo(gx, -sz);
    ctx.lineTo(gx, sz);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-sz, gx);
    ctx.lineTo(sz, gx);
    ctx.stroke();
  }
  ctx.restore();

  // Black inner border & arrow emblem
  roundRect(ctx, -sz + 4, -sz + 4, (sz - 4) * 2, (sz - 4) * 2, 4);
  ctx.strokeStyle = '#121316';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#121316';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(10, -2);
  ctx.lineTo(4, -2);
  ctx.lineTo(4, 14);
  ctx.lineTo(-4, 14);
  ctx.lineTo(-4, -2);
  ctx.lineTo(-10, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Right-side Microbead Optical Ray Return inset
  const ix = w * 0.66;
  const iy = h * 0.22;
  const iw = w * 0.29;
  const ih = h * 0.54;
  roundRect(ctx, ix, iy, iw, ih, 7);
  ctx.fillStyle = 'rgba(14, 18, 28, 0.84)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const bCx = ix + iw * 0.62;
  const bCy = iy + ih * 0.52;
  const bR = Math.min(iw, ih) * 0.28;

  // Reflective silver backing cup
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(bCx, bCy, bR + 1.5, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();

  // High-IOR glass microbead
  const beadG = ctx.createRadialGradient(bCx - bR * 0.3, bCy - bR * 0.3, 1, bCx, bCy, bR);
  beadG.addColorStop(0, 'rgba(224, 246, 255, 0.65)');
  beadG.addColorStop(1, 'rgba(56, 189, 248, 0.18)');
  ctx.fillStyle = beadG;
  ctx.beginPath();
  ctx.arc(bCx, bCy, bR, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Animated ray entering bead, bouncing off back, returning strictly parallel!
  const rayTilt = (p.x - 0.5) * 0.48;
  const inX = ix + 8;
  const inY = bCy - 9 + rayTilt * 14;
  const hit1X = bCx - bR * 0.92;
  const hit1Y = bCy - 7;
  const hitBackX = bCx + bR * 0.95;
  const hitBackY = bCy + rayTilt * 6;
  const hit2X = bCx - bR * 0.92;
  const hit2Y = bCy + 7;
  const outX = ix + 8;
  const outY = bCy + 9 + rayTilt * 14;

  ctx.strokeStyle = `rgba(255, 235, 110, ${(0.55 + retroGain * 0.45).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(inX, inY);
  ctx.lineTo(hit1X, hit1Y);
  ctx.lineTo(hitBackX, hitBackY);
  ctx.lineTo(hit2X, hit2Y);
  ctx.lineTo(outX, outY);
  ctx.stroke();

  ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(225, 234, 246, 0.82)';
  ctx.textAlign = 'center';
  ctx.fillText('GLASS MICROBEAD', ix + iw / 2, iy + 12);
  ctx.fillStyle = '#fde047';
  ctx.fillText('V ≈ L 原路折返', ix + iw / 2, iy + ih - 8);

  drawLightOrb(ctx, lampX, lampY - 8, '#fef08a', 4);
  drawEditorialLabel(ctx, `Δθ = ${angleDeg}°`, 12, 12, { kicker: 'RETRO', accent: '#fde047', fontSize: 9.5 });
  drawBadge(ctx, `逆向回归反光 · 亮度 ${Math.round(retroGain * 100)}%`, w, h, true);
}

// 11. cat-eye-chatoyancy — 猫眼丝绢光泽
function drawCatEyeChatoyancy(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.36 * Math.sin(t * 1.15);
  const p = getPointer(state, autoX, 0.36);

  drawStudioStage(ctx, w, h, '#18130e', '#0a0806');

  // Dark suede jewel tray vignette
  const cx = w * 0.5;
  const cy = h * 0.50;
  const rx = Math.min(w * 0.34, 118);
  const ry = Math.min(h * 0.34, 68);

  // Drop shadow under cabochon bezel
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.68)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 7, rx + 5, ry + 5, 0, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Warm gold bezel rim
  const bezelG = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  bezelG.addColorStop(0, '#f3d078');
  bezelG.addColorStop(0.5, '#785118');
  bezelG.addColorStop(1, '#e6b84c');
  ctx.fillStyle = bezelG;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 3.5, ry + 3.5, 0, 0, TWO_PI);
  ctx.fill();

  // Clip to polished Tiger's Eye cabochon dome
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
  ctx.clip();

  // Rich mahogany / dark honey-brown mineral base
  const baseG = ctx.createRadialGradient(cx, cy, ry * 0.1, cx, cy, rx * 1.12);
  baseG.addColorStop(0, '#5a2e0c');
  baseG.addColorStop(0.55, '#311505');
  baseG.addColorStop(1, '#140802');
  ctx.fillStyle = baseG;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

  // Parallel horizontal crocidolite silk fibers inside the stone
  const rng = mulberry32(1108);
  const bandX = cx + (p.x - 0.5) * rx * 1.15;
  for (let i = 0; i < 86; i++) {
    const fy = cy - ry + (i / 86) * ry * 2;
    const wave = Math.sin(i * 0.38) * 1.8;
    const baseHue = i % 3 === 0 ? '#7a4012' : '#4a2107';
    ctx.strokeStyle = baseHue;
    ctx.lineWidth = 1.2 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(cx - rx, fy + wave);
    ctx.quadraticCurveTo(cx, fy - wave, cx + rx, fy + wave);
    ctx.stroke();
  }

  // Iconic luminous vertical Cat's Eye slit band (strictly 90° perpendicular to horizontal fibers!)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // Broad warm amber silk glow
  const slitWide = ctx.createLinearGradient(bandX - rx * 0.42, cy, bandX + rx * 0.42, cy);
  slitWide.addColorStop(0, 'rgba(217, 119, 6, 0)');
  slitWide.addColorStop(0.32, 'rgba(245, 158, 11, 0.36)');
  slitWide.addColorStop(0.5, 'rgba(254, 240, 138, 0.88)');
  slitWide.addColorStop(0.68, 'rgba(245, 158, 11, 0.36)');
  slitWide.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = slitWide;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

  // Razor-luminous cat-pupil core ribbon slightly curved by cabochon dome
  const coreG = ctx.createLinearGradient(bandX - 11, cy, bandX + 11, cy);
  coreG.addColorStop(0, 'rgba(255, 250, 210, 0)');
  coreG.addColorStop(0.5, 'rgba(255, 252, 224, 0.96)');
  coreG.addColorStop(1, 'rgba(255, 250, 210, 0)');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.ellipse(bandX, cy, 11, ry * 0.96, (p.x - 0.5) * 0.12, 0, TWO_PI);
  ctx.fill();

  // Horizontal micro-fiber shimmer strictly illuminated inside the chatoyant band
  for (let i = 0; i < 48; i++) {
    const fy = cy - ry * 0.92 + (i / 48) * ry * 1.84;
    const len = 14 + (i % 5) * 5;
    ctx.strokeStyle = `rgba(255, 245, 196, ${(0.25 + (i % 3) * 0.16).toFixed(3)})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(bandX - len, fy);
    ctx.lineTo(bandX + len, fy);
    ctx.stroke();
  }

  // Smooth glossy cabochon dome top catchlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.36 + (p.x - 0.5) * 18, cy - ry * 0.44, rx * 0.18, ry * 0.08, -0.35, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Inner depth vignette around cabochon edge
  const edgeV = ctx.createRadialGradient(cx, cy, ry * 0.58, cx, cy, rx * 1.04);
  edgeV.addColorStop(0, 'rgba(0,0,0,0)');
  edgeV.addColorStop(1, 'rgba(8, 3, 0, 0.72)');
  ctx.fillStyle = edgeV;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  ctx.restore();

  drawEditorialLabel(ctx, 'FIBERS ⊥ SLIT 90°', 12, 12, { kicker: 'CHATOYANCY', accent: '#fbbf24', fontSize: 9.5 });
  drawBadge(ctx, '猫眼丝绢光泽 · 平行纤维聚拢竖直光带', w, h, true);
}

// 12. matte-chalky-diffuse — 极致哑光漫射
function drawMatteChalkyDiffuse(ctx, w, h, t, state) {
  compareFinish(ctx, w, h, t, state, 'vintage-fade',
    { intensity: 0.16, shadowStrength: 0.22, color: [248, 244, 236], relief: false },
    { intensity: 0.56, shadowStrength: 0.48, color: [255, 255, 255], radius: w * 0.3 });
}

// ============================================================================
// GROUP 2: 金属与时光包浆 (13–24)
// ============================================================================

// 13. verdigris-patina — 氧化铜绿包浆
function drawVerdigrisPatina(ctx, w, h, t, state) {
  const img = state?.img;
  drawSplitWipe(ctx, w, h, undefined, () => {
    drawPhotoBase(ctx, img, w, h);
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = '#a96d42';
    ctx.fillRect(0, 0, w, h);
  }, () => drawPhotoBase(ctx, img, w, h), { state, t });
}

// 14. edge-wear-chipping — 棱角磨露底漆
function drawEdgeWearChipping(ctx, w, h, t, state) {
  const autoWear = 0.5 + 0.46 * Math.sin(t * 0.9 - 0.5);
  const p = getPointer(state, autoWear, 0.5);
  const wear = clamp(p.x, 0, 1);
  const yrs = Math.round(wear * 15);

  drawStudioStage(ctx, w, h, '#1b1d19', '#0d0f0c');

  // Classic olive-drab painted rangefinder camera body
  const bx = w * 0.17;
  const by = h * 0.27;
  const bw = w * 0.66;
  const bh = h * 0.52;

  // Cast shadow
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  roundRect(ctx, bx + 6, by + bh - 4, bw - 8, 12, 6);
  ctx.fill();

  // Top plate (shutter dial + rewind crank)
  const topH = 14;
  roundRect(ctx, bx + 12, by - topH + 3, 28, topH, 3);
  ctx.fillStyle = '#3b4335';
  ctx.fill();
  roundRect(ctx, bx + bw - 48, by - topH + 3, 32, topH, 3);
  ctx.fillStyle = '#3b4335';
  ctx.fill();

  // Main olive-drab camera chassis
  const bodyG = ctx.createLinearGradient(bx, by, bx, by + bh);
  bodyG.addColorStop(0, '#55614a');
  bodyG.addColorStop(0.22, '#414b38');
  bodyG.addColorStop(0.85, '#2f3728');
  bodyG.addColorStop(1, '#23291e');
  roundRect(ctx, bx, by, bw, bh, 8);
  ctx.fillStyle = bodyG;
  ctx.fill();

  // Vulcanite leatherette center grip strip
  roundRect(ctx, bx + 4, by + 22, bw - 8, bh - 34, 4);
  ctx.fillStyle = '#1b1d19';
  ctx.fill();

  // Rangefinder viewfinder window & patch
  roundRect(ctx, bx + 16, by + 6, 26, 12, 2);
  ctx.fillStyle = '#11161d';
  ctx.fill();
  ctx.strokeStyle = '#626f55';
  ctx.lineWidth = 1;
  ctx.stroke();

  roundRect(ctx, bx + 50, by + 7, 14, 10, 2);
  ctx.fillStyle = '#252b22';
  ctx.fill();

  // Lens barrel centered-right
  const lensCx = bx + bw * 0.57;
  const lensCy = by + bh * 0.55;
  const lensR = Math.min(bw, bh) * 0.36;

  // Outer lens barrel ring
  ctx.fillStyle = '#2d3328';
  ctx.beginPath();
  ctx.arc(lensCx, lensCy, lensR + 4, 0, TWO_PI);
  ctx.fill();

  // Inner glass optics
  const glassG = ctx.createRadialGradient(lensCx - lensR * 0.28, lensCy - lensR * 0.28, 2, lensCx, lensCy, lensR * 0.75);
  glassG.addColorStop(0, '#38bdf8');
  glassG.addColorStop(0.35, '#1e3a5f');
  glassG.addColorStop(0.75, '#0b101a');
  glassG.addColorStop(1, '#1a1226');
  ctx.fillStyle = glassG;
  ctx.beginPath();
  ctx.arc(lensCx, lensCy, lensR * 0.72, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(lensCx - lensR * 0.26, lensCy - lensR * 0.24, 5, 2.5, -0.6, 0, TWO_PI);
  ctx.fill();

  // EDGE WEAR & PAINT CHIPPING strictly concentrated on 90° edges, corners, dials, and lens rim!
  const rng = mulberry32(1408);
  const edgeSegments = [
    // Top chassis bevel
    { x0: bx + 6, y0: by + 1, x1: bx + bw - 6, y1: by + 1, n: 46 },
    // Bottom chassis bevel
    { x0: bx + 6, y0: by + bh - 1, x1: bx + bw - 6, y1: by + bh - 1, n: 36 },
    // Left vertical corner
    { x0: bx + 1, y0: by + 6, x1: bx + 1, y1: by + bh - 6, n: 26 },
    // Right vertical corner
    { x0: bx + bw - 1, y0: by + 6, x1: bx + bw - 1, y1: by + bh - 6, n: 26 },
    // Top-plate break line
    { x0: bx + 4, y0: by + 21, x1: bx + bw - 4, y1: by + 21, n: 34 },
    // Shutter & rewind dial top edges
    { x0: bx + 12, y0: by - topH + 4, x1: bx + 40, y1: by - topH + 4, n: 12 },
    { x0: bx + bw - 48, y0: by - topH + 4, x1: bx + bw - 16, y1: by - topH + 4, n: 14 },
  ];

  for (const seg of edgeSegments) {
    for (let i = 0; i < seg.n; i++) {
      const u = i / Math.max(1, seg.n - 1);
      const cornerBias = Math.pow(Math.abs(u - 0.5) * 2, 1.8); // Corners wear fastest!
      const threshold = rng() * 0.92 - cornerBias * 0.35;
      if (wear > threshold) {
        const intensity = clamp((wear - threshold) * 2.6, 0, 1);
        const cxP = lerp(seg.x0, seg.x1, u) + (rng() - 0.5) * 1.6;
        const cyP = lerp(seg.y0, seg.y1, u) + (rng() - 0.5) * 1.6;
        const sz = (1.1 + rng() * 2.8) * (0.45 + intensity * 0.75);

        // Layer 1: Pale gray primer undercoat halo
        ctx.fillStyle = `rgba(176, 180, 168, ${(0.55 * intensity).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cxP, cyP, sz * 1.35, sz * 0.95, rng() * Math.PI, 0, TWO_PI);
        ctx.fill();

        // Layer 2: Exposed bare brass / silver-steel core (brassing!)
        const isBrass = rng() > 0.38;
        ctx.fillStyle = isBrass
          ? `rgba(242, 206, 118, ${(0.75 + intensity * 0.25).toFixed(3)})`
          : `rgba(232, 240, 248, ${(0.75 + intensity * 0.25).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cxP, cyP, sz * 0.82, sz * 0.52, rng() * Math.PI, 0, TWO_PI);
        ctx.fill();
      }
    }
  }

  // Knurled lens barrel rim chipping
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TWO_PI;
    const th = rng() * 0.85;
    if (wear > th) {
      const lx = lensCx + Math.cos(a) * (lensR + 2.5);
      const ly = lensCy + Math.sin(a) * (lensR + 2.5);
      ctx.fillStyle = rng() > 0.45 ? '#f5d47e' : '#e2e8f0';
      ctx.fillRect(lx - 1.2, ly - 1.2, 2.4, 2.4);
    }
  }

  // Moving subtle grazing glint across worn metallic edges
  const glintX = bx + ((t * 58) % (bw + 40)) - 20;
  if (wear > 0.15) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const gl = ctx.createRadialGradient(glintX, by + 1, 1, glintX, by + 1, 20);
    gl.addColorStop(0, `rgba(255, 246, 210, ${(wear * 0.85).toFixed(3)})`);
    gl.addColorStop(1, 'rgba(255, 246, 210, 0)');
    ctx.fillStyle = gl;
    ctx.fillRect(bx, by - 12, bw, 26);
    ctx.restore();
  }

  drawEditorialLabel(ctx, `WEAR ${yrs} YRS`, 12, 12, { kicker: 'CURVATURE MASK', accent: '#f5d47e', fontSize: 9.5 });
  drawBadge(ctx, `棱角磨露底漆 · ${yrs}年90°外棱露铜`, w, h, true);
}

// 15. hammered-metal — 锻打锤目肌理
function drawHammeredMetal(ctx, w, h, t, state) {
  renderMacroInspect(ctx, w, h, t, state, {
    cy: 0.48, ax: 0.16, ay: 0.18,
    zoom: 3.5,
    color: [255, 218, 128],
    intensity: 0.52,
  });
}

// 16. damascus-folded-steel — 大马士革叠锻纹
function drawDamascusFoldedSteel(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.42 * Math.sin(t * 1.05);
  const p = getPointer(state, autoX, 0.45);

  drawStudioStage(ctx, w, h, '#121418', '#08090c');

  // Cached domain-warped multi-layer Damascus folded pattern (high-carbon dark vs nickel bright)
  const damTex = getCachedCanvas('damascus_blade_tex', 260, 120, (dctx, dw, dh) => {
    const id = dctx.createImageData(dw, dh);
    for (let y = 0; y < dh; y++) {
      for (let x = 0; x < dw; x++) {
        const u = x / dw;
        const v = y / dh;
        const warp1 = fbm2D(u * 3.8, v * 3.2, 4, 2.0, 0.52, 161);
        const warp2 = fbm2D(u * 6.5 + warp1 * 1.4, v * 5.2 - warp1 * 1.1, 3, 2.1, 0.5, 293);
        const ring = Math.sin((v * 14 + warp1 * 9.5 + warp2 * 4.2) * Math.PI);
        // Acid-etched contrast: crisp step-like alternating dark high-carbon & bright nickel layers
        const band = smoothstep(-0.35, 0.45, ring);
        const lum = Math.round(lerp(36, 206, band));
        const idx = (y * dw + x) * 4;
        id.data[idx] = lum;
        id.data[idx + 1] = Math.min(255, lum + 4);
        id.data[idx + 2] = Math.min(255, lum + 10);
        id.data[idx + 3] = 255;
      }
    }
    dctx.putImageData(id, 0, 0);
  });

  // Sleek chef knife blade silhouette angled gracefully across the canvas
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.14);

  const bx = -w * 0.44;
  const by = -h * 0.24;
  const bw = w * 0.88;
  const bh = h * 0.46;

  // Blade shadow on dark slate
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 9;
  ctx.beginPath();
  ctx.moveTo(bx, by + 4);
  ctx.lineTo(bx + bw * 0.78, by);
  ctx.quadraticCurveTo(bx + bw * 0.96, by + bh * 0.14, bx + bw, by + bh * 0.76);
  ctx.quadraticCurveTo(bx + bw * 0.65, by + bh * 1.05, bx, by + bh * 0.94);
  ctx.closePath();
  ctx.fillStyle = '#1b1f26';
  ctx.fill();
  ctx.restore();

  // Clip to blade
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(bx, by + 4);
  ctx.lineTo(bx + bw * 0.78, by);
  ctx.quadraticCurveTo(bx + bw * 0.96, by + bh * 0.14, bx + bw, by + bh * 0.76);
  ctx.quadraticCurveTo(bx + bw * 0.65, by + bh * 1.05, bx, by + bh * 0.94);
  ctx.closePath();
  ctx.clip();

  if (damTex) ctx.drawImage(damTex, bx, by, bw, bh);

  // Sweeping anisotropic specular light strip across folded steel
  const sweepX = bx + lerp(0.08, 0.92, p.x) * bw;
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  const swG = ctx.createLinearGradient(sweepX - 65, by, sweepX + 65, by + bh);
  swG.addColorStop(0, 'rgba(18, 22, 28, 0.55)');
  swG.addColorStop(0.36, 'rgba(210, 226, 245, 0.35)');
  swG.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
  swG.addColorStop(0.64, 'rgba(195, 212, 232, 0.35)');
  swG.addColorStop(1, 'rgba(18, 22, 28, 0.55)');
  ctx.fillStyle = swG;
  ctx.fillRect(bx, by, bw, bh);
  ctx.restore();

  // Mirror-honed cutting bevel along lower edge (pure bright core steel)
  const edgeG = ctx.createLinearGradient(0, by + bh * 0.78, 0, by + bh * 1.02);
  edgeG.addColorStop(0, 'rgba(20, 24, 30, 0.45)');
  edgeG.addColorStop(0.35, 'rgba(225, 238, 250, 0.85)');
  edgeG.addColorStop(1, 'rgba(255, 255, 255, 0.96)');
  ctx.fillStyle = edgeG;
  ctx.fillRect(bx, by + bh * 0.80, bw, bh * 0.25);

  // Moving glint diamond on cutting bevel
  const glint = ctx.createRadialGradient(sweepX, by + bh * 0.88, 1, sweepX, by + bh * 0.88, 24);
  glint.addColorStop(0, 'rgba(255,255,255,0.98)');
  glint.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glint;
  ctx.fillRect(sweepX - 24, by + bh * 0.65, 48, 48);
  ctx.restore();

  // Crisp steel spine outline
  ctx.strokeStyle = 'rgba(226, 234, 245, 0.52)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(bx, by + 4);
  ctx.lineTo(bx + bw * 0.78, by);
  ctx.quadraticCurveTo(bx + bw * 0.96, by + bh * 0.14, bx + bw, by + bh * 0.76);
  ctx.quadraticCurveTo(bx + bw * 0.65, by + bh * 1.05, bx, by + bh * 0.94);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  drawEditorialLabel(ctx, '67-LAYER FOLDED', 12, 12, { kicker: 'DAMASCUS', accent: '#cbd5e1', fontSize: 9.5 });
  drawBadge(ctx, '大马士革叠锻纹 · 酸洗高低碳钢反差', w, h, true);
}

// 17. rust-corrosion-bloom — 铁锈侵蚀蔓延
function drawRustCorrosionBloom(ctx, w, h, t, state) {
  const autoSpread = 0.45 + 0.48 * (0.5 + 0.5 * Math.sin(t * 0.8 - 0.5));
  const p = getPointer(state, autoSpread, 0.4);
  const spread = clamp(p.x, 0.12, 1.0);
  const clicks = (state && state.clickCount) || 0;

  // Cold-rolled steel plate background
  const plateG = ctx.createLinearGradient(0, 0, w, h);
  plateG.addColorStop(0, '#505a66');
  plateG.addColorStop(0.5, '#3b444f');
  plateG.addColorStop(1, '#2a313a');
  ctx.fillStyle = plateG;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal steel seam
  const seamY = h * 0.34;
  ctx.strokeStyle = '#181c22';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, seamY);
  ctx.lineTo(w, seamY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210, 224, 240, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, seamY + 1.5);
  ctx.lineTo(w, seamY + 1.5);
  ctx.stroke();

  // Rivet positions along seam + interactive extra drop from pointer/clicks
  const rivets = [
    { x: w * 0.16, y: seamY - 12, seed: 11 },
    { x: w * 0.38, y: seamY - 12, seed: 23 },
    { x: w * 0.62, y: seamY - 12, seed: 37 },
    { x: w * 0.84, y: seamY - 12, seed: 53 },
  ];

  // Gravity-streaked orange-brown rust tears & granular oxide blooms emanating from rivets
  for (const rv of rivets) {
    const rng = mulberry32(rv.seed + clicks * 7);
    const localGrowth = clamp(spread * (0.85 + rng() * 0.35), 0.1, 1);

    // 1. Gravity-driven rust water streak running downward
    const dripLen = h * (0.18 + localGrowth * 0.48);
    const dripW = 10 + localGrowth * 18;
    const dg = ctx.createLinearGradient(rv.x, rv.y, rv.x, rv.y + dripLen);
    dg.addColorStop(0, `rgba(110, 36, 12, ${(0.78 * localGrowth).toFixed(3)})`);
    dg.addColorStop(0.38, `rgba(196, 78, 22, ${(0.58 * localGrowth).toFixed(3)})`);
    dg.addColorStop(0.75, `rgba(214, 118, 36, ${(0.28 * localGrowth).toFixed(3)})`);
    dg.addColorStop(1, 'rgba(214, 118, 36, 0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.moveTo(rv.x - dripW * 0.45, rv.y);
    ctx.quadraticCurveTo(rv.x - dripW * 0.65, rv.y + dripLen * 0.55, rv.x - 2, rv.y + dripLen);
    ctx.quadraticCurveTo(rv.x + dripW * 0.65, rv.y + dripLen * 0.55, rv.x + dripW * 0.45, rv.y);
    ctx.closePath();
    ctx.fill();

    // 2. Organic granular Fe2O3 rust bloom around rivet seam
    const specks = Math.round(52 * localGrowth);
    for (let i = 0; i < specks; i++) {
      const a = rng() * TWO_PI;
      const dist = Math.pow(rng(), 0.72) * (12 + localGrowth * 28);
      const sx = rv.x + Math.cos(a) * dist * 1.15;
      const sy = rv.y + Math.sin(a) * dist * 0.85 + (Math.sin(a) > 0 ? dist * 0.35 : 0);
      const sr = 1.2 + rng() * 3.4;
      const coreFactor = clamp(1 - dist / 28, 0, 1);
      ctx.fillStyle = coreFactor > 0.5
        ? `rgba(76, 26, 12, ${(0.65 + rng() * 0.3).toFixed(3)})`
        : rng() > 0.4
          ? `rgba(198, 72, 20, ${(0.48 + rng() * 0.35).toFixed(3)})`
          : `rgba(232, 122, 34, ${(0.42 + rng() * 0.32).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TWO_PI);
      ctx.fill();
    }

    // 3. Raised metal rivet dome
    drawSpherePBR(ctx, rv.x, rv.y, 7.5, {
      albedo: localGrowth > 0.5 ? '#6e4c3c' : '#7b8794',
      roughness: 0.42 + localGrowth * 0.35,
      metallic: 0.75 - localGrowth * 0.45,
      lightAngle: -Math.PI * 0.72,
      castShadow: false,
    });
  }

  // Animated falling water droplet triggering corrosion wave
  const dropCycle = (t * 0.65) % 1;
  const dropX = p.inside ? p.x * w : rivets[1].x;
  const dropY = lerp(seamY - 12, h * 0.86, dropCycle);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.beginPath();
  ctx.ellipse(dropX, dropY, 2.5, 4.2, 0, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(dropX - 0.8, dropY - 1.2, 0.9, 0, TWO_PI);
  ctx.fill();

  drawVignette(ctx, w, h, 0.28);
  drawEditorialLabel(ctx, `OXIDE ${Math.round(spread * 100)}%`, 12, 12, { kicker: 'Fe₂O₃·nH₂O', accent: '#f97316', fontSize: 9.5, pill: true });
  drawBadge(ctx, '铁锈侵蚀蔓延 · 铆钉缝隙颗粒锈核与流挂', w, h, true);
}

// 18. bead-blasted-satin — 微珠喷砂缎面
function drawBeadBlastedSatin(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.28 * Math.sin(t * 0.95);
  const autoY = 0.48 + 0.18 * Math.cos(t * 1.15);
  const p = getPointer(state, autoX, autoY);

  drawStudioStage(ctx, w, h, '#1b1d22', '#0e1014');

  // CNC chamfered bead-blasted anodized aluminum panel
  const px = w * 0.08;
  const py = h * 0.14;
  const pw = w * 0.84;
  const ph = h * 0.72;

  ctx.save();
  roundRect(ctx, px, py, pw, ph, 14);
  ctx.clip();

  // Silky satin anodized aluminum base gradient
  const sheenX = px + lerp(0.2, 0.8, p.x) * pw;
  const sheenY = py + lerp(0.2, 0.8, p.y) * ph;
  const satG = ctx.createRadialGradient(sheenX, sheenY, 8, sheenX, sheenY, pw * 0.78);
  satG.addColorStop(0, '#e6ebf2');
  satG.addColorStop(0.32, '#bcc4cf');
  satG.addColorStop(0.68, '#87909d');
  satG.addColorStop(1, '#58606d');
  ctx.fillStyle = satG;
  ctx.fillRect(px, py, pw, ph);

  // Ultra-fine isotropic bead-blasted micro-sparkle grain
  const microTex = getCachedCanvas('bead_blast_grain', 120, 120, (mctx, mw, mh) => {
    const rng = mulberry32(1804);
    const id = mctx.createImageData(mw, mh);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = rng() > 0.5 ? 255 : 40;
      id.data[i] = v;
      id.data[i + 1] = v;
      id.data[i + 2] = v;
      id.data[i + 3] = Math.round(rng() * 28);
    }
    mctx.putImageData(id, 0, 0);
  });
  if (microTex) {
    const pat = ctx.createPattern(microTex, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(px, py, pw, ph);
    }
  }
  ctx.restore();

  // Crisp CNC diamond-cut chamfered aluminum rim
  const rimG = ctx.createLinearGradient(px, py, px + pw, py + ph);
  rimG.addColorStop(0, 'rgba(255,255,255,0.85)');
  rimG.addColorStop(0.45, 'rgba(148,163,184,0.45)');
  rimG.addColorStop(1, 'rgba(241,245,249,0.78)');
  roundRect(ctx, px, py, pw, ph, 14);
  ctx.strokeStyle = rimG;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Interactive 12x Optical Loupe revealing microscopic spherical glass-bead craters!
  const lx = clamp(p.x * w, px + 36, px + pw - 36);
  const ly = clamp(p.y * h, py + 36, py + ph - 36);
  const lr = Math.min(w, h) * 0.22;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.58)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(lx, ly, lr, 0, TWO_PI);
  ctx.fillStyle = '#8b94a0';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(lx, ly, lr, 0, TWO_PI);
  ctx.clip();

  ctx.fillStyle = '#7c8592';
  ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);

  // Render zoomed-in spherical micro-pits scattered with glinting micro-highlights
  const rng = mulberry32(1899);
  const shiftX = (p.x - 0.5) * 40;
  const shiftY = (p.y - 0.5) * 40;
  for (let i = 0; i < 150; i++) {
    const cxP = lx - lr + ((rng() * lr * 2.4 - shiftX) % (lr * 2.4) + lr * 2.4) % (lr * 2.4) - lr * 0.2;
    const cyP = ly - lr + ((rng() * lr * 2.4 - shiftY) % (lr * 2.4) + lr * 2.4) % (lr * 2.4) - lr * 0.2;
    const cr = 2.2 + rng() * 3.8;
    const cg = ctx.createRadialGradient(cxP + cr * 0.35, cyP + cr * 0.35, 0.3, cxP, cyP, cr);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    cg.addColorStop(0.55, 'rgba(148, 158, 172, 0.45)');
    cg.addColorStop(1, 'rgba(54, 62, 74, 0.72)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cxP, cyP, cr, 0, TWO_PI);
    ctx.fill();
  }

  // Subtle curved lens glass reflection
  const lg = ctx.createRadialGradient(lx - lr * 0.35, ly - lr * 0.35, 2, lx, ly, lr);
  lg.addColorStop(0, 'rgba(255,255,255,0.28)');
  lg.addColorStop(0.6, 'rgba(255,255,255,0)');
  lg.addColorStop(1, 'rgba(15,23,42,0.42)');
  ctx.fillStyle = lg;
  ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
  ctx.restore();

  // Loupe metal bezel & 12x tag
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(lx, ly, lr, 0, TWO_PI);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(15,23,42,0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(lx, ly, lr + 1.8, 0, TWO_PI);
  ctx.stroke();

  drawEditorialLabel(ctx, 'Ra 0.8 μm · 12× LOUPE', 12, 12, { kicker: 'BEAD-BLAST', accent: '#e2e8f0', fontSize: 9, pill: true });
  drawBadge(ctx, '微珠喷砂缎面 · 放大镜窥探微米球坑', w, h, true);
}

// 19. veined-marble-stone — 天然大理石脉络
function drawVeinedMarbleStone(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.38 * Math.sin(t * 0.85);
  const autoY = 0.5 + 0.25 * Math.cos(t * 0.7);
  const p = getPointer(state, autoX, autoY);
  const pxOff = (p.x - 0.5) * 18;
  const pyOff = (p.y - 0.5) * 12;

  // Translucent warm Carrara calcite ivory base
  const baseG = ctx.createLinearGradient(0, 0, w, h);
  baseG.addColorStop(0, '#f4f2ee');
  baseG.addColorStop(0.5, '#eae6df');
  baseG.addColorStop(1, '#ded9d0');
  ctx.fillStyle = baseG;
  ctx.fillRect(0, 0, w, h);

  // Subtle milky cloudy calcite variation
  const cloudTex = getCachedCanvas('carrara_cloud', 180, 120, (cctx, cw, ch) => {
    const id = cctx.createImageData(cw, ch);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const n = fbm2D(x * 0.035, y * 0.035, 3, 2, 0.5, 190);
        const idx = (y * cw + x) * 4;
        id.data[idx] = 175;
        id.data[idx + 1] = 178;
        id.data[idx + 2] = 186;
        id.data[idx + 3] = Math.round(smoothstep(0.38, 0.78, n) * 46);
      }
    }
    cctx.putImageData(id, 0, 0);
  });
  if (cloudTex) ctx.drawImage(cloudTex, -10 + pxOff * 0.2, -10 + pyOff * 0.2, w + 20, h + 20);

  // Helper to draw organic mineral fracture vein curves at different subsurface depths
  function drawVeinLayer(seed, count, depthParallax, color, width, alpha, blurMult) {
    const rng = mulberry32(seed);
    ctx.save();
    ctx.translate(pxOff * depthParallax, pyOff * depthParallax);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let v = 0; v < count; v++) {
      let x = -20 + rng() * (w * 0.35);
      let y = rng() * h;
      const pts = [[x, y]];
      const steps = 18;
      for (let s = 0; s < steps; s++) {
        x += (w / steps) * (0.7 + rng() * 0.65);
        y += (rng() - 0.44) * 26;
        pts.push([x, y]);
      }
      // Soft subsurface halo around deeper veins
      if (blurMult > 0) {
        ctx.strokeStyle = color.replace('ALPHA', (alpha * 0.32).toFixed(3));
        ctx.lineWidth = width * blurMult;
        ctx.beginPath();
        pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
      }
      // Core mineral vein
      ctx.strokeStyle = color.replace('ALPHA', alpha.toFixed(3));
      ctx.lineWidth = width;
      ctx.beginPath();
      pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();

      // Secondary branching hairline fracture
      const bIdx = 4 + Math.floor(rng() * 8);
      if (pts[bIdx]) {
        ctx.strokeStyle = color.replace('ALPHA', (alpha * 0.68).toFixed(3));
        ctx.lineWidth = width * 0.55;
        ctx.beginPath();
        let bx = pts[bIdx][0], by = pts[bIdx][1];
        ctx.moveTo(bx, by);
        for (let k = 0; k < 5; k++) {
          bx += 12 + rng() * 14;
          by += (rng() - 0.25) * 16;
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Depth Layer 3 (deepest inside translucent calcite — soft, blurry, largest parallax)
  drawVeinLayer(1901, 4, -0.75, 'rgba(130, 142, 158, ALPHA)', 5.5, 0.24, 2.8);
  // Depth Layer 2 (mid-depth warm golden-ochre mineral veins)
  drawVeinLayer(1922, 4, -0.35, 'rgba(178, 142, 88, ALPHA)', 2.4, 0.48, 2.2);
  // Depth Layer 1 (crisp surface gray-slate mineral hairline veins — anchored to surface)
  drawVeinLayer(1945, 5, 0.0, 'rgba(84, 92, 104, ALPHA)', 1.15, 0.72, 1.4);

  // Sweeping polished mirror-like window reflection across top calcite plane
  ctx.save();
  const refX = lerp(-w * 0.2, w * 1.2, p.x);
  const refG = ctx.createLinearGradient(refX - 65, 0, refX + 65, h);
  refG.addColorStop(0, 'rgba(255,255,255,0)');
  refG.addColorStop(0.45, 'rgba(255,255,255,0.44)');
  refG.addColorStop(0.55, 'rgba(255,255,255,0.68)');
  refG.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = refG;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  drawEditorialLabel(ctx, '3-LAYER DEPTH PARALLAX', 12, 12, { kicker: 'CARRARA', dark: false, accent: '#b48a4e', fontSize: 9, pill: true });
  drawBadge(ctx, '天然大理石脉络 · 浅中深矿脉视差与抛光', w, h, false);
}

// 20. basalt-porous-volcanic — 玄武岩气孔粗砾
function drawBasaltPorousVolcanic(ctx, w, h, t, state) {
  const autoA = t * 1.05;
  const p = getPointer(state, 0.5 + 0.38 * Math.cos(autoA), 0.5 + 0.34 * Math.sin(autoA));
  const lightAngle = Math.atan2(p.y * h - h * 0.5, p.x * w - w * 0.5);
  const ldx = Math.cos(lightAngle);
  const ldy = Math.sin(lightAngle);

  // Cached rough dark-charcoal volcanic mineral matrix
  const rockTex = getCachedCanvas('basalt_matrix', 220, 140, (rctx, rw, rh) => {
    const rng = mulberry32(2044);
    const id = rctx.createImageData(rw, rh);
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        const n = fbm2D(x * 0.09, y * 0.09, 3, 2, 0.5, 202);
        const grit = (rng() - 0.5) * 28;
        const v = clamp(Math.round(52 + (n - 0.5) * 32 + grit), 24, 96);
        const idx = (y * rw + x) * 4;
        id.data[idx] = v;
        id.data[idx + 1] = v + 2;
        id.data[idx + 2] = v + 5;
        id.data[idx + 3] = 255;
      }
    }
    rctx.putImageData(id, 0, 0);
  });

  if (rockTex) ctx.drawImage(rockTex, 0, 0, w, h);
  else {
    ctx.fillStyle = '#36393f';
    ctx.fillRect(0, 0, w, h);
  }

  // Raking directional illumination gradient across the cut basalt face
  const rakeG = ctx.createLinearGradient(
    w * 0.5 + ldx * w * 0.6,
    h * 0.5 + ldy * h * 0.6,
    w * 0.5 - ldx * w * 0.6,
    h * 0.5 - ldy * h * 0.6
  );
  rakeG.addColorStop(0, 'rgba(215, 224, 236, 0.22)');
  rakeG.addColorStop(0.55, 'rgba(0,0,0,0)');
  rakeG.addColorStop(1, 'rgba(5, 6, 9, 0.42)');
  ctx.fillStyle = rakeG;
  ctx.fillRect(0, 0, w, h);

  // Deterministic multi-scale cooling vesicles (pores)
  const pores = getCustom(state, 'basaltPores', () => {
    const rng = mulberry32(2088);
    const arr = [];
    for (let i = 0; i < 88; i++) {
      const tier = rng();
      const rx = tier > 0.84 ? 6 + rng() * 8.5 : tier > 0.45 ? 2.6 + rng() * 3.8 : 1.1 + rng() * 1.6;
      const ry = rx * (0.68 + rng() * 0.42);
      arr.push({
        u: 0.04 + rng() * 0.92,
        v: 0.06 + rng() * 0.88,
        rx,
        ry,
        rot: rng() * Math.PI,
      });
    }
    return arr;
  });

  // Render each volcanic pore with crisp raking-light interior shadow & lit far rim!
  for (const pore of pores) {
    const cx = pore.u * w;
    const cy = pore.v * h;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pore.rot);

    // Transform light direction into pore's local frame
    const cosR = Math.cos(-pore.rot);
    const sinR = Math.sin(-pore.rot);
    const llx = ldx * cosR - ldy * sinR;
    const lly = ldx * sinR + ldy * cosR;

    // 1. Bright illuminated rim on the far edge catching the raking light
    ctx.strokeStyle = 'rgba(205, 214, 226, 0.46)';
    ctx.lineWidth = Math.max(0.9, pore.rx * 0.16);
    ctx.beginPath();
    ctx.ellipse(-llx * 0.9, -lly * 0.9, pore.rx + 0.5, pore.ry + 0.5, 0, 0, TWO_PI);
    ctx.stroke();

    // 2. Deep dark vesicular cavity body
    ctx.beginPath();
    ctx.ellipse(0, 0, pore.rx, pore.ry, 0, 0, TWO_PI);
    ctx.fillStyle = '#0e1014';
    ctx.fill();
    ctx.clip();

    // 3. Lit interior opposite wall inside the cavity (opposite side of light source!)
    const wallG = ctx.createRadialGradient(
      -llx * pore.rx * 0.65,
      -lly * pore.ry * 0.65,
      0.5,
      -llx * pore.rx * 0.35,
      -lly * pore.ry * 0.35,
      pore.rx * 1.15
    );
    wallG.addColorStop(0, '#727984');
    wallG.addColorStop(0.45, '#2b2f36');
    wallG.addColorStop(0.85, '#090a0d');
    wallG.addColorStop(1, '#050608');
    ctx.fillStyle = wallG;
    ctx.fillRect(-pore.rx - 2, -pore.ry - 2, pore.rx * 2 + 4, pore.ry * 2 + 4);
    ctx.restore();
  }

  drawLightOrb(ctx, p.x * w, p.y * h, '#e2e8f0', 4);
  drawEditorialLabel(ctx, `RAKE ${Math.round(((lightAngle * 180) / Math.PI + 360) % 360)}°`, 12, 12, { kicker: 'VESICULAR', accent: '#94a3b8', fontSize: 9.5, pill: true });
  drawBadge(ctx, '玄武岩气孔粗砾 · 侧向掠光微型孔影', w, h, true);
}

// 21. jade-waxy-luster — 温润油脂玉质
function drawJadeWaxyLuster(ctx, w, h, t, state) {
  const img = state?.img;
  const p = getPointer(state, 0.5 + Math.sin(t * 0.65) * 0.16, 0.48 + Math.cos(t * 0.92) * 0.13);

  drawLightSweep25D(ctx, img, w, h, p.x, p.y, {
    zoom: 1.06,
    intensity: 0.38,
    shadowStrength: 0.40,
    color: [228, 250, 232],
    vignette: 0.22,
  });

  // Soft waxy subsurface translucent jade glow under the light sweep
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const jg = ctx.createRadialGradient(p.x * w, p.y * h, 4, p.x * w, p.y * h, Math.min(w, h) * 0.48);
  jg.addColorStop(0, 'rgba(218, 248, 224, 0.34)');
  jg.addColorStop(0.45, 'rgba(156, 218, 178, 0.14)');
  jg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = jg;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// 22. mica-mineral-flake — 云母矿物微闪片
function drawMicaMineralFlake(ctx, w, h, t, state) {
  // Subtle micro-tilt of half-vector H
  const autoX = 0.5 + 0.35 * Math.sin(t * 1.15);
  const autoY = 0.5 + 0.32 * Math.cos(t * 0.92);
  const p = getPointer(state, autoX, autoY);

  // Target half-vector H on unit hemisphere
  const hx = (p.x - 0.5) * 0.9;
  const hy = (p.y - 0.5) * 0.9;
  const hz = Math.sqrt(Math.max(0.15, 1 - hx * hx - hy * hy));

  // Midnight-blue pearlescent paint (left) blending into dark mineral granite (right)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0a1229');
  bg.addColorStop(0.5, '#0f172a');
  bg.addColorStop(1, '#1b1d22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Broad subtle metallic paint sheen under flakes
  const lx = p.x * w;
  const ly = p.y * h;
  const sheen = ctx.createRadialGradient(lx, ly, 4, lx, ly, Math.max(w, h) * 0.55);
  sheen.addColorStop(0, 'rgba(56, 114, 210, 0.38)');
  sheen.addColorStop(0.5, 'rgba(30, 58, 138, 0.16)');
  sheen.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // 260 stochastic mica micro-facets, each with a fixed random 3D surface normal
  const flakes = getCustom(state, 'micaFlakes', () => {
    const rng = mulberry32(2277);
    const list = [];
    const tints = ['#ffffff', '#bae6fd', '#fde68a', '#e0e7ff', '#a5f3fc'];
    for (let i = 0; i < 280; i++) {
      const nx = (rng() - 0.5) * 1.25;
      const ny = (rng() - 0.5) * 1.25;
      const nz = Math.sqrt(Math.max(0.1, 1 - nx * nx * 0.55 - ny * ny * 0.55));
      const nl = Math.hypot(nx, ny, nz) || 1;
      list.push({
        u: rng(),
        v: rng(),
        nx: nx / nl,
        ny: ny / nl,
        nz: nz / nl,
        size: 0.9 + rng() * 1.7,
        tint: tints[Math.floor(rng() * tints.length)],
        phase: rng() * TWO_PI,
      });
    }
    return list;
  });

  let litCount = 0;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i];
    const fx = f.u * w;
    const fy = f.v * h;

    // Dot product between flake 3D normal and viewing half-vector H
    const ndh = clamp(f.nx * hx + f.ny * hy + f.nz * hz, 0, 1);
    const glint = Math.pow(ndh, 38);

    // Dim resting mineral crystal speck
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.fillRect(fx, fy, f.size, f.size);

    if (glint > 0.12) {
      litCount++;
      const a = clamp(glint * 1.35, 0, 1);
      const r = f.size * (1.2 + glint * 2.4);

      // Soft star bloom
      const fg = ctx.createRadialGradient(fx, fy, 0.2, fx, fy, r * 2.6);
      fg.addColorStop(0, f.tint);
      fg.addColorStop(0.35, f.tint + '88');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = a;
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, r * 2.6, 0, TWO_PI);
      ctx.fill();

      // Tiny cross-diffraction star spike on brightest glints
      if (glint > 0.45) {
        const sp = 3.5 + glint * 5.5;
        ctx.strokeStyle = f.tint;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(fx - sp, fy);
        ctx.lineTo(fx + sp, fy);
        ctx.moveTo(fx, fy - sp);
        ctx.lineTo(fx, fy + sp);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();

  drawEditorialLabel(ctx, `ACTIVE GLINTS ${litCount}`, 12, 12, { kicker: 'STOCHASTIC BRDF', accent: '#7dd3fc', fontSize: 9.5, pill: true });
  drawBadge(ctx, '云母矿物微闪片 · 视角微动唤醒晶面闪烁', w, h, true);
}

// 23. brushed-brass-tarnish — 黄铜指纹氧化痕
function drawBrushedBrassTarnish(ctx, w, h, t, state) {
  compareFinish(ctx, w, h, t, state, 'warm-3200k',
    { intensity: 0.48, shadowStrength: 0.22, color: [255, 226, 146] },
    { intensity: 0.36, shadowStrength: 0.44, color: [248, 210, 148] });
}

// 24. corten-weathering-steel — 耐候锈板自护层
function drawCortenWeatheringSteel(ctx, w, h, t, state) {
  const autoCycle = 0.5 + 0.48 * Math.sin(t * 0.75 - 0.6);
  const p = getPointer(state, autoCycle, 0.5);
  const maturity = clamp(p.x, 0, 1); // 0 = raw bright orange (1 mo), 1 = mature velvety plum-brown (36 mo)
  const months = Math.max(1, Math.round(maturity * 36));

  // Color evolution: fiery raw rust orange -> rich terracotta -> deep protective plum-brown velvet
  function cortenRGB(m, shade = 1) {
    let r, g, b;
    if (m < 0.45) {
      const k = m / 0.45;
      r = lerp(224, 172, k);
      g = lerp(96, 62, k);
      b = lerp(34, 28, k);
    } else {
      const k = (m - 0.45) / 0.55;
      r = lerp(172, 96, k);
      g = lerp(62, 42, k);
      b = lerp(28, 38, k);
    }
    return [
      clamp(Math.round(r * shade), 0, 255),
      clamp(Math.round(g * shade), 0, 255),
      clamp(Math.round(b * shade), 0, 255),
    ];
  }

  // Architectural Corten facade divided into 4 vertical modular cladding panels
  const panels = 4;
  const gap = 3;
  const pw = (w - gap * (panels - 1)) / panels;

  ctx.fillStyle = '#120d0c';
  ctx.fillRect(0, 0, w, h);

  // Cached organic velvet patina mottling noise
  const mottTex = getCachedCanvas('corten_mottle', 160, 120, (mctx, mw, mh) => {
    const id = mctx.createImageData(mw, mh);
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        // Vertically stretched rainwater wash grain
        const n = fbm2D(x * 0.08, y * 0.025, 4, 2, 0.55, 240);
        const v = Math.round(n * 255);
        const idx = (y * mw + x) * 4;
        id.data[idx] = v;
        id.data[idx + 1] = Math.round(v * 0.7);
        id.data[idx + 2] = Math.round(v * 0.6);
        id.data[idx + 3] = 56;
      }
    }
    mctx.putImageData(id, 0, 0);
  });

  for (let i = 0; i < panels; i++) {
    const x = i * (pw + gap);
    const panelVar = 0.92 + (i % 2) * 0.09 + (i === 2 ? -0.05 : 0);
    const cTop = cortenRGB(maturity, 1.08 * panelVar);
    const cMid = cortenRGB(maturity, 0.96 * panelVar);
    const cBot = cortenRGB(maturity, 0.78 * panelVar);

    const pg = ctx.createLinearGradient(x, 0, x, h);
    pg.addColorStop(0, `rgb(${cTop[0]},${cTop[1]},${cTop[2]})`);
    pg.addColorStop(0.55, `rgb(${cMid[0]},${cMid[1]},${cMid[2]})`);
    pg.addColorStop(1, `rgb(${cBot[0]},${cBot[1]},${cBot[2]})`);
    ctx.fillStyle = pg;
    ctx.fillRect(x, 0, pw, h);

    if (mottTex) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(mottTex, x, 0, pw, h);
      ctx.restore();
    }

    // Subtle vertical rainwater drainage wash streaks
    const rng = mulberry32(2410 + i * 31);
    for (let s = 0; s < 6; s++) {
      const sx = x + 6 + rng() * (pw - 12);
      const sg = ctx.createLinearGradient(sx, 0, sx, h * 0.85);
      sg.addColorStop(0, 'rgba(32, 14, 10, 0.24)');
      sg.addColorStop(1, 'rgba(32, 14, 10, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx, 0, 3 + rng() * 5, h * 0.85);
    }

    // Subtle matte sunlit top bevel highlight
    ctx.fillStyle = 'rgba(255, 224, 196, 0.12)';
    ctx.fillRect(x, 0, pw, 1.5);
  }

  // Fine oblique falling raindrops animating the weathering cycle
  const rainRng = mulberry32(2499);
  ctx.strokeStyle = `rgba(218, 236, 250, ${(0.22 + 0.14 * Math.sin(t * 2)).toFixed(3)})`;
  ctx.lineWidth = 0.85;
  for (let r = 0; r < 28; r++) {
    const rx = ((rainRng() * w + t * 42) % (w + 20)) - 10;
    const ry = ((rainRng() * h + t * (130 + r * 4)) % (h + 24)) - 12;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 3, ry + 11);
    ctx.stroke();
  }

  const stageLabel = months < 8 ? '初期亮橘' : months < 20 ? '过渡赭红' : '致密紫褐自护';
  const swatch = cortenRGB(maturity, 1.15);
  drawEditorialLabel(ctx, `${months} MO · ${stageLabel}`, 12, 12, {
    kicker: 'COR-TEN',
    accent: `rgb(${swatch[0]},${swatch[1]},${swatch[2]})`,
    fontSize: 9.5,
    pill: true,
  });
  drawBadge(ctx, `耐候锈板自护层 · ${months}个月雨季熟成`, w, h, true);
}

// ============================================================================
// GROUP 3: 陶瓷与釉面工艺 (25–34)
// ============================================================================

// 25. ceramic-craquelure — 宋瓷冰裂开片
function drawCeramicCraquelure(ctx, w, h, t, state) {
  renderMacroInspect(ctx, w, h, t, state, {
    cy: 0.67, ax: 0.22, ay: 0.06,
    zoom: 3.9,
    color: [232, 246, 242],
    intensity: 0.38,
  });
}

// 26. kintsugi-gold-seam — 金缮残缺修补
function drawKintsugiGoldSeam(ctx, w, h, t, state) {
  const clicks = (state && state.clickCount) || 0;
  // Continuous graceful cycle: crack reveal -> liquid gold flow -> gleaming healed seam
  const cycle = ((t * 0.34 + clicks * 0.35) % 1 + 1) % 1;
  const goldFlow = smoothstep(0.08, 0.72, cycle);
  const autoLight = 0.5 + 0.42 * Math.sin(t * 1.35);
  const p = getPointer(state, autoLight, 0.38);

  drawStudioStage(ctx, w, h, '#181614', '#0b0a09');

  const cx = w * 0.5;
  const cy = h * 0.50;
  const R = Math.min(w, h) * 0.40;

  // Bowl outer cast shadow
  const sh = ctx.createRadialGradient(cx, cy + 8, R * 0.65, cx, cy + 8, R * 1.15);
  sh.addColorStop(0, 'rgba(0,0,0,0.78)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(cx, cy + 8, R * 1.15, 0, TWO_PI);
  ctx.fill();

  // Clip to matte charcoal black stoneware bowl interior
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TWO_PI);
  ctx.clip();

  // Matte black ceramic stoneware bowl interior shading
  const bowlG = ctx.createRadialGradient(cx - R * 0.22, cy - R * 0.22, R * 0.08, cx, cy, R * 1.05);
  bowlG.addColorStop(0, '#363432');
  bowlG.addColorStop(0.48, '#22201f');
  bowlG.addColorStop(0.84, '#141312');
  bowlG.addColorStop(1, '#2d2a28');
  ctx.fillStyle = bowlG;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  // Subtle concentric pottery turning rings on matte black clay
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let rr = 12; rr < R; rr += 7) {
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, TWO_PI);
    ctx.stroke();
  }

  // Organic jagged fracture branches across the ceramic bowl
  const cracks = [
    [
      [cx - R * 0.92, cy - R * 0.28],
      [cx - R * 0.42, cy - R * 0.14],
      [cx - R * 0.06, cy + R * 0.06],
      [cx + R * 0.36, cy - R * 0.12],
      [cx + R * 0.95, cy - R * 0.22],
    ],
    [
      [cx - R * 0.06, cy + R * 0.06],
      [cx + R * 0.08, cy + R * 0.44],
      [cx - R * 0.12, cy + R * 0.96],
    ],
    [
      [cx - R * 0.42, cy - R * 0.14],
      [cx - R * 0.30, cy - R * 0.56],
      [cx - R * 0.44, cy - R * 0.95],
    ],
    [
      [cx + R * 0.36, cy - R * 0.12],
      [cx + R * 0.56, cy + R * 0.36],
      [cx + R * 0.78, cy + R * 0.72],
    ],
  ];

  // Helper to stroke partial polyline up to fraction `prog`
  function strokePolyline(pts, prog) {
    if (prog <= 0) return;
    const totalSegs = pts.length - 1;
    const target = prog * totalSegs;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < totalSegs; i++) {
      if (target >= i + 1) {
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      } else if (target > i) {
        const f = target - i;
        ctx.lineTo(lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f));
        break;
      }
    }
    ctx.stroke();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Dark recessed fracture groove beneath gold seam
  for (const pts of cracks) {
    ctx.strokeStyle = '#070606';
    ctx.lineWidth = 4.2;
    strokePolyline(pts, 1);
  }

  // 2. Flowing slightly-raised 24K Kintsugi gold lacquer seam!
  const glintX = cx + (p.x - 0.5) * R * 1.9;
  const goldGrad = ctx.createLinearGradient(glintX - 42, cy - 30, glintX + 42, cy + 30);
  goldGrad.addColorStop(0, '#9c6b16');
  goldGrad.addColorStop(0.28, '#e8b948');
  goldGrad.addColorStop(0.50, '#fff7cc');
  goldGrad.addColorStop(0.72, '#d49e2a');
  goldGrad.addColorStop(1, '#855810');

  for (let b = 0; b < cracks.length; b++) {
    const pts = cracks[b];
    const branchProg = clamp((goldFlow - b * 0.08) * 1.35, 0, 1);
    if (branchProg <= 0) continue;

    // Subtle warm golden glow around liquid gold front
    ctx.save();
    ctx.shadowColor = 'rgba(251, 191, 36, 0.55)';
    ctx.shadowBlur = 7;
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = b === 0 ? 3.5 : 2.6;
    strokePolyline(pts, branchProg);
    ctx.restore();

    // Raised micro-ridge specular crown along gold lacquer center
    ctx.strokeStyle = 'rgba(255, 250, 224, 0.72)';
    ctx.lineWidth = 0.9;
    strokePolyline(pts, branchProg);
  }
  ctx.restore();

  // Matte black stoneware bowl rim
  ctx.strokeStyle = '#4a4642';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TWO_PI);
  ctx.stroke();

  drawEditorialLabel(ctx, `24K URUSHI ${Math.round(goldFlow * 100)}%`, 12, 12, { kicker: 'KINTSUGI', accent: '#fbbf24', fontSize: 9.5 });
  drawBadge(ctx, '金缮残缺修补 · 液态金漆勾连黑陶裂痕', w, h, true);
}

// 27. kiln-transmutation-glaze — 窑变流釉斑斓
function drawKilnTransmutationGlaze(ctx, w, h, t, state) {
  renderMacroInspect(ctx, w, h, t, state, {
    cy: 0.63, ax: 0.20, ay: 0.09,
    zoom: 4.0,
    color: [255, 224, 174],
    intensity: 0.48,
  });
}

// 28. unglazed-stoneware — 粗陶素烧砂粒
function drawUnglazedStoneware(ctx, w, h, t, state) {
  renderMacroInspect(ctx, w, h, t, state, {
    cy: 0.50, ax: 0.16, ay: 0.18,
    zoom: 3.8,
    color: [255, 226, 184],
    intensity: 0.44,
  });
}

// 29. fluted-reeded-glass — 长虹压花折射玻璃
function drawFlutedReededGlass(ctx, w, h, t, state) {
  const p = getPointer(state, 0.5 + Math.sin(t * 0.96) * 0.38, 0.5);
  const m = drawPhotoBase(ctx, state?.img, w, h, { zoom: 1.32 });
  if (!m.ready) return;
  // Follow the ribs as they turn inwards near the foot of the bowl.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = -3; i <= 3; i++) {
    const distance = i - (p.x - 0.5) * 8;
    ctx.globalAlpha = 0.58 * Math.exp(-distance * distance);
    ctx.beginPath();
    ctx.moveTo(m.mx(0.5 + i * 0.054), m.my(0.61));
    ctx.quadraticCurveTo(m.mx(0.5 + i * 0.055), m.my(0.8), m.mx(0.5 + i * 0.031), m.my(0.87));
    ctx.strokeStyle = '#ffd87e';
    ctx.lineWidth = m.ms(0.022);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

// 30. dichroic-glass — 炫彩二向色玻璃
function drawDichroicGlass(ctx, w, h, t, state) {
  const autoA = 0.5 + 0.44 * Math.sin(t * 0.95);
  const p = getPointer(state, autoA, 0.5);
  // Plate angle shifts interference wavelength continuously!
  const angleNorm = clamp(p.x, 0, 1);
  const rotDeg = Math.round(lerp(-38, 38, angleNorm));

  // Complementary hue pair: Reflection = Cyan/Blue/Emerald, Transmission = Magenta/Gold/Coral (exact +180° complement!)
  const reflectHue = lerp(188, 224, angleNorm);
  const transmitHue = (reflectHue + 180) % 360;

  drawStudioStage(ctx, w, h, '#14151c', '#090a0f');

  // Gallery floor plane receiving the vivid complementary transmitted light projection!
  const floorY = h * 0.64;
  const floorG = ctx.createLinearGradient(0, floorY, 0, h);
  floorG.addColorStop(0, '#1d1f28');
  floorG.addColorStop(1, '#0e0f15');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, floorY, w, h - floorY);

  const cx = w * 0.5;
  const cy = h * 0.44;
  const plateW = Math.min(w * 0.28, 92) * (0.55 + 0.45 * Math.cos((rotDeg * Math.PI) / 180));
  const plateH = h * 0.46;
  const skew = Math.sin((rotDeg * Math.PI) / 180) * 18;

  // 1. Transmitted complementary light beam (Hot Magenta / Amber-Gold!) cast onto right gallery floor
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const castX = cx + 48 + angleNorm * 34;
  const transG = ctx.createLinearGradient(cx, cy, castX + 45, floorY + 34);
  transG.addColorStop(0, `hsla(${transmitHue.toFixed(0)}, 96%, 60%, 0.72)`);
  transG.addColorStop(0.55, `hsla(${((transmitHue + 18) % 360).toFixed(0)}, 94%, 56%, 0.42)`);
  transG.addColorStop(1, `hsla(${transmitHue.toFixed(0)}, 96%, 55%, 0)`);
  ctx.fillStyle = transG;
  ctx.beginPath();
  ctx.moveTo(cx, cy - plateH * 0.42);
  ctx.lineTo(castX + 54, floorY + 28);
  ctx.lineTo(castX - 18, floorY + 42);
  ctx.lineTo(cx, cy + plateH * 0.42);
  ctx.closePath();
  ctx.fill();

  // Sharp glowing transmitted shadow rectangle on gallery floor
  const shadowG = ctx.createRadialGradient(castX + 16, floorY + 26, 4, castX + 16, floorY + 26, 62);
  shadowG.addColorStop(0, `hsla(${transmitHue.toFixed(0)}, 98%, 64%, 0.88)`);
  shadowG.addColorStop(0.6, `hsla(${((transmitHue + 22) % 360).toFixed(0)}, 92%, 54%, 0.42)`);
  shadowG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadowG;
  ctx.beginPath();
  ctx.ellipse(castX + 16, floorY + 26, 56, 16, 0, 0, TWO_PI);
  ctx.fill();

  // 2. Reflected cold-light bounce cast to the left side!
  const reflX = cx - 54 - (1 - angleNorm) * 28;
  const reflBeam = ctx.createRadialGradient(reflX, floorY + 22, 3, reflX, floorY + 22, 54);
  reflBeam.addColorStop(0, `hsla(${reflectHue.toFixed(0)}, 95%, 64%, 0.75)`);
  reflBeam.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = reflBeam;
  ctx.beginPath();
  ctx.ellipse(reflX, floorY + 22, 46, 13, 0, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // 3. Minimalist plinth pedestal base
  ctx.fillStyle = '#2b2e3b';
  roundRect(ctx, cx - 28, floorY - 4, 56, 12, 3);
  ctx.fill();

  // 4. Suspended Dichroic Coated Glass Plate (reflects Icy Cyan/Blue while transmitting Hot Magenta!)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - plateW * 0.5, cy - plateH * 0.5 - skew * 0.35);
  ctx.lineTo(cx + plateW * 0.5, cy - plateH * 0.5 + skew * 0.35);
  ctx.lineTo(cx + plateW * 0.5, cy + plateH * 0.5 + skew * 0.25);
  ctx.lineTo(cx - plateW * 0.5, cy + plateH * 0.5 - skew * 0.25);
  ctx.closePath();

  const plateG = ctx.createLinearGradient(cx - plateW * 0.5, cy - plateH * 0.5, cx + plateW * 0.5, cy + plateH * 0.5);
  plateG.addColorStop(0, `hsla(${reflectHue.toFixed(0)}, 96%, 72%, 0.82)`);
  plateG.addColorStop(0.42, `hsla(${((reflectHue - 24 + 360) % 360).toFixed(0)}, 92%, 58%, 0.55)`);
  plateG.addColorStop(0.75, `hsla(${transmitHue.toFixed(0)}, 90%, 58%, 0.45)`);
  plateG.addColorStop(1, `hsla(${reflectHue.toFixed(0)}, 95%, 68%, 0.85)`);
  ctx.fillStyle = plateG;
  ctx.fill();

  // Crisp bright coating bevel border
  ctx.strokeStyle = `hsla(${reflectHue.toFixed(0)}, 100%, 84%, 0.92)`;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Diagonal white glass specular flash across dichroic plate
  ctx.clip();
  const flashG = ctx.createLinearGradient(cx - plateW, cy - plateH * 0.3, cx + plateW, cy + plateH * 0.2);
  flashG.addColorStop(0, 'rgba(255,255,255,0)');
  flashG.addColorStop(0.46, 'rgba(255,255,255,0.52)');
  flashG.addColorStop(0.54, 'rgba(255,255,255,0)');
  ctx.fillStyle = flashG;
  ctx.fillRect(cx - plateW, cy - plateH, plateW * 2, plateH * 2);
  ctx.restore();

  // Direct visual color telemetry pills
  drawEditorialLabel(ctx, `REFLECT ${Math.round(reflectHue)}°`, 12, 12, { kicker: 'R(λ)', accent: `hsl(${reflectHue},95%,65%)`, fontSize: 9 });
  drawEditorialLabel(ctx, `TRANSMIT ${Math.round(transmitHue)}°`, w - 12, 12, { align: 'right', kicker: '1-R(λ)', accent: `hsl(${transmitHue},95%,62%)`, fontSize: 9 });
  drawBadge(ctx, `二向色玻璃 · 透反互补 (${rotDeg}°)`, w, h, true);
}

// 31. urushi-lacquer-depth — 大漆深邃镜面
function drawUrushiLacquerDepth(ctx, w, h, t, state) {
  const p = getPointer(state, 0.5 + Math.sin(t * 0.75) * 0.38, 0.5);
  const m = drawPhotoBase(ctx, state?.img, w, h);
  if (!m.ready) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(m.mx(0.37), m.my(0.07));
  ctx.lineTo(m.mx(0.93), m.my(0.24));
  ctx.lineTo(m.mx(0.68), m.my(0.85));
  ctx.lineTo(m.mx(0.08), m.my(0.62));
  ctx.clip();
  const x = p.x * w;
  const shine = ctx.createLinearGradient(x - w * 0.12, h * 0.45, x + w * 0.12, h * 0.55);
  shine.addColorStop(0, 'transparent');
  shine.addColorStop(0.45, 'rgba(255, 244, 216, 0.12)');
  shine.addColorStop(0.72, 'rgba(255, 244, 216, 0.32)');
  shine.addColorStop(0.76, 'transparent');
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// 32. celadon-jade-glaze — 青瓷透釉积翠
function drawCeladonJadeGlaze(ctx, w, h, t, state) {
  const p = getPointer(state, 0.5 + Math.sin(t * 0.72) * 0.28, 0.54);
  drawLightSweep25D(ctx, state?.img, w, h, p.x, p.y, {
    zoom: 1.18, color: [218, 248, 234], radius: w * 0.36, intensity: 0.36, shadowStrength: 0.36,
  });
}

// 33. vitreous-enamel-speckle — 搪瓷釉面星点
function drawVitreousEnamelSpeckle(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.34 * Math.sin(t * 1.15);
  const p = getPointer(state, autoX, 0.45);

  drawStudioStage(ctx, w, h, '#1b1d24', '#0e1015');

  // Camping enamel mug geometry
  const cx = w * 0.47;
  const mugW = Math.min(w * 0.42, 134);
  const mugH = Math.min(h * 0.62, 124);
  const mx = cx - mugW * 0.5;
  const my = h * 0.20;

  // Mug handle on right
  ctx.save();
  ctx.strokeStyle = '#143366';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(mx + mugW - 2, my + mugH * 0.50, mugH * 0.26, -Math.PI * 0.46, Math.PI * 0.46);
  ctx.stroke();
  ctx.strokeStyle = '#3870c4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(mx + mugW - 1, my + mugH * 0.49, mugH * 0.27, -Math.PI * 0.42, Math.PI * 0.22);
  ctx.stroke();
  ctx.restore();

  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.beginPath();
  ctx.ellipse(cx, my + mugH + 4, mugW * 0.58, 9, 0, 0, TWO_PI);
  ctx.fill();

  // Clip to cobalt-blue enamel mug cylinder
  ctx.save();
  roundRect(ctx, mx, my, mugW, mugH, [6, 6, 16, 16]);
  ctx.clip();

  // Deep glossy cobalt vitreous enamel cylindrical gradient
  const cylG = ctx.createLinearGradient(mx, 0, mx + mugW, 0);
  cylG.addColorStop(0, '#0a1b3d');
  cylG.addColorStop(0.24, '#1b4796');
  cylG.addColorStop(0.55, '#153a7c');
  cylG.addColorStop(0.84, '#0c234f');
  cylG.addColorStop(1, '#1d4588');
  ctx.fillStyle = cylG;
  ctx.fillRect(mx, my, mugW, mugH);

  // Random irregular white enamel speckles (splattered ceramic glaze drops!)
  const rng = mulberry32(3312);
  for (let i = 0; i < 165; i++) {
    const sx = mx + rng() * mugW;
    const sy = my + 8 + rng() * (mugH - 12);
    const sr = rng() > 0.85 ? 1.5 + rng() * 1.9 : 0.6 + rng() * 1.1;
    // Foreshorten dots horizontally near curved cylinder sides
    const normX = (sx - cx) / (mugW * 0.5);
    const scaleX = Math.sqrt(Math.max(0.22, 1 - normX * normX * 0.72));
    ctx.fillStyle = `rgba(244, 248, 255, ${(0.62 + rng() * 0.35).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * scaleX, sr * (0.8 + rng() * 0.4), rng() * Math.PI, 0, TWO_PI);
    ctx.fill();
  }

  // Thick vitreous-glass specular band with authentic subtle ORANGE-PEEL wavy edges!
  const hlCenter = mx + lerp(0.18, 0.82, p.x) * mugW;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.beginPath();
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const y = my + u * mugH;
    const wobble = Math.sin(u * 22 + p.x * 5) * 2.1 + Math.cos(u * 39) * 1.1;
    const x = hlCenter - 9 + wobble;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const y = my + u * mugH;
    const wobble = Math.cos(u * 25 + p.x * 5) * 2.2 + Math.sin(u * 35) * 1.0;
    const x = hlCenter + 10 + wobble;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  const hlG = ctx.createLinearGradient(hlCenter - 14, 0, hlCenter + 14, 0);
  hlG.addColorStop(0, 'rgba(255,255,255,0)');
  hlG.addColorStop(0.35, 'rgba(225, 242, 255, 0.58)');
  hlG.addColorStop(0.55, 'rgba(255, 255, 255, 0.92)');
  hlG.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hlG;
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Rolled black-iron rim lip at top of camping mug + one authentic tiny exposed-iron chip!
  const rimG = ctx.createLinearGradient(mx, my - 4, mx, my + 8);
  rimG.addColorStop(0, '#3a3f4a');
  rimG.addColorStop(0.45, '#121418');
  rimG.addColorStop(1, '#262a33');
  roundRect(ctx, mx - 3, my - 3, mugW + 6, 10, 5);
  ctx.fillStyle = rimG;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mx + 4, my - 1);
  ctx.lineTo(mx + mugW - 14, my - 1);
  ctx.stroke();

  // Authentic vintage tiny black-iron glaze chip near upper-right lip
  ctx.fillStyle = '#181412';
  ctx.beginPath();
  ctx.ellipse(mx + mugW * 0.78, my + 8.5, 4.5, 2.8, 0.2, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  drawEditorialLabel(ctx, 'VITREOUS ORANGE-PEEL', 12, 12, { kicker: 'ENAMEL', accent: '#60a5fa', fontSize: 9 });
  drawBadge(ctx, '搪瓷釉面星点 · 橘皮玻璃高光与黑铁卷边', w, h, true);
}

// 34. amber-resin-inclusion — 琥珀树脂内包透光
function drawAmberResinInclusion(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.36 * Math.sin(t * 0.95);
  const autoY = 0.5 + 0.28 * Math.cos(t * 0.8);
  const p = getPointer(state, autoX, autoY);
  const pxOff = (p.x - 0.5) * 24;
  const pyOff = (p.y - 0.5) * 16;

  drawStudioStage(ctx, w, h, '#1b1109', '#0a0603');

  // Warm backlit caustic aura behind amber resin block
  const cx = w * 0.5;
  const cy = h * 0.49;
  const bw = Math.min(w * 0.64, 210);
  const bh = Math.min(h * 0.64, 130);
  const bx = cx - bw * 0.5;
  const by = cy - bh * 0.5;

  const aura = ctx.createRadialGradient(cx + pxOff * 0.6, cy + pyOff * 0.6, 12, cx, cy, bw * 0.78);
  aura.addColorStop(0, 'rgba(255, 196, 62, 0.48)');
  aura.addColorStop(0.55, 'rgba(217, 94, 14, 0.18)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  // Clip rounded polished honey-amber resin block
  ctx.save();
  roundRect(ctx, bx, by, bw, bh, 22);
  ctx.clip();

  // Beer-Lambert volumetric absorption: thin edges glow bright honey-gold, thick core deepens to cognac-mahogany!
  const volG = ctx.createRadialGradient(cx - pxOff * 0.25, cy - pyOff * 0.25, 10, cx, cy, bw * 0.62);
  volG.addColorStop(0, '#6e1c06');    // Deepest thick mahogany core
  volG.addColorStop(0.45, '#b84209'); // Rich cognac amber
  volG.addColorStop(0.78, '#ea8d18'); // Warm honey
  volG.addColorStop(0.95, '#fcd34d'); // Luminous thin golden bevel
  volG.addColorStop(1, '#fef08a');
  ctx.fillStyle = volG;
  ctx.fillRect(bx, by, bw, bh);

  // Backlit internal light core shifting with parallax
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const backCore = ctx.createRadialGradient(cx + pxOff * 0.7, cy + pyOff * 0.7, 4, cx + pxOff * 0.7, cy + pyOff * 0.7, bw * 0.48);
  backCore.addColorStop(0, 'rgba(255, 224, 118, 0.56)');
  backCore.addColorStop(0.55, 'rgba(245, 130, 26, 0.22)');
  backCore.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = backCore;
  ctx.fillRect(bx, by, bw, bh);
  ctx.restore();

  // LAYER 3 (Deepest inclusions — largest parallax, stained deep crimson-brown by thick amber!)
  const rng = mulberry32(3421);
  for (let i = 0; i < 14; i++) {
    const x = bx + 20 + rng() * (bw - 40) - pxOff * 0.85;
    const y = by + 16 + rng() * (bh - 32) - pyOff * 0.85;
    const r = 1.6 + rng() * 3.2;
    ctx.fillStyle = 'rgba(110, 32, 6, 0.62)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  // LAYER 2 (Mid-depth suspended botanical dried fern leaf with delicate veins!)
  ctx.save();
  ctx.translate(cx - pxOff * 0.35, cy - pyOff * 0.35);
  ctx.rotate(-0.28 + Math.sin(t * 0.4) * 0.03);
  ctx.fillStyle = 'rgba(92, 28, 8, 0.68)';
  ctx.beginPath();
  ctx.moveTo(-46, 4);
  ctx.bezierCurveTo(-18, -22, 22, -16, 48, -2);
  ctx.bezierCurveTo(22, 16, -18, 20, -46, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(252, 202, 86, 0.52)';
  ctx.lineWidth = 1.0;
  ctx.stroke();
  // Midrib & lateral veins
  ctx.beginPath();
  ctx.moveTo(-42, 4);
  ctx.lineTo(44, -2);
  for (let v = -28; v <= 28; v += 11) {
    ctx.moveTo(v, 1);
    ctx.lineTo(v + 8, -9);
    ctx.moveTo(v, 1);
    ctx.lineTo(v + 8, 10);
  }
  ctx.strokeStyle = 'rgba(245, 170, 56, 0.48)';
  ctx.lineWidth = 0.75;
  ctx.stroke();
  ctx.restore();

  // LAYER 1 (Shallow sparkling air bubbles near top surface — bright crisp highlights, minimal parallax)
  for (let i = 0; i < 18; i++) {
    const x = bx + 16 + rng() * (bw - 32) + pxOff * 0.18;
    const y = by + 14 + rng() * (bh - 28) + pyOff * 0.18;
    const r = 1.4 + rng() * 4.4;
    const bg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.2, x, y, r);
    bg.addColorStop(0, 'rgba(255, 252, 224, 0.96)');
    bg.addColorStop(0.5, 'rgba(253, 198, 72, 0.42)');
    bg.addColorStop(1, 'rgba(130, 40, 8, 0.68)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();
  }

  // Polished resin surface specular ribbon
  const topG = ctx.createLinearGradient(bx, by, bx + bw * 0.6, by + bh * 0.5);
  topG.addColorStop(0, 'rgba(255, 250, 228, 0.45)');
  topG.addColorStop(0.32, 'rgba(255, 250, 228, 0.06)');
  topG.addColorStop(1, 'rgba(255, 250, 228, 0)');
  ctx.fillStyle = topG;
  ctx.fillRect(bx, by, bw, bh);
  ctx.restore();

  // Glowing golden chamfered rim
  roundRect(ctx, bx, by, bw, bh, 22);
  ctx.strokeStyle = 'rgba(254, 226, 130, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawEditorialLabel(ctx, 'VOLUMETRIC ABSORPTION', 12, 12, { kicker: 'AMBER RESIN', accent: '#fbbf24', fontSize: 9.2 });
  drawBadge(ctx, '琥珀树脂内包 · 厚度变红棕与视差包裹', w, h, true);
}

// ============================================================================
// GROUP 4: 纸张织物与有机肌理 (35–38)
// ============================================================================

// 35. xuan-paper-bleed — 生宣纸纤维渗化
function drawXuanPaperBleed(ctx, w, h, t, state) {
  renderMacroInspect(ctx, w, h, t, state, {
    cy: 0.32, ax: 0.20, ay: 0.08,
    zoom: 3.8,
    color: [252, 244, 224],
    intensity: 0.32,
  });
}

// 36. cold-press-tooth — 冷压水彩纸粗纹
function drawColdPressTooth(ctx, w, h, t, state) {
  // Pointer Y or gentle breathing modulates brush pressure (0 = dry light skip / 飞白, 1 = heavy wet granulation)
  const autoPress = 0.5 + 0.45 * Math.sin(t * 1.05 - 0.4);
  const p = getPointer(state, 0.5, autoPress);
  const pressure = clamp(p.y, 0.05, 0.98);

  // Cached 300gsm Cold-Press Paper Tooth heightmap + shaded relief canvas
  const toothData = getCachedCanvas('coldpress_height_cache', 180, 120, (hctx, hw, hh) => {
    const id = hctx.createImageData(hw, hh);
    for (let y = 0; y < hh; y++) {
      for (let x = 0; x < hw; x++) {
        // Multi-scale cotton pulp hills & valleys
        const n1 = fbm2D(x * 0.14, y * 0.14, 3, 2.1, 0.55, 361);
        const n2 = valueNoise2D(x * 0.36, y * 0.36, 369);
        const height = clamp(n1 * 0.65 + n2 * 0.35, 0, 1);
        // Estimate directional slope for raking paper-tooth relief shading
        const nx = valueNoise2D((x + 1) * 0.18, y * 0.18, 361) - valueNoise2D((x - 1) * 0.18, y * 0.18, 361);
        const shade = clamp(244 + nx * 38 - (1 - height) * 16, 204, 255);
        const idx = (y * hw + x) * 4;
        id.data[idx] = Math.round(shade);
        id.data[idx + 1] = Math.round(shade - 4);
        id.data[idx + 2] = Math.round(shade - 12);
        id.data[idx + 3] = 255;
      }
    }
    hctx.putImageData(id, 0, 0);
  });

  if (toothData) ctx.drawImage(toothData, 0, 0, w, h);
  else {
    ctx.fillStyle = '#f2ece0';
    ctx.fillRect(0, 0, w, h);
  }

  // Paint physical pigment interacting with the exact paper heightmap!
  // Low pressure (dry brush): pigment ONLY catches high paper peaks -> crisp sparkling white skips (飞白)!
  // High pressure (wet wash): pigment floods down into valleys -> dense dark mineral granulation in crevices!
  const cols = 128;
  const rows = 78;
  const cw = w / cols;
  const ch = h / rows;

  // Two painterly horizontal watercolor strokes: upper Ultramarine Blue & lower Burnt Sienna Ochre
  const strokes = [
    { cy: 0.38, halfH: 0.16, colPeak: [48, 108, 198], colValley: [22, 48, 118], phase: 0 },
    { cy: 0.64, halfH: 0.14, colPeak: [212, 112, 48], colValley: [132, 52, 18], phase: 1.4 },
  ];

  const sweepProgress = 0.72 + 0.24 * Math.sin(t * 0.8);

  for (const st of strokes) {
    for (let ry = 0; ry < rows; ry++) {
      const v = ry / rows;
      const distY = Math.abs(v - (st.cy + Math.sin(ry * 0.12 + st.phase) * 0.018));
      if (distY > st.halfH * 1.15) continue;

      for (let cxI = 0; cxI < cols; cxI++) {
        const u = cxI / cols;
        if (u < 0.08 || u > 0.14 + sweepProgress * 0.80) continue;

        // Brush stroke runs heavier on the left, feathers dryly toward the right tail!
        const alongTail = clamp(1 - (u - 0.10) / 0.84, 0, 1);
        const edgeFade = smoothstep(st.halfH * 1.15, st.halfH * 0.42, distY);
        const localLoad = clamp(pressure * 0.78 + alongTail * 0.36 - (1 - edgeFade) * 0.45, 0, 1);

        // Deterministic cotton paper micro-elevation (0 = deep valley, 1 = high ridge peak)
        const h1 = fbm2D(cxI * 0.22, ry * 0.22, 3, 2.0, 0.55, 361);
        const h2 = valueNoise2D(cxI * 0.52, ry * 0.52, 369);
        const paperH = h1 * 0.65 + h2 * 0.35;

        // Dry-brush threshold: when localLoad is low, only ridges above threshold catch paint (飞白!)
        const minRidgeNeeded = lerp(0.68, 0.04, localLoad);
        if (paperH < minRidgeNeeded) continue;

        // Wet granulation: when localLoad is high, pigment pools darker inside low paper valleys!
        const valleyPool = clamp((1 - paperH) * localLoad * 1.45, 0, 1);
        const r = Math.round(lerp(st.colPeak[0], st.colValley[0], valleyPool));
        const g = Math.round(lerp(st.colPeak[1], st.colValley[1], valleyPool));
        const b = Math.round(lerp(st.colPeak[2], st.colValley[2], valleyPool));
        const alpha = clamp(0.28 + localLoad * 0.56 + valleyPool * 0.28, 0, 0.92) * edgeFade;

        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
        ctx.fillRect(cxI * cw, ry * ch, cw + 0.6, ch + 0.6);
      }
    }
  }

  const modeStr = pressure < 0.38 ? '轻压干笔飞白' : pressure < 0.72 ? '中压山脊咬色' : '重压谷底沉淀';
  drawEditorialLabel(ctx, `PRESSURE ${Math.round(pressure * 100)}%`, 12, 12, { kicker: '300G COLD-PRESS', dark: false, accent: '#2563eb', fontSize: 9.2, pill: true });
  drawBadge(ctx, `冷压水彩纸粗纹 · ${modeStr}`, w, h, false);
}

// 37. washi-long-fiber — 和纸长纤维透光
function drawWashiLongFiber(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.28 * Math.sin(t * 0.85);
  const autoY = 0.48 + 0.22 * Math.cos(t * 1.15);
  const p = getPointer(state, autoX, autoY);
  const lx = p.x * w;
  const ly = p.y * h;

  // Ambient unlit handmade warm paper shadow tone
  ctx.fillStyle = '#473d33';
  ctx.fillRect(0, 0, w, h);

  // Radiant backlit tungsten bulb glowing through translucent Kozo mulberry Washi sheet!
  const maxR = Math.hypot(w, h) * 0.68;
  const bulbG = ctx.createRadialGradient(lx, ly, 4, lx, ly, maxR);
  bulbG.addColorStop(0, '#fff9e6');
  bulbG.addColorStop(0.18, '#fde29b');
  bulbG.addColorStop(0.42, '#d89b48');
  bulbG.addColorStop(0.72, '#7c5534');
  bulbG.addColorStop(1, '#31261e');
  ctx.fillStyle = bulbG;
  ctx.fillRect(0, 0, w, h);

  // Subtle cloudy uneven hand-scooped Kozo pulp translucency thickness
  const pulpTex = getCachedCanvas('washi_pulp_cloud', 160, 100, (pctx, pw, ph) => {
    const id = pctx.createImageData(pw, ph);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const n = fbm2D(x * 0.055, y * 0.055, 3, 2, 0.55, 370);
        const idx = (y * pw + x) * 4;
        id.data[idx] = 105;
        id.data[idx + 1] = 74;
        id.data[idx + 2] = 44;
        id.data[idx + 3] = Math.round(n * 72);
      }
    }
    pctx.putImageData(id, 0, 0);
  });
  if (pulpTex) ctx.drawImage(pulpTex, 0, 0, w, h);

  // Deterministic long sinuous silk-like Kozo bast fibers (云龙长纤维)
  const fibers = getCustom(state, 'washiFibers', () => {
    const rng = mulberry32(3777);
    const arr = [];
    for (let i = 0; i < 92; i++) {
      const x0 = -0.1 + rng() * 1.2;
      const y0 = -0.1 + rng() * 1.2;
      const ang = rng() * TWO_PI;
      const len = 0.16 + rng() * 0.34;
      const bend = (rng() - 0.5) * 0.22;
      arr.push({
        x0,
        y0,
        cx: x0 + Math.cos(ang + bend) * len * 0.52,
        cy: y0 + Math.sin(ang + bend) * len * 0.52,
        x1: x0 + Math.cos(ang) * len,
        y1: y0 + Math.sin(ang) * len,
        width: rng() > 0.76 ? 1.8 + rng() * 1.6 : 0.55 + rng() * 1.0,
        opacity: 0.22 + rng() * 0.45,
      });
    }
    return arr;
  });

  // Render overlapping translucent backlit silk fiber silhouettes!
  ctx.save();
  ctx.lineCap = 'round';
  for (const f of fibers) {
    const fx0 = f.x0 * w;
    const fy0 = f.y0 * h;
    const fcx = f.cx * w;
    const fcy = f.cy * h;
    const fx1 = f.x1 * w;
    const fy1 = f.y1 * h;

    // Proximity to backlight bulb intensifies silhouette contrast + golden rim glow!
    const dist = Math.hypot(fcx - lx, fcy - ly) / maxR;
    const lit = clamp(1 - dist * 1.15, 0, 1);

    // Subtle warm golden light scatter around fiber edge when strongly backlit
    if (lit > 0.35 && f.width > 1.2) {
      ctx.strokeStyle = `rgba(255, 232, 164, ${(lit * 0.28).toFixed(3)})`;
      ctx.lineWidth = f.width + 2.0;
      ctx.beginPath();
      ctx.moveTo(fx0, fy0);
      ctx.quadraticCurveTo(fcx, fcy, fx1, fy1);
      ctx.stroke();
    }

    // Translucent umber/gold fiber silhouette blocking partial transmitted light
    const r = Math.round(lerp(72, 174, lit));
    const g = Math.round(lerp(52, 114, lit));
    const b = Math.round(lerp(36, 52, lit));
    ctx.strokeStyle = `rgba(${r},${g},${b},${(f.opacity * (0.55 + lit * 0.45)).toFixed(3)})`;
    ctx.lineWidth = f.width;
    ctx.beginPath();
    ctx.moveTo(fx0, fy0);
    ctx.quadraticCurveTo(fcx, fcy, fx1, fy1);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle Japanese shoji wood lattice hint framing corners
  ctx.strokeStyle = 'rgba(34, 24, 16, 0.52)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  drawEditorialLabel(ctx, 'KOZO BAST FIBERS', 12, 12, { kicker: 'WASHI BACKLIT', accent: '#fde68a', fontSize: 9.5, pill: true });
  drawBadge(ctx, '和纸长纤维透光 · 逆光蚕丝暖金剪影', w, h, true);
}

// 38. wood-cathedral-grain — 木材年轮山形纹
function drawWoodCathedralGrain(ctx, w, h, t, state) {
  const autoX = 0.5 + 0.38 * Math.sin(t * 0.95);
  const autoY = 0.5 + 0.25 * Math.cos(t * 0.8);
  const p = getPointer(state, autoX, autoY);

  // Cached flat-sawn American Black Walnut Cathedral Grain + open vessel pores texture
  const woodTex = getCachedCanvas('walnut_cathedral_v1', 260, 160, (wctx, ww, wh) => {
    const id = wctx.createImageData(ww, wh);
    const rng = mulberry32(3812);
    for (let y = 0; y < wh; y++) {
      for (let x = 0; x < ww; x++) {
        const u = x / ww;
        const v = y / wh;

        // Flat-sawn tangential section of conical growth rings produces nested Cathedral arches!
        const cx = 0.50 + Math.sin(v * 3.1) * 0.04;
        const dx = (u - cx) * 3.4;
        const arch = Math.sqrt(dx * dx + Math.pow((v - 0.14) * 1.15, 2));
        const organic = fbm2D(u * 4.2, v * 1.8, 3, 2, 0.5, 381) * 0.42;
        const ringPhase = (arch * 8.2 + organic * 2.2) * TWO_PI;

        // Earlywood (warm amber-caramel) vs Latewood (deep dark chocolate) sharp organic ring transition
        const ringWave = Math.pow(0.5 + 0.5 * Math.sin(ringPhase), 2.4);
        // Fine longitudinal fiber streaks
        const fiber = valueNoise2D(u * 55, v * 6.5, 389);

        let r = lerp(52, 136, ringWave) + (fiber - 0.5) * 16;
        let g = lerp(30, 84, ringWave) + (fiber - 0.5) * 11;
        let b = lerp(19, 52, ringWave) + (fiber - 0.5) * 7;

        // Fine dark open hardwood vessel pores aligned longitudinally along the grain!
        const poreNoise = valueNoise2D(u * 95, v * 12, 397);
        if (poreNoise > 0.84 && rng() > 0.35) {
          r *= 0.48;
          g *= 0.45;
          b *= 0.44;
        }

        const idx = (y * ww + x) * 4;
        id.data[idx] = clamp(Math.round(r), 0, 255);
        id.data[idx + 1] = clamp(Math.round(g), 0, 255);
        id.data[idx + 2] = clamp(Math.round(b), 0, 255);
        id.data[idx + 3] = 255;
      }
    }
    wctx.putImageData(id, 0, 0);
  });

  if (woodTex) ctx.drawImage(woodTex, 0, 0, w, h);
  else {
    ctx.fillStyle = '#5a3620';
    ctx.fillRect(0, 0, w, h);
  }

  // Anisotropic silky "Chatoyant Tiger-Stripe" wood fiber sheen (虎斑反光) shifting with tilt!
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const tiltShift = (p.x - 0.5) * w * 0.75 + (p.y - 0.5) * h * 0.45;
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const sy = ((i / stripes) * h * 1.15 + tiltShift * 0.45 + h * 2) % (h * 1.15) - h * 0.08;
    const shG = ctx.createLinearGradient(0, sy - 22, 0, sy + 22);
    shG.addColorStop(0, 'rgba(245, 192, 112, 0)');
    shG.addColorStop(0.5, 'rgba(252, 206, 128, 0.24)');
    shG.addColorStop(1, 'rgba(245, 192, 112, 0)');
    ctx.fillStyle = shG;
    ctx.fillRect(0, sy - 22, w, 44);
  }

  // Main warm satin wood-oil specular lobe following pointer tilt
  const hlX = p.x * w;
  const hlY = p.y * h;
  const oilG = ctx.createRadialGradient(hlX, hlY, 4, hlX, hlY, Math.max(w, h) * 0.48);
  oilG.addColorStop(0, 'rgba(255, 224, 168, 0.34)');
  oilG.addColorStop(0.45, 'rgba(218, 152, 78, 0.14)');
  oilG.addColorStop(1, 'rgba(218, 152, 78, 0)');
  ctx.fillStyle = oilG;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  drawVignette(ctx, w, h, 0.30);
  drawEditorialLabel(ctx, 'FLAT-SAWN WALNUT', 12, 12, { kicker: 'CATHEDRAL GRAIN', accent: '#eab308', fontSize: 9.2, pill: true });
  drawBadge(ctx, '木材年轮山形纹 · 早晚材导管与虎斑反光', w, h, true);
}

// ============================================================================
// EXPORTS: 38 Material Slice A Demos & Golden Frame Metadata
// ============================================================================

export const DEMOS = {
  'fresnel-reflection': drawFresnelReflection,
  'anisotropic-brushed': drawAnisotropicBrushed,
  'clearcoat-dual-lobe': drawClearcoatDualLobe,
  'thin-film-iridescence': drawThinFilmIridescence,
  'velvet-sheen-fuzz': drawVelvetSheenFuzz,
  'frosted-transmission': drawFrostedTransmission,
  'refraction-ior': drawRefractionIOR,
  'metallic-conductor': drawMetallicConductor,
  'wet-surface-darkening': drawWetSurfaceDarkening,
  'retroreflective-microbead': drawRetroreflectiveMicrobead,
  'cat-eye-chatoyancy': drawCatEyeChatoyancy,
  'matte-chalky-diffuse': drawMatteChalkyDiffuse,
  'verdigris-patina': drawVerdigrisPatina,
  'edge-wear-chipping': drawEdgeWearChipping,
  'hammered-metal': drawHammeredMetal,
  'damascus-folded-steel': drawDamascusFoldedSteel,
  'rust-corrosion-bloom': drawRustCorrosionBloom,
  'bead-blasted-satin': drawBeadBlastedSatin,
  'veined-marble-stone': drawVeinedMarbleStone,
  'basalt-porous-volcanic': drawBasaltPorousVolcanic,
  'jade-waxy-luster': drawJadeWaxyLuster,
  'mica-mineral-flake': drawMicaMineralFlake,
  'brushed-brass-tarnish': drawBrushedBrassTarnish,
  'corten-weathering-steel': drawCortenWeatheringSteel,
  'ceramic-craquelure': drawCeramicCraquelure,
  'kintsugi-gold-seam': drawKintsugiGoldSeam,
  'kiln-transmutation-glaze': drawKilnTransmutationGlaze,
  'unglazed-stoneware': drawUnglazedStoneware,
  'fluted-reeded-glass': drawFlutedReededGlass,
  'dichroic-glass': drawDichroicGlass,
  'urushi-lacquer-depth': drawUrushiLacquerDepth,
  'celadon-jade-glaze': drawCeladonJadeGlaze,
  'vitreous-enamel-speckle': drawVitreousEnamelSpeckle,
  'amber-resin-inclusion': drawAmberResinInclusion,
  'xuan-paper-bleed': drawXuanPaperBleed,
  'cold-press-tooth': drawColdPressTooth,
  'washi-long-fiber': drawWashiLongFiber,
  'wood-cathedral-grain': drawWoodCathedralGrain,
};

export const META = {
  'fresnel-reflection': { goldenTime: 1.45 },
  'anisotropic-brushed': { goldenTime: 0.75 },
  'clearcoat-dual-lobe': { goldenTime: 1.25 },
  'thin-film-iridescence': { goldenTime: 1.65 },
  'velvet-sheen-fuzz': { goldenTime: 1.35 },
  'frosted-transmission': { goldenTime: 3.65 },
  'refraction-ior': { goldenTime: 1.45 },
  'metallic-conductor': { goldenTime: 1.20 },
  'wet-surface-darkening': { goldenTime: 1.60 },
  'retroreflective-microbead': { goldenTime: 2.50 },
  'cat-eye-chatoyancy': { goldenTime: 1.15 },
  'matte-chalky-diffuse': { goldenTime: 1.25 },
  'verdigris-patina': { goldenTime: 2.15 },
  'edge-wear-chipping': { goldenTime: 2.05 },
  'hammered-metal': { goldenTime: 1.30 },
  'damascus-folded-steel': { goldenTime: 1.40 },
  'rust-corrosion-bloom': { goldenTime: 2.10 },
  'bead-blasted-satin': { goldenTime: 1.50 },
  'veined-marble-stone': { goldenTime: 1.55 },
  'basalt-porous-volcanic': { goldenTime: 1.20 },
  'jade-waxy-luster': { goldenTime: 1.40 },
  'mica-mineral-flake': { goldenTime: 1.35 },
  'brushed-brass-tarnish': { goldenTime: 1.50 },
  'corten-weathering-steel': { goldenTime: 2.15 },
  'ceramic-craquelure': { goldenTime: 2.10 },
  'kintsugi-gold-seam': { goldenTime: 1.95 },
  'kiln-transmutation-glaze': { goldenTime: 2.10 },
  'unglazed-stoneware': { goldenTime: 1.35 },
  'fluted-reeded-glass': { goldenTime: 1.50 },
  'dichroic-glass': { goldenTime: 1.45 },
  'urushi-lacquer-depth': { goldenTime: 1.55 },
  'celadon-jade-glaze': { goldenTime: 1.45 },
  'vitreous-enamel-speckle': { goldenTime: 1.35 },
  'amber-resin-inclusion': { goldenTime: 1.50 },
  'xuan-paper-bleed': { goldenTime: 1.85 },
  'cold-press-tooth': { goldenTime: 0.42 },
  'washi-long-fiber': { goldenTime: 1.55 },
  'wood-cathedral-grain': { goldenTime: 1.45 },
};

export default DEMOS;
