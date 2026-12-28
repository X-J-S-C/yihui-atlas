// High-craft 60fps Canvas visual demos for Yihui Atlas v4.0 — Wave 1 Slice 1:
// `color` first 33 terms (色彩理论与和谐 11 + 视觉感知与色彩错觉 11 + 电影调色与胶片影调 11).
// Zero external dependencies, deterministic, HiDPI-safe, interactive, and card-clean.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  roundRect,
  drawBadge,
  mulberry32,
  drawPaperGrain,
  drawFilmGrain,
  drawVolumetricRays,
  drawBokehLayer,
  drawColorWheel,
  drawSpherePBR,
  createCamera3D,
  project3D,
  drawEditorialLabel,
} from '../engine.js';

const TWO_PI = Math.PI * 2;

// ── Shared Color Math & Editorial Helpers ────────────────────────────────────

function hslToRgb(h, s, l) {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = clamp(s, 0, 100) / 100;
  const ll = clamp(l, 0, 100) / 100;
  if (ss === 0) {
    const v = Math.round(ll * 255);
    return [v, v, v];
  }
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const hue2rgb = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hh + 1 / 3) * 255),
    Math.round(hue2rgb(hh) * 255),
    Math.round(hue2rgb(hh - 1 / 3) * 255),
  ];
}

function rgbStr(rgb, a = 1) {
  const r = Math.round(clamp(rgb[0], 0, 255));
  const g = Math.round(clamp(rgb[1], 0, 255));
  const b = Math.round(clamp(rgb[2], 0, 255));
  return a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function mixRgb(a, b, k) {
  const t = clamp(k, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function kelvinToRgb(k) {
  // Smooth cinematic approximation for 2000K..10000K
  const t = clamp((k - 2000) / 8000, 0, 1);
  if (t < 0.5) {
    const u = t * 2;
    return mixRgb([255, 138, 42], [255, 244, 232], u);
  }
  const u = (t - 0.5) * 2;
  return mixRgb([255, 244, 232], [118, 178, 255], u);
}

function drawVignette(ctx, w, h, strength = 0.42) {
  const rInner = Math.max(2, Math.min(w, h) * 0.25);
  const rOuter = Math.max(rInner + 2, Math.max(w, h) * 0.72);
  const g = ctx.createRadialGradient(w * 0.5, h * 0.48, rInner, w * 0.5, h * 0.5, rOuter);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(8,7,6,${clamp(strength, 0, 0.9)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawWipeHandle(ctx, x, h, labelL, labelR, isCard, w = 320) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,252,245,0.82)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, h);
  ctx.stroke();

  const cy = h * 0.5;
  ctx.fillStyle = 'rgba(18,17,15,0.88)';
  ctx.beginPath();
  ctx.arc(x, cy, 8, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,252,245,0.9)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#f5f2eb';
  ctx.beginPath();
  ctx.moveTo(x - 4.2, cy);
  ctx.lineTo(x - 1.5, cy - 2.6);
  ctx.lineTo(x - 1.5, cy + 2.6);
  ctx.closePath();
  ctx.moveTo(x + 4.2, cy);
  ctx.lineTo(x + 1.5, cy - 2.6);
  ctx.lineTo(x + 1.5, cy + 2.6);
  ctx.closePath();
  ctx.fill();

  if (!isCard && labelL && labelR) {
    if (x > 64) {
      drawEditorialLabel(ctx, labelL, x - 10, 12, { align: 'right', pill: true, fontSize: 8 });
    }
    if (w - x > 74) {
      drawEditorialLabel(ctx, labelR, x + 10, 12, { align: 'left', pill: true, fontSize: 8 });
    }
  }
  ctx.restore();
}

function drawSliderBar(ctx, x, y, width, frac, labelLeft, labelRight, accent = '#f59e0b') {
  ctx.save();
  roundRect(ctx, x, y, width, 4, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  const fillW = Math.max(2, width * clamp(frac, 0, 1));
  roundRect(ctx, x, y, fillW, 4, 2);
  ctx.fillStyle = accent;
  ctx.fill();

  const kx = x + width * clamp(frac, 0, 1);
  ctx.beginPath();
  ctx.arc(kx, y + 2, 4.5, 0, TWO_PI);
  ctx.fillStyle = '#f8f5ee';
  ctx.fill();
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (labelLeft || labelRight) {
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(245,242,235,0.72)';
    ctx.textBaseline = 'bottom';
    if (labelLeft) {
      ctx.textAlign = 'left';
      ctx.fillText(labelLeft, x, y - 4);
    }
    if (labelRight) {
      ctx.textAlign = 'right';
      ctx.fillText(labelRight, x + width, y - 4);
    }
  }
  ctx.restore();
}

// Reusable procedural cinematic street scene (used by teal-and-orange, bleach-bypass, etc.)
function drawCityNightScene(ctx, w, h, t, opts = {}) {
  const {
    skyTop = [14, 22, 32],
    skyBot = [30, 44, 58],
    buildingCol = [20, 28, 36],
    windowWarm = [255, 168, 84],
    windowCool = [110, 196, 222],
    roadCol = [16, 22, 28],
    accentGlow = [255, 138, 48],
    shadowTint = [18, 54, 72],
    contrast = 1,
    saturation = 1,
    lift = 0,
    crush = 0,
    xpro = null,
    figureWarm = true,
  } = opts;

  const tone = (rgb) => {
    const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    let r = lerp(lum, rgb[0], saturation);
    let g = lerp(lum, rgb[1], saturation);
    let b = lerp(lum, rgb[2], saturation);
    r = (r - 128) * contrast + 128;
    g = (g - 128) * contrast + 128;
    b = (b - 128) * contrast + 128;
    if (crush > 0) {
      const f = (v) => clamp((v / 255 - crush) / Math.max(0.15, 1 - crush), 0, 1) * 255;
      r = f(r); g = f(g); b = f(b);
    }
    if (lift > 0) {
      r = lerp(lift * 255, 255, clamp(r / 255, 0, 1));
      g = lerp(lift * 255, 255, clamp(g / 255, 0, 1));
      b = lerp(lift * 255, 255, clamp(b / 255, 0, 1));
    }
    if (xpro) {
      r = xpro.r(clamp(r / 255, 0, 1)) * 255;
      g = xpro.g(clamp(g / 255, 0, 1)) * 255;
      b = xpro.b(clamp(b / 255, 0, 1)) * 255;
    }
    return [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)];
  };

  const horizon = h * 0.64;
  // Sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
  skyGrad.addColorStop(0, rgbStr(tone(skyTop)));
  skyGrad.addColorStop(1, rgbStr(tone(skyBot)));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizon + 2);

  // Distant atmospheric haze glow
  const haze = ctx.createRadialGradient(w * 0.52, horizon * 0.92, 4, w * 0.52, horizon * 0.92, w * 0.52);
  haze.addColorStop(0, rgbStr(tone(accentGlow), 0.36));
  haze.addColorStop(0.55, rgbStr(tone(shadowTint), 0.16));
  haze.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, horizon);

  // City skyline silhouette layers
  const buildings = [
    [0.0, 0.14, 0.44], [0.12, 0.13, 0.34], [0.24, 0.11, 0.48],
    [0.34, 0.09, 0.28], [0.58, 0.11, 0.36], [0.68, 0.14, 0.52],
    [0.80, 0.12, 0.38], [0.90, 0.12, 0.46],
  ];
  for (let i = 0; i < buildings.length; i++) {
    const [bx, bw, bh] = buildings[i];
    const rx = bx * w;
    const rw = bw * w;
    const rh = bh * h;
    const ry = horizon - rh;
    ctx.fillStyle = rgbStr(tone(mixRgb(buildingCol, shadowTint, (i % 3) * 0.14)));
    ctx.fillRect(rx, ry, rw, rh + 2);

    // Subtle lit office/apartment windows
    const cols = Math.max(2, Math.floor(rw / 11));
    const rows = Math.max(2, Math.floor(rh / 12));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const seed = (i * 31 + r * 17 + c * 13) % 11;
        if (seed > 4) continue;
        const isWarm = seed % 2 === 0;
        const flicker = 0.72 + 0.28 * Math.sin(t * 1.4 + i + r * 2 + c);
        ctx.fillStyle = rgbStr(tone(isWarm ? windowWarm : windowCool), (isWarm ? 0.75 : 0.45) * flicker);
        ctx.fillRect(rx + 4 + c * ((rw - 8) / cols), ry + 5 + r * ((rh - 10) / rows), 4.2, 5.2);
      }
    }
  }

  // Wet asphalt street & perspective reflections
  const roadGrad = ctx.createLinearGradient(0, horizon, 0, h);
  roadGrad.addColorStop(0, rgbStr(tone(mixRgb(roadCol, shadowTint, 0.45))));
  roadGrad.addColorStop(1, rgbStr(tone(roadCol)));
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, horizon, w, h - horizon);

  // Streetlamp warm pools & reflections on wet pavement
  const lamps = [0.22, 0.52, 0.78];
  for (let i = 0; i < lamps.length; i++) {
    const lx = lamps[i] * w;
    const ly = horizon - h * (i === 1 ? 0.16 : 0.22);
    const pulse = 0.88 + 0.12 * Math.sin(t * 2.1 + i * 2.3);
    const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, w * 0.15);
    lg.addColorStop(0, rgbStr(tone(accentGlow), 0.92 * pulse));
    lg.addColorStop(0.35, rgbStr(tone(accentGlow), 0.28 * pulse));
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, w * 0.15, 0, TWO_PI);
    ctx.fill();

    // Vertical wet asphalt reflection streak
    const refGrad = ctx.createLinearGradient(lx, horizon, lx, h);
    refGrad.addColorStop(0, rgbStr(tone(accentGlow), 0.42 * pulse));
    refGrad.addColorStop(0.65, rgbStr(tone(accentGlow), 0.14 * pulse));
    refGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = refGrad;
    ctx.fillRect(lx - 9 + Math.sin(t * 1.6 + i) * 2, horizon + 2, 18, h - horizon);
  }

  // Moving car headlights / bokeh drift
  const driftX = ((t * 28) % (w + 60)) - 30;
  const carG = ctx.createRadialGradient(driftX, horizon - 4, 1, driftX, horizon - 4, 24);
  carG.addColorStop(0, rgbStr(tone([255, 224, 165]), 0.85));
  carG.addColorStop(0.5, rgbStr(tone(accentGlow), 0.25));
  carG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = carG;
  ctx.beginPath();
  ctx.arc(driftX, horizon - 4, 24, 0, TWO_PI);
  ctx.fill();

  // Foreground cinematic silhouette figure with warm rim / skin catchlight
  const fx = w * 0.52 + Math.sin(t * 0.55) * 3;
  const fy = horizon + h * 0.04;
  ctx.fillStyle = rgbStr(tone([12, 16, 22]));
  ctx.beginPath();
  ctx.arc(fx, fy - h * 0.11, h * 0.055, 0, TWO_PI);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(fx - h * 0.09, fy + h * 0.28);
  ctx.quadraticCurveTo(fx - h * 0.08, fy - h * 0.04, fx, fy - h * 0.05);
  ctx.quadraticCurveTo(fx + h * 0.08, fy - h * 0.04, fx + h * 0.09, fy + h * 0.28);
  ctx.closePath();
  ctx.fill();

  if (figureWarm) {
    // Warm skin-tone / amber key rim on left cheek & shoulder
    ctx.strokeStyle = rgbStr(tone([255, 178, 108]), 0.85);
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(fx, fy - h * 0.11, h * 0.055, Math.PI * 0.82, Math.PI * 1.48);
    ctx.stroke();
  }
}

// ── Golden Frame Metadata for Optimal Static Previews ────────────────────────

export const META = {
  'complementary-tension': { goldenTime: 1.55 },
  'split-complementary': { goldenTime: 1.45 },
  'analogous-harmony': { goldenTime: 1.6 },
  'triadic-balance': { goldenTime: 1.5 },
  'monochromatic-depth': { goldenTime: 1.5 },
  'achromatic-accent': { goldenTime: 1.6 },
  'warm-cool-contrast': { goldenTime: 1.55 },
  'hue-shifting': { goldenTime: 1.5 },
  'value-grouping': { goldenTime: 1.55 },
  'chroma-hierarchy': { goldenTime: 1.6 },
  'tonal-key': { goldenTime: 1.55 },
  'simultaneous-contrast': { goldenTime: 1.25 },
  'bezold-effect': { goldenTime: 1.5 },
  'chromatic-adaptation': { goldenTime: 1.65 },
  'color-constancy': { goldenTime: 1.55 },
  'metamerism': { goldenTime: 1.65 },
  'purkinje-shift': { goldenTime: 1.65 },
  'afterimage-fatigue': { goldenTime: 1.35 },
  'vibrating-boundaries': { goldenTime: 1.5 },
  'color-bleed': { goldenTime: 1.5 },
  'mach-bands': { goldenTime: 1.55 },
  'color-weight-advancing': { goldenTime: 1.55 },
  'teal-and-orange': { goldenTime: 1.55 },
  'split-toning': { goldenTime: 1.5 },
  'film-halation': { goldenTime: 1.5 },
  'lut-color-mapping': { goldenTime: 1.55 },
  'bleach-bypass': { goldenTime: 1.55 },
  'cross-processing': { goldenTime: 1.55 },
  'crushed-blacks': { goldenTime: 1.55 },
  'lifted-blacks-faded': { goldenTime: 1.55 },
  'highlight-rolloff': { goldenTime: 1.55 },
  'skin-tone-line': { goldenTime: 1.6 },
  'technicolor-three-strip': { goldenTime: 1.55 },
};

// ── 33 Bespoke High-Craft Color Demos ────────────────────────────────────────

export const DEMOS = {
  // 1. Complementary Contrast — 180° opposing blocks + vibrating seam & rotating axis wheel
  'complementary-tension': (ctx, w, h, t, state) => {
    const baseHue = state.pointer.inside
      ? state.pointer.x * 360
      : (212 + t * 24) % 360;
    const compHue = (baseHue + 180) % 360;

    const cLeft = hslToRgb(baseHue, 82, 46);
    const cLeftDeep = hslToRgb(baseHue, 78, 22);
    const cRight = hslToRgb(compHue, 88, 52);
    const cRightDeep = hslToRgb(compHue, 80, 28);

    const seamX = w * 0.5 + Math.sin(t * 2.2) * (state.pointer.inside ? 0 : 6);

    // Left opposing field with rich depth gradient
    const gL = ctx.createLinearGradient(0, 0, seamX, h);
    gL.addColorStop(0, rgbStr(cLeftDeep));
    gL.addColorStop(0.55, rgbStr(cLeft));
    gL.addColorStop(1, rgbStr(hslToRgb(baseHue, 86, 56)));
    ctx.fillStyle = gL;
    ctx.fillRect(0, 0, seamX + 1, h);

    // Right opposing field
    const gR = ctx.createLinearGradient(w, 0, seamX, h);
    gR.addColorStop(0, rgbStr(cRightDeep));
    gR.addColorStop(0.55, rgbStr(cRight));
    gR.addColorStop(1, rgbStr(hslToRgb(compHue, 92, 60)));
    ctx.fillStyle = gR;
    ctx.fillRect(seamX, 0, w - seamX, h);

    // Opposing geometric tension arcs leaning into the seam
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const arcR = Math.max(12, Math.min(w, h) * 0.34);
    const pulse = 1 + 0.05 * Math.sin(t * 3.8);
    const leftGlow = ctx.createRadialGradient(seamX - 6, h * 0.5, 4, seamX - 6, h * 0.5, arcR * pulse);
    leftGlow.addColorStop(0, rgbStr(cRight, 0.38));
    leftGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(0, 0, seamX, h);

    const rightGlow = ctx.createRadialGradient(seamX + 6, h * 0.5, 4, seamX + 6, h * 0.5, arcR * pulse);
    rightGlow.addColorStop(0, rgbStr(cLeft, 0.38));
    rightGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rightGlow;
    ctx.fillRect(seamX, 0, w - seamX, h);
    ctx.restore();

    // High-frequency micro-vibrating chromatic afterimage ripples at seam
    ctx.save();
    for (let i = -3; i <= 3; i++) {
      const vib = Math.sin(t * 14 + i * 1.3) * 2.2;
      const sx = seamX + i * 2.1 + vib;
      const alpha = (1 - Math.abs(i) / 4.2) * 0.42;
      ctx.strokeStyle = i % 2 === 0 ? rgbStr(cRight, alpha) : rgbStr(cLeft, alpha);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let y = 0; y <= h; y += 8) {
        const wave = Math.sin(y * 0.08 + t * 8 + i) * 1.8;
        if (y === 0) ctx.moveTo(sx + wave, y);
        else ctx.lineTo(sx + wave, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Central floating precision color wheel showing exact 180° diameter tension
    const wheelR = Math.max(22, Math.min(w, h) * (state.isCard ? 0.25 : 0.27));
    ctx.save();
    ctx.beginPath();
    ctx.arc(seamX, h * 0.5, wheelR + 6, 0, TWO_PI);
    ctx.fillStyle = 'rgba(14,13,12,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    drawColorWheel(ctx, seamX, h * 0.5, wheelR, [
      { angle: baseHue, label: `${Math.round(baseHue)}°` },
      { angle: compHue, label: `${Math.round(compHue)}°` },
    ], { innerRatio: 0.56, dark: true, showHarmonies: true });

    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'dark', alpha: 0.09, seed: 11 });
    drawVignette(ctx, w, h, 0.32);

    if (!state.isCard) {
      drawBadge(ctx, `ΔH = 180° · ${Math.round(baseHue)}° ↔ ${Math.round(compHue)}°`, w, h, true);
    }
  },

  // 2. Split-Complementary — Dynamic Y-arms on color wheel mapped to 3-band poster layout
  'split-complementary': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#151412';
    ctx.fillRect(0, 0, w, h);

    const spread = state.pointer.inside
      ? lerp(16, 54, state.pointer.x)
      : 30 + Math.sin(t * 1.25) * 14;
    const baseHue = state.pointer.inside
      ? (208 + (state.pointer.y - 0.5) * 160 + 360) % 360
      : (212 + t * 14) % 360;
    const armA = (baseHue + 180 - spread + 360) % 360;
    const armB = (baseHue + 180 + spread) % 360;

    const colMain = hslToRgb(baseHue, 68, 34);
    const colMainHi = hslToRgb(baseHue, 74, 48);
    const colA = hslToRgb(armA, 86, 58);
    const colB = hslToRgb(armB, 84, 56);

    // Right side: 3-tier editorial Swiss poster composition (62 / 24 / 14 balance)
    const px = w * 0.48;
    const py = h * 0.11;
    const pw = w * 0.45;
    const ph = h * 0.76;

    ctx.save();
    roundRect(ctx, px, py, pw, ph, 8);
    ctx.clip();

    const gMain = ctx.createLinearGradient(px, py, px + pw, py + ph);
    gMain.addColorStop(0, rgbStr(colMain));
    gMain.addColorStop(1, rgbStr(colMainHi));
    ctx.fillStyle = gMain;
    ctx.fillRect(px, py, pw, ph);

    // Split arm A sculpted diagonal band
    const shift = Math.sin(t * 1.6) * 5;
    ctx.fillStyle = rgbStr(colA);
    ctx.beginPath();
    ctx.moveTo(px, py + ph * 0.56 + shift);
    ctx.lineTo(px + pw, py + ph * 0.38 - shift);
    ctx.lineTo(px + pw, py + ph * 0.74);
    ctx.lineTo(px, py + ph * 0.84);
    ctx.closePath();
    ctx.fill();

    // Split arm B crisp accent circle + bottom ribbon
    ctx.fillStyle = rgbStr(colB);
    ctx.fillRect(px, py + ph * 0.82, pw, ph * 0.18);

    const orbR = Math.max(8, Math.min(pw, ph) * 0.21);
    ctx.beginPath();
    ctx.arc(px + pw * 0.68, py + ph * 0.28 + Math.cos(t * 1.8) * 3, orbR, 0, TWO_PI);
    ctx.fillStyle = rgbStr(colB);
    ctx.fill();

    // Editorial poster micro-lines
    ctx.fillStyle = 'rgba(250,246,238,0.82)';
    ctx.fillRect(px + 10, py + 12, pw * 0.34, 2.5);
    ctx.fillStyle = 'rgba(250,246,238,0.42)';
    ctx.fillRect(px + 10, py + 19, pw * 0.22, 1.8);
    ctx.restore();

    roundRect(ctx, px, py, pw, ph, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left side: dynamic color wheel with crisp Y-shaped split vector
    const cx = w * 0.25;
    const cy = h * 0.49;
    const wr = Math.max(24, Math.min(w * 0.2, h * 0.36));

    drawColorWheel(ctx, cx, cy, wr, [
      { angle: baseHue, color: rgbStr(colMainHi) },
      { angle: armA, color: rgbStr(colA) },
      { angle: armB, color: rgbStr(colB) },
    ], { innerRatio: 0.58, dark: true, showHarmonies: false });

    // Draw Y-chord inside the wheel
    const midR = wr * 0.79;
    const pBase = [cx + Math.cos((baseHue * Math.PI) / 180) * midR, cy + Math.sin((baseHue * Math.PI) / 180) * midR];
    const pA = [cx + Math.cos((armA * Math.PI) / 180) * midR, cy + Math.sin((armA * Math.PI) / 180) * midR];
    const pB = [cx + Math.cos((armB * Math.PI) / 180) * midR, cy + Math.sin((armB * Math.PI) / 180) * midR];

    ctx.save();
    ctx.strokeStyle = 'rgba(250,246,238,0.88)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pBase[0], pBase[1]);
    ctx.lineTo(cx, cy);
    ctx.lineTo(pA[0], pA[1]);
    ctx.moveTo(cx, cy);
    ctx.lineTo(pB[0], pB[1]);
    ctx.stroke();
    ctx.fillStyle = '#f8f4ec';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'dark', alpha: 0.08, seed: 22 });
    if (!state.isCard) {
      drawBadge(ctx, `Y-SPLIT ±${Math.round(spread)}°`, w, h, true);
    }
  },

  // 3. Analogous Color Harmony — 5 layered sunset mountain ridge waves + hue sector arc
  'analogous-harmony': (ctx, w, h, t, state) => {
    const span = state.pointer.inside
      ? lerp(28, 120, state.pointer.x)
      : 68 + Math.sin(t * 0.95) * 28;
    const centerHue = state.pointer.inside
      ? lerp(10, 210, state.pointer.y)
      : (24 + Math.sin(t * 0.42) * 18 + 360) % 360;

    // Sky glow matching lightest analogous edge
    const skyHueTop = (centerHue + span * 0.55) % 360;
    const skyHueBot = (centerHue + span * 0.25) % 360;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    skyGrad.addColorStop(0, rgbStr(hslToRgb(skyHueTop, 62, 86)));
    skyGrad.addColorStop(0.55, rgbStr(hslToRgb(skyHueBot, 76, 74)));
    skyGrad.addColorStop(1, rgbStr(hslToRgb(centerHue, 74, 58)));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle glowing sun disc nestled behind distant ridges
    const sunX = w * 0.7 + Math.cos(t * 0.5) * 10;
    const sunY = h * 0.26 + Math.sin(t * 0.65) * 4;
    const sunR = Math.max(12, Math.min(w, h) * 0.13);
    const sunG = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, sunR * 2.4);
    sunG.addColorStop(0, 'rgba(255, 250, 232, 0.92)');
    sunG.addColorStop(0.45, rgbStr(hslToRgb((centerHue + span * 0.4) % 360, 90, 76), 0.45));
    sunG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.4, 0, TWO_PI);
    ctx.fill();

    // 5 breathing layered analogous mountain ridges (far -> near)
    const layers = 5;
    for (let i = 0; i < layers; i++) {
      const frac = i / (layers - 1); // 0 = far, 1 = near
      const hue = (centerHue + (0.5 - frac) * span + 360) % 360;
      const sat = lerp(52, 76, frac);
      const lit = lerp(66, 17, frac);
      const baseY = h * lerp(0.36, 0.82, frac);
      const amp = h * lerp(0.055, 0.085, frac);
      const speed = (0.45 + frac * 0.55) * (i % 2 === 0 ? 1 : -1);

      const ridgeGrad = ctx.createLinearGradient(0, baseY - amp, 0, h);
      ridgeGrad.addColorStop(0, rgbStr(hslToRgb(hue, sat + 6, Math.min(82, lit + 9))));
      ridgeGrad.addColorStop(0.55, rgbStr(hslToRgb(hue, sat, lit)));
      ridgeGrad.addColorStop(1, rgbStr(hslToRgb(hue, sat, Math.max(8, lit - 8))));

      ctx.fillStyle = ridgeGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) {
        const nx = x / w;
        const y =
          baseY +
          Math.sin(nx * (3.2 + i * 0.7) + t * speed + i * 1.9) * amp +
          Math.cos(nx * (6.5 + i * 0.5) - t * speed * 0.7 + i) * (amp * 0.34);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Delicate atmospheric mist rim along ridge crest
      ctx.strokeStyle = rgbStr(hslToRgb((hue + 12) % 360, 75, Math.min(92, lit + 22)), 0.34);
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Top-right minimalist hue-sector arc compass
    const gx = w - 28;
    const gy = 28;
    const gr = 17;
    ctx.save();
    ctx.beginPath();
    ctx.arc(gx, gy, gr + 3, 0, TWO_PI);
    ctx.fillStyle = 'rgba(18,16,14,0.68)';
    ctx.fill();
    for (let i = 0; i < 36; i++) {
      const a0 = (i / 36) * TWO_PI;
      const a1 = ((i + 1) / 36) * TWO_PI;
      ctx.strokeStyle = `hsla(${(i * 10)}, 75%, 55%, 0.32)`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 2, a0, a1);
      ctx.stroke();
    }
    const aStart = ((centerHue - span * 0.5) * Math.PI) / 180;
    const aEnd = ((centerHue + span * 0.5) * Math.PI) / 180;
    ctx.strokeStyle = '#fff9ed';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(gx, gy, gr - 2, aStart, aEnd);
    ctx.stroke();
    ctx.restore();

    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.14, seed: 33 });
    if (!state.isCard) {
      drawBadge(ctx, `ANALOGOUS SPAN ${Math.round(span)}°`, w, h, true);
    }
  },

  // 4. Triadic Balance — Inscribed equilateral triangle + 3 floating forms showing dominance vs equal harshness
  'triadic-balance': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#141312';
    ctx.fillRect(0, 0, w, h);

    // dominance = 0 -> harsh equal 33/33/33; dominance = 1 -> harmonious 65/25/10
    const dom = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.48 * Math.sin(t * 0.95);
    const rotHue = (218 + t * 14) % 360;
    const h1 = rotHue;
    const h2 = (rotHue + 120) % 360;
    const h3 = (rotHue + 240) % 360;

    // Equal split = all high sat & equal size; balanced = dominant muted, secondary mid, accent small vivid
    const s1 = lerp(92, 42, dom);
    const l1 = lerp(52, 34, dom);
    const s2 = lerp(92, 62, dom);
    const l2 = lerp(52, 54, dom);
    const s3 = lerp(92, 92, dom);
    const l3 = lerp(52, 58, dom);

    const p1 = Math.round(lerp(34, 65, dom));
    const p2 = Math.round(lerp(33, 25, dom));
    const p3 = 100 - p1 - p2;

    const c1 = hslToRgb(h1, s1, l1);
    const c2 = hslToRgb(h2, s2, l2);
    const c3 = hslToRgb(h3, s3, l3);

    // Right studio stage: 3 floating geometric forms driven by dominance ratio
    const sx = w * 0.47;
    const sy = h * 0.1;
    const sw = w * 0.47;
    const sh = h * 0.78;
    ctx.save();
    roundRect(ctx, sx, sy, sw, sh, 8);
    ctx.clip();
    ctx.fillStyle = rgbStr(mixRgb(c1, [18, 18, 22], lerp(0.72, 0.18, dom)));
    ctx.fillRect(sx, sy, sw, sh);

    // Subtle studio floor shadow
    const flGrad = ctx.createLinearGradient(sx, sy + sh * 0.6, sx, sy + sh);
    flGrad.addColorStop(0, 'rgba(0,0,0,0)');
    flGrad.addColorStop(1, 'rgba(6,6,8,0.45)');
    ctx.fillStyle = flGrad;
    ctx.fillRect(sx, sy + sh * 0.6, sw, sh * 0.4);

    // Shape 1: Dominant arch/monolith
    const w1 = sw * lerp(0.32, 0.62, dom);
    const h1b = sh * lerp(0.46, 0.76, dom);
    const x1 = sx + sw * 0.08;
    const y1 = sy + sh * 0.88 - h1b + Math.sin(t * 1.4) * 3;
    roundRect(ctx, x1, y1, w1, h1b, [w1 * 0.48, w1 * 0.48, 4, 4]);
    ctx.fillStyle = rgbStr(c1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Shape 2: Secondary floating rounded prism
    const r2 = Math.max(9, Math.min(sw, sh) * lerp(0.24, 0.19, dom));
    const x2 = sx + sw * lerp(0.56, 0.66, dom);
    const y2 = sy + sh * 0.56 + Math.cos(t * 1.7 + 1) * 4;
    ctx.save();
    ctx.translate(x2, y2);
    ctx.rotate(Math.sin(t * 0.9) * 0.16);
    roundRect(ctx, -r2, -r2, r2 * 2, r2 * 2, 6);
    ctx.fillStyle = rgbStr(c2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.stroke();
    ctx.restore();

    // Shape 3: Accent glowing sphere (small & electric when balanced, loud & big when equal)
    const r3 = Math.max(6, Math.min(sw, sh) * lerp(0.22, 0.11, dom));
    const x3 = sx + sw * lerp(0.78, 0.76, dom);
    const y3 = sy + sh * 0.3 + Math.sin(t * 2.1 + 2.2) * 4;
    drawSpherePBR(ctx, x3, y3, r3, {
      albedo: rgbStr(c3),
      roughness: 0.28,
      metallic: 0.12,
      fresnel: 0.5,
      castShadow: false,
    });
    ctx.restore();

    roundRect(ctx, sx, sy, sw, sh, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left: precision color wheel with inscribed equilateral triangle
    const cx = w * 0.24;
    const cy = h * 0.48;
    const wr = Math.max(24, Math.min(w * 0.19, h * 0.35));
    drawColorWheel(ctx, cx, cy, wr, [
      { angle: h1, color: rgbStr(c1) },
      { angle: h2, color: rgbStr(c2) },
      { angle: h3, color: rgbStr(c3) },
    ], { innerRatio: 0.58, dark: true, showHarmonies: true });

    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'dark', alpha: 0.08, seed: 44 });
    if (!state.isCard) {
      const modeTag = dom > 0.6 ? 'BALANCED' : dom < 0.35 ? 'HARSH EQUAL' : 'SHIFTING';
      drawBadge(ctx, `${p1}/${p2}/${p3} · ${modeTag}`, w, h, true);
    }
  },

  // 5. Monochromatic Value Ladder — Folded origami architecture in 1 hue + 7-step value ladder
  'monochromatic-depth': (ctx, w, h, t, state) => {
    const hue = state.pointer.inside
      ? state.pointer.x * 360
      : (206 + t * 20) % 360;

    // Atmospheric backdrop (Step 7 -> Step 5)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, rgbStr(hslToRgb(hue, 32, 90)));
    bgGrad.addColorStop(0.65, rgbStr(hslToRgb(hue, 36, 74)));
    bgGrad.addColorStop(1, rgbStr(hslToRgb(hue, 42, 48)));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Volumetric mist shaft from top-left
    drawVolumetricRays(ctx, w * 0.18, -10, w, h, {
      color: rgbStr(hslToRgb(hue, 45, 92)),
      alpha: 0.26,
      rayCount: 5,
      t,
      dustCount: 10,
    });

    // Folded origami architectural towers (3 depth planes, strict value separation)
    const buildings = [
      // Far plane (high value, low chroma)
      { x: 0.14, w: 0.14, h: 0.56, vL: 76, vR: 64, sat: 28, sway: 0.3 },
      { x: 0.54, w: 0.18, h: 0.64, vL: 72, vR: 58, sat: 32, sway: 0.4 },
      { x: 0.72, w: 0.13, h: 0.46, vL: 78, vR: 66, sat: 26, sway: 0.2 },
      // Mid plane
      { x: 0.24, w: 0.18, h: 0.62, vL: 54, vR: 38, sat: 44, sway: 0.7 },
      { x: 0.44, w: 0.17, h: 0.52, vL: 48, vR: 32, sat: 48, sway: 0.8 },
      { x: 0.64, w: 0.16, h: 0.56, vL: 52, vR: 36, sat: 46, sway: 0.6 },
      // Near foreground origami spires (deepest value)
      { x: 0.06, w: 0.20, h: 0.44, vL: 30, vR: 15, sat: 52, sway: 1.0 },
      { x: 0.34, w: 0.19, h: 0.38, vL: 26, vR: 12, sat: 54, sway: 1.1 },
      { x: 0.56, w: 0.21, h: 0.34, vL: 22, vR: 10, sat: 56, sway: 1.2 },
    ];

    const drift = Math.sin(t * 0.85) * 6;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const bx = b.x * w + drift * (b.sway - 0.5);
      const bw = b.w * w;
      const bh = b.h * h;
      const peakX = bx + bw * 0.46;
      const peakY = h - bh + Math.sin(t * 1.2 + i) * 2;

      // Left sunlit facet
      ctx.fillStyle = rgbStr(hslToRgb(hue, b.sat, b.vL));
      ctx.beginPath();
      ctx.moveTo(bx, h);
      ctx.lineTo(bx, peakY + bh * 0.14);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(peakX, h);
      ctx.closePath();
      ctx.fill();

      // Right shaded facet
      ctx.fillStyle = rgbStr(hslToRgb(hue, b.sat + 6, b.vR));
      ctx.beginPath();
      ctx.moveTo(peakX, h);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(bx + bw, peakY + bh * 0.18);
      ctx.lineTo(bx + bw, h);
      ctx.closePath();
      ctx.fill();

      // Crisp fold ridge highlight
      ctx.strokeStyle = rgbStr(hslToRgb(hue, 30, Math.min(95, b.vL + 16)), 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX, h);
      ctx.stroke();
    }

    // Right-edge 7-step Value Ladder swatches
    const swW = state.isCard ? 12 : 16;
    const swX = w - swW - 10;
    const topY = 14;
    const stepH = (h - 28) / 7;
    const ladderVals = [90, 76, 62, 48, 34, 21, 10];
    for (let i = 0; i < 7; i++) {
      roundRect(ctx, swX, topY + i * stepH + 1, swW, stepH - 2, 2.5);
      ctx.fillStyle = rgbStr(hslToRgb(hue, lerp(25, 56, i / 6), ladderVals[i]));
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.32)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.13, seed: 55 });
    if (!state.isCard) {
      drawBadge(ctx, `SINGLE HUE ${Math.round(hue)}° · 7 VALUE STEPS`, w, h, true);
    }
  },

  // 6. Achromatic Accent Pop — Monochrome rainy street + single vivid umbrella following pointer
  'achromatic-accent': (ctx, w, h, t, state) => {
    const palette = [
      { name: 'VERMILION', rgb: [232, 48, 42], hi: [255, 118, 96] },
      { name: 'CADMIUM YELLOW', rgb: [246, 198, 28], hi: [255, 236, 132] },
      { name: 'COBALT CYAN', rgb: [24, 178, 238], hi: [128, 224, 255] },
    ];
    const pick = palette[Math.abs(state.clickCount || 0) % palette.length];

    // Desaturated silver-halide rainy city backdrop
    drawCityNightScene(ctx, w, h, t, {
      skyTop: [22, 22, 24],
      skyBot: [64, 64, 68],
      buildingCol: [34, 34, 36],
      windowWarm: [215, 215, 218],
      windowCool: [165, 165, 170],
      roadCol: [26, 26, 28],
      accentGlow: [210, 210, 214],
      shadowTint: [42, 42, 46],
      contrast: 1.18,
      saturation: 0,
      figureWarm: false,
    });

    const horizon = h * 0.64;

    // Background monochrome umbrellas passing by
    const crowd = [
      { x: 0.18, y: 0.72, s: 0.72, spd: 8 },
      { x: 0.36, y: 0.69, s: 0.62, spd: -6 },
      { x: 0.76, y: 0.73, s: 0.78, spd: -9 },
      { x: 0.88, y: 0.68, s: 0.56, spd: 5 },
    ];
    for (let i = 0; i < crowd.length; i++) {
      const c = crowd[i];
      const ux = ((c.x * w + t * c.spd) % (w + 40) + (w + 40)) % (w + 40) - 20;
      const uy = c.y * h;
      const ur = 18 * c.s;
      ctx.fillStyle = 'rgba(20,20,22,0.86)';
      ctx.fillRect(ux - 2.5 * c.s, uy, 5 * c.s, 22 * c.s);
      ctx.beginPath();
      ctx.arc(ux, uy, ur, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#404044' : '#58585e';
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,220,224,0.28)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Hero vivid accent umbrella steered by pointer or graceful stroll
    const heroX = state.pointer.inside
      ? clamp(state.pointer.x, 0.14, 0.86) * w
      : w * (0.52 + 0.24 * Math.sin(t * 0.75));
    const heroY = state.pointer.inside
      ? clamp(state.pointer.y, 0.42, 0.78) * h
      : h * 0.69 + Math.sin(t * 2.4) * 2.5;
    const ur = Math.max(18, Math.min(w, h) * 0.17);

    // Colored puddle reflection below the hero umbrella
    const refGrad = ctx.createRadialGradient(heroX, Math.min(h - 6, heroY + ur * 1.45), 2, heroX, Math.min(h - 6, heroY + ur * 1.45), ur * 1.45);
    refGrad.addColorStop(0, rgbStr(pick.rgb, 0.48));
    refGrad.addColorStop(0.55, rgbStr(pick.rgb, 0.14));
    refGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = refGrad;
    ctx.fillRect(heroX - ur * 1.6, horizon, ur * 3.2, h - horizon);

    // Hero coat silhouette
    ctx.fillStyle = '#131315';
    ctx.beginPath();
    ctx.moveTo(heroX - ur * 0.28, heroY + ur * 1.25);
    ctx.lineTo(heroX - ur * 0.14, heroY + 2);
    ctx.lineTo(heroX + ur * 0.14, heroY + 2);
    ctx.lineTo(heroX + ur * 0.28, heroY + ur * 1.25);
    ctx.closePath();
    ctx.fill();

    // Umbrella dome with rich specular highlight
    const uGrad = ctx.createRadialGradient(heroX - ur * 0.3, heroY - ur * 0.55, 2, heroX, heroY, ur);
    uGrad.addColorStop(0, rgbStr(pick.hi));
    uGrad.addColorStop(0.52, rgbStr(pick.rgb));
    uGrad.addColorStop(1, rgbStr(mixRgb(pick.rgb, [18, 12, 12], 0.55)));
    ctx.fillStyle = uGrad;
    ctx.beginPath();
    ctx.arc(heroX, heroY, ur, Math.PI, 0);
    // Scalloped umbrella edge
    const ribs = 4;
    for (let i = ribs - 1; i >= 0; i--) {
      const rx0 = heroX - ur + ((i + 1) / ribs) * ur * 2;
      const rx1 = heroX - ur + (i / ribs) * ur * 2;
      ctx.quadraticCurveTo((rx0 + rx1) * 0.5, heroY - ur * 0.14, rx1, heroY);
    }
    ctx.closePath();
    ctx.fill();

    // Subtle rain streaks
    const rng = mulberry32(606);
    ctx.strokeStyle = 'rgba(235,235,240,0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < 42; i++) {
      const rx = ((rng() * w + t * 22) % w);
      const ry = ((rng() * h + t * (140 + (i % 5) * 28)) % h);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 2.5, ry + 11);
    }
    ctx.stroke();

    drawFilmGrain(ctx, w, h, t, 0.08, { monochrome: true });
    drawVignette(ctx, w, h, 0.42);
    if (!state.isCard) {
      drawBadge(ctx, `ACCENT: ${pick.name} · CLICK TO CYCLE`, w, h, true);
    }
  },

  // 7. Warm-Cool Temperature Contrast — Amber indoor lamp vs cobalt snowy night window + Kelvin scale
  'warm-cool-contrast': (ctx, w, h, t, state) => {
    const gap = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.55 + 0.4 * Math.sin(t * 0.9);
    const warmK = Math.round(lerp(5200, 2200, gap));
    const coolK = Math.round(lerp(5600, 9600, gap));
    const warmCol = kelvinToRgb(warmK);
    const coolCol = kelvinToRgb(coolK);

    // Interior warm wall backdrop
    const wallGrad = ctx.createRadialGradient(w * 0.78, h * 0.52, 8, w * 0.72, h * 0.5, w * 0.78);
    wallGrad.addColorStop(0, rgbStr(mixRgb(warmCol, [255, 220, 165], 0.35)));
    wallGrad.addColorStop(0.45, rgbStr(mixRgb(warmCol, [48, 28, 16], 0.58)));
    wallGrad.addColorStop(1, rgbStr(mixRgb(warmCol, [18, 13, 10], 0.86)));
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);

    // Window pane opening to cobalt snowy twilight (left-center)
    const wx = w * 0.08;
    const wy = h * 0.1;
    const ww = w * 0.48;
    const wh = h * 0.68;

    ctx.save();
    roundRect(ctx, wx, wy, ww, wh, 4);
    ctx.clip();

    const nightTop = mixRgb(coolCol, [10, 22, 48], 0.72);
    const nightBot = mixRgb(coolCol, [28, 62, 112], 0.45);
    const nGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    nGrad.addColorStop(0, rgbStr(nightTop));
    nGrad.addColorStop(1, rgbStr(nightBot));
    ctx.fillStyle = nGrad;
    ctx.fillRect(wx, wy, ww, wh);

    // Distant pine silhouettes & snowy roof
    ctx.fillStyle = rgbStr(mixRgb(coolCol, [8, 16, 32], 0.82));
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx, wy + wh * 0.74);
    ctx.lineTo(wx + ww * 0.25, wy + wh * 0.58);
    ctx.lineTo(wx + ww * 0.46, wy + wh * 0.72);
    ctx.lineTo(wx + ww * 0.76, wy + wh * 0.62);
    ctx.lineTo(wx + ww, wy + wh * 0.75);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    ctx.fill();

    // Falling winter snow drifting across the cold glass
    const rng = mulberry32(707);
    for (let i = 0; i < 36; i++) {
      const sx = wx + ((rng() * ww + Math.sin(t * 0.9 + i) * 14 + ww) % ww);
      const sy = wy + ((rng() * wh + t * (18 + (i % 4) * 9)) % wh);
      const sr = 0.9 + rng() * 1.9;
      ctx.fillStyle = rgbStr(mixRgb(coolCol, [240, 248, 255], 0.72), 0.75);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TWO_PI);
      ctx.fill();
    }

    // Frosty cool reflection on glass
    const glassG = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
    glassG.addColorStop(0, rgbStr(coolCol, 0.22));
    glassG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glassG;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.restore();

    // Wooden window muntins & sill catching warm lamp light on right edges
    ctx.strokeStyle = '#241811';
    ctx.lineWidth = 5;
    roundRect(ctx, wx, wy, ww, wh, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy);
    ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.52);
    ctx.lineTo(wx + ww, wy + wh * 0.52);
    ctx.stroke();

    // Warm catchlight on right side of window frame
    ctx.strokeStyle = rgbStr(warmCol, 0.75);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(wx + ww + 2, wy + 2);
    ctx.lineTo(wx + ww + 2, wy + wh - 2);
    ctx.stroke();

    // Right side: Cozy table lamp silhouette + glowing amber shade & warm pool
    const lx = w * 0.77;
    const ly = h * 0.44;
    const cone = ctx.createRadialGradient(lx, ly + 8, 4, lx, ly + 22, w * 0.34);
    cone.addColorStop(0, rgbStr(mixRgb(warmCol, [255, 245, 220], 0.5), 0.85));
    cone.addColorStop(0.45, rgbStr(warmCol, 0.36));
    cone.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cone;
    ctx.fillRect(w * 0.45, 0, w * 0.55, h);

    // Lamp stem & base
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(lx - 2.5, ly + 10, 5, h * 0.34);
    roundRect(ctx, lx - 16, ly + h * 0.34 + 6, 32, 6, 3);
    ctx.fill();

    // Lamp shade
    ctx.beginPath();
    ctx.moveTo(lx - 15, ly - 16);
    ctx.lineTo(lx + 15, ly - 16);
    ctx.lineTo(lx + 24, ly + 12);
    ctx.lineTo(lx - 24, ly + 12);
    ctx.closePath();
    const shadeG = ctx.createLinearGradient(lx, ly - 16, lx, ly + 12);
    shadeG.addColorStop(0, rgbStr(mixRgb(warmCol, [255, 236, 196], 0.45)));
    shadeG.addColorStop(1, rgbStr(warmCol));
    ctx.fillStyle = shadeG;
    ctx.fill();

    // Bottom Kelvin temperature scale bar
    if (!state.isCard) {
      const bx = w * 0.08;
      const bw = w * 0.84;
      const by = h - 22;
      const kGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
      kGrad.addColorStop(0, rgbStr(kelvinToRgb(2200)));
      kGrad.addColorStop(0.5, '#f6efe4');
      kGrad.addColorStop(1, rgbStr(kelvinToRgb(9600)));
      roundRect(ctx, bx, by, bw, 5, 2.5);
      ctx.fillStyle = kGrad;
      ctx.fill();
      drawEditorialLabel(ctx, `IN ${warmK}K`, bx, by - 12, { fontSize: 8.5, accent: rgbStr(warmCol) });
      drawEditorialLabel(ctx, `OUT ${coolK}K`, bx + bw, by - 12, { align: 'right', fontSize: 8.5, accent: rgbStr(coolCol) });
    }
    drawFilmGrain(ctx, w, h, t, 0.06, { monochrome: true });
  },

  // 8. Hue Shifting in Shading — Left muddy B/W shaded sphere vs Right vibrant warm-highlight/cool-shadow sphere
  'hue-shifting': (ctx, w, h, t, state) => {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#18161a');
    bgGrad.addColorStop(1, '#100f12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle studio floor horizon
    ctx.fillStyle = '#1d1b20';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();

    const lightAngle = state.pointer.inside
      ? Math.atan2(state.pointer.y - 0.5, state.pointer.x - 0.5)
      : -Math.PI * 0.72 + Math.sin(t * 1.1) * 0.45;
    const lx = Math.cos(lightAngle);
    const ly = Math.sin(lightAngle);

    const r = Math.max(22, Math.min(w * 0.19, h * 0.31));
    const cy = h * 0.47;
    const xL = w * 0.28;
    const xR = w * 0.72;

    // Helper: draw custom sphere with explicit highlight / mid / shadow colors
    const drawSphereCustom = (cx, hiRgb, midRgb, shdRgb, bounceRgb) => {
      // Floor cast shadow
      ctx.save();
      ctx.translate(cx - lx * r * 0.35, cy + r * 0.96);
      ctx.scale(1, 0.24);
      const sg = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.05);
      sg.addColorStop(0, rgbStr(mixRgb(shdRgb, [4, 4, 6], 0.7), 0.65));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TWO_PI);
      ctx.clip();

      const gx = cx + lx * r * 0.45;
      const gy = cy + ly * r * 0.45;
      const grad = ctx.createRadialGradient(gx, gy, r * 0.06, cx - lx * r * 0.12, cy - ly * r * 0.12, r * 1.32);
      grad.addColorStop(0, rgbStr(hiRgb));
      grad.addColorStop(0.45, rgbStr(midRgb));
      grad.addColorStop(0.82, rgbStr(shdRgb));
      grad.addColorStop(1, rgbStr(bounceRgb));
      ctx.fillStyle = grad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      // Opposite rim bounce light
      const bx = cx - lx * r * 0.75;
      const by = cy - ly * r * 0.75;
      const bGrad = ctx.createRadialGradient(bx, by, 2, bx, by, r * 0.75);
      bGrad.addColorStop(0, rgbStr(bounceRgb, 0.58));
      bGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TWO_PI);
      ctx.stroke();
    };

    // Left sphere: pure +White / +Black (same hue 22°, desaturated muddy shadow & chalky highlight)
    drawSphereCustom(
      xL,
      hslToRgb(22, 42, 82),
      hslToRgb(22, 68, 52),
      hslToRgb(22, 26, 20),
      hslToRgb(22, 18, 28)
    );

    // Right sphere: Hue-shifted! Highlight shifts toward warm yellow (46°), mid vivid orange (20°), shadow shifts to luminous cool violet (288°), bounce cerulean-lavender (252°)
    drawSphereCustom(
      xR,
      hslToRgb(48, 96, 78),
      hslToRgb(18, 92, 54),
      hslToRgb(294, 62, 26),
      hslToRgb(248, 68, 46)
    );

    // Center comparison divider
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.14);
    ctx.lineTo(w * 0.5, h * 0.84);
    ctx.stroke();
    ctx.setLineDash([]);

    // Swatch ribbons under each sphere showing the shading ramp
    const drawRamp = (cx, colors) => {
      const sw = 14;
      const startX = cx - (colors.length * sw) / 2;
      const ry = cy + r + 14;
      for (let i = 0; i < colors.length; i++) {
        ctx.fillStyle = rgbStr(colors[i]);
        ctx.fillRect(startX + i * sw, ry, sw - 1, 7);
      }
    };
    drawRamp(xL, [hslToRgb(22, 42, 82), hslToRgb(22, 68, 52), hslToRgb(22, 34, 30), hslToRgb(22, 22, 16)]);
    drawRamp(xR, [hslToRgb(48, 96, 78), hslToRgb(18, 92, 54), hslToRgb(336, 72, 38), hslToRgb(282, 62, 24)]);

    if (!state.isCard) {
      drawEditorialLabel(ctx, 'NO SHIFT (B/W)', xL, 12, { align: 'center', fontSize: 8.5, pill: true });
      drawEditorialLabel(ctx, 'HUE SHIFTED', xR, 12, { align: 'center', fontSize: 8.5, pill: true, accent: '#f59e0b' });
    }
    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'dark', alpha: 0.08, seed: 88 });
  },

  // 9. Value Grouping — Complex landscape on left vs crisp 4-value massing skeleton on right
  'value-grouping': (ctx, w, h, t, state) => {
    const wipeX = state.pointer.down
      ? 0
      : state.pointer.inside
        ? clamp(state.pointer.x, 0.05, 0.95) * w
        : w * (0.5 + 0.30 * Math.sin((t - 1.55) * 0.95));

    const drawLandscape = (grouped) => {
      // 4 crisp value steps when grouped: #edeae2 (white), #aba8a0 (light gray), #4d4b48 (dark gray), #171615 (black)
      const skyTop = grouped ? '#ebe8e0' : '#7eb6dc';
      const skyBot = grouped ? '#ebe8e0' : '#f4d9b5';
      const cloudCol = grouped ? '#ebe8e0' : '#fff7eb';
      const farMtn = grouped ? '#aaa79f' : '#6c84a4';
      const midMtn = grouped ? '#4d4b48' : '#3d6356';
      const lake = grouped ? '#aaa79f' : '#5e88a3';
      const fgHill = grouped ? '#171615' : '#243528';
      const treeCol = grouped ? '#171615' : '#1b2b1e';

      const skyG = ctx.createLinearGradient(0, 0, 0, h * 0.56);
      skyG.addColorStop(0, skyTop);
      skyG.addColorStop(1, skyBot);
      ctx.fillStyle = skyG;
      ctx.fillRect(0, 0, w, h * 0.6);

      // Soft drifting clouds (in full color, noisy; in grouped, merged into Value 4 sky mass)
      if (!grouped) {
        const shift = Math.sin(t * 0.45) * 8;
        ctx.fillStyle = cloudCol;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(w * (0.2 + i * 0.22) + shift, h * (0.18 + (i % 2) * 0.07), 28, 10, 0, 0, TWO_PI);
          ctx.fill();
        }
      }

      // Far mountain range (Value 3)
      ctx.fillStyle = farMtn;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62);
      ctx.lineTo(0, h * 0.44);
      ctx.lineTo(w * 0.18, h * 0.32);
      ctx.lineTo(w * 0.38, h * 0.45);
      ctx.lineTo(w * 0.62, h * 0.28);
      ctx.lineTo(w * 0.85, h * 0.42);
      ctx.lineTo(w, h * 0.34);
      ctx.lineTo(w, h * 0.62);
      ctx.closePath();
      ctx.fill();

      // Midground sunlit ridges & valley (Value 2)
      ctx.fillStyle = midMtn;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.72);
      ctx.lineTo(0, h * 0.54);
      ctx.quadraticCurveTo(w * 0.25, h * 0.42, w * 0.52, h * 0.58);
      ctx.quadraticCurveTo(w * 0.76, h * 0.45, w, h * 0.55);
      ctx.lineTo(w, h * 0.72);
      ctx.closePath();
      ctx.fill();

      // Lake reflection band (Value 3)
      ctx.fillStyle = lake;
      ctx.fillRect(0, h * 0.64, w, h * 0.16);
      if (!grouped) {
        ctx.strokeStyle = 'rgba(255,244,224,0.38)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 6; i++) {
          const ry = h * (0.67 + i * 0.02);
          ctx.beginPath();
          ctx.moveTo(w * 0.25 + Math.sin(t + i) * 6, ry);
          ctx.lineTo(w * 0.72 + Math.sin(t + i) * 6, ry);
          ctx.stroke();
        }
      }

      // Foreground dark bank & pine silhouettes (Value 1)
      ctx.fillStyle = fgHill;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.74);
      ctx.quadraticCurveTo(w * 0.3, h * 0.84, w * 0.62, h * 0.78);
      ctx.quadraticCurveTo(w * 0.86, h * 0.72, w, h * 0.77);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      const pines = [0.1, 0.16, 0.22, 0.78, 0.86, 0.92];
      ctx.fillStyle = treeCol;
      for (let i = 0; i < pines.length; i++) {
        const px = pines[i] * w;
        const ph = h * (0.16 + (i % 3) * 0.05);
        const py = h * 0.82 - ph;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 10, py + ph);
        ctx.lineTo(px + 10, py + ph);
        ctx.closePath();
        ctx.fill();
      }
    };

    // Left: Full-color detailed scene
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, wipeX, h);
    ctx.clip();
    drawLandscape(false);
    ctx.restore();

    // Right: 4-Value grouped massing
    ctx.save();
    ctx.beginPath();
    ctx.rect(wipeX, 0, w - wipeX, h);
    ctx.clip();
    drawLandscape(true);
    ctx.restore();

    if (wipeX > 2) {
      drawWipeHandle(ctx, wipeX, h, 'ORIGINAL', '4-VALUE MASS', state.isCard, w);
    }

    // Bottom-left 4-value key strip
    if (!state.isCard) {
      const cols = ['#171615', '#4d4b48', '#aaa79f', '#ebe8e0'];
      for (let i = 0; i < 4; i++) {
        roundRect(ctx, 10 + i * 16, h - 22, 13, 12, 2);
        ctx.fillStyle = cols[i];
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.1, seed: 99 });
  },

  // 10. Chroma Hierarchy — Floating bubbles: focal bubble surges in chroma while others recede to low-chroma grays
  'chroma-hierarchy': (ctx, w, h, t, state) => {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#222120');
    bg.addColorStop(1, '#121110');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const focusX = state.pointer.inside
      ? state.pointer.x * w
      : w * (0.5 + 0.28 * Math.sin(t * 0.72));
    const focusY = state.pointer.inside
      ? state.pointer.y * h
      : h * (0.5 + 0.2 * Math.cos(t * 0.95));

    const rng = mulberry32(1010);
    const bubbles = [];
    for (let i = 0; i < 15; i++) {
      const bx0 = (0.1 + rng() * 0.8) * w;
      const by0 = (0.14 + rng() * 0.72) * h;
      const br = lerp(10, 26, rng()) * (Math.min(w, h) / 220);
      const hue = (i * 37 + 12) % 360;
      const bx = bx0 + Math.sin(t * (0.6 + (i % 4) * 0.18) + i * 2.1) * 10;
      const by = by0 + Math.cos(t * (0.5 + (i % 3) * 0.22) + i * 1.7) * 8;
      const dist = Math.hypot(bx - focusX, by - focusY);
      bubbles.push({ bx, by, br: Math.max(6, br), hue, dist, idx: i });
    }

    // Sort so highest-chroma focal bubble renders cleanly in front
    bubbles.sort((a, b) => b.dist - a.dist);
    const minDist = bubbles[bubbles.length - 1]?.dist ?? 0;

    for (const b of bubbles) {
      const proximity = clamp(1 - (b.dist - minDist) / (Math.min(w, h) * 0.42), 0, 1);
      const focusBoost = Math.pow(proximity, 2.2);
      const sat = lerp(9, 94, focusBoost);
      const lit = lerp(40, 56, focusBoost);
      const r = b.br * (1 + focusBoost * 0.24);
      const col = hslToRgb(b.hue, sat, lit);
      const hiCol = hslToRgb((b.hue + 14) % 360, Math.min(100, sat + 6), Math.min(86, lit + 24));

      // Luminous aura only around focal hero bubble
      if (focusBoost > 0.35) {
        const aura = ctx.createRadialGradient(b.bx, b.by, r * 0.3, b.bx, b.by, r * 2.1);
        aura.addColorStop(0, rgbStr(col, 0.38 * focusBoost));
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(b.bx, b.by, r * 2.1, 0, TWO_PI);
        ctx.fill();
      }

      const g = ctx.createRadialGradient(b.bx - r * 0.32, b.by - r * 0.32, r * 0.08, b.bx, b.by, r);
      g.addColorStop(0, rgbStr(hiCol, 0.95));
      g.addColorStop(0.55, rgbStr(col, 0.88));
      g.addColorStop(1, rgbStr(hslToRgb(b.hue, sat * 0.7, lit * 0.42), 0.92));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.bx, b.by, r, 0, TWO_PI);
      ctx.fill();

      // Delicate specular highlight arc
      ctx.strokeStyle = `rgba(255,255,255,${(0.14 + focusBoost * 0.48).toFixed(2)})`;
      ctx.lineWidth = focusBoost > 0.6 ? 1.4 : 0.8;
      ctx.stroke();
    }

    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'dark', alpha: 0.07, seed: 101 });
    if (!state.isCard) {
      drawBadge(ctx, 'HERO CHROMA 94% · BG MUTED 9%', w, h, true);
    }
  },

  // 11. Tonal Key (High/Mid/Low Key) — Still life left + live shifting luminance histogram right
  'tonal-key': (ctx, w, h, t, state) => {
    // key = 0 -> Low Key (dark dramatic), 0.5 -> Mid Key, 1 -> High Key (airy bright)
    const key = state.pointer.inside
      ? clamp(1 - state.pointer.y, 0, 1)
      : 0.5 + 0.46 * Math.sin(t * 0.85);

    const splitX = w * 0.58;

    // Left scene: Ceramic vase & pear still life smoothly migrating across tonal key
    const bgLit = lerp(8, 92, key);
    const wallLit = lerp(13, 86, key);
    const tableLit = lerp(6, 78, key);
    const vaseHi = lerp(48, 99, key);
    const vaseMid = lerp(24, 90, key);
    const vaseShd = lerp(5, 70, key);

    const bgG = ctx.createLinearGradient(0, 0, splitX, h);
    bgG.addColorStop(0, `hsl(36, 14%, ${wallLit}%)`);
    bgG.addColorStop(1, `hsl(36, 12%, ${bgLit}%)`);
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, splitX, h);

    // Table surface
    ctx.fillStyle = `hsl(34, 15%, ${tableLit}%)`;
    ctx.fillRect(0, h * 0.72, splitX, h * 0.28);

    // Soft cast shadow
    const vx = splitX * 0.46;
    const vy = h * 0.74;
    ctx.fillStyle = `rgba(14, 12, 10, ${lerp(0.65, 0.14, key).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(vx + 20, vy + 3, 44, 9, 0, 0, TWO_PI);
    ctx.fill();

    // Ceramic vase silhouette with key-responsive shading
    const vaseG = ctx.createLinearGradient(vx - 26, vy - 80, vx + 26, vy);
    vaseG.addColorStop(0, `hsl(38, 18%, ${vaseHi}%)`);
    vaseG.addColorStop(0.5, `hsl(35, 16%, ${vaseMid}%)`);
    vaseG.addColorStop(1, `hsl(32, 18%, ${vaseShd}%)`);
    ctx.fillStyle = vaseG;
    ctx.beginPath();
    ctx.moveTo(vx - 14, vy);
    ctx.bezierCurveTo(vx - 32, vy - 22, vx - 28, vy - 54, vx - 10, vy - 68);
    ctx.lineTo(vx - 13, vy - 84);
    ctx.lineTo(vx + 13, vy - 84);
    ctx.lineTo(vx + 10, vy - 68);
    ctx.bezierCurveTo(vx + 28, vy - 54, vx + 32, vy - 22, vx + 14, vy);
    ctx.closePath();
    ctx.fill();

    // Companion fruit sphere
    const px = vx + 34;
    const py = vy - 12;
    const pG = ctx.createRadialGradient(px - 5, py - 6, 2, px, py, 16);
    pG.addColorStop(0, `hsl(44, 38%, ${clamp(vaseHi - 2, 18, 98)}%)`);
    pG.addColorStop(0.6, `hsl(40, 32%, ${clamp(vaseMid - 8, 10, 86)}%)`);
    pG.addColorStop(1, `hsl(36, 28%, ${clamp(vaseShd - 2, 4, 62)}%)`);
    ctx.fillStyle = pG;
    ctx.beginPath();
    ctx.arc(px, py, 14, 0, TWO_PI);
    ctx.fill();

    // Right panel: Live luminance histogram
    ctx.fillStyle = '#141312';
    ctx.fillRect(splitX, 0, w - splitX, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, h);
    ctx.stroke();

    const hx = splitX + 12;
    const hw = Math.max(20, w - splitX - 24);
    const hy = h * 0.22;
    const hh = h * 0.56;

    // Zone vertical gridlines (Low / Mid / High)
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const gx = hx + (hw * i) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, hy);
      ctx.lineTo(gx, hy + hh);
      ctx.stroke();
    }

    // Histogram bell curve centered on current key
    const peakPos = lerp(0.16, 0.84, key);
    ctx.beginPath();
    ctx.moveTo(hx, hy + hh);
    const bins = 40;
    for (let i = 0; i <= bins; i++) {
      const u = i / bins;
      const d1 = (u - peakPos) / 0.16;
      const d2 = (u - clamp(peakPos + (key < 0.5 ? 0.22 : -0.18), 0.08, 0.92)) / 0.11;
      const val = Math.exp(-d1 * d1) * 0.88 + Math.exp(-d2 * d2) * 0.34;
      const bh = clamp(val, 0.02, 1) * (hh - 6);
      ctx.lineTo(hx + u * hw, hy + hh - bh);
    }
    ctx.lineTo(hx + hw, hy + hh);
    ctx.closePath();

    const hGrad = ctx.createLinearGradient(hx, hy, hx + hw, hy);
    hGrad.addColorStop(0, 'rgba(92,112,148,0.68)');
    hGrad.addColorStop(0.5, 'rgba(220,214,200,0.72)');
    hGrad.addColorStop(1, 'rgba(255,232,175,0.85)');
    ctx.fillStyle = hGrad;
    ctx.fill();
    ctx.strokeStyle = '#f5f2eb';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Peak centroid indicator
    const cxPos = hx + peakPos * hw;
    ctx.strokeStyle = '#f59e0b';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(cxPos, hy - 4);
    ctx.lineTo(cxPos, hy + hh + 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const keyLabel = key > 0.66 ? 'HIGH KEY' : key < 0.34 ? 'LOW KEY' : 'MID KEY';
    if (!state.isCard) {
      drawEditorialLabel(ctx, keyLabel, hx + hw * 0.5, hy - 14, { align: 'center', fontSize: 9, accent: '#f59e0b' });
      drawBadge(ctx, `TONAL KEY · ${keyLabel}`, w, h, true);
    }
    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'dark', alpha: 0.06, seed: 111 });
  },

  // 12. Simultaneous Contrast — Albers experiment: identical inner squares sliding together to expose illusion
  'simultaneous-contrast': (ctx, w, h, t, state) => {
    const merge = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : easeInOutCubic(0.5 - 0.5 * Math.cos(t * 1.15));

    // Warm terracotta-amber left field vs deep cool cyan-teal right field
    ctx.fillStyle = '#e07a2c';
    ctx.fillRect(0, 0, w * 0.5, h);
    ctx.fillStyle = '#186c7c';
    ctx.fillRect(w * 0.5, 0, w * 0.5, h);

    // Subtle Albers silkscreen paper texture
    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.11, seed: 120 });

    // Subtle vertical seam hairline
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();

    // Two 100% IDENTICAL RGB inner squares (#8a9888)
    const sq = Math.max(26, Math.min(w * 0.19, h * 0.36));
    const y0 = h * 0.5 - sq * 0.5;
    const xL = lerp(w * 0.25 - sq * 0.5, w * 0.5 - sq, merge);
    const xR = lerp(w * 0.75 - sq * 0.5, w * 0.5, merge);

    const IDENTICAL = '#8e9684';
    ctx.fillStyle = IDENTICAL;
    ctx.fillRect(xL, y0, sq, sq);
    ctx.fillRect(xR, y0, sq, sq);

    // Subtle guide track arrows showing motion path
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(w * 0.25, y0 + sq + 14);
    ctx.lineTo(w * 0.75, y0 + sq + 14);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!state.isCard) {
      const status = merge > 0.9 ? 'IDENTICAL #8E9684 REVEALED' : 'SAME RGB · DIFFERENT PERCEPTION';
      drawBadge(ctx, status, w, h, true);
      drawEditorialLabel(ctx, '#8E9684', xL + sq * 0.5, y0 - 14, { align: 'center', fontSize: 8.5, pill: true });
      drawEditorialLabel(ctx, '#8E9684', xR + sq * 0.5, y0 - 14, { align: 'center', fontSize: 8.5, pill: true });
    }
  },

  // 13. Bezold Effect — Identical crimson & cobalt woven lattice; white outline vs black outline
  'bezold-effect': (ctx, w, h, t, state) => {
    const splitX = state.pointer.inside
      ? clamp(state.pointer.x, 0.08, 0.92) * w
      : w * (0.5 + 0.30 * Math.sin((t - 1.5) * 0.95));

    const drawPattern = (outlineColor) => {
      // Base crimson field (100% identical on both sides)
      ctx.fillStyle = '#c83e3b';
      ctx.fillRect(0, 0, w, h);

      const cell = Math.max(16, Math.min(w, h) * 0.13);
      const drift = (t * 6) % cell;
      ctx.lineWidth = Math.max(2.2, cell * 0.15);
      ctx.strokeStyle = outlineColor;

      for (let gy = -cell; gy < h + cell; gy += cell) {
        for (let gx = -cell; gx < w + cell; gx += cell) {
          const cx = gx + drift;
          const cy = gy;
          // Alternating cobalt diamonds & woven chevron tiles (100% identical pigment)
          ctx.fillStyle = '#2d5ea8';
          ctx.beginPath();
          ctx.moveTo(cx, cy - cell * 0.42);
          ctx.lineTo(cx + cell * 0.42, cy);
          ctx.lineTo(cx, cy + cell * 0.42);
          ctx.lineTo(cx - cell * 0.42, cy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Inner fine cross-weave lines that drive optical assimilation
          ctx.beginPath();
          ctx.moveTo(cx - cell * 0.22, cy);
          ctx.lineTo(cx + cell * 0.22, cy);
          ctx.moveTo(cx, cy - cell * 0.22);
          ctx.lineTo(cx, cy + cell * 0.22);
          ctx.stroke();
        }
      }
    };

    // Left: White fine outline (appears lighter, warmer, rose-tinted)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    drawPattern('#f7f4ee');
    ctx.restore();

    // Right: Black fine outline (appears deeper, heavier, darker crimson/navy)
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, w - splitX, h);
    ctx.clip();
    drawPattern('#121110');
    ctx.restore();

    drawWipeHandle(ctx, splitX, h, 'WHITE OUTLINE', 'BLACK OUTLINE', state.isCard, w);
    if (!state.isCard) {
      drawBadge(ctx, 'SAME RED #C83E3B & BLUE #2D5EA8', w, h, true);
    }
  },

  // 14. Chromatic Adaptation — Warm tungsten desk paper adapting back to white + von Kries lag curve
  'chromatic-adaptation': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#151413';
    ctx.fillRect(0, 0, w, h);

    // Ambient cast: warm tungsten (default) or user-dragged cool-to-warm cast
    const castVal = state.pointer.inside ? clamp(state.pointer.x, 0, 1) : 0.82;
    const lampRgb = mixRgb([126, 188, 255], [255, 174, 72], castVal);
    const cycleT = (t % 5.5) / 5.5;
    // Exponential visual adaptation (0 -> 1 over ~4 seconds)
    const adapt = 1 - Math.exp(-cycleT * 4.4);

    const paperPhys = mixRgb([246, 244, 240], lampRgb, 0.74);
    const paperPerc = mixRgb(paperPhys, [246, 244, 240], adapt * 0.92);

    // Overhead studio lamp glow
    const lampGlow = ctx.createRadialGradient(w * 0.5, -10, 8, w * 0.5, h * 0.2, w * 0.65);
    lampGlow.addColorStop(0, rgbStr(lampRgb, 0.42));
    lampGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lampGlow;
    ctx.fillRect(0, 0, w, h * 0.68);

    // Left sheet: Raw physical paper under colored bulb
    // Right sheet: Brain-adapted perceived white paper
    const cardW = w * 0.38;
    const cardH = h * 0.46;
    const y0 = h * 0.13;
    const xL = w * 0.08;
    const xR = w * 0.54;

    const drawSheet = (x, col, tag) => {
      ctx.save();
      roundRect(ctx, x, y0, cardW, cardH, 6);
      ctx.fillStyle = rgbStr(col);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle ruled notebook lines on paper
      ctx.strokeStyle = 'rgba(30,28,26,0.12)';
      for (let i = 1; i <= 4; i++) {
        const ly = y0 + (cardH * i) / 5.2;
        ctx.beginPath();
        ctx.moveTo(x + 10, ly);
        ctx.lineTo(x + cardW - 10, ly);
        ctx.stroke();
      }
      if (!state.isCard) {
        drawEditorialLabel(ctx, tag, x + cardW * 0.5, y0 + cardH - 16, {
          align: 'center',
          dark: false,
          fontSize: 8,
        });
      }
      ctx.restore();
    };

    drawSheet(xL, paperPhys, 'PHYSICAL LIGHT');
    drawSheet(xR, paperPerc, `PERCEIVED (${Math.round(adapt * 100)}%)`);

    // Arrow from physical -> perceived
    ctx.strokeStyle = 'rgba(245,242,235,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(xL + cardW + 6, y0 + cardH * 0.5);
    ctx.lineTo(xR - 6, y0 + cardH * 0.5);
    ctx.stroke();

    // Bottom brain auto-WB adaptation lag curve
    const gx = w * 0.08;
    const gw = w * 0.84;
    const gy = h * 0.69;
    const gh = h * 0.2;

    roundRect(ctx, gx, gy, gw, gh, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const a = 1 - Math.exp(-u * 4.4);
      const px = gx + 6 + u * (gw - 12);
      const py = gy + gh - 5 - a * (gh - 10);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgbStr(lampRgb, 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Live cursor dot on adaptation curve
    const dotX = gx + 6 + cycleT * (gw - 12);
    const dotY = gy + gh - 5 - adapt * (gh - 10);
    ctx.fillStyle = '#fff9f0';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4, 0, TWO_PI);
    ctx.fill();

    if (!state.isCard) {
      drawEditorialLabel(ctx, 'VON KRIES AUTO-WB LAG', gx + gw - 8, gy + gh - 12, { align: 'right', fontSize: 7.5 });
    }
  },

  // 15. Color Constancy — Optical filter over color cube + interactive loupe exposing true pixel RGB
  'color-constancy': (ctx, w, h, t, state) => {
    // Deep studio stage
    ctx.fillStyle = '#12181c';
    ctx.fillRect(0, 0, w, h);

    // Sweeping cyan-teal illumination filter (like the classic Lotto-Purves cube illusion)
    const gelTint = [32, 206, 214];
    const gridN = 3;
    const tileS = Math.max(16, Math.min(w, h) * 0.16);
    const boardW = tileS * gridN;
    const ox = w * 0.28 - boardW * 0.5;
    const oy = h * 0.5 - boardW * 0.5;

    // 3x3 cube face: under strong cyan filter, a "red" tile reflects neutral gray [96, 102, 104]!
    const tiles = [
      { perceived: 'YELLOW', raw: [195, 224, 152] },
      { perceived: 'WHITE', raw: [152, 232, 236] },
      { perceived: 'BLUE', raw: [34, 124, 198] },
      { perceived: 'WHITE', raw: [148, 228, 234] },
      { perceived: 'RED (GRAY!)', raw: [98, 104, 106], isTrap: true },
      { perceived: 'GREEN', raw: [46, 184, 134] },
      { perceived: 'BLUE', raw: [28, 118, 192] },
      { perceived: 'YELLOW', raw: [188, 218, 146] },
      { perceived: 'WHITE', raw: [156, 236, 240] },
    ];

    // Illuminated cyan acrylic filter wash across left half
    const filterShift = Math.sin(t * 0.9) * 8;
    const wash = ctx.createRadialGradient(w * 0.28 + filterShift, h * 0.45, 8, w * 0.28, h * 0.5, w * 0.44);
    wash.addColorStop(0, rgbStr(gelTint, 0.52));
    wash.addColorStop(0.65, rgbStr(gelTint, 0.18));
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    // Draw 3x3 mosaic cube face with crisp dark bevel
    roundRect(ctx, ox - 6, oy - 6, boardW + 12, boardW + 12, 8);
    ctx.fillStyle = '#0d191e';
    ctx.fill();
    ctx.strokeStyle = rgbStr(gelTint, 0.45);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const tile = tiles[r * gridN + c];
        const tx = ox + c * tileS + 2;
        const ty = oy + r * tileS + 2;
        roundRect(ctx, tx, ty, tileS - 4, tileS - 4, 4);
        ctx.fillStyle = rgbStr(tile.raw);
        ctx.fill();
      }
    }

    // Determine sampled tile under pointer or smoothly targeting the center "red -> neutral gray" trap tile
    const sx = state.pointer.inside
      ? clamp(state.pointer.x * w, ox + 4, ox + boardW - 4)
      : ox + tileS * 1.5 + Math.cos(t * 1.2) * (tileS * 0.35);
    const sy = state.pointer.inside
      ? clamp(state.pointer.y * h, oy + 4, oy + boardW - 4)
      : oy + tileS * 1.5 + Math.sin(t * 1.2) * (tileS * 0.2);

    const sc = clamp(Math.floor((sx - ox) / tileS), 0, 2);
    const sr = clamp(Math.floor((sy - oy) / tileS), 0, 2);
    const sampled = tiles[sr * gridN + sc];

    // Eyedropper crosshair over sampled tile
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, TWO_PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy); ctx.lineTo(sx - 5, sy);
    ctx.moveTo(sx + 5, sy); ctx.lineTo(sx + 12, sy);
    ctx.moveTo(sx, sy - 12); ctx.lineTo(sx, sy - 5);
    ctx.moveTo(sx, sy + 5); ctx.lineTo(sx, sy + 12);
    ctx.stroke();

    // Right side: Isolated true-pixel loupe proving the real RGB without surrounding cyan context
    const lx = w * 0.74;
    const ly = h * 0.46;
    const lr = Math.max(22, Math.min(w * 0.16, h * 0.27));

    // Connector line
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(sx + 9, sy);
    ctx.lineTo(lx - lr - 6, ly);
    ctx.stroke();
    ctx.setLineDash([]);

    // Neutral dark outer bezel (eliminates color constancy context!)
    ctx.beginPath();
    ctx.arc(lx, ly, lr + 8, 0, TWO_PI);
    ctx.fillStyle = '#0e0e0f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, TWO_PI);
    ctx.fillStyle = rgbStr(sampled.raw);
    ctx.fill();

    if (!state.isCard) {
      drawEditorialLabel(ctx, `TRUE RGB(${sampled.raw.join(',')})`, lx, ly + lr + 14, {
        align: 'center',
        fontSize: 8,
        pill: true,
      });
      drawBadge(ctx, `BRAIN SEES: ${sampled.perceived}`, w, h, true);
    }
  },

  // 16. Metamerism — Two beige fabrics matching under D65, diverging under TL84 & Tungsten + dual SPD curves
  'metamerism': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#141312';
    ctx.fillRect(0, 0, w, h);

    // 0 = Tungsten A (2800K), 0.5 = D65 Daylight (perfect match!), 1 = TL84 Fluorescent
    const u = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.48 * Math.sin(t * 0.9);

    const d65Match = 1 - clamp(Math.abs(u - 0.5) * 2, 0, 1);
    const lampName = u < 0.34 ? 'TUNGSTEN A · 2856K' : u > 0.66 ? 'FLUORESCENT TL84' : 'DAYLIGHT D65 · MATCH';
    const lampGlowCol = u < 0.5
      ? mixRgb([255, 178, 86], [238, 245, 255], u * 2)
      : mixRgb([238, 245, 255], [198, 255, 224], (u - 0.5) * 2);

    // Viewing booth overhead lamp cone
    const boothG = ctx.createRadialGradient(w * 0.5, 0, 8, w * 0.5, h * 0.32, w * 0.62);
    boothG.addColorStop(0, rgbStr(lampGlowCol, 0.34));
    boothG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = boothG;
    ctx.fillRect(0, 0, w, h * 0.65);

    // Two adjacent beige/taupe fabric swatches: identical at u=0.5, visibly split at u=0 & u=1
    const baseBeige = [196, 178, 152];
    const swatchA = u < 0.5
      ? mixRgb([224, 168, 134], baseBeige, u * 2) // drifts peachy-warm under tungsten
      : mixRgb(baseBeige, [172, 198, 162], (u - 0.5) * 2); // drifts greenish under TL84
    const swatchB = u < 0.5
      ? mixRgb([190, 166, 158], baseBeige, u * 2) // drifts pinkish-mauve under tungsten
      : mixRgb(baseBeige, [196, 174, 186], (u - 0.5) * 2); // drifts violet-gray under TL84

    const swW = w * 0.37;
    const swH = h * 0.39;
    const swY = h * 0.14;
    const swX = w * 0.5 - swW;

    ctx.fillStyle = rgbStr(swatchA);
    ctx.fillRect(swX, swY, swW, swH);
    ctx.fillStyle = rgbStr(swatchB);
    ctx.fillRect(w * 0.5, swY, swW, swH);

    // Subtle fabric linen texture across swatches
    drawPaperGrain(ctx, swW * 2, swH, { style: 'linen', tone: 'warm', alpha: 0.16, seed: 160, x: swX, y: swY });

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(swX, swY, swW * 2, swH);

    // Bottom dual spectral reflectance curves (SPD A smooth vs SPD B multi-peak)
    const gx = w * 0.1;
    const gw = w * 0.8;
    const gy = h * 0.61;
    const gh = h * 0.25;

    // Subtle rainbow wavelength floor
    const spGrad = ctx.createLinearGradient(gx, gy, gx + gw, gy);
    spGrad.addColorStop(0, 'rgba(110,70,255,0.28)');
    spGrad.addColorStop(0.28, 'rgba(40,180,255,0.28)');
    spGrad.addColorStop(0.55, 'rgba(80,230,110,0.28)');
    spGrad.addColorStop(0.78, 'rgba(255,210,40,0.28)');
    spGrad.addColorStop(1, 'rgba(255,60,50,0.28)');
    roundRect(ctx, gx, gy, gw, gh, 4);
    ctx.fillStyle = spGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.stroke();

    const plotCurve = (fn, col, dashed) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8;
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const k = i / 48;
        const v = clamp(fn(k), 0.08, 0.94);
        const px = gx + k * gw;
        const py = gy + gh - v * gh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    const phase = Math.sin(t * 2.2) * 0.03;
    plotCurve((k) => 0.26 + 0.45 * k + Math.sin(k * 6.2) * 0.06 + phase, '#ffd28a', false);
    plotCurve((k) => 0.24 + 0.44 * k + Math.sin(k * 16.5) * 0.16 - phase, '#7dd3fc', true);

    if (!state.isCard) {
      const deltaE = ((1 - d65Match) * 8.4).toFixed(1);
      drawEditorialLabel(ctx, lampName, w * 0.5, 10, { align: 'center', fontSize: 8.5, pill: true, accent: rgbStr(lampGlowCol) });
      drawBadge(ctx, `ΔE = ${deltaE} · ${d65Match > 0.85 ? 'METAMERIC MATCH' : 'MISMATCH'}`, w, h, true);
    }
  },

  // 17. Purkinje Shift — Crimson roses vs blue hydrangeas slipping from noon into twilight
  'purkinje-shift': (ctx, w, h, t, state) => {
    // dusk = 0 (bright noon photopic) -> 1 (deep twilight scotopic)
    const dusk = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.46 * Math.sin(t * 0.85);

    // Garden sky from daylight sage-azure to deep nocturnal indigo
    const skyTop = mixRgb([124, 174, 212], [11, 18, 36], dusk);
    const skyBot = mixRgb([196, 218, 198], [18, 34, 58], dusk);
    const bgG = ctx.createLinearGradient(0, 0, 0, h);
    bgG.addColorStop(0, rgbStr(skyTop));
    bgG.addColorStop(1, rgbStr(skyBot));
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, w, h);

    // Foliage bed behind flowers (shifts toward cool blue-green in scotopic vision)
    const leafCol = mixRgb([56, 104, 62], [16, 48, 56], dusk);
    ctx.fillStyle = rgbStr(leafCol);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.quadraticCurveTo(w * 0.28, h * 0.54, w * 0.5, h * 0.64);
    ctx.quadraticCurveTo(w * 0.74, h * 0.52, w, h * 0.68);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Left cluster: Crimson Roses — vivid & bright at noon, plunge rapidly into dark near-black at dusk!
    const roseOuter = mixRgb([214, 34, 46], [24, 14, 18], Math.pow(dusk, 0.72));
    const roseInner = mixRgb([255, 92, 92], [40, 20, 26], Math.pow(dusk, 0.78));
    const rx = w * 0.31;
    const ry = h * 0.5;
    const roseR = Math.max(18, Math.min(w, h) * 0.17);
    const sway = Math.sin(t * 1.3) * 3;

    // Rose petals layered spiral
    for (let layer = 2; layer >= 0; layer--) {
      const petals = 6;
      const lr = roseR * (0.45 + layer * 0.28);
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * TWO_PI + layer * 0.5 + sway * 0.015;
        const px = rx + Math.cos(a) * lr * 0.42 + sway;
        const py = ry + Math.sin(a) * lr * 0.42;
        ctx.fillStyle = rgbStr(layer === 0 ? roseInner : roseOuter);
        ctx.beginPath();
        ctx.arc(px, py, lr * 0.56, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = rgbStr(mixRgb(roseInner, [12, 6, 8], 0.55), 0.35);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Right cluster: Blue Hydrangea — moderate at noon, eerily luminous silver-cyan in twilight!
    const hydBase = mixRgb([58, 108, 212], [96, 178, 224], dusk);
    const hydHi = mixRgb([124, 168, 242], [186, 232, 255], dusk);
    const hx = w * 0.69;
    const hy = h * 0.49;

    // Scotopic ghostly glow around blue hydrangea in darkness
    if (dusk > 0.25) {
      const glow = ctx.createRadialGradient(hx - sway, hy, 4, hx - sway, hy, roseR * 2.1);
      glow.addColorStop(0, rgbStr(hydHi, 0.38 * dusk));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx - sway, hy, roseR * 2.1, 0, TWO_PI);
      ctx.fill();
    }

    const rng = mulberry32(1717);
    for (let i = 0; i < 16; i++) {
      const a = rng() * TWO_PI;
      const d = Math.sqrt(rng()) * roseR * 0.85;
      const fx = hx + Math.cos(a) * d - sway;
      const fy = hy + Math.sin(a) * d;
      const fr = 5.5 + rng() * 4.5;
      ctx.fillStyle = rgbStr(i % 2 === 0 ? hydBase : hydHi);
      for (let p = 0; p < 4; p++) {
        const pa = a + (p * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(pa) * fr * 0.55, fy + Math.sin(pa) * fr * 0.55, fr * 0.52, 0, TWO_PI);
        ctx.fill();
      }
      ctx.fillStyle = rgbStr(mixRgb([255, 244, 198], [210, 245, 255], dusk));
      ctx.beginPath();
      ctx.arc(fx, fy, 1.5, 0, TWO_PI);
      ctx.fill();
    }

    // Bottom spectral peak indicator: 555nm -> 507nm
    const peakNm = Math.round(lerp(555, 507, dusk));
    if (!state.isCard) {
      drawEditorialLabel(ctx, dusk > 0.55 ? 'SCOTOPIC (RODS)' : 'PHOTOPIC (CONES)', w * 0.5, 10, {
        align: 'center',
        fontSize: 8.5,
        pill: true,
        accent: rgbStr(hydHi),
      });
      drawBadge(ctx, `PEAK λ ${peakNm}nm · DUSK ${Math.round(dusk * 100)}%`, w, h, true);
    }
    drawFilmGrain(ctx, w, h, t, 0.06 + dusk * 0.05, { monochrome: true });
  },

  // 18. Complementary Afterimage — Saturated cyan-green target + 5s countdown -> white canvas + magenta ghost
  'afterimage-fatigue': (ctx, w, h, t, state) => {
    const cycle = 7.2;
    const forcedFlip = (state.clickCount || 0) % 2 === 1;
    const phase = (t % cycle);
    const isWhitePhase = forcedFlip || phase >= 5.0;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const r = Math.max(26, Math.min(w, h) * 0.27);

    if (!isWhitePhase) {
      // Dark gallery surround to maximize cyan-green cone adaptation
      ctx.fillStyle = '#181a1a';
      ctx.fillRect(0, 0, w, h);

      // Subtle magenta opponent aura hint around target
      const charge = clamp(phase / 5.0, 0, 1);
      const aura = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.55);
      aura.addColorStop(0, `rgba(255, 48, 172, ${(0.06 + charge * 0.16).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.55, 0, TWO_PI);
      ctx.fill();

      // Saturated cyan-emerald adapting disc
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, '#00f2c8');
      g.addColorStop(0.85, '#00d4aa');
      g.addColorStop(1, '#00a888');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TWO_PI);
      ctx.fill();

      // Countdown charge ring
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 9, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = '#ff5ec4';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 9, -Math.PI / 2, -Math.PI / 2 + charge * TWO_PI);
      ctx.stroke();

      // Central fixation cross
      ctx.strokeStyle = '#141311';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy);
      ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
      ctx.stroke();

      if (!state.isCard) {
        const rem = Math.max(0, 5.0 - phase).toFixed(1);
        drawBadge(ctx, `STARE AT + · FLIP IN ${rem}s (OR CLICK)`, w, h, true);
      }
    } else {
      // Pure warm-white projection canvas with subtle decaying magenta afterimage guide
      ctx.fillStyle = '#f8f7f4';
      ctx.fillRect(0, 0, w, h);

      const decay = forcedFlip ? 0.55 + 0.2 * Math.sin(t * 2.2) : clamp(1 - (phase - 5.0) / 2.2, 0.12, 1);
      const ghost = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.15);
      ghost.addColorStop(0, `rgba(244, 96, 186, ${(0.22 * decay).toFixed(3)})`);
      ghost.addColorStop(0.7, `rgba(244, 96, 186, ${(0.14 * decay).toFixed(3)})`);
      ghost.addColorStop(1, 'rgba(244, 96, 186, 0)');
      ctx.fillStyle = ghost;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.15, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(28,26,23,0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy + 5);
      ctx.stroke();

      if (!state.isCard) {
        drawBadge(ctx, 'WHITE CANVAS · SEE MAGENTA AFTERIMAGE', w, h, false);
      }
    }
  },

  // 19. Vibrating Boundaries — Equal-luminance Red on Cyan causing edge tremor, calmed by ΔL or white keyline
  'vibrating-boundaries': (ctx, w, h, t, state) => {
    const fixAmt = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 - 0.5 * Math.cos(t * 1.1);
    const keyline = (state.clickCount || 0) % 2 === 1;

    // Equal-luminance cyan background darkens smoothly as fixAmt rises
    const bgLit = lerp(50, 16, fixAmt);
    const bgSat = lerp(92, 58, fixAmt);
    ctx.fillStyle = rgbStr(hslToRgb(182, bgSat, bgLit));
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric cyan/red vibration bars in background
    const jitterAmp = (1 - fixAmt) * (keyline ? 0.15 : 1) * 1.8;
    const cx = w * 0.5;
    const cy = h * 0.48;

    // Concentric opposing bands around typography
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rr = Math.max(18, Math.min(w, h) * (0.24 + i * 0.085));
      const jx = Math.sin(t * 26 + i * 2) * jitterAmp;
      ctx.strokeStyle = rgbStr(hslToRgb(2, 96, lerp(50, 60, fixAmt)), 0.42 - i * 0.07);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx + jx, cy, rr, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();

    // Bold center typography exhibiting chromostereopsis tremor when ΔL ≈ 0
    const fontSize = Math.round(Math.max(26, Math.min(w * 0.2, h * 0.34)));
    ctx.save();
    ctx.font = `900 ${fontSize}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const label = state.isCard ? '震颤' : '色界震颤';
    if (jitterAmp > 0.2) {
      // Optical longitudinal chromatic aberration ghost edges
      const dx = Math.sin(t * 28) * jitterAmp;
      const dy = Math.cos(t * 24) * jitterAmp * 0.6;
      ctx.fillStyle = 'rgba(0, 255, 255, 0.55)';
      ctx.fillText(label, cx - dx, cy - dy);
      ctx.fillStyle = 'rgba(255, 20, 40, 0.55)';
      ctx.fillText(label, cx + dx, cy + dy);
    }

    if (keyline) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.strokeText(label, cx, cy);
    }

    ctx.fillStyle = rgbStr(hslToRgb(2, 98, lerp(50, 62, fixAmt)));
    ctx.fillText(label, cx, cy);
    ctx.restore();

    // Top-right ΔL luminance meter
    const deltaL = Math.round(fixAmt * 46);
    if (!state.isCard) {
      drawSliderBar(ctx, w * 0.16, h - 22, w * 0.68, fixAmt, 'ΔL=0% VIBRATE', 'ΔL=46% CLEAR', '#ff4d4d');
      drawEditorialLabel(ctx, keyline ? 'KEYLINE ON' : `ΔL ${deltaL}% · CLICK BORDER`, w - 12, 12, {
        align: 'right',
        fontSize: 8.5,
        pill: true,
      });
    }
  },

  // 20. Color Bleed / Radiosity Bounce — Perspective Cornell Box with white sphere rolling between red & green walls
  'color-bleed': (ctx, w, h, t, state) => {
    // ballPos: 0 = near left vermilion wall, 1 = near right emerald wall
    const ballPos = state.pointer.inside
      ? clamp(state.pointer.x, 0.14, 0.86)
      : 0.5 + 0.34 * Math.sin(t * 1.05);

    const redWall = [212, 54, 44];
    const greenWall = [38, 168, 92];
    const backWall = [218, 214, 206];
    const ceilWall = [194, 190, 184];
    const floorWall = [184, 178, 170];

    // Inner back rectangle of perspective Cornell Box
    const ix = w * 0.22;
    const iy = h * 0.16;
    const iw = w * 0.56;
    const ih = h * 0.64;

    // Back wall with subtle red/green ambient bleed on left/right corners
    const bGrad = ctx.createLinearGradient(ix, iy, ix + iw, iy);
    bGrad.addColorStop(0, rgbStr(mixRgb(backWall, redWall, 0.28)));
    bGrad.addColorStop(0.5, rgbStr(backWall));
    bGrad.addColorStop(1, rgbStr(mixRgb(backWall, greenWall, 0.28)));
    ctx.fillStyle = bGrad;
    ctx.fillRect(ix, iy, iw, ih);

    // Ceiling polygon
    ctx.fillStyle = rgbStr(ceilWall);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, 0);
    ctx.lineTo(ix + iw, iy); ctx.lineTo(ix, iy);
    ctx.closePath();
    ctx.fill();

    // Overhead luminous softbox light panel
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.04); ctx.lineTo(w * 0.65, h * 0.04);
    ctx.lineTo(w * 0.61, iy - 4); ctx.lineTo(w * 0.39, iy - 4);
    ctx.closePath();
    ctx.fill();

    // Floor polygon with left red / right green radiosity bleed
    const flGrad = ctx.createLinearGradient(0, h, w, h);
    flGrad.addColorStop(0, rgbStr(mixRgb(floorWall, redWall, 0.38)));
    flGrad.addColorStop(0.5, rgbStr(floorWall));
    flGrad.addColorStop(1, rgbStr(mixRgb(floorWall, greenWall, 0.38)));
    ctx.fillStyle = flGrad;
    ctx.beginPath();
    ctx.moveTo(0, h); ctx.lineTo(ix, iy + ih);
    ctx.lineTo(ix + iw, iy + ih); ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Left vermilion wall
    const lGrad = ctx.createLinearGradient(0, 0, ix, 0);
    lGrad.addColorStop(0, rgbStr(mixRgb(redWall, [40, 8, 6], 0.32)));
    lGrad.addColorStop(1, rgbStr(redWall));
    ctx.fillStyle = lGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(ix, iy);
    ctx.lineTo(ix, iy + ih); ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Right emerald wall
    const rGrad = ctx.createLinearGradient(w, 0, ix + iw, 0);
    rGrad.addColorStop(0, rgbStr(mixRgb(greenWall, [6, 36, 18], 0.32)));
    rGrad.addColorStop(1, rgbStr(greenWall));
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.moveTo(w, 0); ctx.lineTo(ix + iw, iy);
    ctx.lineTo(ix + iw, iy + ih); ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Rolling matte white plaster sphere inside Cornell Box
    const sr = Math.max(20, Math.min(w, h) * 0.19);
    const sx = lerp(ix + sr * 0.72, ix + iw - sr * 0.72, ballPos);
    const sy = iy + ih - sr * 0.65;

    // Proximity bounce weights
    const redBounce = Math.pow(1 - ballPos, 1.45);
    const greenBounce = Math.pow(ballPos, 1.45);

    // Ground AO contact shadow tinted by bounce
    ctx.save();
    ctx.translate(sx, sy + sr * 0.94);
    ctx.scale(1, 0.25);
    const shCol = mixRgb(mixRgb([38, 34, 32], redWall, redBounce * 0.32), greenWall, greenBounce * 0.32);
    const sg = ctx.createRadialGradient(0, 0, sr * 0.1, 0, 0, sr * 1.15);
    sg.addColorStop(0, rgbStr(shCol, 0.72));
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, sr * 1.15, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // Matte white sphere base lighting from ceiling softbox
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, TWO_PI);
    ctx.clip();

    const baseG = ctx.createRadialGradient(sx, sy - sr * 0.52, sr * 0.08, sx, sy + sr * 0.15, sr * 1.25);
    baseG.addColorStop(0, '#ffffff');
    baseG.addColorStop(0.55, '#dcd9d2');
    baseG.addColorStop(1, '#78746e');
    ctx.fillStyle = baseG;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);

    // Left red radiosity bounce glow on sphere shadow edge
    const rbG = ctx.createRadialGradient(sx - sr * 0.82, sy + sr * 0.28, 2, sx - sr * 0.72, sy + sr * 0.22, sr * 1.25);
    rbG.addColorStop(0, rgbStr(redWall, 0.82 * redBounce + 0.12));
    rbG.addColorStop(0.55, rgbStr(redWall, 0.32 * redBounce));
    rbG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rbG;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);

    // Right green radiosity bounce glow on sphere shadow edge
    const gbG = ctx.createRadialGradient(sx + sr * 0.82, sy + sr * 0.28, 2, sx + sr * 0.72, sy + sr * 0.22, sr * 1.25);
    gbG.addColorStop(0, rgbStr(greenWall, 0.82 * greenBounce + 0.12));
    gbG.addColorStop(0.55, rgbStr(greenWall, 0.32 * greenBounce));
    gbG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gbG;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    ctx.restore();

    drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.08, seed: 202 });
    if (!state.isCard) {
      drawBadge(ctx, `RED BLEED ${Math.round(redBounce * 100)}% · GREEN ${Math.round(greenBounce * 100)}%`, w, h, true);
    }
  },

  // 21. Mach Bands — 6 strictly flat gray bands + live probe comparing flat physical step vs perceptual overshoot
  'mach-bands': (ctx, w, h, t, state) => {
    const bands = 6;
    const bw = w / bands;
    const vals = [26, 62, 102, 146, 192, 236];

    // Draw 6 100% flat uniform vertical strips
    for (let i = 0; i < bands; i++) {
      const v = vals[i];
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.floor(i * bw), 0, Math.ceil(bw) + 1, h);
    }

    const probeX = state.pointer.inside
      ? clamp(state.pointer.x, 0.02, 0.98) * w
      : w * (0.54 + 0.36 * Math.sin((t - 1.55) * 0.95));
    const showOverlay = (state.clickCount || 0) % 2 === 0;

    if (showOverlay) {
      const topY = h * 0.22;
      const botY = h * 0.78;
      const mapY = (v) => lerp(botY, topY, v / 255);

      // 1. Dashed amber human perceptual curve with lateral-inhibition overshoot spikes at every border
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const idx = clamp(Math.floor(x / bw), 0, bands - 1);
        const local = (x - idx * bw) / bw; // 0..1 inside band
        let perceived = vals[idx];
        // Bright overshoot on left edge next to darker band; dark undershoot on right edge next to brighter band
        if (idx > 0 && local < 0.22) {
          perceived += Math.exp(-local * 18) * 24;
        }
        if (idx < bands - 1 && local > 0.78) {
          perceived -= Math.exp(-(1 - local) * 18) * 24;
        }
        const py = mapY(clamp(perceived, 4, 252));
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
      ctx.restore();

      // 2. Crisp cyan physical luminance staircase (proving every strip is 100% flat!)
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i < bands; i++) {
        const y = mapY(vals[i]);
        const x0 = i * bw;
        const x1 = (i + 1) * bw;
        if (i === 0) ctx.moveTo(x0, y);
        else ctx.lineTo(x0, y);
        ctx.lineTo(x1, y);
      }
      ctx.stroke();
      ctx.restore();

      // Live scanning photometer probe
      const pIdx = clamp(Math.floor(probeX / bw), 0, bands - 1);
      const py = mapY(vals[pIdx]);
      ctx.strokeStyle = 'rgba(56,189,248,0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(probeX, 0);
      ctx.lineTo(probeX, h);
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(probeX, py, 4.5, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (!state.isCard) {
        drawEditorialLabel(ctx, `PHYSICAL Y=${vals[pIdx]} (FLAT)`, probeX > w * 0.65 ? probeX - 10 : probeX + 10, py - 18, {
          align: probeX > w * 0.65 ? 'right' : 'left',
          pill: true,
          fontSize: 8.5,
          accent: '#38bdf8',
        });
      }
    }

    if (!state.isCard) {
      drawBadge(ctx, 'CYAN: PHYSICAL FLAT · AMBER: RETINA OVERSHOOT', w, h, true);
    }
  },

  // 22. Advancing & Receding Colors — Warm advancing sphere vs cool receding sphere + visual weight balance beam
  'color-weight-advancing': (ctx, w, h, t, state) => {
    // Deep neutral slate gallery perspective space
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.44, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#303236');
    bg.addColorStop(1, '#18191c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle receding perspective depth rings behind spheres
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.46, w * 0.12 * i, h * 0.1 * i, 0, 0, TWO_PI);
      ctx.stroke();
    }

    // Pointer X adjusts warm/cool intensity; Pointer Y adjusts dark/light weight
    const tempBias = state.pointer.inside ? clamp(state.pointer.x, 0, 1) : 0.65 + 0.3 * Math.sin(t * 0.9);
    const valBias = state.pointer.inside ? clamp(state.pointer.y, 0, 1) : 0.5 + 0.35 * Math.cos(t * 0.75);

    const warmCol = hslToRgb(lerp(28, 6, tempBias), lerp(68, 94, tempBias), lerp(62, 42, valBias));
    const coolCol = hslToRgb(lerp(195, 224, tempBias), lerp(42, 74, tempBias), lerp(48, 68, valBias));

    // Visual weight score: darker + warmer + more saturated = heavier!
    const wWeight = (1 - lerp(0.62, 0.42, valBias)) * 0.65 + tempBias * 0.35;
    const cWeight = (1 - lerp(0.48, 0.68, valBias)) * 0.65 + (1 - tempBias) * 0.15;
    const tilt = clamp((cWeight - wWeight) * 0.55, -0.22, 0.22);

    const baseR = Math.max(20, Math.min(w * 0.14, h * 0.22));
    const pivotX = w * 0.5;
    const pivotY = h * 0.76;
    const arm = w * 0.23;

    const xL = pivotX - Math.cos(tilt) * arm;
    const yL = pivotY - Math.sin(tilt) * arm - baseR * 1.48;
    const xR = pivotX + Math.cos(tilt) * arm;
    const yR = pivotY + Math.sin(tilt) * arm - baseR * 1.48;

    // Warm halo pushing forward
    const wGlow = ctx.createRadialGradient(xL, yL, baseR * 0.2, xL, yL, baseR * 2.1);
    wGlow.addColorStop(0, rgbStr(warmCol, 0.32));
    wGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wGlow;
    ctx.beginPath();
    ctx.arc(xL, yL, baseR * 2.1, 0, TWO_PI);
    ctx.fill();

    // Cool receding sphere (exact same geometric radius!)
    drawSpherePBR(ctx, xR, yR, baseR, {
      albedo: rgbStr(coolCol),
      roughness: 0.46,
      metallic: 0.08,
      fresnel: 0.35,
      fresnelColor: '#c8e4ff',
      castShadow: false,
    });

    // Warm advancing sphere (exact same geometric radius!)
    drawSpherePBR(ctx, xL, yL, baseR, {
      albedo: rgbStr(warmCol),
      roughness: 0.28,
      metallic: 0.1,
      fresnel: 0.55,
      fresnelColor: '#ffd6a8',
      castShadow: false,
    });

    // Brass visual-weight balance beam beneath spheres
    ctx.save();
    ctx.strokeStyle = '#d4b483';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pivotX - Math.cos(tilt) * (arm + 14), pivotY - Math.sin(tilt) * (arm + 14));
    ctx.lineTo(pivotX + Math.cos(tilt) * (arm + 14), pivotY + Math.sin(tilt) * (arm + 14));
    ctx.stroke();

    // Fulcrum triangle
    ctx.fillStyle = '#d4b483';
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(pivotX - 7, pivotY + 12);
    ctx.lineTo(pivotX + 7, pivotY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (!state.isCard) {
      drawEditorialLabel(ctx, 'ADVANCING', xL, yL - baseR - 16, { align: 'center', fontSize: 8.5, accent: rgbStr(warmCol) });
      drawEditorialLabel(ctx, 'RECEDING', xR, yR - baseR - 16, { align: 'center', fontSize: 8.5, accent: rgbStr(coolCol) });
      drawBadge(ctx, 'EQUAL SIZE · WARM ADVANCES · DARK WEIGHS MORE', w, h, true);
    }
  },

  // 23. Teal & Orange Grading — Widescreen Log flat street vs rich cinematic Teal & Orange split wipe
  'teal-and-orange': (ctx, w, h, t, state) => {
    const splitX = state.pointer.inside
      ? clamp(state.pointer.x, 0.06, 0.94) * w
      : w * (0.5 + 0.30 * Math.sin((t - 1.55) * 0.95));

    // Left: Flat grey Log camera original
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    drawCityNightScene(ctx, w, h, t, {
      skyTop: [72, 74, 78],
      skyBot: [96, 98, 100],
      buildingCol: [66, 68, 70],
      windowWarm: [165, 152, 136],
      windowCool: [138, 146, 150],
      roadCol: [62, 64, 66],
      accentGlow: [172, 154, 134],
      shadowTint: [76, 80, 82],
      contrast: 0.72,
      saturation: 0.32,
      lift: 0.14,
      figureWarm: false,
    });
    ctx.restore();

    // Right: Blockbuster Teal & Orange Grade
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, w - splitX, h);
    ctx.clip();
    drawCityNightScene(ctx, w, h, t, {
      skyTop: [4, 24, 34],
      skyBot: [10, 62, 78],
      buildingCol: [8, 36, 48],
      windowWarm: [255, 162, 64],
      windowCool: [34, 178, 198],
      roadCol: [6, 28, 38],
      accentGlow: [255, 132, 34],
      shadowTint: [8, 76, 92],
      contrast: 1.24,
      saturation: 1.26,
      figureWarm: true,
    });
    drawBokehLayer(ctx, w, h, t, {
      count: 10,
      colors: ['#ff9c3b', '#22b8cf', '#ffd080'],
      minRadius: 5,
      maxRadius: 15,
      alpha: 0.24,
      seed: 230,
    });
    ctx.restore();

    // Cinema 2.39:1 subtle letterbox bars
    const barH = Math.max(8, h * 0.085);
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);

    drawFilmGrain(ctx, w, h, t, 0.06, { monochrome: true });
    drawWipeHandle(ctx, splitX, h, 'LOG FLAT', 'TEAL & ORANGE', state.isCard, w);
  },

  // 24. Split Toning — Coastal twilight card on left + interactive Highlights & Shadows dual wheels on right
  'split-toning': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#141312';
    ctx.fillRect(0, 0, w, h);

    const presets = [
      { name: 'AMBER / INDIGO', hiH: 38, shH: 222 },
      { name: 'PEACH / TEAL', hiH: 22, shH: 188 },
      { name: 'ROSE / EMERALD', hiH: 342, shH: 156 },
    ];
    const preset = presets[Math.abs(state.clickCount || 0) % presets.length];

    const hiHue = state.pointer.inside
      ? (state.pointer.x * 360) % 360
      : (preset.hiH + Math.sin(t * 0.8) * 18 + 360) % 360;
    const shHue = state.pointer.inside
      ? (state.pointer.y * 360) % 360
      : (preset.shH + Math.cos(t * 0.7) * 20 + 360) % 360;

    const hiCol = hslToRgb(hiHue, 86, 68);
    const shCol = hslToRgb(shHue, 74, 24);
    const midCol = mixRgb(shCol, hiCol, 0.45);

    // Left framed coastal lighthouse twilight scene
    const cx0 = 10;
    const cy0 = 12;
    const cw = w * 0.57;
    const ch = h - 24;

    ctx.save();
    roundRect(ctx, cx0, cy0, cw, ch, 7);
    ctx.clip();

    // Sky tinted by Highlights color at horizon, Shadows color at zenith
    const sG = ctx.createLinearGradient(cx0, cy0, cx0, cy0 + ch * 0.65);
    sG.addColorStop(0, rgbStr(shCol));
    sG.addColorStop(0.55, rgbStr(midCol));
    sG.addColorStop(1, rgbStr(hiCol));
    ctx.fillStyle = sG;
    ctx.fillRect(cx0, cy0, cw, ch * 0.66);

    // Glowing setting sun / lighthouse beam (Highlights zone)
    const sunX = cx0 + cw * 0.62;
    const sunY = cy0 + ch * 0.56;
    const sunG = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, cw * 0.42);
    sunG.addColorStop(0, rgbStr(mixRgb(hiCol, [255, 252, 244], 0.55), 0.95));
    sunG.addColorStop(0.5, rgbStr(hiCol, 0.35));
    sunG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(cx0, cy0, cw, ch);

    // Ocean reflection band
    const seaG = ctx.createLinearGradient(cx0, cy0 + ch * 0.62, cx0, cy0 + ch);
    seaG.addColorStop(0, rgbStr(mixRgb(hiCol, shCol, 0.35)));
    seaG.addColorStop(1, rgbStr(mixRgb(shCol, [6, 8, 12], 0.52)));
    ctx.fillStyle = seaG;
    ctx.fillRect(cx0, cy0 + ch * 0.62, cw, ch * 0.38);

    // Water shimmer strokes
    ctx.strokeStyle = rgbStr(hiCol, 0.55);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      const wy = cy0 + ch * (0.66 + i * 0.045);
      const ww = (26 - i * 2) + Math.sin(t * 2 + i) * 5;
      ctx.beginPath();
      ctx.moveTo(sunX - ww, wy);
      ctx.lineTo(sunX + ww, wy);
      ctx.stroke();
    }

    // Foreground headland rock & lighthouse silhouette (Shadows zone)
    ctx.fillStyle = rgbStr(mixRgb(shCol, [6, 8, 12], 0.65));
    ctx.beginPath();
    ctx.moveTo(cx0, cy0 + ch);
    ctx.lineTo(cx0, cy0 + ch * 0.62);
    ctx.lineTo(cx0 + cw * 0.36, cy0 + ch * 0.68);
    ctx.lineTo(cx0 + cw * 0.48, cy0 + ch);
    ctx.closePath();
    ctx.fill();

    // Lighthouse tower
    const lhx = cx0 + cw * 0.25;
    const lhy = cy0 + ch * 0.65;
    ctx.fillRect(lhx - 4, lhy - 28, 8, 28);
    ctx.fillStyle = rgbStr(mixRgb(hiCol, [255, 255, 245], 0.7));
    ctx.beginPath();
    ctx.arc(lhx, lhy - 29, 3.2, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    roundRect(ctx, cx0, cy0, cw, ch, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Right side: Dual independent color wheels (Highlights top, Shadows bottom)
    const wx = w * 0.8;
    const wr = Math.max(16, Math.min(w * 0.125, h * 0.16));
    const yHi = h * 0.28;
    const ySh = h * 0.75;

    drawColorWheel(ctx, wx, yHi, wr, [{ angle: hiHue, color: rgbStr(hiCol) }], { innerRatio: 0.56, dark: true });
    drawColorWheel(ctx, wx, ySh, wr, [{ angle: shHue, color: rgbStr(shCol) }], { innerRatio: 0.56, dark: true });

    if (!state.isCard) {
      drawEditorialLabel(ctx, 'HIGHLIGHTS', wx, yHi - wr - 11, { align: 'center', fontSize: 7.5, accent: rgbStr(hiCol) });
      drawEditorialLabel(ctx, 'SHADOWS', wx, ySh - wr - 11, { align: 'center', fontSize: 7.5, accent: rgbStr(shCol) });
      drawBadge(ctx, `${preset.name} · CLICK PRESET`, w, h, true);
    }
    drawFilmGrain(ctx, w, h, t, 0.06, { monochrome: true });
  },

  // 25. Film Halation — High-contrast neon & backlit window leaking warm red-orange film base halation
  'film-halation': (ctx, w, h, t, state) => {
    const intensity = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.58 + 0.4 * Math.sin(t * 1.05);

    // Deep midnight tungsten-balanced 800T blue-black backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070b14');
    bg.addColorStop(1, '#0e1624');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Architectural dark facade frame
    ctx.fillStyle = '#0a0f18';
    ctx.fillRect(w * 0.08, h * 0.12, w * 0.84, h * 0.78);

    // Window pane & neon tube geometry
    const winX = w * 0.16;
    const winY = h * 0.22;
    const winW = w * 0.28;
    const winH = h * 0.48;

    const neonX = w * 0.56;
    const neonY = h * 0.34;
    const neonW = w * 0.28;
    const neonH = h * 0.22;

    // 1. Multi-layer red-orange film base halation bleed (drawn BEFORE crisp white core using 'screen')
    if (intensity > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const flicker = 0.92 + 0.08 * Math.sin(t * 7.5);
      const halAmt = intensity * flicker;

      // Window outer crimson-orange halation halo
      const passes = [
        { blur: 24, col: `rgba(220, 32, 16, ${(0.42 * halAmt).toFixed(3)})`, lw: 16 },
        { blur: 10, col: `rgba(255, 68, 24, ${(0.68 * halAmt).toFixed(3)})`, lw: 9 },
        { blur: 4, col: `rgba(255, 118, 38, ${(0.85 * halAmt).toFixed(3)})`, lw: 4.5 },
      ];
      for (const p of passes) {
        ctx.strokeStyle = p.col;
        ctx.lineWidth = p.lw;
        ctx.strokeRect(winX, winY, winW, winH);
        roundRect(ctx, neonX, neonY, neonW, neonH, 10);
        ctx.stroke();

        // Halation along interior window mullions
        ctx.beginPath();
        ctx.moveTo(winX + winW * 0.5, winY);
        ctx.lineTo(winX + winW * 0.5, winY + winH);
        ctx.moveTo(winX, winY + winH * 0.5);
        ctx.lineTo(winX + winW, winY + winH * 0.5);
        ctx.stroke();
      }

      // Soft warm scatter bloom around neon sign
      const ng = ctx.createRadialGradient(neonX + neonW * 0.5, neonY + neonH * 0.5, 4, neonX + neonW * 0.5, neonY + neonH * 0.5, neonW * 0.95);
      ng.addColorStop(0, `rgba(255, 88, 32, ${(0.46 * halAmt).toFixed(3)})`);
      ng.addColorStop(0.55, `rgba(210, 26, 14, ${(0.22 * halAmt).toFixed(3)})`);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 2. Blazing white window core + dark muntin silhouettes
    ctx.fillStyle = '#f8fbff';
    ctx.fillRect(winX, winY, winW, winH);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(winX + winW * 0.5 - 2.5, winY, 5, winH);
    ctx.fillRect(winX, winY + winH * 0.5 - 2.5, winW, 5);

    // 3. Crisp bright white-cyan neon sign frame & tube text
    roundRect(ctx, neonX, neonY, neonW, neonH, 10);
    ctx.strokeStyle = '#f5fcff';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.font = `800 ${Math.round(Math.max(12, h * 0.085))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (intensity > 0.05) {
      ctx.fillStyle = `rgba(255, 66, 22, ${(0.75 * intensity).toFixed(2)})`;
      ctx.fillText('800T', neonX + neonW * 0.5 + 1.5, neonY + neonH * 0.5 + 1.5);
      ctx.fillText('800T', neonX + neonW * 0.5 - 1.5, neonY + neonH * 0.5 - 1.2);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText('800T', neonX + neonW * 0.5, neonY + neonH * 0.5);

    // Wet street reflection at bottom
    const refl = ctx.createLinearGradient(0, h * 0.82, 0, h);
    refl.addColorStop(0, `rgba(255, 92, 36, ${(0.24 * intensity).toFixed(2)})`);
    refl.addColorStop(1, 'rgba(8, 12, 20, 0.9)');
    ctx.fillStyle = refl;
    ctx.fillRect(0, h * 0.82, w, h * 0.18);

    drawFilmGrain(ctx, w, h, t, 0.1, { monochrome: false });
    drawVignette(ctx, w, h, 0.4);
    if (!state.isCard) {
      drawBadge(ctx, `HALATION ${Math.round(intensity * 100)}% · 35MM NO-REMJET`, w, h, true);
    }
  },

  // 26. 3D LUT Color Mapping — Rotating 3D RGB cube lattice warping on left + Log->Film mapping on right
  'lut-color-mapping': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#121316';
    ctx.fillRect(0, 0, w, h);

    const presets = [
      { name: 'KODAK 2383', warp: (r, g, b) => [clamp(r * 1.12 + 0.06 * b, 0, 1), clamp(g * 1.02 - 0.04 * (1 - r), 0, 1), clamp(b * 0.88 + 0.12 * (1 - r), 0, 1)] },
      { name: 'TEAL / ORANGE', warp: (r, g, b) => [clamp(r * 1.18 - 0.12 * b, 0, 1), clamp(g * 1.04 + 0.06 * b, 0, 1), clamp(b * 1.15 - 0.18 * r, 0, 1)] },
      { name: 'CYBER NEON', warp: (r, g, b) => [clamp(r * 1.15 + 0.15 * b, 0, 1), clamp(g * 0.84 + 0.14 * b, 0, 1), clamp(b * 1.2 + 0.08 * r, 0, 1)] },
    ];
    const preset = presets[Math.abs(state.clickCount || 0) % presets.length];
    const strength = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.48 * Math.sin(t * 0.95);

    // Left viewport: 3D RGB LUT lattice cube using createCamera3D + project3D
    const lw = w * 0.48;
    const cam = createCamera3D({
      yaw: 0.65 + t * 0.45,
      pitch: 0.42 + Math.sin(t * 0.6) * 0.12,
      dist: 4.1,
      fov: 44,
    });

    const N = 4; // 4x4x4 LUT preview lattice (64 nodes)
    const pts = [];
    for (let ir = 0; ir < N; ir++) {
      for (let ig = 0; ig < N; ig++) {
        for (let ib = 0; ib < N; ib++) {
          const r0 = ir / (N - 1);
          const g0 = ig / (N - 1);
          const b0 = ib / (N - 1);
          const warped = preset.warp(r0, g0, b0);
          // Apply S-curve contrast warp inside lattice space
          const sc = (v) => v + Math.sin(v * TWO_PI) * -0.09 * strength;
          const rr = lerp(r0, sc(warped[0]), strength);
          const gg = lerp(g0, sc(warped[1]), strength);
          const bb = lerp(b0, sc(warped[2]), strength);
          const p = project3D([(rr - 0.5) * 1.75, (gg - 0.5) * 1.75, (bb - 0.5) * 1.75], cam, lw, h);
          pts.push({
            idx: ir * N * N + ig * N + ib,
            ir, ig, ib,
            x: p.x,
            y: p.y,
            z: p.z,
            rgb: [rr * 255, gg * 255, bb * 255],
          });
        }
      }
    }

    // Draw lattice edges
    ctx.strokeStyle = 'rgba(220,226,238,0.22)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      if (a.ir + 1 < N) {
        const b = pts[(a.ir + 1) * N * N + a.ig * N + a.ib];
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      if (a.ig + 1 < N) {
        const b = pts[a.ir * N * N + (a.ig + 1) * N + a.ib];
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      if (a.ib + 1 < N) {
        const b = pts[a.ir * N * N + a.ig * N + (a.ib + 1)];
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }

    // Painter's depth sort for glowing RGB vertices
    const sorted = [...pts].sort((a, b) => b.z - a.z);
    for (const p of sorted) {
      ctx.fillStyle = rgbStr(p.rgb);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.7, 0, TWO_PI);
      ctx.fill();
    }

    // Right viewport: Live Log -> Graded film monitor
    const rx = w * 0.51;
    const ry = h * 0.14;
    const rw = w * 0.44;
    const rh = h * 0.72;
    ctx.save();
    roundRect(ctx, rx, ry, rw, rh, 6);
    ctx.clip();
    ctx.translate(rx, ry);
    drawCityNightScene(ctx, rw, rh, t, {
      skyTop: mixRgb([72, 74, 76], preset.name === 'CYBER NEON' ? [22, 12, 42] : [8, 28, 42], strength),
      skyBot: mixRgb([102, 102, 104], preset.name === 'CYBER NEON' ? [42, 24, 86] : [18, 66, 84], strength),
      buildingCol: mixRgb([68, 70, 72], [14, 30, 42], strength),
      windowWarm: mixRgb([164, 152, 140], [255, 168, 70], strength),
      windowCool: mixRgb([144, 150, 154], [48, 210, 232], strength),
      roadCol: mixRgb([66, 68, 70], [10, 22, 32], strength),
      accentGlow: mixRgb([174, 158, 142], preset.name === 'CYBER NEON' ? [255, 76, 186] : [255, 140, 44], strength),
      shadowTint: mixRgb([80, 82, 84], [14, 68, 86], strength),
      contrast: lerp(0.7, 1.28, strength),
      saturation: lerp(0.28, 1.28, strength),
      lift: lerp(0.16, 0.0, strength),
    });
    ctx.restore();

    roundRect(ctx, rx, ry, rw, rh, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!state.isCard) {
      drawBadge(ctx, `3D LUT: ${preset.name} ${Math.round(strength * 100)}% · CLICK`, w, h, true);
    }
  },

  // 27. Bleach Bypass — Desaturating chroma, skyrocketing metallic contrast & heavy silver grain
  'bleach-bypass': (ctx, w, h, t, state) => {
    const retain = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.55 + 0.44 * Math.sin(t * 0.9);

    drawCityNightScene(ctx, w, h, t, {
      skyTop: mixRgb([26, 48, 74], [14, 18, 22], retain),
      skyBot: mixRgb([96, 128, 152], [82, 92, 96], retain),
      buildingCol: mixRgb([34, 48, 62], [12, 14, 16], retain),
      windowWarm: mixRgb([255, 178, 84], [238, 234, 218], retain),
      windowCool: mixRgb([90, 192, 226], [198, 214, 218], retain),
      roadCol: mixRgb([28, 36, 44], [8, 10, 12], retain),
      accentGlow: mixRgb([255, 144, 52], [224, 230, 226], retain),
      shadowTint: mixRgb([28, 56, 78], [16, 20, 22], retain),
      contrast: lerp(0.95, 1.56, retain),
      saturation: lerp(1.18, 0.22, retain),
      crush: retain * 0.12,
      figureWarm: retain < 0.65,
    });

    // Metallic silver-retention specular wash across highlights
    if (retain > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      const metalG = ctx.createLinearGradient(0, 0, w, h);
      metalG.addColorStop(0, `rgba(218, 228, 232, ${(0.34 * retain).toFixed(2)})`);
      metalG.addColorStop(0.5, `rgba(110, 118, 122, ${(0.18 * retain).toFixed(2)})`);
      metalG.addColorStop(1, `rgba(10, 12, 14, ${(0.48 * retain).toFixed(2)})`);
      ctx.fillStyle = metalG;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Heavy tactile silver-halide grain scaling up with retention
    drawFilmGrain(ctx, w, h, t, lerp(0.04, 0.2, retain), { monochrome: true, fps: 20 });
    drawVignette(ctx, w, h, lerp(0.25, 0.56, retain));

    if (!state.isCard) {
      drawSliderBar(ctx, w * 0.16, h - 22, w * 0.68, retain, 'NORMAL C-41', '100% SILVER RETENTION', '#cbd5e1');
    }
  },

  // 28. Cross Processing (Xpro) — Misaligned RGB S-curves left + dreamy cyan-green/amber Y2K film right
  'cross-processing': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#131314';
    ctx.fillRect(0, 0, w, h);

    const recipeB = (state.clickCount || 0) % 2 === 1; // false = E-6 in C-41 (cyan-green shadows, warm yellow hi), true = C-41 in E-6 (magenta/cool)
    const amt = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.55 + 0.42 * Math.sin(t * 0.92);

    // Channel curve evaluators
    const evalR = (v) => recipeB
      ? clamp(v + amt * (0.18 * Math.sin(v * Math.PI) + 0.08 * (1 - v)), 0, 1)
      : clamp(v + amt * (-0.14 * Math.sin(v * TWO_PI) + 0.1 * v * v), 0, 1);
    const evalG = (v) => recipeB
      ? clamp(v + amt * (-0.16 * Math.sin(v * Math.PI)), 0, 1)
      : clamp(v + amt * (0.14 * Math.sin(v * Math.PI) + 0.06 * (1 - v)), 0, 1);
    const evalB = (v) => recipeB
      ? clamp(v + amt * (0.2 * (1 - v) * v * 3.2), 0, 1)
      : clamp(v + amt * (0.16 * (1 - v) * (1 - v) - 0.18 * v * v), 0, 1);

    // Left: RGB misaligned curve scope
    const gx = 12;
    const gy = h * 0.16;
    const gs = Math.min(w * 0.36, h * 0.66);

    roundRect(ctx, gx, gy, gs, gs, 6);
    ctx.fillStyle = '#1a1a1d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle 4x4 grid + neutral diagonal
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (gs * i) / 4, gy); ctx.lineTo(gx + (gs * i) / 4, gy + gs);
      ctx.moveTo(gx, gy + (gs * i) / 4); ctx.lineTo(gx + gs, gy + (gs * i) / 4);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(gx, gy + gs); ctx.lineTo(gx + gs, gy);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawCurve = (fn, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const u = i / 32;
        const px = gx + u * gs;
        const py = gy + gs - fn(u) * gs;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    drawCurve(evalR, '#ff5c5c');
    drawCurve(evalG, '#4ade80');
    drawCurve(evalB, '#60a5fa');

    // Right: Cross-processed Y2K film frame driven directly by those exact RGB curves!
    const fx = gx + gs + 14;
    const fw = Math.max(40, w - fx - 12);
    const fy = gy;
    const fh = gs;

    ctx.save();
    roundRect(ctx, fx, fy, fw, fh, 6);
    ctx.clip();
    ctx.translate(fx, fy);
    drawCityNightScene(ctx, fw, fh, t, {
      skyTop: [34, 48, 68],
      skyBot: [110, 124, 136],
      buildingCol: [38, 46, 54],
      windowWarm: [248, 214, 152],
      windowCool: [128, 198, 214],
      roadCol: [28, 34, 40],
      accentGlow: [255, 196, 118],
      shadowTint: [26, 48, 52],
      contrast: 1.18,
      saturation: 1.15,
      xpro: { r: evalR, g: evalG, b: evalB },
    });
    ctx.restore();

    roundRect(ctx, fx, fy, fw, fh, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.stroke();

    drawFilmGrain(ctx, w, h, t, 0.08, { monochrome: false });
    if (!state.isCard) {
      drawBadge(ctx, `${recipeB ? 'C-41 IN E-6 (MAGENTA/CYAN)' : 'E-6 IN C-41 (GREEN/AMBER)'} · CLICK`, w, h, true);
    }
  },

  // 29. Crushed Blacks — Bottom-left flattened tone curve + Venetian blind noir corridor swallowing clutter
  'crushed-blacks': (ctx, w, h, t, state) => {
    const crush = state.pointer.inside
      ? clamp(state.pointer.x, 0, 0.45)
      : 0.22 + 0.2 * Math.sin(t * 0.95);

    const mapVal = (v) => clamp((v - crush) / Math.max(0.2, 1 - crush), 0, 1);

    // Right film-noir corridor scene
    const sx = w * 0.4;
    const sw = w - sx;
    const wallVal = Math.round(mapVal(0.24) * 255);
    const clutterVal = Math.round(mapVal(0.18) * 255);
    const pipeVal = Math.round(mapVal(0.28) * 255);

    ctx.fillStyle = `rgb(${wallVal},${wallVal},${Math.min(255, wallVal + 4)})`;
    ctx.fillRect(sx, 0, sw, h);

    // Background corridor clutter (shelves, pipes, crates) that disappears into velvet pure black when crushed!
    ctx.fillStyle = `rgb(${clutterVal},${clutterVal},${clutterVal})`;
    ctx.fillRect(sx + sw * 0.08, h * 0.26, sw * 0.26, h * 0.54);
    ctx.fillRect(sx + sw * 0.68, h * 0.34, sw * 0.24, h * 0.46);
    ctx.strokeStyle = `rgb(${pipeVal},${pipeVal},${pipeVal})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.14, 0); ctx.lineTo(sx + sw * 0.14, h);
    ctx.moveTo(sx + sw * 0.78, 0); ctx.lineTo(sx + sw * 0.78, h);
    ctx.stroke();

    // Diagonal Venetian blind light shafts slicing across the room
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, 0, sw, h);
    ctx.clip();
    const sway = Math.sin(t * 0.75) * 6;
    const shaftLit = Math.round(mapVal(0.92) * 255);
    ctx.fillStyle = `rgba(${shaftLit}, ${Math.round(shaftLit * 0.95)}, ${Math.round(shaftLit * 0.85)}, 0.78)`;
    for (let i = 0; i < 6; i++) {
      const y0 = h * (0.14 + i * 0.12) + sway;
      ctx.beginPath();
      ctx.moveTo(sx + sw * 0.16, y0);
      ctx.lineTo(sx + sw * 0.92, y0 + 18);
      ctx.lineTo(sx + sw * 0.92, y0 + 30);
      ctx.lineTo(sx + sw * 0.16, y0 + 12);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp film-noir silhouette figure in foreground
    const fx = sx + sw * 0.52;
    const fy = h * 0.66;
    ctx.fillStyle = '#050506';
    ctx.beginPath();
    ctx.arc(fx, fy - 24, 13, 0, TWO_PI);
    ctx.fill();
    // Fedora brim
    ctx.fillRect(fx - 20, fy - 34, 40, 3.5);
    ctx.beginPath();
    ctx.moveTo(fx - 26, h);
    ctx.quadraticCurveTo(fx - 22, fy - 8, fx, fy - 10);
    ctx.quadraticCurveTo(fx + 22, fy - 8, fx + 26, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Left panel: Tone curve showing bottom-left crushed black clip floor
    ctx.fillStyle = '#121213';
    ctx.fillRect(0, 0, sx, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();

    const gx = 14;
    const gs = Math.min(sx - 28, h * 0.62);
    const gy = h * 0.5 - gs * 0.5;
    roundRect(ctx, gx, gy, gs, gs, 5);
    ctx.fillStyle = '#1b1b1d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();

    // Reference diagonal
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.setLineDash([2, 2]);
    ctx.beginPath(); ctx.moveTo(gx, gy + gs); ctx.lineTo(gx + gs, gy); ctx.stroke();
    ctx.setLineDash([]);

    // Crushed black floor highlight zone
    const clipX = gx + crush * gs;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
    ctx.fillRect(gx, gy + gs - 6, clipX - gx, 6);

    // Active curve
    ctx.strokeStyle = '#f8f5ee';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(gx, gy + gs);
    ctx.lineTo(clipX, gy + gs);
    ctx.quadraticCurveTo(lerp(clipX, gx + gs, 0.45), gy + gs * 0.42, gx + gs, gy);
    ctx.stroke();

    // Draggable black-point handle
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(clipX, gy + gs, 4.5, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawFilmGrain(ctx, w, h, t, 0.08, { monochrome: true });
    if (!state.isCard) {
      drawBadge(ctx, `BLACK CLIP ${Math.round(crush * 100)} IRE`, w, h, true);
    }
  },

  // 30. Lifted Blacks / Matte Fade — Bottom-left curve lifted into charcoal + hazy coastal retro silhouette
  'lifted-blacks-faded': (ctx, w, h, t, state) => {
    const lift = state.pointer.inside
      ? clamp(state.pointer.x, 0, 0.34)
      : 0.16 + 0.15 * Math.sin(t * 0.92);

    const sx = w * 0.4;
    const sw = w - sx;

    // Right sunlit vintage coastal film scene
    const applyLift = (rgb) => rgb.map((c) => lerp(lift * 245, 255, clamp(c / 255, 0, 1)));
    const skyTop = applyLift([128, 168, 188]);
    const skyBot = applyLift([244, 212, 168]);
    const seaCol = applyLift([62, 102, 118]);
    const darkTree = applyLift([10, 14, 16]); // pure black lifts into velvety matte charcoal!

    const sG = ctx.createLinearGradient(sx, 0, sx, h * 0.66);
    sG.addColorStop(0, rgbStr(skyTop));
    sG.addColorStop(1, rgbStr(skyBot));
    ctx.fillStyle = sG;
    ctx.fillRect(sx, 0, sw, h * 0.66);

    // Warm sun disc
    const sunX = sx + sw * 0.68 + Math.sin(t * 0.6) * 5;
    const sunY = h * 0.38;
    const sunG = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, sw * 0.36);
    sunG.addColorStop(0, rgbStr(applyLift([255, 246, 216]), 0.95));
    sunG.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(sx, 0, sw, h);

    // Ocean & horizon
    ctx.fillStyle = rgbStr(seaCol);
    ctx.fillRect(sx, h * 0.64, sw, h * 0.36);

    // Foreground dark headland & coastal pine silhouettes (showing matte lifted blacks)
    ctx.fillStyle = rgbStr(darkTree);
    ctx.beginPath();
    ctx.moveTo(sx, h);
    ctx.lineTo(sx, h * 0.72);
    ctx.quadraticCurveTo(sx + sw * 0.38, h * 0.76, sx + sw * 0.56, h);
    ctx.closePath();
    ctx.fill();

    // Coastal pine trunk & canopy
    const tx = sx + sw * 0.24;
    ctx.fillRect(tx - 3, h * 0.32, 6, h * 0.44);
    ctx.beginPath();
    ctx.ellipse(tx, h * 0.32, 26, 13, -0.08, 0, TWO_PI);
    ctx.ellipse(tx + 12, h * 0.42, 18, 9, 0.05, 0, TWO_PI);
    ctx.fill();

    // Left panel: Tone curve with lifted bottom-left matte black point
    ctx.fillStyle = '#151413';
    ctx.fillRect(0, 0, sx, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();

    const gx = 14;
    const gs = Math.min(sx - 28, h * 0.62);
    const gy = h * 0.5 - gs * 0.5;
    roundRect(ctx, gx, gy, gs, gs, 5);
    ctx.fillStyle = '#1e1d1c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.setLineDash([2, 2]);
    ctx.beginPath(); ctx.moveTo(gx, gy + gs); ctx.lineTo(gx + gs, gy); ctx.stroke();
    ctx.setLineDash([]);

    const liftY = gy + gs - lift * gs;
    // Matte fade elevation indicator
    ctx.fillStyle = 'rgba(245, 196, 120, 0.22)';
    ctx.fillRect(gx, liftY, 8, gy + gs - liftY);

    ctx.strokeStyle = '#f5e6cc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(gx, liftY);
    ctx.bezierCurveTo(gx + gs * 0.35, lerp(liftY, gy, 0.36), gx + gs * 0.68, gy + gs * 0.3, gx + gs, gy);
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(gx, liftY, 4.5, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawPaperGrain(ctx, sw, h, { style: 'xuan', tone: 'warm', alpha: 0.08 + lift * 0.2, seed: 300, x: sx, y: 0 });
    if (!state.isCard) {
      drawBadge(ctx, `BLACK LIFT +${Math.round(lift * 100)} IRE · MATTE FADE`, w, h, true);
    }
  },

  // 31. Highlight Rolloff — Digital hard clip (chalky white blob) vs Film logarithmic shoulder (creamy glow)
  'highlight-rolloff': (ctx, w, h, t, state) => {
    const exposure = state.pointer.inside
      ? lerp(0.55, 1.9, state.pointer.x)
      : 1.15 + 0.62 * Math.sin(t * 0.95);

    const midX = w * 0.5;
    const sunY = h * 0.38;

    // Left: Digital linear hard-clipping window
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, midX, h);
    ctx.clip();
    ctx.fillStyle = '#1b2029';
    ctx.fillRect(0, 0, midX, h);

    const clipR = Math.max(12, Math.min(w, h) * 0.2 * exposure);
    const digGrad = ctx.createRadialGradient(midX * 0.5, sunY, 2, midX * 0.5, sunY, clipR * 1.35);
    // Harsh abrupt jump to flat 100% dead white with ugly cyan-yellow clip rim
    digGrad.addColorStop(0, '#ffffff');
    digGrad.addColorStop(clamp(0.56, 0.1, 0.9), '#ffffff');
    digGrad.addColorStop(clamp(0.62, 0.15, 0.94), '#fff380');
    digGrad.addColorStop(0.76, '#647996');
    digGrad.addColorStop(1, '#1b2029');
    ctx.fillStyle = digGrad;
    ctx.fillRect(0, 0, midX, h);

    // Window sash bars
    ctx.fillStyle = '#14171e';
    ctx.fillRect(midX * 0.5 - 3, 0, 6, h * 0.72);
    ctx.fillRect(0, sunY - 3, midX, 6);
    ctx.restore();

    // Right: Film smooth logarithmic shoulder rolloff
    ctx.save();
    ctx.beginPath();
    ctx.rect(midX, 0, midX, h);
    ctx.clip();
    ctx.fillStyle = '#1d1b1a';
    ctx.fillRect(midX, 0, midX, h);

    const filmR = Math.max(16, Math.min(w, h) * 0.34 * Math.pow(exposure, 0.65));
    const cxR = midX + midX * 0.5;
    const filmGrad = ctx.createRadialGradient(cxR, sunY, 2, cxR, sunY, filmR * 1.45);
    filmGrad.addColorStop(0, '#fffcf5');
    filmGrad.addColorStop(0.22, '#ffeed4');
    filmGrad.addColorStop(0.48, '#f0bc7e');
    filmGrad.addColorStop(0.76, '#6e4e3c');
    filmGrad.addColorStop(1, '#1d1b1a');
    ctx.fillStyle = filmGrad;
    ctx.fillRect(midX, 0, midX, h);

    // Subtle soft wrap around window sash bars
    ctx.fillStyle = 'rgba(22, 18, 16, 0.86)';
    ctx.fillRect(cxR - 3, 0, 6, h * 0.72);
    ctx.fillRect(midX, sunY - 3, midX, 6);
    ctx.restore();

    // Center divider
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(midX, 0);
    ctx.lineTo(midX, h);
    ctx.stroke();

    // Bottom overlay curve panel comparing Hard Clip (cyan) vs Film Shoulder (gold)
    const cw = w * 0.76;
    const ch = h * 0.24;
    const cx0 = w * 0.5 - cw * 0.5;
    const cy0 = h - ch - 10;

    roundRect(ctx, cx0, cy0, cw, ch, 5);
    ctx.fillStyle = 'rgba(14, 13, 12, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();

    // Digital linear hard clip curve
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const yVal = clamp(u * exposure, 0, 1);
      const px = cx0 + 8 + u * (cw - 16);
      const py = cy0 + ch - 5 - yVal * (ch - 10);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Film smooth shoulder rolloff curve (Reinhard-like knee)
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const raw = u * exposure * 1.15;
      const yVal = raw / (1 + raw * 0.52);
      const px = cx0 + 8 + u * (cw - 16);
      const py = cy0 + ch - 5 - clamp(yVal, 0, 1) * (ch - 10);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (!state.isCard) {
      drawEditorialLabel(ctx, 'DIGITAL CLIP', midX * 0.5, 12, { align: 'center', pill: true, fontSize: 8.5, accent: '#38bdf8' });
      drawEditorialLabel(ctx, 'FILM ROLLOFF', midX + midX * 0.5, 12, { align: 'center', pill: true, fontSize: 8.5, accent: '#fbbf24' });
    }
  },

  // 32. Vectorscope Skin Tone Line — 11 o'clock golden I-Line + live skin cloud & portrait tint check
  'skin-tone-line': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#0e1012';
    ctx.fillRect(0, 0, w, h);

    // hueOffset in degrees: 0 = locked on 11-o'clock I-Line (~123°); negative = magenta flush; positive = greenish sickly
    const offsetDeg = state.pointer.inside
      ? lerp(-46, 46, state.pointer.x)
      : Math.sin((t - 1.52) * 1.15) * 38;
    const isLocked = Math.abs(offsetDeg) < 9;

    // Right precision Vectorscope graticule
    const scx = w * 0.66;
    const scy = h * 0.5;
    const sr = Math.max(28, Math.min(w * 0.27, h * 0.41));

    // Scope dark bezel & concentric rings
    ctx.beginPath();
    ctx.arc(scx, scy, sr, 0, TWO_PI);
    ctx.fillStyle = '#14171a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 0.8;
    for (const frac of [0.33, 0.66]) {
      ctx.beginPath();
      ctx.arc(scx, scy, sr * frac, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(scx - sr, scy); ctx.lineTo(scx + sr, scy);
    ctx.moveTo(scx, scy - sr); ctx.lineTo(scx, scy + sr);
    ctx.stroke();

    // 6 broadcast vectorscope color targets (R, Mg, B, Cy, G, Yl)
    const targets = [
      { lbl: 'R', ang: -103, col: '#ff4d4d' },
      { lbl: 'Mg', ang: -61, col: '#e879f9' },
      { lbl: 'B', ang: 13, col: '#60a5fa' },
      { lbl: 'Cy', ang: 77, col: '#22d3ee' },
      { lbl: 'G', ang: 119, col: '#4ade80' },
      { lbl: 'Yl', ang: -167, col: '#facc15' },
    ];
    for (const tg of targets) {
      const a = (tg.ang * Math.PI) / 180;
      const tx = scx + Math.cos(a) * sr * 0.78;
      const ty = scy + Math.sin(a) * sr * 0.78;
      ctx.strokeStyle = tg.col;
      ctx.lineWidth = 1;
      ctx.strokeRect(tx - 3.5, ty - 3.5, 7, 7);
      if (!state.isCard) {
        ctx.font = '600 7.5px ui-monospace, Consolas, monospace';
        ctx.fillStyle = tg.col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tg.lbl, scx + Math.cos(a) * sr * 0.9, scy + Math.sin(a) * sr * 0.9);
      }
    }

    // Golden 11-o'clock Skin Tone I-Line (approx -123° in canvas coords -> top-left 11 o'clock!)
    const iLineAng = (-123 * Math.PI) / 180;
    ctx.save();
    ctx.strokeStyle = isLocked ? '#fbbf24' : 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = isLocked ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.lineTo(scx + Math.cos(iLineAng) * sr, scy + Math.sin(iLineAng) * sr);
    ctx.stroke();
    ctx.restore();

    // Glowing skin pixel trace cloud rotating with offsetDeg around the I-Line
    const cloudAng = iLineAng - (offsetDeg * Math.PI) / 180;
    const rng = mulberry32(3232);
    const skinHue = (24 + offsetDeg * 1.15 + 360) % 360;
    const skinCol = hslToRgb(skinHue, 56, 66);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 65; i++) {
      const dist = (0.16 + rng() * 0.44) * sr;
      const spreadA = (rng() - 0.5) * 0.19;
      const px = scx + Math.cos(cloudAng + spreadA) * dist;
      const py = scy + Math.sin(cloudAng + spreadA) * dist;
      ctx.fillStyle = rgbStr(skinCol, 0.48);
      ctx.beginPath();
      ctx.arc(px, py, 1.9, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // Left stylized warm backlit portrait preview responding to exact skin hue offset
    const px = w * 0.21;
    const py = h * 0.5;
    const cardW = w * 0.3;
    const cardH = h * 0.7;
    ctx.save();
    roundRect(ctx, px - cardW * 0.5, py - cardH * 0.5, cardW, cardH, 7);
    ctx.clip();
    ctx.fillStyle = '#1a2026';
    ctx.fillRect(px - cardW * 0.5, py - cardH * 0.5, cardW, cardH);

    // Stylized head & shoulders lit with skinCol
    const faceR = Math.max(14, Math.min(cardW, cardH) * 0.28);
    const faceG = ctx.createRadialGradient(px - faceR * 0.25, py - faceR * 0.5, 2, px, py - faceR * 0.2, faceR * 1.25);
    faceG.addColorStop(0, rgbStr(mixRgb(skinCol, [255, 245, 236], 0.32)));
    faceG.addColorStop(0.65, rgbStr(skinCol));
    faceG.addColorStop(1, rgbStr(mixRgb(skinCol, [36, 20, 18], 0.58)));
    ctx.fillStyle = faceG;
    // Neck & shoulders
    ctx.beginPath();
    ctx.ellipse(px, py + faceR * 1.45, faceR * 1.35, faceR * 0.9, 0, Math.PI, TWO_PI);
    ctx.fill();
    ctx.fillRect(px - faceR * 0.32, py + faceR * 0.4, faceR * 0.64, faceR * 0.65);
    // Head oval
    ctx.beginPath();
    ctx.ellipse(px, py - faceR * 0.15, faceR * 0.78, faceR, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    roundRect(ctx, px - cardW * 0.5, py - cardH * 0.5, cardW, cardH, 7);
    ctx.strokeStyle = isLocked ? '#fbbf24' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = isLocked ? 1.8 : 1;
    ctx.stroke();

    if (!state.isCard) {
      const verdict = isLocked ? 'I-LINE LOCKED · NATURAL' : offsetDeg > 0 ? 'GREENISH CAST' : 'MAGENTA CAST';
      drawBadge(ctx, `${verdict} (${offsetDeg >= 0 ? '+' : ''}${Math.round(offsetDeg)}°)`, w, h, true);
    }
  },

  // 33. Three-Strip Technicolor — R/G/B dye-transfer film plates peeling apart & registering into lush emerald & crimson
  'technicolor-three-strip': (ctx, w, h, t, state) => {
    // Rich darkroom light-table background
    ctx.fillStyle = '#141210';
    ctx.fillRect(0, 0, w, h);

    // peel = 0 (perfectly registered Technicolor frame) -> 1 (3 film plates peeled apart)
    const peel = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.45 - 0.45 * Math.cos(t * 1.05);

    const fw = w * 0.56;
    const fh = h * 0.64;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxShift = w * 0.19 * peel;

    // Draw one Technicolor separation strip (with vintage 35mm sprocket holes)
    const drawStrip = (ox, oy, tint, mode, label, labelPos = 'tl') => {
      ctx.save();
      ctx.translate(cx + ox - fw * 0.5, cy + oy - fh * 0.5);
      if (mode) ctx.globalCompositeOperation = mode;

      // Film frame border
      roundRect(ctx, 0, 0, fw, fh, 5);
      ctx.fillStyle = tint.bg;
      ctx.fill();

      // Sprocket holes along top & bottom edges
      ctx.fillStyle = 'rgba(18, 16, 14, 0.72)';
      const holes = 7;
      for (let i = 0; i < holes; i++) {
        const hx = 10 + (i / (holes - 1)) * (fw - 28);
        ctx.fillRect(hx, 4, 8, 4.5);
        ctx.fillRect(hx, fh - 8.5, 8, 4.5);
      }

      // Inner picture gate
      ctx.save();
      ctx.beginPath();
      ctx.rect(8, 12, fw - 16, fh - 24);
      ctx.clip();

      // Iconic Hollywood Golden Age subject: Emerald velvet curtain + Crimson gown/ruby silhouette + Gold spotlight
      // Curtain folds
      ctx.fillStyle = tint.curtain;
      ctx.fillRect(8, 12, fw - 16, fh - 24);
      ctx.fillStyle = tint.fold;
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(10 + i * ((fw - 20) / 6), 12, (fw - 20) / 14, fh - 24);
      }

      // Golden stage spotlight arch
      const spot = ctx.createRadialGradient(fw * 0.52, fh * 0.44, 4, fw * 0.52, fh * 0.46, fw * 0.42);
      spot.addColorStop(0, tint.spot);
      spot.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = spot;
      ctx.fillRect(8, 12, fw - 16, fh - 24);

      // Crimson evening dress & ruby heart centerpiece
      ctx.fillStyle = tint.crimson;
      ctx.beginPath();
      ctx.moveTo(fw * 0.5, fh * 0.34);
      ctx.bezierCurveTo(fw * 0.32, fh * 0.52, fw * 0.24, fh * 0.78, fw * 0.22, fh - 12);
      ctx.lineTo(fw * 0.78, fh - 12);
      ctx.bezierCurveTo(fw * 0.76, fh * 0.78, fw * 0.68, fh * 0.52, fw * 0.5, fh * 0.34);
      ctx.closePath();
      ctx.fill();

      // Luminous cameo portrait head
      ctx.fillStyle = tint.skin;
      ctx.beginPath();
      ctx.arc(fw * 0.5, fh * 0.29, fh * 0.085, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      roundRect(ctx, 0, 0, fw, fh, 5);
      ctx.strokeStyle = tint.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (peel > 0.22 && !state.isCard) {
        if (labelPos === 'tl') {
          drawEditorialLabel(ctx, label, 10, 15, { fontSize: 7.5, pill: true, accent: tint.border });
        } else if (labelPos === 'bc') {
          drawEditorialLabel(ctx, label, fw * 0.5, fh - 24, { align: 'center', fontSize: 7.5, pill: true, accent: tint.border });
        } else {
          drawEditorialLabel(ctx, label, fw - 10, 15, { align: 'right', fontSize: 7.5, pill: true, accent: tint.border });
        }
      }
      ctx.restore();
    };

    // Three additive/dye-transfer Technicolor strips
    // Red record (crimson punch + golden glow)
    drawStrip(-maxShift, -maxShift * 0.14, {
      bg: 'rgba(180, 26, 38, 0.85)',
      curtain: 'rgba(34, 8, 10, 0.9)',
      fold: 'rgba(62, 12, 18, 0.7)',
      spot: 'rgba(255, 196, 82, 0.85)',
      crimson: 'rgba(232, 24, 44, 0.96)',
      skin: 'rgba(255, 192, 148, 0.95)',
      border: '#ef4444',
    }, 'source-over', 'RED STRIP', 'tl');

    // Green record (sumptuous emerald velvet depth)
    drawStrip(0, 0, {
      bg: 'rgba(14, 126, 76, 0.52)',
      curtain: 'rgba(12, 118, 72, 0.78)',
      fold: 'rgba(8, 68, 42, 0.75)',
      spot: 'rgba(218, 232, 118, 0.68)',
      crimson: 'rgba(38, 16, 18, 0.22)',
      skin: 'rgba(218, 188, 134, 0.55)',
      border: '#22c55e',
    }, 'screen', 'GREEN STRIP', 'bc');

    // Blue record (deep shadow richness & cool specular contrast)
    drawStrip(maxShift, maxShift * 0.14, {
      bg: 'rgba(28, 78, 196, 0.42)',
      curtain: 'rgba(14, 42, 108, 0.48)',
      fold: 'rgba(8, 22, 66, 0.52)',
      spot: 'rgba(132, 184, 255, 0.44)',
      crimson: 'rgba(68, 14, 48, 0.35)',
      skin: 'rgba(142, 152, 224, 0.36)',
      border: '#3b82f6',
    }, 'screen', 'BLUE STRIP', 'tr');

    drawFilmGrain(ctx, w, h, t, 0.08, { monochrome: false });
    drawVignette(ctx, w, h, 0.34);
    if (!state.isCard) {
      drawBadge(ctx, peel < 0.1 ? '3-STRIP REGISTERED · TECHNICOLOR' : `SEPARATED ${Math.round(peel * 100)}% · R / G / B`, w, h, true);
    }
  },
};

export default DEMOS;
