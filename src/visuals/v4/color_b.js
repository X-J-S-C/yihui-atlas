// 60fps HTML5 Canvas high-craft visual demos for Wave 1 `color` slice 2 (32 terms).
// Covers movie grading, cultural/stylistic palettes, color science & digital engineering,
// and optical blend modes / transparency. Pure Canvas 2D, deterministic, zero network deps.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  roundRect,
  drawBadge,
  mulberry32,
  fbm2D,
  drawPaperGrain,
  drawHalftone,
  drawFilmGrain,
  drawVolumetricRays,
  drawPrismDispersion,
  drawColorWheel,
  drawSpherePBR,
  drawEditorialLabel,
} from '../engine.js';

const TWO_PI = Math.PI * 2;

// ── Shared Color Science & Math Utilities ────────────────────────────────────

function srgbToLinear(c) {
  const v = clamp(c, 0, 1);
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
  const v = clamp(c, 0, 1);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

// Accurate OKLCH (L in 0..1, C in 0..0.4, hDeg in 0..360) -> [r, g, b] in 0..255 + inGamut flag
function oklchToRgb(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  const inGamut = lr >= -0.001 && lr <= 1.001 && lg >= -0.001 && lg <= 1.001 && lb >= -0.001 && lb <= 1.001;
  return {
    r: Math.round(linearToSrgb(lr) * 255),
    g: Math.round(linearToSrgb(lg) * 255),
    b: Math.round(linearToSrgb(lb) * 255),
    inGamut,
  };
}

function hslToRgb(hDeg, sPct, lPct) {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = clamp(sPct / 100, 0, 1);
  const l = clamp(lPct / 100, 0, 1);
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    let u = t;
    if (u < 0) u += 1;
    if (u > 1) u -= 1;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(h + 1 / 3) * 255),
    Math.round(hue2rgb(h) * 255),
    Math.round(hue2rgb(h - 1 / 3) * 255),
  ];
}

function rgbStr(rgb, a = 1) {
  const r = Math.round(clamp(rgb[0], 0, 255));
  const g = Math.round(clamp(rgb[1], 0, 255));
  const b = Math.round(clamp(rgb[2], 0, 255));
  return a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function mixRgb(a, b, t) {
  const k = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function relativeLuminance(rgb) {
  const r = srgbToLinear(rgb[0] / 255);
  const g = srgbToLinear(rgb[1] / 255);
  const b = srgbToLinear(rgb[2] / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// Perceptual lightness Oklab L (0..1) from sRGB [r,g,b]
function srgbToOklabL(rgb) {
  const r = srgbToLinear(rgb[0] / 255);
  const g = srgbToLinear(rgb[1] / 255);
  const b = srgbToLinear(rgb[2] / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return clamp(0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 0, 1);
}

// Viénot 1999 Deuteranopia (red-green CVD) accurate linear-RGB simulation
function simulateDeuteranopia(rgb) {
  const r = srgbToLinear(rgb[0] / 255);
  const g = srgbToLinear(rgb[1] / 255);
  const b = srgbToLinear(rgb[2] / 255);
  const dr = 0.625 * r + 0.375 * g;
  const dg = 0.700 * r + 0.300 * g;
  const db = 0.300 * g + 0.700 * b;
  return [
    Math.round(linearToSrgb(dr) * 255),
    Math.round(linearToSrgb(dg) * 255),
    Math.round(linearToSrgb(db) * 255),
  ];
}

function drawSubtleVignette(ctx, w, h, strength = 0.38) {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(6,6,8,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawSplitCurtain(ctx, x, h, leftLabel, rightLabel, dark = true) {
  ctx.save();
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.82)' : 'rgba(24,22,20,0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, h);
  ctx.stroke();

  // Tactile split knob
  const cy = h * 0.5;
  ctx.fillStyle = dark ? 'rgba(18,18,22,0.88)' : 'rgba(248,245,238,0.92)';
  ctx.beginPath();
  ctx.arc(x, cy, 9, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.75)' : 'rgba(24,22,20,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = dark ? '#ffffff' : '#1a1816';
  ctx.beginPath();
  ctx.moveTo(x - 4.5, cy);
  ctx.lineTo(x - 1.5, cy - 2.6);
  ctx.lineTo(x - 1.5, cy + 2.6);
  ctx.closePath();
  ctx.moveTo(x + 4.5, cy);
  ctx.lineTo(x + 1.5, cy - 2.6);
  ctx.lineTo(x + 1.5, cy + 2.6);
  ctx.closePath();
  ctx.fill();

  if (leftLabel && x > 64) {
    drawEditorialLabel(ctx, leftLabel, 10, 10, { dark, pill: true, fontSize: 8.5 });
  }
  if (rightLabel && ctx.canvas.width - x > 64) {
    // Use logical width derived from transform or fallback cleanly
    const logicalW = ctx.getTransform ? ctx.canvas.width / (ctx.getTransform().a || 1) : ctx.canvas.width;
    if (logicalW - x > 64) {
      drawEditorialLabel(ctx, rightLabel, logicalW - 10, 10, { align: 'right', dark, pill: true, fontSize: 8.5 });
    }
  }
  ctx.restore();
}

// ── 1. selective-desaturation ────────────────────────────────────────────────
function drawSelectiveDesaturation(ctx, w, h, t, state) {
  const hues = [
    { name: 'RED', zh: '绯红', deg: 4, rgb: [232, 46, 58] },
    { name: 'AMBER', zh: '琥珀', deg: 44, rgb: [244, 178, 36] },
    { name: 'EMERALD', zh: '翠绿', deg: 138, rgb: [38, 198, 118] },
    { name: 'CYAN', zh: '电青', deg: 192, rgb: [36, 206, 232] },
    { name: 'COBALT', zh: '钴蓝', deg: 232, rgb: [68, 118, 246] },
    { name: 'MAGENTA', zh: '洋红', deg: 316, rgb: [228, 62, 186] },
  ];

  // Determine active hue index via pointer on right color ring or smooth cycle
  const wheelCx = w * 0.78;
  const wheelCy = h * 0.48;
  const wheelR = Math.min(w * 0.17, h * 0.34);

  let activeAngle = ((t * 48) % 360 + 360) % 360;
  if (state?.pointer?.inside) {
    const px = state.pointer.x * w;
    const py = state.pointer.y * h;
    if (px > w * 0.56) {
      const ang = (Math.atan2(py - wheelCy, px - wheelCx) * 180) / Math.PI;
      activeAngle = ((ang % 360) + 360) % 360;
    } else {
      activeAngle = clamp(state.pointer.x / 0.56, 0, 0.999) * 360;
    }
  }

  // Compute per-object isolation weight (0 = greyscale, 1 = vivid)
  const hueDist = (a, b) => {
    const d = Math.abs((((a - b) % 360) + 540) % 360 - 180);
    return d;
  };
  let bestIdx = 0;
  let bestD = 999;
  const weights = hues.map((hObj, idx) => {
    const d = hueDist(activeAngle, hObj.deg);
    if (d < bestD) { bestD = d; bestIdx = idx; }
    return smoothstep(52, 14, d);
  });

  // Left cinema street scene canvas
  const sceneW = w * 0.58;
  const skyG = ctx.createLinearGradient(0, 0, 0, h);
  skyG.addColorStop(0, '#17191e');
  skyG.addColorStop(0.58, '#282b31');
  skyG.addColorStop(0.60, '#14161a');
  skyG.addColorStop(1, '#0d0e11');
  ctx.fillStyle = skyG;
  ctx.fillRect(0, 0, w, h);

  // Subtle wet-street buildings in monochrome noir
  ctx.fillStyle = '#1f2228';
  ctx.fillRect(sceneW * 0.04, h * 0.14, sceneW * 0.24, h * 0.46);
  ctx.fillRect(sceneW * 0.30, h * 0.08, sceneW * 0.28, h * 0.52);
  ctx.fillRect(sceneW * 0.62, h * 0.18, sceneW * 0.32, h * 0.42);
  // Window grid
  ctx.fillStyle = 'rgba(215,220,228,0.12)';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillRect(sceneW * (0.33 + c * 0.075), h * (0.14 + r * 0.085), sceneW * 0.045, h * 0.048);
    }
  }

  const colFor = (idx) => {
    const rgb = hues[idx].rgb;
    const lum = Math.round(rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114);
    const grey = [lum, lum, lum];
    return mixRgb(grey, rgb, weights[idx]);
  };

  // 6 signature scene props mapped to the 6 hue channels
  // 0: Red Umbrella (center hero)
  const c0 = colFor(0);
  const ux = sceneW * 0.48, uy = h * 0.55;
  ctx.save();
  if (weights[0] > 0.25) {
    const glow = ctx.createRadialGradient(ux, uy, 4, ux, uy, sceneW * 0.26);
    glow.addColorStop(0, rgbStr(c0, 0.38 * weights[0]));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, sceneW, h);
  }
  ctx.fillStyle = rgbStr(c0);
  ctx.beginPath();
  ctx.arc(ux, uy, sceneW * 0.14, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d4d6dc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ux, uy);
  ctx.lineTo(ux, uy + h * 0.22);
  ctx.stroke();
  // Silhouette person
  ctx.fillStyle = '#121316';
  ctx.fillRect(ux - 5, uy + 8, 10, h * 0.19);
  ctx.restore();

  // 1: Amber Taxi (left street)
  const c1 = colFor(1);
  roundRect(ctx, sceneW * 0.07, h * 0.62, sceneW * 0.25, h * 0.13, 5);
  ctx.fillStyle = rgbStr(c1);
  ctx.fill();
  roundRect(ctx, sceneW * 0.11, h * 0.55, sceneW * 0.16, h * 0.08, 4);
  ctx.fill();
  ctx.fillStyle = '#16181c';
  ctx.beginPath();
  ctx.arc(sceneW * 0.125, h * 0.75, 5, 0, TWO_PI);
  ctx.arc(sceneW * 0.27, h * 0.75, 5, 0, TWO_PI);
  ctx.fill();

  // 2: Emerald Awning (top-left shopfront)
  const c2 = colFor(2);
  ctx.fillStyle = rgbStr(c2);
  ctx.beginPath();
  ctx.moveTo(sceneW * 0.05, h * 0.36);
  ctx.lineTo(sceneW * 0.27, h * 0.36);
  ctx.lineTo(sceneW * 0.29, h * 0.45);
  ctx.lineTo(sceneW * 0.03, h * 0.45);
  ctx.closePath();
  ctx.fill();

  // 3: Cyan Neon Sign (mid-right vertical)
  const c3 = colFor(3);
  roundRect(ctx, sceneW * 0.68, h * 0.24, sceneW * 0.18, h * 0.12, 4);
  ctx.fillStyle = rgbStr(c3, 0.24 + 0.65 * weights[3]);
  ctx.fill();
  ctx.strokeStyle = rgbStr(c3);
  ctx.lineWidth = 2;
  ctx.stroke();

  // 4: Cobalt Postbox (right sidewalk)
  const c4 = colFor(4);
  roundRect(ctx, sceneW * 0.78, h * 0.54, sceneW * 0.13, h * 0.22, [8, 8, 2, 2]);
  ctx.fillStyle = rgbStr(c4);
  ctx.fill();

  // 5: Magenta Marquee (upper center)
  const c5 = colFor(5);
  roundRect(ctx, sceneW * 0.33, h * 0.28, sceneW * 0.24, h * 0.08, 3);
  ctx.fillStyle = rgbStr(c5);
  ctx.fill();

  // Wet pavement reflections + diagonal rain
  ctx.save();
  ctx.globalAlpha = 0.24;
  for (let i = 0; i < 6; i++) {
    const rx = sceneW * (0.12 + i * 0.15);
    const col = colFor(i);
    const rg = ctx.createLinearGradient(rx, h * 0.76, rx, h * 0.96);
    rg.addColorStop(0, rgbStr(col, 0.75));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(rx - 10, h * 0.76, 20, h * 0.2);
  }
  ctx.restore();

  // Animated rain streaks
  ctx.strokeStyle = 'rgba(220,228,238,0.16)';
  ctx.lineWidth = 0.8;
  const rng = mulberry32(401);
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const rx = rng() * sceneW;
    const ry = ((rng() * h + t * (140 + rng() * 60)) % (h + 20)) - 10;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 3, ry + 11);
  }
  ctx.stroke();

  // Right Panel: 6-Channel Spectrum Ring & Channel Bars
  ctx.fillStyle = '#121317';
  ctx.fillRect(sceneW, 0, w - sceneW, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(sceneW, 0);
  ctx.lineTo(sceneW, h);
  ctx.stroke();

  drawColorWheel(ctx, wheelCx, wheelCy - h * 0.05, wheelR, [
    { angle: activeAngle, color: rgbStr(hues[bestIdx].rgb) },
  ], { innerRatio: 0.56, dark: true, showHarmonies: false });

  // Center swatch inside wheel
  ctx.beginPath();
  ctx.arc(wheelCx, wheelCy - h * 0.05, wheelR * 0.34, 0, TWO_PI);
  ctx.fillStyle = rgbStr(hues[bestIdx].rgb);
  ctx.fill();

  // 6 channel saturation sliders below wheel
  const barAreaX = sceneW + 12;
  const barAreaW = w - sceneW - 24;
  const barY = h * 0.78;
  const barW = (barAreaW - 5 * 4) / 6;
  for (let i = 0; i < 6; i++) {
    const bx = barAreaX + i * (barW + 4);
    const bh = 6 + weights[i] * 22;
    roundRect(ctx, bx, barY + 28 - bh, barW, bh, 2);
    ctx.fillStyle = rgbStr(colFor(i));
    ctx.fill();
  }

  drawFilmGrain(ctx, sceneW, h, t, 0.055);
  drawBadge(ctx, `ISOLATE · ${hues[bestIdx].name} ${hues[bestIdx].zh}`, w, h, true);
}

// ── 2. day-for-night-blue ────────────────────────────────────────────────────
function drawDayForNightBlue(ctx, w, h, t, state) {
  const split = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.08, 0.92)
    : 0.5 + 0.32 * Math.sin(t * 0.85);
  const sx = split * w;

  const drawLandscape = (night) => {
    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    if (night) {
      sky.addColorStop(0, '#040b1d');
      sky.addColorStop(0.55, '#0b1e44');
      sky.addColorStop(1, '#183b6e');
    } else {
      sky.addColorStop(0, '#3b82d6');
      sky.addColorStop(0.55, '#7cb8ef');
      sky.addColorStop(1, '#e8e5d8');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun / Fake Moon disc
    const sunX = w * 0.72, sunY = h * 0.22;
    const sunG = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, h * 0.26);
    if (night) {
      sunG.addColorStop(0, 'rgba(210,235,255,0.92)');
      sunG.addColorStop(0.22, 'rgba(92,158,238,0.42)');
      sunG.addColorStop(1, 'rgba(12,32,74,0)');
    } else {
      sunG.addColorStop(0, 'rgba(255,252,232,1)');
      sunG.addColorStop(0.25, 'rgba(255,232,165,0.55)');
      sunG.addColorStop(1, 'rgba(255,220,140,0)');
    }
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, w, h * 0.65);

    // Drifting clouds
    const drift = (t * 8) % (w + 120);
    ctx.fillStyle = night ? 'rgba(44,86,142,0.34)' : 'rgba(255,253,246,0.72)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * w * 0.34 + drift) % (w + 100)) - 50;
      const cy = h * (0.16 + (i % 2) * 0.11);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34, 9, 0, 0, TWO_PI);
      ctx.ellipse(cx + 18, cy - 4, 24, 8, 0, 0, TWO_PI);
      ctx.fill();
    }

    // Distant & midground mountain ridges
    const drawRidge = (baseY, amp, freq, phase, col) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) {
        const y = baseY - Math.sin(x * freq + phase) * amp - Math.cos(x * freq * 2.1) * amp * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    };

    drawRidge(h * 0.56, h * 0.11, 0.011, 0.8, night ? '#0e2447' : '#7395b8');
    drawRidge(h * 0.63, h * 0.09, 0.015, 2.4, night ? '#091832' : '#587856');

    // Lake / Road surface
    const lake = ctx.createLinearGradient(0, h * 0.62, 0, h);
    if (night) {
      lake.addColorStop(0, '#0c2246');
      lake.addColorStop(1, '#040a18');
    } else {
      lake.addColorStop(0, '#4c88c4');
      lake.addColorStop(1, '#2f5c8e');
    }
    ctx.fillStyle = lake;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    // Shimmering water reflection column
    for (let i = 0; i < 14; i++) {
      const ry = h * (0.65 + i * 0.024);
      const rw = (18 + Math.sin(t * 2.4 + i * 1.3) * 8) * (1 + i * 0.12);
      ctx.fillStyle = night ? 'rgba(130,192,255,0.28)' : 'rgba(255,244,205,0.48)';
      ctx.fillRect(sunX - rw * 0.5 + Math.sin(t * 1.8 + i) * 3, ry, rw, 1.8);
    }

    // Foreground shore & pine silhouettes
    ctx.fillStyle = night ? '#050c1a' : '#2f452d';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.28, h * 0.74, w * 0.45, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Warm miniature cabin/car headlights that pop in Day-for-Night
    const hx = w * 0.24, hy = h * 0.77;
    if (night) {
      const beam = ctx.createRadialGradient(hx, hy, 1, hx + 28, hy + 8, 52);
      beam.addColorStop(0, 'rgba(255,212,126,0.92)');
      beam.addColorStop(0.45, 'rgba(255,176,78,0.28)');
      beam.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + 58, hy - 6);
      ctx.lineTo(hx + 58, hy + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = night ? '#ffe3a3' : '#f4e6c6';
    ctx.beginPath();
    ctx.arc(hx, hy, 2.4, 0, TWO_PI);
    ctx.fill();
  };

  // Left: Original Daylight
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, sx, h);
  ctx.clip();
  drawLandscape(false);
  ctx.restore();

  // Right: Graded Day-for-Night (-2.0 EV + 3200K cool blue push)
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, 0, w - sx, h);
  ctx.clip();
  drawLandscape(true);
  drawFilmGrain(ctx, w, h, t, 0.06);
  ctx.restore();

  drawSplitCurtain(ctx, sx, h, 'DAYLIGHT 5600K', 'DAY-FOR-NIGHT -2.0EV', true);
  drawBadge(ctx, `GRADE · -2.0 EV / BLUE LUT`, w, h, true);
}

// ── 3. morandi-muted-palette ─────────────────────────────────────────────────
function drawMorandiMutedPalette(ctx, w, h, t, state) {
  const dust = state?.pointer?.inside
    ? clamp(state.pointer.x, 0, 1)
    : 0.5 + 0.48 * Math.sin(t * 0.9 - 0.3);

  // Gallery wall & warm stone table
  const wallCol = mixRgb([244, 240, 232], [221, 215, 206], dust);
  const tableCol = mixRgb([224, 214, 198], [198, 190, 179], dust);
  ctx.fillStyle = rgbStr(wallCol);
  ctx.fillRect(0, 0, w, h);

  // Soft arched plaster niche
  ctx.fillStyle = rgbStr(mixRgb([236, 230, 218], [210, 204, 194], dust));
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.34, Math.min(w * 0.34, h * 0.42), Math.PI, 0);
  ctx.lineTo(w * 0.5 + Math.min(w * 0.34, h * 0.42), h * 0.72);
  ctx.lineTo(w * 0.5 - Math.min(w * 0.34, h * 0.42), h * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rgbStr(tableCol);
  ctx.fillRect(0, h * 0.70, w, h * 0.30);

  const vessels = [
    { x: 0.21, w: 0.10, h: 0.34, neck: 0.42, raw: [232, 68, 86], morandi: [182, 146, 142], label: '豆沙灰' },
    { x: 0.36, w: 0.12, h: 0.46, neck: 0.30, raw: [46, 126, 226], morandi: [134, 152, 166], label: '雾霾蓝' },
    { x: 0.52, w: 0.13, h: 0.27, neck: 0.74, raw: [244, 186, 46], morandi: [198, 180, 150], label: '燕麦砂' },
    { x: 0.67, w: 0.11, h: 0.41, neck: 0.36, raw: [56, 178, 102], morandi: [148, 162, 146], label: '鼠尾灰' },
    { x: 0.81, w: 0.10, h: 0.31, neck: 0.55, raw: [216, 104, 42], morandi: [176, 144, 126], label: '陶土灰' },
  ];

  const baseY = h * 0.76;
  vessels.forEach((v, idx) => {
    const col = mixRgb(v.raw, v.morandi, dust);
    const vx = v.x * w;
    const vw = v.w * w;
    const vh = v.h * h;
    const breath = Math.sin(t * 1.1 + idx * 0.8) * 1.2;

    // Soft diffused tabletop cast shadow
    ctx.fillStyle = rgbStr(mixRgb([145, 138, 128], [156, 150, 142], dust), 0.34);
    ctx.beginPath();
    ctx.ellipse(vx + vw * 0.28, baseY + 2, vw * 0.62, 5.5, 0, 0, TWO_PI);
    ctx.fill();

    // Sculpted ceramic silhouette
    const g = ctx.createLinearGradient(vx - vw * 0.5, baseY - vh, vx + vw * 0.5, baseY);
    g.addColorStop(0, rgbStr(mixRgb(col, [252, 248, 240], 0.22)));
    g.addColorStop(0.55, rgbStr(col));
    g.addColorStop(1, rgbStr(mixRgb(col, [78, 72, 66], 0.28)));

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(vx - vw * 0.38, baseY);
    ctx.bezierCurveTo(
      vx - vw * 0.62, baseY - vh * 0.36,
      vx - vw * 0.48, baseY - vh * 0.66,
      vx - vw * v.neck * 0.5, baseY - vh + breath
    );
    ctx.lineTo(vx + vw * v.neck * 0.5, baseY - vh + breath);
    ctx.bezierCurveTo(
      vx + vw * 0.48, baseY - vh * 0.66,
      vx + vw * 0.62, baseY - vh * 0.36,
      vx + vw * 0.38, baseY
    );
    ctx.closePath();
    ctx.fill();

    // Rim ellipse
    ctx.fillStyle = rgbStr(mixRgb(col, [90, 84, 78], 0.26));
    ctx.beginPath();
    ctx.ellipse(vx, baseY - vh + breath, vw * v.neck * 0.5, 2.4, 0, 0, TWO_PI);
    ctx.fill();
  });

  // Top palette swatch strip + grey-mix gauge
  const swW = 14, swH = 10;
  vessels.forEach((v, i) => {
    const col = mixRgb(v.raw, v.morandi, dust);
    roundRect(ctx, 12 + i * (swW + 4), 11, swW, swH, 3);
    ctx.fillStyle = rgbStr(col);
    ctx.fill();
  });

  // Slider bar top-right
  const slW = Math.min(96, w * 0.28);
  const slX = w - slW - 12;
  const slY = 16;
  roundRect(ctx, slX, slY - 2, slW, 4, 2);
  ctx.fillStyle = 'rgba(48,44,38,0.16)';
  ctx.fill();
  roundRect(ctx, slX, slY - 2, slW * dust, 4, 2);
  ctx.fillStyle = 'rgba(116,108,98,0.72)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(slX + slW * dust, slY, 4.5, 0, TWO_PI);
  ctx.fillStyle = '#5a534a';
  ctx.fill();

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.16 });
  drawBadge(ctx, `GREY MIX · ${Math.round(dust * 100)}% ${dust > 0.6 ? 'MORANDI' : 'VIVID'}`, w, h, false);
}

// ── 4. pastel-macaron ────────────────────────────────────────────────────────
function drawPastelMacaron(ctx, w, h, t, state) {
  const swatches = [
    { name: 'SAKURA', zh: '樱花粉', pure: [242, 68, 128], pastel: [250, 206, 222], L: 87, C: 22 },
    { name: 'MINT', zh: '薄荷冰', pure: [32, 202, 162], pastel: [198, 240, 228], L: 91, C: 18 },
    { name: 'LEMON', zh: '奶油黄', pure: [246, 198, 32], pastel: [252, 240, 192], L: 94, C: 24 },
    { name: 'SKY', zh: '云朵蓝', pure: [52, 152, 244], pastel: [204, 228, 250], L: 89, C: 19 },
    { name: 'LILAC', zh: '薰衣紫', pure: [152, 92, 238], pastel: [224, 210, 248], L: 86, C: 20 },
  ];

  // Luminous creamy white backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fffdf9');
  bg.addColorStop(1, '#f7f3fa');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle pastel cloud aura behind cards
  swatches.forEach((s, i) => {
    const cx = w * (0.14 + i * 0.18) + Math.sin(t * 0.8 + i) * 6;
    const cy = h * 0.44 + Math.cos(t * 0.9 + i * 1.4) * 5;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, h * 0.34);
    cg.addColorStop(0, rgbStr(s.pastel, 0.55));
    cg.addColorStop(1, rgbStr(s.pastel, 0));
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, w, h);
  });

  // Active column
  const activeIdx = state?.pointer?.inside
    ? clamp(Math.floor(state.pointer.x * swatches.length), 0, swatches.length - 1)
    : Math.floor((t * 0.75) % swatches.length);

  const milkPhase = 0.68 + 0.30 * (0.5 + 0.5 * Math.sin(t * 1.1));
  const colW = (w - 28) / swatches.length;

  swatches.forEach((s, i) => {
    const x = 14 + i * colW + 4;
    const cw = colW - 8;
    const isAct = i === activeIdx;
    const lift = isAct ? -5 : 0;

    // Top pure pigment droplet
    const dropX = x + cw * 0.5;
    const dropY = h * 0.16 + Math.sin(t * 1.8 + i) * 2.5;
    ctx.fillStyle = rgbStr(s.pure);
    ctx.beginPath();
    ctx.arc(dropX, dropY, isAct ? 7.5 : 6, 0, TWO_PI);
    ctx.fill();

    // Milky mixing stream down into macaron tile
    const stream = ctx.createLinearGradient(dropX, dropY, dropX, h * 0.36);
    stream.addColorStop(0, rgbStr(s.pure, 0.85));
    stream.addColorStop(0.55, rgbStr([255, 255, 255], 0.9));
    stream.addColorStop(1, rgbStr(s.pastel, 0.95));
    ctx.strokeStyle = stream;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(dropX, dropY + 7);
    ctx.lineTo(dropX, h * 0.34 + lift);
    ctx.stroke();

    // Clean tinted shadow (never grey!)
    const tileY = h * 0.34 + lift;
    const tileH = h * 0.44;
    roundRect(ctx, x + 2, tileY + 7, cw - 4, tileH, 12);
    ctx.fillStyle = rgbStr(mixRgb(s.pastel, s.pure, 0.35), 0.32);
    ctx.fill();

    // Pastel macaron tile
    const blended = mixRgb(s.pure, s.pastel, milkPhase);
    roundRect(ctx, x, tileY, cw, tileH, 12);
    ctx.fillStyle = rgbStr(blended);
    ctx.fill();
    ctx.strokeStyle = isAct ? rgbStr(s.pure, 0.65) : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = isAct ? 1.8 : 1.2;
    ctx.stroke();

    // Cream stripe inside macaron
    roundRect(ctx, x + 6, tileY + tileH * 0.46, cw - 12, 5, 2.5);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fill();

    // Label
    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(54,48,60,0.72)';
    ctx.textAlign = 'center';
    ctx.fillText(s.zh, x + cw * 0.5, tileY + tileH - 8);
  });

  const sel = swatches[activeIdx];
  drawEditorialLabel(ctx, `${sel.name}  L*${sel.L} · C${sel.C}`, w - 12, 10, {
    align: 'right',
    dark: false,
    pill: true,
    accent: rgbStr(sel.pure),
    fontSize: 9,
  });
  drawBadge(ctx, `HIGH-VALUE TINT · +MILK NO MUD`, w, h, false);
}

// ── 5. earth-tone-palette ────────────────────────────────────────────────────
function drawEarthTonePalette(ctx, w, h, t, state) {
  const lightAngle = state?.pointer?.inside
    ? lerp(-0.85, 0.85, state.pointer.x)
    : Math.sin(t * 0.7) * 0.72;
  const lightElev = state?.pointer?.inside
    ? lerp(0.25, 0.9, 1 - state.pointer.y)
    : 0.55 + 0.18 * Math.cos(t * 0.5);

  const strata = [
    { name: 'LINEN 亚麻', base: [231, 220, 198], y: 0.00, amp: 0.00, freq: 0.012 },
    { name: 'SAND 沙岩', base: [208, 179, 140], y: 0.19, amp: 0.045, freq: 0.015 },
    { name: 'OCHRE 赭石', base: [188, 132, 76], y: 0.35, amp: 0.055, freq: 0.018 },
    { name: 'TERRACOTTA 陶土', base: [166, 88, 60], y: 0.52, amp: 0.050, freq: 0.014 },
    { name: 'MOSS 苔绿', base: [92, 108, 76], y: 0.69, amp: 0.045, freq: 0.020 },
    { name: 'UMBER 熟褐', base: [74, 52, 42], y: 0.84, amp: 0.035, freq: 0.017 },
  ];

  // Fill sky/linen top
  ctx.fillStyle = rgbStr(strata[0].base);
  ctx.fillRect(0, 0, w, h);

  // Draw geological sedimentary strata with raking directional diffuse lighting
  for (let i = 1; i < strata.length; i++) {
    const s = strata[i];
    const pts = [];
    for (let x = 0; x <= w; x += 6) {
      const n = fbm2D(x * s.freq * 0.4, i * 2.1, { octaves: 3, seed: 51 + i * 7 });
      const y = h * s.y + (n - 0.5) * h * s.amp * 2.2 + Math.sin(x * s.freq + i * 1.4) * h * s.amp * 0.45;
      pts.push({ x, y });
    }

    // Directional matte illumination gradient reacting to lightAngle
    const lx0 = w * (0.5 - lightAngle * 0.45);
    const lx1 = w * (0.5 + lightAngle * 0.45);
    const g = ctx.createLinearGradient(lx0, h * (s.y - 0.06), lx1, h * (s.y + 0.22));
    const lit = mixRgb(s.base, [252, 236, 206], 0.16 + 0.16 * lightElev);
    const mid = s.base;
    const shd = mixRgb(s.base, [42, 28, 22], 0.26);
    g.addColorStop(0, rgbStr(lit));
    g.addColorStop(0.52, rgbStr(mid));
    g.addColorStop(1, rgbStr(shd));

    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    // Sunlit ridge rim highlight (matte chalk edge)
    ctx.strokeStyle = rgbStr(mixRgb(s.base, [255, 244, 220], 0.36), 0.55);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let k = 0; k < pts.length; k++) {
      if (k === 0) ctx.moveTo(pts[k].x, pts[k].y + 0.8);
      else ctx.lineTo(pts[k].x, pts[k].y + 0.8);
    }
    ctx.stroke();
  }

  // Mineral flecks & handmade cold-press matte grain
  const rng = mulberry32(55);
  for (let i = 0; i < 65; i++) {
    const fx = rng() * w;
    const fy = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,232,0.22)' : 'rgba(52,36,24,0.18)';
    ctx.fillRect(fx, fy, 1.3, 1.3);
  }
  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.20 });

  // Sun angle reticle top-right
  const sunX = w * (0.5 - lightAngle * 0.36);
  const sunY = h * (0.06 + (1 - lightElev) * 0.12);
  ctx.fillStyle = 'rgba(255,244,210,0.85)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 4.5, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,196,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 9, 0, TWO_PI);
  ctx.stroke();

  const deg = Math.round(lightAngle * 60);
  drawBadge(ctx, `MINERAL MATTE · LIGHT ${deg >= 0 ? '+' : ''}${deg}°`, w, h, true);
}

// ── 6. jewel-tones ───────────────────────────────────────────────────────────
function drawJewelTones(ctx, w, h, t, state) {
  // Deep obsidian velvet backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#191422');
  bg.addColorStop(0.65, '#0d0a12');
  bg.addColorStop(1, '#050408');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const lx = state?.pointer?.inside ? state.pointer.x * w : w * (0.5 + 0.38 * Math.sin(t * 0.95));
  const ly = state?.pointer?.inside ? state.pointer.y * h : h * (0.32 + 0.18 * Math.cos(t * 1.15));

  const gems = [
    {
      name: 'EMERALD', x: w * 0.23, y: h * 0.50, r: Math.min(w, h) * 0.22,
      sides: 6, rot: t * 0.32,
      deep: [4, 58, 42], mid: [12, 134, 88], glow: [110, 255, 190],
    },
    {
      name: 'SAPPHIRE', x: w * 0.50, y: h * 0.46, r: Math.min(w, h) * 0.26,
      sides: 8, rot: -t * 0.26 + 0.4,
      deep: [10, 24, 96], mid: [22, 74, 198], glow: [130, 206, 255],
    },
    {
      name: 'GARNET', x: w * 0.77, y: h * 0.51, r: Math.min(w, h) * 0.22,
      sides: 7, rot: t * 0.36 + 1.1,
      deep: [76, 8, 28], mid: [168, 22, 60], glow: [255, 132, 166],
    },
  ];

  gems.forEach((gem) => {
    const dxL = lx - gem.x;
    const dyL = ly - gem.y;
    const lAngle = Math.atan2(dyL, dxL);
    const lDist = clamp(1 - Math.hypot(dxL, dyL) / (Math.max(w, h) * 0.72), 0.15, 1);

    // Velvet aura reflection under gem
    const aura = ctx.createRadialGradient(gem.x, gem.y + gem.r * 0.2, 2, gem.x, gem.y + gem.r * 0.2, gem.r * 1.55);
    aura.addColorStop(0, rgbStr(gem.mid, 0.36 * lDist));
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(gem.x, gem.y + gem.r * 0.2, gem.r * 1.55, 0, TWO_PI);
    ctx.fill();

    // Outer & inner table vertices
    const outer = [];
    const inner = [];
    for (let i = 0; i < gem.sides; i++) {
      const a = gem.rot + (i / gem.sides) * TWO_PI;
      outer.push({ x: gem.x + Math.cos(a) * gem.r, y: gem.y + Math.sin(a) * gem.r, a });
      inner.push({ x: gem.x + Math.cos(a + 0.18) * gem.r * 0.52, y: gem.y + Math.sin(a + 0.18) * gem.r * 0.52 });
    }

    // Faceted crown triangles with directional refraction response
    for (let i = 0; i < gem.sides; i++) {
      const j = (i + 1) % gem.sides;
      const midA = gem.rot + ((i + 0.5) / gem.sides) * TWO_PI;
      const spec = Math.pow(Math.max(0, Math.cos(midA - lAngle)), 2.2) * lDist;
      const bounce = Math.pow(Math.max(0, Math.cos(midA - lAngle + Math.PI)), 3) * 0.55;
      const fCol = mixRgb(mixRgb(gem.deep, gem.mid, 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(midA - lAngle))), gem.glow, clamp(spec * 0.9 + bounce * 0.45, 0, 1));

      ctx.beginPath();
      ctx.moveTo(outer[i].x, outer[i].y);
      ctx.lineTo(outer[j].x, outer[j].y);
      ctx.lineTo(inner[j].x, inner[j].y);
      ctx.lineTo(inner[i].x, inner[i].y);
      ctx.closePath();
      ctx.fillStyle = rgbStr(fCol);
      ctx.fill();
      ctx.strokeStyle = rgbStr(gem.glow, 0.28 + spec * 0.48);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Center table facet with internal fire
    const tg = ctx.createLinearGradient(
      gem.x - Math.cos(lAngle) * gem.r * 0.5,
      gem.y - Math.sin(lAngle) * gem.r * 0.5,
      gem.x + Math.cos(lAngle) * gem.r * 0.5,
      gem.y + Math.sin(lAngle) * gem.r * 0.5
    );
    tg.addColorStop(0, rgbStr(gem.deep));
    tg.addColorStop(0.55, rgbStr(gem.mid));
    tg.addColorStop(1, rgbStr(gem.glow, 0.95));

    ctx.beginPath();
    inner.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = tg;
    ctx.fill();

    // Specular star glint on sharpest lit corner
    const glintIdx = Math.floor((((lAngle - gem.rot) / TWO_PI % 1) + 1) % 1 * gem.sides);
    const gp = inner[glintIdx];
    const glintS = 5 + lDist * 9;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = `rgba(255,250,235,${(0.45 + lDist * 0.5).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(gp.x - glintS, gp.y);
    ctx.lineTo(gp.x + glintS, gp.y);
    ctx.moveTo(gp.x, gp.y - glintS);
    ctx.lineTo(gp.x, gp.y + glintS);
    ctx.stroke();
    ctx.restore();
  });

  drawBadge(ctx, `JEWEL TONES · LOW VALUE / HIGH CHROMA`, w, h, true);
}

// ── 7. chinese-mineral-palette ───────────────────────────────────────────────
function drawChineseMineralPalette(ctx, w, h, t, state) {
  const minerals = [
    { name: '石青', ore: '蓝铜矿 Azurite', rgb: [34, 86, 134], speck: [120, 178, 224] },
    { name: '石绿', ore: '孔雀石 Malachite', rgb: [48, 138, 112], speck: [132, 212, 182] },
    { name: '朱砂', ore: '辰砂 Cinnabar', rgb: [198, 56, 44], speck: [242, 134, 112] },
    { name: '藤黄', ore: '海藤胶 Gamboge', rgb: [214, 162, 46], speck: [248, 218, 126] },
    { name: '蛤粉', ore: '贝壳粉 Shell White', rgb: [240, 234, 222], speck: [255, 252, 245] },
  ];

  const activeIdx = state?.pointer?.inside
    ? clamp(Math.floor(state.pointer.x * minerals.length), 0, minerals.length - 1)
    : ((state?.clickCount || 0) + Math.floor(t * 0.65)) % minerals.length;

  // Aged Song-dynasty warm silk scroll background
  const silk = ctx.createLinearGradient(0, 0, 0, h);
  silk.addColorStop(0, '#e9dcc0');
  silk.addColorStop(0.55, '#dfd0ae');
  silk.addColorStop(1, '#d3c19b');
  ctx.fillStyle = silk;
  ctx.fillRect(0, 0, w, h);

  // Rolling Qianli Jiangshan (千里江山) mineral mountain layers
  const drawMountain = (yBase, amp, freq, phase, topCol, botCol, mistAlpha) => {
    const g = ctx.createLinearGradient(0, yBase - amp * 1.4, 0, yBase + amp * 1.2);
    g.addColorStop(0, rgbStr(topCol));
    g.addColorStop(0.52, rgbStr(mixRgb(topCol, botCol, 0.55)));
    g.addColorStop(1, rgbStr(botCol, 0.92));

    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const ridge =
        Math.sin(x * freq + phase) * amp * 0.65 +
        Math.sin(x * freq * 2.3 + phase * 1.7) * amp * 0.28 +
        (fbm2D(x * 0.015, phase, { octaves: 3, seed: 77 }) - 0.5) * amp * 0.5;
      ctx.lineTo(x, yBase - Math.abs(ridge));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    // Soft clam-shell white (蛤粉) valley mist ribbon
    if (mistAlpha > 0) {
      const mg = ctx.createLinearGradient(0, yBase - 14, 0, yBase + 22);
      mg.addColorStop(0, 'rgba(240,234,222,0)');
      mg.addColorStop(0.5, `rgba(240,234,222,${mistAlpha})`);
      mg.addColorStop(1, 'rgba(240,234,222,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, yBase - 14, w, 36);
    }
  };

  const drift = Math.sin(t * 0.65) * 0.48;
  drawMountain(h * 0.58, h * 0.24, 0.014, 0.5 + drift, [34, 86, 134], [186, 152, 102], 0.48);
  drawMountain(h * 0.72, h * 0.26, 0.017, 2.2 - drift * 0.85, [48, 138, 112], [198, 162, 92], 0.42);
  drawMountain(h * 0.88, h * 0.20, 0.021, 4.1 + drift * 0.7, [30, 74, 108], [176, 132, 74], 0.22);

  // Cinnabar red seal (朱砂印章) top-right
  const sealX = w - 28, sealY = 14;
  roundRect(ctx, sealX, sealY, 16, 22, 2);
  ctx.fillStyle = '#c6382c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,236,220,0.75)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sealX + 3, sealY + 3, 10, 16);

  // 5 interactive mineral pigment medallions
  const rowY = h * 0.22;
  const spacing = Math.min(48, (w - 58) / 5);
  const startX = 28;
  minerals.forEach((m, i) => {
    const mx = startX + i * spacing;
    const isAct = i === activeIdx;
    const rad = isAct ? 14 : 10.5;

    ctx.beginPath();
    ctx.arc(mx, rowY, rad + 2.5, 0, TWO_PI);
    ctx.fillStyle = isAct ? 'rgba(42,32,22,0.18)' : 'rgba(42,32,22,0.08)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(mx, rowY, rad, 0, TWO_PI);
    ctx.fillStyle = rgbStr(m.rgb);
    ctx.fill();
    ctx.strokeStyle = isAct ? '#3e2c1a' : 'rgba(248,242,228,0.8)';
    ctx.lineWidth = isAct ? 1.8 : 1.1;
    ctx.stroke();

    // Crushed mineral crystal sparkles inside active medallion
    if (isAct) {
      const rng = mulberry32(900 + i * 31);
      for (let k = 0; k < 18; k++) {
        const a = rng() * TWO_PI;
        const d = rng() * (rad - 2.5);
        const twinkle = 0.4 + 0.6 * Math.sin(t * 3.5 + k);
        ctx.fillStyle = rgbStr(m.speck, twinkle);
        ctx.fillRect(mx + Math.cos(a) * d, rowY + Math.sin(a) * d, 1.5, 1.5);
      }
    }
  });

  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.22 });

  const sel = minerals[activeIdx];
  drawEditorialLabel(ctx, `${sel.name} · ${sel.ore}`, 12, h * 0.36, {
    dark: false,
    pill: true,
    accent: rgbStr(sel.rgb),
    fontSize: 9,
  });
  drawBadge(ctx, `MINERAL PIGMENTS · 千里江山`, w, h, false);
}

// ── 8. japanese-wabi-palette ─────────────────────────────────────────────────
function drawJapaneseWabiPalette(ctx, w, h, t, state) {
  const palette = [
    { zh: '利休鼠', en: 'Rikyū-nezumi', rgb: [110, 114, 102] },
    { zh: '藍染紺', en: 'Ai-zome', rgb: [42, 62, 86] },
    { zh: '枯茶', en: 'Karecha', rgb: [122, 102, 82] },
    { zh: '銀鼠', en: 'Gin-nezumi', rgb: [164, 162, 154] },
    { zh: '和紙白', en: 'Washi', rgb: [228, 222, 210] },
    { zh: '墨染', en: 'Sumi-zome', rgb: [58, 56, 54] },
  ];

  // Warm shadowed shoji background
  ctx.fillStyle = '#d8d2c5';
  ctx.fillRect(0, 0, w, h);

  const px = state?.pointer?.inside ? state.pointer.x * w : w * (0.5 + 0.32 * Math.sin(t * 0.55));
  const py = state?.pointer?.inside ? state.pointer.y * h : h * (0.5 + 0.25 * Math.cos(t * 0.45));

  // Shoji lattice grid (3 x 2 panes) filled with Wabi-Sabi tinted shadows
  const cols = 3, rows = 2;
  const pad = 12;
  const gap = 5;
  const cw = (w - pad * 2 - gap * (cols - 1)) / cols;
  const ch = (h - pad * 2 - gap * (rows - 1)) / rows;

  // Wooden lattice frame
  ctx.fillStyle = '#3d342b';
  ctx.fillRect(pad - 4, pad - 4, w - pad * 2 + 8, h - pad * 2 + 8);

  palette.forEach((p, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cw + gap);
    const y = pad + row * (ch + gap);

    const cx = x + cw * 0.5;
    const cy = y + ch * 0.5;
    const dist = Math.hypot(px - cx, py - cy);
    const inkBloom = smoothstep(Math.max(w, h) * 0.45, 0, dist);

    // Shoji paper base with soft overcast luminance variation
    const g = ctx.createRadialGradient(
      cx + (px - w * 0.5) * 0.12,
      cy + (py - h * 0.5) * 0.12,
      4,
      cx, cy, Math.max(cw, ch) * 0.85
    );
    g.addColorStop(0, rgbStr(mixRgb(p.rgb, [242, 238, 228], 0.22 + inkBloom * 0.18)));
    g.addColorStop(1, rgbStr(mixRgb(p.rgb, [36, 34, 32], 0.16)));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, cw, ch);

    // Subtle sumi ink wash ring where pointer brushes
    if (inkBloom > 0.08) {
      const wg = ctx.createRadialGradient(px, py, 2, px, py, 46 + inkBloom * 22);
      wg.addColorStop(0, 'rgba(34,42,48,0.22)');
      wg.addColorStop(0.6, 'rgba(72,78,74,0.08)');
      wg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cw, ch);
      ctx.clip();
      ctx.fillStyle = wg;
      ctx.fillRect(x, y, cw, ch);
      ctx.restore();
    }

    // Bamboo branch shadow silhouette across shoji
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cw, ch);
    ctx.clip();
    ctx.strokeStyle = 'rgba(32,30,28,0.12)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 10, y + ch * 0.82);
    ctx.quadraticCurveTo(cx, cy + Math.sin(t * 0.6 + i) * 5, x + cw + 12, y + ch * 0.24);
    ctx.stroke();
    ctx.restore();

    // Subtle poetic kanji swatch name (top-left of each shoji pane, clear of bottom badge)
    const lum = relativeLuminance(p.rgb);
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = lum > 0.35 ? 'rgba(42,38,34,0.72)' : 'rgba(236,232,224,0.78)';
    ctx.textAlign = 'left';
    ctx.fillText(p.zh, x + 7, y + 14);
  });

  // Floating serene dust motes stirred by pointer
  const rng = mulberry32(808);
  for (let i = 0; i < 24; i++) {
    const mx = ((rng() * w + t * (4 + rng() * 5) + (px - w * 0.5) * 0.08) % w + w) % w;
    const my = ((rng() * h - t * (2 + rng() * 3)) % h + h) % h;
    const alpha = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.6 + i));
    ctx.fillStyle = `rgba(248,244,234,${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(mx, my, 1 + rng() * 1.2, 0, TWO_PI);
    ctx.fill();
  }

  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.24 });
  drawBadge(ctx, `WABI-SABI · 陰翳幽玄`, w, h, true);
}

// ── 9. nordic-desaturated ────────────────────────────────────────────────────
function drawNordicDesaturated(ctx, w, h, t, state) {
  const sunShift = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.05, 0.95)
    : 0.5 + 0.38 * Math.sin(t * 0.65);

  // High-value cool stone wall & pale birch floor
  const wallG = ctx.createLinearGradient(0, 0, w, h * 0.68);
  wallG.addColorStop(0, '#eef2f5');
  wallG.addColorStop(1, '#dde4e9');
  ctx.fillStyle = wallG;
  ctx.fillRect(0, 0, w, h * 0.68);

  const floorG = ctx.createLinearGradient(0, h * 0.68, 0, h);
  floorG.addColorStop(0, '#e8dfd1');
  floorG.addColorStop(1, '#d9ccb8');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Nordic tall window on left
  const winX = w * 0.07, winY = h * 0.12, winW = w * 0.18, winH = h * 0.46;
  const skyG = ctx.createLinearGradient(winX, winY, winX, winY + winH);
  skyG.addColorStop(0, '#c6dae8');
  skyG.addColorStop(1, '#f4efe6');
  ctx.fillStyle = skyG;
  ctx.fillRect(winX, winY, winW, winH);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(winX, winY, winW, winH);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.5, winY);
  ctx.lineTo(winX + winW * 0.5, winY + winH);
  ctx.moveTo(winX, winY + winH * 0.52);
  ctx.lineTo(winX + winW, winY + winH * 0.52);
  ctx.stroke();

  // Dynamic low winter sunbeam parallelogram across wall and floor
  const reachX = w * (0.34 + sunShift * 0.52);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beamG = ctx.createLinearGradient(winX + winW, winY, reachX, h * 0.88);
  beamG.addColorStop(0, 'rgba(255,244,218,0.48)');
  beamG.addColorStop(0.6, 'rgba(255,234,196,0.22)');
  beamG.addColorStop(1, 'rgba(255,226,184,0)');
  ctx.fillStyle = beamG;
  ctx.beginPath();
  ctx.moveTo(winX + winW, winY);
  ctx.lineTo(reachX + 26, h * 0.68);
  ctx.lineTo(reachX - 24, h * 0.94);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Framed minimalist mist-blue canvas on wall
  roundRect(ctx, w * 0.42, h * 0.16, w * 0.18, h * 0.26, 2);
  ctx.fillStyle = '#9db4c2';
  ctx.fill();
  ctx.strokeStyle = '#c8b69e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#dce5ea';
  ctx.beginPath();
  ctx.arc(w * 0.51, h * 0.29, Math.min(w, h) * 0.065, 0, TWO_PI);
  ctx.fill();

  // Oat-linen rug
  roundRect(ctx, w * 0.34, h * 0.74, w * 0.54, h * 0.16, 6);
  ctx.fillStyle = '#e5ded2';
  ctx.fill();

  // Minimalist Scandinavian sofa (Mist Pine Blue) + Birch wood legs
  const sx = w * 0.44, sy = h * 0.50, sw = w * 0.36, sh = h * 0.20;
  // Legs
  ctx.strokeStyle = '#c9ae89';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx + 8, sy + sh);
  ctx.lineTo(sx + 5, sy + sh + 14);
  ctx.moveTo(sx + sw - 8, sy + sh);
  ctx.lineTo(sx + sw - 5, sy + sh + 14);
  ctx.stroke();
  // Sofa body
  roundRect(ctx, sx, sy, sw, sh, 7);
  ctx.fillStyle = '#8da5b3';
  ctx.fill();
  // Oat cushion
  roundRect(ctx, sx + sw * 0.14, sy + 5, sw * 0.22, sh * 0.62, 5);
  ctx.fillStyle = '#efe9dc';
  ctx.fill();

  // Pale birch side table & ceramic cup
  const tx = w * 0.84, ty = h * 0.58;
  ctx.strokeStyle = '#c6aa84';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(tx - 10, ty + 3);
  ctx.lineTo(tx - 13, ty + 28);
  ctx.moveTo(tx + 10, ty + 3);
  ctx.lineTo(tx + 13, ty + 28);
  ctx.stroke();
  roundRect(ctx, tx - 16, ty, 32, 4.5, 2);
  ctx.fillStyle = '#dcc5a2';
  ctx.fill();

  // Warm sun highlight patch kissing the sofa/table when angle hits
  const hitWarmth = smoothstep(0.25, 0.78, sunShift);
  if (hitWarmth > 0.05) {
    const wg = ctx.createRadialGradient(reachX - 18, h * 0.66, 4, reachX - 18, h * 0.66, w * 0.22);
    wg.addColorStop(0, `rgba(255,232,190,${(0.38 * hitWarmth).toFixed(2)})`);
    wg.addColorStop(1, 'rgba(255,232,190,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, w, h);
  }

  // 4 Nordic palette chips top-right
  const chips = ['#8da5b3', '#eef2f5', '#e5ded2', '#dcc5a2'];
  chips.forEach((c, i) => {
    roundRect(ctx, w - 14 - (4 - i) * 16, 12, 13, 10, 3);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,60,0.14)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  });

  drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'cool', alpha: 0.08 });
  drawBadge(ctx, `NORDIC HYGGE · SUN ${Math.round(12 + sunShift * 26)}°`, w, h, false);
}

// ── 10. acid-fluo-palette ────────────────────────────────────────────────────
function drawAcidFluoPalette(ctx, w, h, t, state) {
  // Pure obsidian void
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, w, h);

  const px = state?.pointer?.inside ? state.pointer.x * w : w * (0.5 + 0.36 * Math.sin(t * 1.4));
  const py = state?.pointer?.inside ? state.pointer.y * h : h * (0.5 + 0.24 * Math.cos(t * 1.1));
  const energy = state?.pointer?.inside ? 1.0 : 0.75;

  // Faint acid cyber coordinate grid
  ctx.strokeStyle = 'rgba(204,255,0,0.08)';
  ctx.lineWidth = 0.8;
  for (let x = 0; x < w; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Liquid metallic chrome + Acid Lime & Laser Magenta multi-layered ribbons
  const drawRibbon = (yOff, freq, speed, col, thickness, disp) => {
    const passes = [
      { dx: -disp, dy: 0, c: 'rgba(255,0,153,0.55)' },
      { dx: disp, dy: 0, c: 'rgba(0,245,255,0.55)' },
      { dx: 0, dy: 0, c: col },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const pass of passes) {
      ctx.beginPath();
      for (let x = -8; x <= w + 8; x += 6) {
        const pull = Math.exp(-Math.pow((x - px) / (w * 0.24), 2)) * (py - h * 0.5) * 0.38 * energy;
        const y =
          h * yOff +
          Math.sin(x * freq + t * speed) * h * 0.14 +
          Math.cos(x * freq * 1.9 - t * speed * 1.3) * h * 0.055 +
          pull;
        if (x === -8) ctx.moveTo(x + pass.dx, y + pass.dy);
        else ctx.lineTo(x + pass.dx, y + pass.dy);
      }
      ctx.strokeStyle = pass.c;
      ctx.lineWidth = pass.dx === 0 ? thickness : thickness * 0.7;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  };

  const dispAmt = 2.2 + 2.4 * energy;
  // Liquid chrome metallic core band
  const chromeG = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.8);
  chromeG.addColorStop(0, '#f4f8ff');
  chromeG.addColorStop(0.28, '#556070');
  chromeG.addColorStop(0.5, '#ffffff');
  chromeG.addColorStop(0.72, '#2d323c');
  chromeG.addColorStop(1, '#d6e4f2');
  drawRibbon(0.50, 0.017, 2.2, chromeG, 10, dispAmt * 0.7);
  drawRibbon(0.42, 0.022, -2.6, '#ccff00', 4.5, dispAmt);
  drawRibbon(0.58, 0.019, 3.1, '#ff0099', 4.2, dispAmt);
  drawRibbon(0.48, 0.026, -1.9, '#00f5ff', 2.4, dispAmt * 1.2);

  // High-energy neon cursor afterimage rings
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 4; i++) {
    const lag = i * 0.18;
    const tx = state?.pointer?.inside
      ? px - i * 9 * Math.cos(t * 2)
      : w * (0.5 + 0.36 * Math.sin((t - lag) * 1.4));
    const ty = state?.pointer?.inside
      ? py - i * 5 * Math.sin(t * 2)
      : h * (0.5 + 0.24 * Math.cos((t - lag) * 1.1));
    const r = 10 + i * 7;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(204,255,0,${(0.7 - i * 0.15).toFixed(2)})` : `rgba(255,0,153,${(0.7 - i * 0.15).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();

  drawBadge(ctx, `ACID FLUO · #CCFF00 × #FF0099`, w, h, true);
}

// ── 11. kodachrome-warmth ────────────────────────────────────────────────────
function drawKodachromeWarmth(ctx, w, h, t, state) {
  const split = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.08, 0.92)
    : 0.52 + 0.34 * Math.sin(t * 0.75);
  const sx = split * w;

  const drawRoadScene = (koda) => {
    // Sky: Kodachrome shifts sky deeper cyan-blue & warm horizon
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
    if (koda) {
      sky.addColorStop(0, '#145a7c');
      sky.addColorStop(0.58, '#4f91a3');
      sky.addColorStop(1, '#f4b962');
    } else {
      sky.addColorStop(0, '#6a96bd');
      sky.addColorStop(0.58, '#a6bfd4');
      sky.addColorStop(1, '#dfd8c8');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.58);

    // Desert mesas
    ctx.fillStyle = koda ? '#a4482a' : '#968072';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    ctx.lineTo(w * 0.12, h * 0.40);
    ctx.lineTo(w * 0.30, h * 0.40);
    ctx.lineTo(w * 0.38, h * 0.56);
    ctx.lineTo(w * 0.62, h * 0.56);
    ctx.lineTo(w * 0.70, h * 0.36);
    ctx.lineTo(w * 0.88, h * 0.36);
    ctx.lineTo(w, h * 0.56);
    ctx.closePath();
    ctx.fill();

    // Sun-baked ochre ground
    const gnd = ctx.createLinearGradient(0, h * 0.56, 0, h);
    gnd.addColorStop(0, koda ? '#c87c32' : '#b2a186');
    gnd.addColorStop(1, koda ? '#562c14' : '#7b7162');
    ctx.fillStyle = gnd;
    ctx.fillRect(0, h * 0.56, w, h * 0.44);

    // Perspective highway
    ctx.fillStyle = koda ? '#221c18' : '#4f5052';
    ctx.beginPath();
    ctx.moveTo(w * 0.46, h * 0.56);
    ctx.lineTo(w * 0.54, h * 0.56);
    ctx.lineTo(w * 0.84, h);
    ctx.lineTo(w * 0.16, h);
    ctx.closePath();
    ctx.fill();

    // Animated golden highway centerline dashes
    ctx.strokeStyle = koda ? '#f7b92c' : '#d5c79e';
    ctx.lineWidth = 2.6;
    const phase = (t * 28) % 28;
    for (let i = 0; i < 6; i++) {
      const u = clamp((i * 28 + phase) / 140, 0, 1);
      const y0 = lerp(h * 0.58, h, u * u);
      const y1 = lerp(h * 0.58, h, Math.min(1, (u + 0.09) * (u + 0.09)));
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y0);
      ctx.lineTo(w * 0.5, y1);
      ctx.stroke();
    }

    // Iconic Kodachrome warm crimson vintage motel/route sign on left
    const signX = w * 0.21, signY = h * 0.34;
    ctx.strokeStyle = koda ? '#241812' : '#55524e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(signX, signY + 18);
    ctx.lineTo(signX, h * 0.72);
    ctx.stroke();

    roundRect(ctx, signX - 24, signY - 12, 48, 28, 5);
    ctx.fillStyle = koda ? '#d42c24' : '#b46e6a';
    ctx.fill();
    ctx.strokeStyle = koda ? '#f8ca4d' : '#dcd3be';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = koda ? '#fff1c8' : '#eee9dc';
    ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RT·66', signX, signY + 5);
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, sx, h);
  ctx.clip();
  drawRoadScene(false);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, 0, w - sx, h);
  ctx.clip();
  drawRoadScene(true);
  drawFilmGrain(ctx, w, h, t, 0.085);
  ctx.restore();

  // Film sprocket edge strip along top & bottom
  ctx.fillStyle = 'rgba(12,10,8,0.82)';
  ctx.fillRect(0, 0, w, 9);
  ctx.fillRect(0, h - 9, w, 9);
  ctx.fillStyle = '#e8dcc4';
  for (let x = 8; x < w; x += 18) {
    ctx.fillRect(x, 2.5, 8, 4);
    ctx.fillRect(x, h - 6.5, 8, 4);
  }

  drawSplitCurtain(ctx, sx, h, 'FLAT DIGITAL', 'KODACHROME 64', true);
  drawBadge(ctx, `KODACHROME · RED/AMBER REVERSAL`, w, h, true);
}

// ── 12. duotone-poster ───────────────────────────────────────────────────────
function drawDuotonePoster(ctx, w, h, t, state) {
  const recipes = [
    { name: 'COBALT × CORAL', dark: [16, 36, 148], light: [255, 114, 78] },
    { name: 'PLUM × MINT', dark: [54, 18, 86], light: [108, 244, 186] },
    { name: 'PINE × PEACH', dark: [14, 62, 54], light: [255, 188, 138] },
    { name: 'INDIGO × GOLD', dark: [22, 20, 96], light: [252, 214, 58] },
    { name: 'WINE × CYAN', dark: [98, 14, 48], light: [94, 232, 248] },
    { name: 'INK × ROSE', dark: [28, 22, 34], light: [255, 126, 178] },
  ];

  const idx = ((state?.clickCount || 0) + Math.floor(t / 2.6)) % recipes.length;
  const rec = recipes[idx];
  const bias = state?.pointer?.inside
    ? lerp(0.65, 1.45, state.pointer.x)
    : 1.0 + 0.22 * Math.sin(t * 1.3);

  const mapTone = (lum) => mixRgb(rec.dark, rec.light, Math.pow(clamp(lum, 0, 1), bias));

  // Background gradient-mapped diagonal poster field
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, rgbStr(mapTone(0.08)));
  bg.addColorStop(0.55, rgbStr(mapTone(0.28)));
  bg.addColorStop(1, rgbStr(mapTone(0.04)));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Graphic sun disc behind stylized portrait silhouette
  const cx = w * 0.42, cy = h * 0.50;
  const discR = Math.min(w, h) * 0.36;
  const dg = ctx.createRadialGradient(cx - discR * 0.25, cy - discR * 0.25, 4, cx, cy, discR);
  dg.addColorStop(0, rgbStr(mapTone(0.98)));
  dg.addColorStop(0.62, rgbStr(mapTone(0.72)));
  dg.addColorStop(1, rgbStr(mapTone(0.22)));
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(cx, cy, discR, 0, TWO_PI);
  ctx.fill();

  // Sculpted stylized profile bust (mapped across 4 luminance bands)
  // Shadow neck & shoulders
  ctx.fillStyle = rgbStr(mapTone(0.14));
  ctx.beginPath();
  ctx.moveTo(cx - discR * 0.85, h);
  ctx.quadraticCurveTo(cx - discR * 0.45, cy + discR * 0.35, cx - discR * 0.12, cy + discR * 0.32);
  ctx.lineTo(cx + discR * 0.28, cy + discR * 0.34);
  ctx.quadraticCurveTo(cx + discR * 0.65, cy + discR * 0.48, cx + discR * 0.82, h);
  ctx.closePath();
  ctx.fill();

  // Lit head profile
  const headG = ctx.createLinearGradient(cx - discR * 0.35, cy - discR * 0.55, cx + discR * 0.35, cy + discR * 0.25);
  headG.addColorStop(0, rgbStr(mapTone(0.96)));
  headG.addColorStop(0.45, rgbStr(mapTone(0.56)));
  headG.addColorStop(1, rgbStr(mapTone(0.10)));
  ctx.fillStyle = headG;
  ctx.beginPath();
  ctx.ellipse(cx - 2, cy - discR * 0.08, discR * 0.34, discR * 0.44, -0.08, 0, TWO_PI);
  ctx.fill();

  // Rim highlight curve along forehead/nose/chin
  ctx.strokeStyle = rgbStr(mapTone(1.0));
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx - 2, cy - discR * 0.08, discR * 0.34, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.stroke();

  // Halftone print texture over portrait
  drawHalftone(ctx, 0, 0, w, h, {
    spacing: 8,
    minRadius: 0.3,
    maxRadius: 1.9,
    color: rgbStr(rec.dark, 0.28),
    intensityFn: (nx, ny) => clamp(Math.hypot(nx - 0.42, ny - 0.5) * 1.1, 0, 1),
  });

  // Right-side Gradient Map ramp bar & 6 recipe dots
  const rampX = w * 0.78, rampY = h * 0.16, rampW = 14, rampH = h * 0.62;
  const rg = ctx.createLinearGradient(0, rampY + rampH, 0, rampY);
  for (let s = 0; s <= 10; s++) {
    rg.addColorStop(s / 10, rgbStr(mapTone(s / 10)));
  }
  roundRect(ctx, rampX, rampY, rampW, rampH, 5);
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  recipes.forEach((r, i) => {
    const ry = rampY + (i / (recipes.length - 1)) * rampH;
    ctx.beginPath();
    ctx.arc(rampX + rampW + 14, ry, i === idx ? 5 : 3.2, 0, TWO_PI);
    ctx.fillStyle = rgbStr(r.light);
    ctx.fill();
    if (i === idx) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  });

  drawBadge(ctx, `DUOTONE · ${rec.name}`, w, h, true);
}

// ── 13. bauhaus-primary-grid ─────────────────────────────────────────────────
function drawBauhausPrimaryGrid(ctx, w, h, t, state) {
  const breathe = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.12, 0.92)
    : 0.52 + 0.34 * Math.sin(t * 0.85);

  // Archival warm cotton paper background
  ctx.fillStyle = '#f5f0e4';
  ctx.fillRect(0, 0, w, h);

  const margin = lerp(8, Math.min(w, h) * 0.14, breathe);
  const gx = margin;
  const gy = Math.max(8, margin * 0.65);
  const gw = w - margin * 2;
  const gh = h - gy - 34;

  // Classic asymmetrical Mondrian/Bauhaus division lines
  const v1 = gx + gw * lerp(0.46, 0.38, breathe);
  const v2 = gx + gw * lerp(0.76, 0.72, breathe);
  const h1 = gy + gh * lerp(0.48, 0.44, breathe);
  const h2 = gy + gh * lerp(0.78, 0.74, breathe);

  const pad = lerp(2, 11, breathe);

  // 1. Red Square (top-left zone)
  const sqSize = Math.min(v1 - gx - pad * 2, h1 - gy - pad * 2);
  ctx.fillStyle = '#d62828';
  ctx.fillRect(gx + pad, gy + pad, Math.max(8, sqSize), Math.max(8, sqSize));

  // 2. Cadmium Yellow Triangle (top-right zone)
  const tx0 = v1 + pad;
  const tx1 = v2 - pad;
  const ty0 = gy + pad;
  const ty1 = h1 - pad;
  ctx.fillStyle = '#f2c12e';
  ctx.beginPath();
  ctx.moveTo((tx0 + tx1) * 0.5, ty0);
  ctx.lineTo(tx1, ty1);
  ctx.lineTo(tx0, ty1);
  ctx.closePath();
  ctx.fill();

  // 3. Cobalt Blue Circle (lower-right zone)
  const cx = (v1 + v2) * 0.5 + (v2 - v1) * 0.18;
  const cy = (h1 + gh + gy) * 0.5;
  const cr = Math.max(8, Math.min((v2 - v1) * 0.44, (gy + gh - h1) * 0.44) - pad * 0.4);
  ctx.fillStyle = '#1b4d9e';
  ctx.beginPath();
  ctx.arc(cx, cy, cr, 0, TWO_PI);
  ctx.fill();

  // Small balanced black accent bar
  ctx.fillStyle = '#181715';
  ctx.fillRect(v2 + pad * 0.6, h2 + pad * 0.4, Math.max(6, gx + gw - v2 - pad * 1.2), Math.max(6, gy + gh - h2 - pad * 0.8));

  // Crisp Bauhaus black structural grid rules
  ctx.strokeStyle = '#181715';
  ctx.lineWidth = lerp(3.6, 2.2, breathe);
  ctx.strokeRect(gx, gy, gw, gh);
  ctx.beginPath();
  ctx.moveTo(v1, gy); ctx.lineTo(v1, gy + gh);
  ctx.moveTo(v2, gy); ctx.lineTo(v2, gy + gh);
  ctx.moveTo(gx, h1); ctx.lineTo(gx + gw, h1);
  ctx.moveTo(v1, h2); ctx.lineTo(gx + gw, h2);
  ctx.stroke();

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.14 });
  drawBadge(ctx, `BAUHAUS · WHITESPACE ${Math.round(breathe * 100)}%`, w, h, false);
}

// ── 14. perceptual-oklch ─────────────────────────────────────────────────────
function drawPerceptualOklch(ctx, w, h, t, state) {
  ctx.fillStyle = '#101216';
  ctx.fillRect(0, 0, w, h);

  const padX = 16;
  const barW = w - padX * 2;
  const barH = Math.max(24, h * 0.19);
  const yHsl = h * 0.15;
  const yOk = h * 0.43;
  const graphY = h * 0.69;
  const graphH = h * 0.18;

  const steps = Math.max(48, Math.floor(barW / 2));
  const stepW = barW / steps;

  const hslLums = [];
  const okLums = [];

  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const hue = u * 360;
    const x = padX + i * stepW;

    // Top bar: HSL(hue, 88%, 55%) — huge perceived luminance roller-coaster!
    const hRgb = hslToRgb(hue, 88, 55);
    ctx.fillStyle = rgbStr(hRgb);
    ctx.fillRect(x, yHsl, stepW + 0.8, barH);
    hslLums.push(srgbToOklabL(hRgb));

    // Bottom bar: OKLCH(L=0.70, C=0.125, hue) — smooth silk-like perceptual luminance!
    const oCol = oklchToRgb(0.70, 0.125, hue);
    const oRgb = [oCol.r, oCol.g, oCol.b];
    ctx.fillStyle = rgbStr(oRgb);
    ctx.fillRect(x, yOk, stepW + 0.8, barH);
    okLums.push(srgbToOklabL(oRgb));
  }

  // Subtle borders
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(padX, yHsl, barW, barH);
  ctx.strokeRect(padX, yOk, barW, barH);

  // Labels above bars
  drawEditorialLabel(ctx, 'HSL  L=55% (UNEVEN)', padX, yHsl - 13, { dark: true, fontSize: 8.5 });
  drawEditorialLabel(ctx, 'OKLCH  L=0.70 (UNIFORM)', padX, yOk - 13, { dark: true, fontSize: 8.5, accent: '#38bdf8' });

  // Perceptual luminance graph below
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  roundRect(ctx, padX, graphY, barW, graphH, 4);
  ctx.fill();

  const plotCurve = (arr, color, dashed) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    if (dashed) ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const px = padX + (i / (arr.length - 1)) * barW;
      const py = graphY + graphH - clamp((arr[i] - 0.35) / 0.62, 0, 1) * graphH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  };

  plotCurve(hslLums, '#f59e0b', true);
  plotCurve(okLums, '#38bdf8', false);

  // Vertical scanning cursor
  const scanU = state?.pointer?.inside
    ? clamp((state.pointer.x * w - padX) / barW, 0, 1)
    : (t * 0.22) % 1;
  const scanX = padX + scanU * barW;
  const idx = clamp(Math.round(scanU * (steps - 1)), 0, steps - 1);

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(scanX, yHsl - 3);
  ctx.lineTo(scanX, graphY + graphH + 2);
  ctx.stroke();

  const lumH = Math.round(hslLums[idx] * 100);
  const lumO = Math.round(okLums[idx] * 100);
  drawBadge(ctx, `L* READ · HSL ${lumH}% vs OKLCH ${lumO}%`, w, h, true);
}

// ── 15. gamut-clipping ───────────────────────────────────────────────────────
function drawGamutClipping(ctx, w, h, t, state) {
  ctx.fillStyle = '#0e1015';
  ctx.fillRect(0, 0, w, h);

  // CIE 1931 xy coordinate projection onto left plot
  const plotX = 18;
  const plotY = 14;
  const plotW = w * 0.56;
  const plotH = h - 38;
  const toScreen = (cx, cy) => ({
    x: plotX + (cx / 0.76) * plotW,
    y: plotY + (1 - cy / 0.88) * plotH,
  });

  // Approximate CIE spectral locus horseshoe vertices
  const locus = [
    [0.174, 0.005], [0.144, 0.030], [0.091, 0.133], [0.045, 0.295],
    [0.008, 0.538], [0.074, 0.834], [0.155, 0.806], [0.302, 0.692],
    [0.444, 0.555], [0.575, 0.424], [0.680, 0.320], [0.735, 0.265],
  ];

  // Paint horseshoe interior with vibrant spectral gradient
  ctx.save();
  ctx.beginPath();
  locus.forEach((pt, i) => {
    const p = toScreen(pt[0], pt[1]);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.clip();

  const g1 = ctx.createLinearGradient(plotX, plotY, plotX + plotW, plotY + plotH);
  g1.addColorStop(0, '#00ff66');
  g1.addColorStop(0.45, '#ffee33');
  g1.addColorStop(0.75, '#ff2244');
  g1.addColorStop(1, '#4422ff');
  ctx.fillStyle = g1;
  ctx.fillRect(plotX, plotY, plotW, plotH);

  const gBlue = ctx.createRadialGradient(toScreen(0.15, 0.06).x, toScreen(0.15, 0.06).y, 4, toScreen(0.15, 0.06).x, toScreen(0.15, 0.06).y, plotH * 0.62);
  gBlue.addColorStop(0, 'rgba(30,60,255,0.95)');
  gBlue.addColorStop(1, 'rgba(30,60,255,0)');
  ctx.fillStyle = gBlue;
  ctx.fillRect(plotX, plotY, plotW, plotH);

  const gWhite = ctx.createRadialGradient(toScreen(0.313, 0.329).x, toScreen(0.313, 0.329).y, 2, toScreen(0.313, 0.329).x, toScreen(0.313, 0.329).y, plotW * 0.36);
  gWhite.addColorStop(0, 'rgba(255,255,255,0.88)');
  gWhite.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gWhite;
  ctx.fillRect(plotX, plotY, plotW, plotH);
  ctx.restore();

  // Horseshoe outline
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  locus.forEach((pt, i) => {
    const p = toScreen(pt[0], pt[1]);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.stroke();

  // Display-P3 triangle (dashed cyan) & sRGB triangle (solid white)
  const p3Tri = [[0.680, 0.320], [0.265, 0.690], [0.150, 0.060]];
  const srgbTri = [[0.640, 0.330], [0.300, 0.600], [0.150, 0.060]];

  const drawTri = (pts, stroke, dashed) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = dashed ? 1.4 : 1.8;
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const p = toScreen(pt[0], pt[1]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };
  drawTri(p3Tri, '#38bdf8', true);
  drawTri(srgbTri, '#ffffff', false);

  // Interactive neon test orb venturing into out-of-sRGB green/red P3 zone
  const whitePt = [0.313, 0.329];
  const orbAngle = state?.pointer?.inside
    ? Math.atan2((1 - (state.pointer.y * h - plotY) / plotH) * 0.88 - whitePt[1], ((state.pointer.x * w - plotX) / plotW) * 0.76 - whitePt[0])
    : 1.55 + Math.sin(t * 0.85) * 1.15;
  const orbRad = state?.pointer?.inside
    ? clamp(Math.hypot(((state.pointer.x * w - plotX) / plotW) * 0.76 - whitePt[0], (1 - (state.pointer.y * h - plotY) / plotH) * 0.88 - whitePt[1]), 0.05, 0.37)
    : 0.24 + 0.11 * Math.sin(t * 1.4);

  const rawX = clamp(whitePt[0] + Math.cos(orbAngle) * orbRad, 0.08, 0.69);
  const rawY = clamp(whitePt[1] + Math.sin(orbAngle) * orbRad, 0.07, 0.72);
  // Clamp onto sRGB triangle approximation around D65
  const maxSrgbR = 0.245 - 0.04 * Math.sin(orbAngle);
  const clipped = orbRad > maxSrgbR;
  const clpR = Math.min(orbRad, maxSrgbR);
  const clpX = whitePt[0] + Math.cos(orbAngle) * clpR;
  const clpY = whitePt[1] + Math.sin(orbAngle) * clpR;

  const pRaw = toScreen(rawX, rawY);
  const pClp = toScreen(clpX, clpY);

  // Compute representative vivid vs clipped colors
  const hueDeg = (((orbAngle * 180) / Math.PI) + 390) % 360;
  const vividCol = hslToRgb(hueDeg, 100, 52);
  const flatCol = clipped ? hslToRgb(hueDeg, 46, 46) : vividCol;

  if (clipped) {
    ctx.strokeStyle = '#ff5a5a';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(pRaw.x, pRaw.y);
    ctx.lineTo(pClp.x, pClp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.beginPath();
  ctx.arc(pRaw.x, pRaw.y, 6, 0, TWO_PI);
  ctx.fillStyle = rgbStr(vividCol);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (clipped) {
    ctx.beginPath();
    ctx.arc(pClp.x, pClp.y, 4.2, 0, TWO_PI);
    ctx.fillStyle = rgbStr(flatCol);
    ctx.fill();
    ctx.strokeStyle = '#ff5a5a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Right comparison panel
  const cardX = w * 0.65;
  const cardW = w - cardX - 12;
  roundRect(ctx, cardX, 18, cardW, h * 0.30, 7);
  ctx.fillStyle = rgbStr(vividCol);
  ctx.fill();
  drawEditorialLabel(ctx, 'P3 SOURCE', cardX + 6, 22, { dark: true, pill: true, fontSize: 8 });

  roundRect(ctx, cardX, h * 0.44, cardW, h * 0.30, 7);
  ctx.fillStyle = rgbStr(flatCol);
  ctx.fill();
  drawEditorialLabel(ctx, clipped ? 'sRGB CLIPPED' : 'sRGB IN-GAMUT', cardX + 6, h * 0.48, {
    dark: true,
    pill: true,
    accent: clipped ? '#ef4444' : '#22c55e',
    fontSize: 8,
  });

  drawBadge(ctx, clipped ? `GAMUT CLIP · OUT OF sRGB` : `IN GAMUT · sRGB SAFE`, w, h, true);
}

// ── 16. vibrance-vs-saturation ───────────────────────────────────────────────
function drawVibranceVsSaturation(ctx, w, h, t, state) {
  const boost = state?.pointer?.inside
    ? clamp(state.pointer.x, 0, 1)
    : 0.5 + 0.48 * Math.sin(t * 0.9);

  // Boost helper: Saturation pushes everything hard; Vibrance boosts muted sky/sea while shielding warm skin!
  const gradeColor = (baseRgb, isSkin, isVibrance) => {
    const lum = baseRgb[0] * 0.299 + baseRgb[1] * 0.587 + baseRgb[2] * 0.114;
    const sat = (Math.max(...baseRgb) - Math.min(...baseRgb)) / 255;
    let factor;
    if (isVibrance) {
      // Skin-tone protection + stronger boost on muted background
      factor = isSkin ? 1 + boost * 0.22 : 1 + boost * (1.75 - sat * 0.9);
    } else {
      // Global raw saturation fries skin into harsh carrot-orange
      factor = 1 + boost * 2.15;
    }
    const r = clamp(lum + (baseRgb[0] - lum) * factor + (!isVibrance && isSkin ? boost * 28 : 0), 0, 255);
    const g = clamp(lum + (baseRgb[1] - lum) * factor - (!isVibrance && isSkin ? boost * 14 : 0), 0, 255);
    const b = clamp(lum + (baseRgb[2] - lum) * factor - (!isVibrance && isSkin ? boost * 24 : 0), 0, 255);
    return [r, g, b];
  };

  const drawPortraitHalf = (isVibrance) => {
    // Muted coastal sky
    const skyTop = gradeColor([142, 166, 186], false, isVibrance);
    const skyBot = gradeColor([198, 206, 212], false, isVibrance);
    const sg = ctx.createLinearGradient(0, 0, 0, h * 0.54);
    sg.addColorStop(0, rgbStr(skyTop));
    sg.addColorStop(1, rgbStr(skyBot));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h * 0.54);

    // Coastal sea & headland
    const sea = gradeColor([108, 146, 162], false, isVibrance);
    ctx.fillStyle = rgbStr(sea);
    ctx.fillRect(0, h * 0.54, w, h * 0.46);

    const hill = gradeColor([118, 138, 114], false, isVibrance);
    ctx.fillStyle = rgbStr(hill);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.54);
    ctx.quadraticCurveTo(w * 0.25, h * 0.44, w * 0.52, h * 0.54);
    ctx.quadraticCurveTo(w * 0.78, h * 0.45, w, h * 0.54);
    ctx.closePath();
    ctx.fill();

    // Stylized sunlit portrait centered across the split line!
    const cx = w * 0.5, cy = h * 0.50;
    const faceW = Math.min(w * 0.16, h * 0.26);
    const faceH = faceW * 1.24;

    // Hair & denim shoulders
    ctx.fillStyle = rgbStr(gradeColor([68, 56, 52], false, isVibrance));
    ctx.beginPath();
    ctx.ellipse(cx, cy - faceH * 0.14, faceW * 1.18, faceH * 1.05, 0, Math.PI, TWO_PI);
    ctx.fill();

    ctx.fillStyle = rgbStr(gradeColor([98, 122, 148], false, isVibrance));
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.94, faceW * 2.1, h * 0.26, 0, Math.PI, TWO_PI);
    ctx.fill();

    // Neck & Face (warm skin tone!)
    const skinLit = gradeColor([232, 186, 158], true, isVibrance);
    const skinMid = gradeColor([212, 160, 130], true, isVibrance);
    const skinCheek = gradeColor([222, 150, 126], true, isVibrance);

    ctx.fillStyle = rgbStr(skinMid);
    ctx.fillRect(cx - faceW * 0.34, cy + faceH * 0.55, faceW * 0.68, faceH * 0.52);

    const fg = ctx.createRadialGradient(cx - faceW * 0.2, cy - faceH * 0.2, 4, cx, cy, faceH * 1.1);
    fg.addColorStop(0, rgbStr(skinLit));
    fg.addColorStop(0.68, rgbStr(skinMid));
    fg.addColorStop(1, rgbStr(mixRgb(skinMid, [120, 76, 58], 0.28)));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, faceW, faceH, 0, 0, TWO_PI);
    ctx.fill();

    // Warm cheek blush (exposes carrot-orange clipping on left)
    ctx.fillStyle = rgbStr(skinCheek, 0.52);
    ctx.beginPath();
    ctx.ellipse(cx - faceW * 0.48, cy + faceH * 0.14, faceW * 0.26, faceH * 0.16, 0, 0, TWO_PI);
    ctx.ellipse(cx + faceW * 0.48, cy + faceH * 0.14, faceW * 0.26, faceH * 0.16, 0, 0, TWO_PI);
    ctx.fill();

    // Minimalist facial features
    ctx.fillStyle = 'rgba(42,30,26,0.72)';
    ctx.beginPath();
    ctx.arc(cx - faceW * 0.36, cy - faceH * 0.08, 2.5, 0, TWO_PI);
    ctx.arc(cx + faceW * 0.36, cy - faceH * 0.08, 2.5, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130,68,58,0.68)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy + faceH * 0.30, faceW * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  };

  const midX = w * 0.5;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, midX, h);
  ctx.clip();
  drawPortraitHalf(false);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(midX, 0, w - midX, h);
  ctx.clip();
  drawPortraitHalf(true);
  ctx.restore();

  // Center split divider
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(midX, 0);
  ctx.lineTo(midX, h);
  ctx.stroke();

  drawEditorialLabel(ctx, `SATURATION +${Math.round(boost * 100)}`, 10, 10, {
    dark: true, pill: true, accent: boost > 0.55 ? '#ef4444' : '#f59e0b', fontSize: 8.5,
  });
  drawEditorialLabel(ctx, `VIBRANCE +${Math.round(boost * 100)}`, w - 10, 10, {
    align: 'right', dark: true, pill: true, accent: '#22c55e', fontSize: 8.5,
  });
  drawBadge(ctx, `SKIN GUARD · NONLINEAR CHROMA`, w, h, true);
}

// ── 17. color-banding-dither ─────────────────────────────────────────────────
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

let ditherScratch = null;
function getDitherBuffer(bw, bh) {
  if (typeof document === 'undefined') return null;
  if (!ditherScratch || ditherScratch.width !== bw || ditherScratch.height !== bh) {
    ditherScratch = document.createElement('canvas');
    ditherScratch.width = bw;
    ditherScratch.height = bh;
  }
  return ditherScratch;
}

function drawColorBandingDither(ctx, w, h, t, state) {
  const split = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.08, 0.92)
    : 0.5 + 0.32 * Math.sin(t * 0.82);

  const bw = 160;
  const bh = 100;
  const buf = getDitherBuffer(bw, bh);
  const splitPx = Math.floor(split * bw);
  const levels = 7; // Low bit-depth to vividly reveal banding vs ordered dither

  const glowX = bw * (0.5 + 0.14 * Math.sin(t * 0.7));
  const glowY = bh * (0.42 + 0.08 * Math.cos(t * 0.9));

  if (buf) {
    const bctx = buf.getContext('2d');
    const img = bctx.createImageData(bw, bh);
    const data = img.data;
    const maxR = Math.hypot(bw * 0.72, bh * 0.72);

    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const d = Math.hypot(x - glowX, y - glowY) / maxR;
        const v = clamp(1 - d, 0, 1);
        const eased = v * v * (3 - 2 * v);

        const applyDither = x >= splitPx;
        const bayer = (BAYER4[y & 3][x & 3] / 16 - 0.5) * (1.15 / levels);
        const q = clamp(Math.round((eased + (applyDither ? bayer : 0)) * levels) / levels, 0, 1);

        // Deep midnight blue -> luminous glacial indigo palette
        const idx = (y * bw + x) * 4;
        data[idx] = Math.round(lerp(8, 72, q));
        data[idx + 1] = Math.round(lerp(16, 146, q));
        data[idx + 2] = Math.round(lerp(36, 228, q));
        data[idx + 3] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = '#122648';
    ctx.fillRect(0, 0, w, h);
  }

  const sx = split * w;
  drawSplitCurtain(ctx, sx, h, '3-BIT BANDING', 'BAYER 4×4 DITHER', true);

  // Zoomed 4x pixel loupe straddling the split edge so Bayer matrix is unmistakably visible
  const loupeR = Math.min(w, h) * 0.16;
  const lx = clamp(sx, loupeR + 14, w - loupeR - 14);
  const ly = h * 0.74;
  if (buf) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, loupeR, 0, TWO_PI);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    const srcW = 18, srcH = 18;
    const srcX = clamp(splitPx - srcW / 2, 0, bw - srcW);
    const srcY = clamp(Math.floor(bh * 0.5) - srcH / 2, 0, bh - srcH);
    ctx.drawImage(buf, srcX, srcY, srcW, srcH, lx - loupeR, ly - loupeR, loupeR * 2, loupeR * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx, ly - loupeR);
    ctx.lineTo(lx, ly + loupeR);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(lx, ly, loupeR, 0, TWO_PI);
    ctx.stroke();
  }

  drawBadge(ctx, `QUANTIZATION · ORDERED DITHER`, w, h, true);
}

// ── 18. additive-vs-subtractive ──────────────────────────────────────────────
function drawAdditiveVsSubtractive(ctx, w, h, t, state) {
  const isSubtractive = ((state?.clickCount || 0) + Math.floor(t / 3.8)) % 2 === 1;

  // Background flips cleanly between dark screen (RGB) and warm print paper (CMYK)
  ctx.fillStyle = isSubtractive ? '#f4efe4' : '#08090d';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.50;
  const r = Math.min(w, h) * 0.25;
  const spread = state?.pointer?.inside
    ? lerp(r * 0.34, r * 0.92, clamp(Math.hypot(state.pointer.x - 0.5, state.pointer.y - 0.5) * 2.2, 0, 1))
    : r * (0.52 + 0.22 * Math.sin(t * 1.25));

  const rot = t * 0.32;
  const circles = isSubtractive
    ? [
        { ang: rot - Math.PI / 2, col: '#00b4ef', label: 'C' },
        { ang: rot + Math.PI / 6, col: '#ec008c', label: 'M' },
        { ang: rot + (5 * Math.PI) / 6, col: '#ffdd00', label: 'Y' },
      ]
    : [
        { ang: rot - Math.PI / 2, col: '#ff2424', label: 'R' },
        { ang: rot + Math.PI / 6, col: '#18ee48', label: 'G' },
        { ang: rot + (5 * Math.PI) / 6, col: '#2258ff', label: 'B' },
      ];

  ctx.save();
  ctx.globalCompositeOperation = isSubtractive ? 'multiply' : 'lighter';
  circles.forEach((c) => {
    const x = cx + Math.cos(c.ang) * spread;
    const y = cy + Math.sin(c.ang) * spread;
    ctx.fillStyle = c.col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();
  });
  ctx.restore();

  // Channel letters & center sum indicator
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  circles.forEach((c) => {
    const x = cx + Math.cos(c.ang) * (spread + r * 0.52);
    const y = cy + Math.sin(c.ang) * (spread + r * 0.52);
    ctx.fillStyle = isSubtractive ? 'rgba(24,22,20,0.82)' : 'rgba(255,255,255,0.9)';
    ctx.fillText(c.label, x, y);
  });

  ctx.fillStyle = isSubtractive ? '#ffffff' : '#111216';
  ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(isSubtractive ? 'K' : 'W', cx, cy);

  if (isSubtractive) {
    drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.14 });
  }

  drawEditorialLabel(ctx, isSubtractive ? 'SUBTRACTIVE · CMY→BLACK' : 'ADDITIVE · RGB→WHITE', 10, 10, {
    dark: !isSubtractive,
    pill: true,
    accent: isSubtractive ? '#ec008c' : '#38bdf8',
    fontSize: 8.5,
  });
  drawBadge(ctx, isSubtractive ? `PRINT INK · MULTIPLY` : `SCREEN LIGHT · ADD`, w, h, !isSubtractive);
}

// ── 19. wcag-contrast-ratio ──────────────────────────────────────────────────
function drawWcagContrastRatio(ctx, w, h, t, state) {
  // Continuous luminance gradient from bright ivory (left) to deep indigo-black (right)
  const bgStops = [
    [248, 246, 240],
    [196, 206, 222],
    [104, 122, 152],
    [34, 44, 68],
    [12, 16, 28],
  ];
  const sampleBg = (u) => {
    const scaled = clamp(u, 0, 1) * (bgStops.length - 1);
    const i = Math.min(bgStops.length - 2, Math.floor(scaled));
    return mixRgb(bgStops[i], bgStops[i + 1], scaled - i);
  };

  const bgGrad = ctx.createLinearGradient(0, 0, w, 0);
  bgStops.forEach((c, i) => bgGrad.addColorStop(i / (bgStops.length - 1), rgbStr(c)));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Foreground text color (crisp white, or click to toggle warm amber)
  const fgRgb = (state?.clickCount || 0) % 2 === 0 ? [255, 255, 255] : [254, 215, 102];

  // Find exact X thresholds for 4.5:1 (AA) and 7.0:1 (AAA)
  let aaX = w * 0.58, aaaX = w * 0.74;
  for (let x = 0; x < w; x += 2) {
    const r = contrastRatio(fgRgb, sampleBg(x / w));
    if (r >= 4.5 && aaX === w * 0.58) aaX = x;
    if (r >= 7.0 && aaaX === w * 0.74) { aaaX = x; break; }
  }

  // Draw crisp vertical AA & AAA threshold rules (staggered vertically so labels never touch)
  const drawGate = (gx, label, ly) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '700 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.textAlign = 'center';
    ctx.fillText(label, gx, ly);
    ctx.restore();
  };
  drawGate(aaX, 'AA 4.5', 12);
  drawGate(aaaX, 'AAA 7.0', 24);

  // Draggable / gliding foreground sample card
  const u = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.14, 0.86)
    : 0.52 + 0.34 * Math.sin(t * 0.85);
  const cx = u * w;
  const cy = state?.pointer?.inside ? clamp(state.pointer.y * h, h * 0.32, h * 0.66) : h * 0.52;

  const bgRgb = sampleBg(u);
  const ratio = contrastRatio(fgRgb, bgRgb);
  const passAAA = ratio >= 7.0;
  const passAA = ratio >= 4.5;

  // Transparent card frame showing exact legibility on live background
  const cardW = 94, cardH = 58;
  roundRect(ctx, cx - cardW * 0.5, cy - cardH * 0.5, cardW, cardH, 10);
  ctx.fillStyle = rgbStr(bgRgb, 0.92);
  ctx.fill();
  ctx.strokeStyle = passAAA ? '#22c55e' : passAA ? '#84cc16' : '#ef4444';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Sample typography
  ctx.fillStyle = rgbStr(fgRgb);
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Aa', cx, cy - 6);
  ctx.font = '500 9px system-ui, sans-serif';
  ctx.fillText('可读性测试 Text', cx, cy + 16);

  // Floating status pill above card (clamped horizontally inside viewport)
  const statusCol = passAAA ? '#22c55e' : passAA ? '#84cc16' : '#ef4444';
  const statusTxt = passAAA ? 'AAA PASS' : passAA ? 'AA PASS' : 'FAIL';
  const pillX = clamp(cx, 62, w - 62);
  drawEditorialLabel(ctx, `${ratio.toFixed(2)}:1  ${statusTxt}`, pillX, cy - cardH * 0.5 - 20, {
    align: 'center',
    dark: true,
    pill: true,
    accent: statusCol,
    fontSize: 9,
  });

  drawBadge(ctx, `WCAG 2.1 · LUMINANCE RATIO`, w, h, true);
}

// ── 20. dark-mode-desaturation ───────────────────────────────────────────────
function drawDarkModeDesaturation(ctx, w, h, t, state) {
  const tame = state?.pointer?.inside
    ? clamp(state.pointer.x, 0, 1)
    : 0.5 + 0.48 * Math.sin(t * 0.95 - 0.5);

  // Dark charcoal UI background
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, w, h);

  // Elevated surface card
  const cx = 14, cy = 14, cw = w - 28, ch = h - 46;
  roundRect(ctx, cx, cy, cw, ch, 12);
  ctx.fillStyle = '#1a1d24';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Raw high-chroma light-mode colors vs tamed dark-mode colors (lower chroma + higher lightness)
  const rawBlue = [0, 82, 255];
  const safeBlue = [122, 168, 252];
  const curBlue = mixRgb(rawBlue, safeBlue, tame);

  const rawRed = [255, 24, 32];
  const safeRed = [248, 146, 152];
  const curRed = mixRgb(rawRed, safeRed, tame);

  const rawGreen = [0, 212, 74];
  const safeGreen = [126, 224, 168];
  const curGreen = mixRgb(rawGreen, safeGreen, tame);

  // Optical glare halo intensity diminishes as `tame` approaches 1
  const glare = (1 - tame) * (0.72 + 0.28 * Math.sin(t * 8));

  // Primary CTA button (Blue)
  const btnX = cx + 14, btnY = cy + 16, btnW = cw * 0.44, btnH = 30;
  if (glare > 0.05) {
    ctx.save();
    ctx.shadowColor = rgbStr(rawBlue, glare * 0.9);
    ctx.shadowBlur = 14 * glare;
    roundRect(ctx, btnX, btnY, btnW, btnH, 7);
    ctx.fillStyle = rgbStr(curBlue);
    ctx.fill();
    ctx.restore();
  } else {
    roundRect(ctx, btnX, btnY, btnW, btnH, 7);
    ctx.fillStyle = rgbStr(curBlue);
    ctx.fill();
  }
  ctx.fillStyle = tame > 0.5 ? '#0e131e' : '#ffffff';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Confirm Action', btnX + btnW * 0.5, btnY + btnH * 0.5);

  // Danger Pill (Red)
  const dX = btnX + btnW + 10, dW = cw - btnW - 38;
  roundRect(ctx, dX, btnY, dW, btnH, 7);
  ctx.fillStyle = rgbStr(curRed, 0.14);
  ctx.fill();
  ctx.strokeStyle = rgbStr(curRed, 0.85);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = rgbStr(curRed);
  ctx.fillText('Alert !', dX + dW * 0.5, btnY + btnH * 0.5);

  // Body text + accented link demonstrating visual vibration vs comfort
  ctx.textAlign = 'left';
  ctx.font = '500 10px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226,230,238,0.82)';
  ctx.fillText('System status: ', btnX, btnY + 48);
  const linkX = btnX + 76;
  if (glare > 0.08) {
    // Chromatic vibration jitter when raw neon sits on dark grey
    ctx.fillStyle = 'rgba(255,0,90,0.45)';
    ctx.fillText('Connected · Sync', linkX - 0.8 * glare, btnY + 48);
  }
  ctx.fillStyle = rgbStr(curGreen);
  ctx.fillText('Connected · Sync', linkX, btnY + 48);

  // Chroma-Taming Slider inside card bottom
  const slX = btnX, slY = cy + ch - 22, slW = cw - 28;
  roundRect(ctx, slX, slY - 2.5, slW, 5, 2.5);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  const sg = ctx.createLinearGradient(slX, 0, slX + slW, 0);
  sg.addColorStop(0, '#0052ff');
  sg.addColorStop(1, '#7aa8fc');
  roundRect(ctx, slX, slY - 2.5, slW * tame, 5, 2.5);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(slX + slW * tame, slY, 6, 0, TWO_PI);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  drawEditorialLabel(ctx, tame > 0.6 ? 'CHROMA TAMED' : 'HALATION GLARE', w - 18, cy + ch - 40, {
    align: 'right',
    dark: true,
    accent: tame > 0.6 ? '#22c55e' : '#ef4444',
    fontSize: 8,
  });
  drawBadge(ctx, `DARK ADAPT · -${Math.round(tame * 38)}% CHROMA`, w, h, true);
}

// ── 21. color-interpolation-mud ──────────────────────────────────────────────
function drawColorInterpolationMud(ctx, w, h, t, state) {
  ctx.fillStyle = '#111216';
  ctx.fillRect(0, 0, w, h);

  // Coral Red -> Vivid Cyan-Green
  const redRgb = [242, 54, 72];
  const cyanRgb = [16, 214, 186];
  // Matching OKLCH endpoints (L~0.66, C~0.19, H=20° -> H=182°)
  const okStart = { L: 0.64, C: 0.20, H: 22 };
  const okEnd = { L: 0.78, C: 0.15, H: 180 };

  const padX = 14;
  const barW = w * 0.58;
  const barH = Math.max(28, h * 0.24);
  const y1 = h * 0.18;
  const y2 = h * 0.55;
  const steps = 64;
  const sw = barW / steps;

  // Top bar: sRGB linear interpolation (passes straight through gray mud!)
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const col = mixRgb(redRgb, cyanRgb, u);
    ctx.fillStyle = rgbStr(col);
    ctx.fillRect(padX + i * sw, y1, sw + 0.8, barH);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.strokeRect(padX, y1, barW, barH);

  // Bottom bar: OKLCH polar arc interpolation (vivid golden/emerald bridge!)
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const col = oklchToRgb(
      lerp(okStart.L, okEnd.L, u),
      lerp(okStart.C, okEnd.C, u),
      lerp(okStart.H, okEnd.H, u)
    );
    ctx.fillStyle = rgbStr([col.r, col.g, col.b]);
    ctx.fillRect(padX + i * sw, y2, sw + 0.8, barH);
  }
  ctx.strokeRect(padX, y2, barW, barH);

  // Labels
  drawEditorialLabel(ctx, 'sRGB LINEAR (GRAY MUD)', padX, y1 - 13, { dark: true, accent: '#9ca3af', fontSize: 8.5 });
  drawEditorialLabel(ctx, 'OKLCH ARC (CRYSTAL CLEAR)', padX, y2 - 13, { dark: true, accent: '#38bdf8', fontSize: 8.5 });

  // Synchronized probe position
  const probeU = state?.pointer?.inside
    ? clamp((state.pointer.x * w - padX) / barW, 0, 1)
    : 0.5 + 0.42 * Math.sin(t * 1.1);
  const probeX = padX + probeU * barW;

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(probeX, y1 - 3);
  ctx.lineTo(probeX, y2 + barH + 3);
  ctx.stroke();

  // Right side: Chromaticity space wheel showing straight chord vs polar arc!
  const wCx = w * 0.81;
  const wCy = h * 0.49;
  const wR = Math.min(w * 0.15, h * 0.32);

  drawColorWheel(ctx, wCx, wCy, wR, [], { innerRatio: 0, showCrosshair: false, showHarmonies: false, dark: true });
  // Gray dead-zone core in wheel center
  const deadG = ctx.createRadialGradient(wCx, wCy, 1, wCx, wCy, wR * 0.58);
  deadG.addColorStop(0, 'rgba(130,132,134,0.95)');
  deadG.addColorStop(0.55, 'rgba(130,132,134,0.45)');
  deadG.addColorStop(1, 'rgba(130,132,134,0)');
  ctx.fillStyle = deadG;
  ctx.beginPath();
  ctx.arc(wCx, wCy, wR * 0.6, 0, TWO_PI);
  ctx.fill();

  const a0 = (22 * Math.PI) / 180;
  const a1 = (180 * Math.PI) / 180;
  const p0 = { x: wCx + Math.cos(a0) * wR * 0.78, y: wCy + Math.sin(a0) * wR * 0.78 };
  const p1 = { x: wCx + Math.cos(a1) * wR * 0.78, y: wCy + Math.sin(a1) * wR * 0.78 };

  // Straight sRGB path cutting right through gray mud!
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.setLineDash([3, 2]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Curved OKLCH arc staying rich along outer ring
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(wCx, wCy, wR * 0.78, a0, a1);
  ctx.stroke();

  // Moving probe dots on both trajectories
  const dotSrgbX = lerp(p0.x, p1.x, probeU);
  const dotSrgbY = lerp(p0.y, p1.y, probeU);
  const dotOkA = lerp(a0, a1, probeU);
  const dotOkX = wCx + Math.cos(dotOkA) * wR * 0.78;
  const dotOkY = wCy + Math.sin(dotOkA) * wR * 0.78;

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(dotSrgbX, dotSrgbY, 3.8, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(dotOkX, dotOkY, 4.2, 0, TWO_PI);
  ctx.fill();

  drawBadge(ctx, `INTERPOLATION · CHORD vs ARC`, w, h, true);
}

// ── 22. semantic-color-tokens ────────────────────────────────────────────────
function drawSemanticColorTokens(ctx, w, h, t, state) {
  const brands = [
    { name: 'COBALT', hue: 252 },
    { name: 'EMERALD', hue: 156 },
    { name: 'AMBER', hue: 58 },
    { name: 'VIOLET', hue: 294 },
    { name: 'CRIMSON', hue: 18 },
  ];
  const bIdx = ((state?.clickCount || 0) + Math.floor(t / 2.6)) % brands.length;
  const brand = brands[bIdx];

  ctx.fillStyle = '#0f1116';
  ctx.fillRect(0, 0, w, h);

  // Generate 10-step 50..950 primitive scale in OKLCH
  const steps = [
    { k: '50', L: 0.96, C: 0.02 },
    { k: '100', L: 0.91, C: 0.04 },
    { k: '200', L: 0.83, C: 0.08 },
    { k: '300', L: 0.74, C: 0.12 },
    { k: '400', L: 0.65, C: 0.15 },
    { k: '500', L: 0.56, C: 0.17 },
    { k: '600', L: 0.48, C: 0.16 },
    { k: '700', L: 0.40, C: 0.13 },
    { k: '800', L: 0.31, C: 0.09 },
    { k: '900', L: 0.22, C: 0.05 },
  ];
  const scaleColors = steps.map((s) => {
    const c = oklchToRgb(s.L, s.C, brand.hue);
    return [c.r, c.g, c.b];
  });

  // Column 1: Primitive 50..900 scale bars
  const pX = 12, pW = w * 0.17;
  const rowH = (h - 48) / steps.length;
  const pNodes = [];
  steps.forEach((s, i) => {
    const ry = 10 + i * rowH;
    roundRect(ctx, pX, ry + 1, pW, rowH - 2.5, 3);
    ctx.fillStyle = rgbStr(scaleColors[i]);
    ctx.fill();
    ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = i < 4 ? 'rgba(18,20,24,0.85)' : 'rgba(245,246,248,0.88)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.k, pX + pW * 0.5, ry + rowH * 0.5);
    pNodes.push({ x: pX + pW, y: ry + rowH * 0.5 });
  });

  // Column 2: Semantic token pills mapped from specific primitive steps
  const tokens = [
    { name: 'Surface', from: 9, rgb: scaleColors[9] },
    { name: 'Subtle', from: 7, rgb: scaleColors[7] },
    { name: 'Accent', from: 4, rgb: scaleColors[4] },
    { name: 'OnAccent', from: 0, rgb: scaleColors[0] },
  ];
  const mX = w * 0.33, mW = w * 0.23;
  const tokNodes = [];

  tokens.forEach((tk, i) => {
    const ty = 26 + i * ((h - 68) / 3.2);
    const th = 22;
    tokNodes.push({ lx: mX, rx: mX + mW, y: ty + th * 0.5, rgb: tk.rgb });

    // Glowing Bézier connection from Primitive -> Semantic
    const src = pNodes[tk.from];
    ctx.strokeStyle = rgbStr(tk.rgb, 0.7);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(src.x + 2, src.y);
    ctx.bezierCurveTo(src.x + 24, src.y, mX - 24, ty + th * 0.5, mX - 2, ty + th * 0.5);
    ctx.stroke();

    // Animated signal packet along Bézier
    const u = (t * 0.7 + i * 0.24) % 1;
    const inv = 1 - u;
    const px = inv * inv * inv * src.x + 3 * inv * inv * u * (src.x + 24) + 3 * inv * u * u * (mX - 24) + u * u * u * mX;
    const py = inv * inv * inv * src.y + 3 * inv * inv * u * src.y + 3 * inv * u * u * (ty + th * 0.5) + u * u * u * (ty + th * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, TWO_PI);
    ctx.fill();

    // Semantic pill
    roundRect(ctx, mX, ty, mW, th, 6);
    ctx.fillStyle = '#1b1f27';
    ctx.fill();
    ctx.strokeStyle = rgbStr(tk.rgb, 0.8);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = rgbStr(tk.rgb);
    ctx.beginPath();
    ctx.arc(mX + 9, ty + th * 0.5, 3.6, 0, TWO_PI);
    ctx.fill();

    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(242,244,248,0.9)';
    ctx.textAlign = 'left';
    ctx.fillText(tk.name, mX + 16, ty + th * 0.5 + 0.5);
  });

  // Column 3: Live re-skinned UI Card driven strictly by Semantic Tokens
  const cX = w * 0.64, cY = 20, cW = w - cX - 12, cH = h - 54;
  // Wires from semantic tokens to UI card
  tokNodes.forEach((tn) => {
    ctx.strokeStyle = rgbStr(tn.rgb, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tn.rx + 2, tn.y);
    ctx.lineTo(cX - 2, tn.y);
    ctx.stroke();
  });

  roundRect(ctx, cX, cY, cW, cH, 10);
  ctx.fillStyle = rgbStr(tokens[0].rgb);
  ctx.fill();
  ctx.strokeStyle = rgbStr(tokens[1].rgb);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Mini header & chip inside UI card
  roundRect(ctx, cX + 10, cY + 12, cW * 0.55, 8, 4);
  ctx.fillStyle = rgbStr(tokens[3].rgb, 0.88);
  ctx.fill();
  roundRect(ctx, cX + 10, cY + 26, cW - 20, 6, 3);
  ctx.fillStyle = rgbStr(tokens[1].rgb, 0.9);
  ctx.fill();
  roundRect(ctx, cX + 10, cY + 37, cW * 0.72, 6, 3);
  ctx.fillStyle = rgbStr(tokens[1].rgb, 0.7);
  ctx.fill();

  // Mini Accent CTA Button
  roundRect(ctx, cX + 10, cY + cH - 36, cW - 20, 24, 6);
  ctx.fillStyle = rgbStr(tokens[2].rgb);
  ctx.fill();
  ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillStyle = rgbStr(tokens[3].rgb);
  ctx.textAlign = 'center';
  ctx.fillText('DEPLOY', cX + cW * 0.5, cY + cH - 24);

  drawBadge(ctx, `TOKENS · ${brand.name} 50–900`, w, h, true);
}

// ── 23. cvd-colorblind-safety ────────────────────────────────────────────────
function drawCvdColorblindSafety(ctx, w, h, t, state) {
  ctx.fillStyle = '#111419';
  ctx.fillRect(0, 0, w, h);

  // Sweeping Deuteranopia simulation filter curtain
  const split = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.08, 0.92)
    : 0.52 + 0.36 * Math.sin(t * 0.8);
  const sx = split * w;

  const padX = 16;
  const chartW = w - padX * 2;
  const topY = 26, chartH = h * 0.30;
  const botY = h * 0.53;

  // Deterministic smooth data series
  const series = [
    (u) => 0.25 + 0.55 * Math.sin(u * 4.4 + 0.3) * 0.5 + 0.28 * u,
    (u) => 0.68 - 0.42 * Math.cos(u * 3.8 + 0.9) * 0.5 - 0.15 * u,
    (u) => 0.48 + 0.36 * Math.sin(u * 6.0 + 2.2) * 0.45,
  ];

  // Top: Bad Red / Green / Brown palette (all solid lines — collapses under Deuteranopia!)
  const badCols = [[224, 52, 46], [56, 178, 66], [164, 118, 36]];
  // Bottom: Okabe-Ito CVD-safe palette + distinct dash & glyph encoding!
  const safeCols = [[0, 114, 178], [213, 94, 0], [230, 159, 0]];
  const safeDashes = [[], [6, 3], [2, 3]];

  const drawCharts = (simulateCvd) => {
    const mapC = (rgb) => (simulateCvd ? simulateDeuteranopia(rgb) : rgb);

    [
      { y: topY, cols: badCols, dashes: [[], [], []], glyphs: false },
      { y: botY, cols: safeCols, dashes: safeDashes, glyphs: true },
    ].forEach((panel) => {
      roundRect(ctx, padX, panel.y, chartW, chartH, 7);
      ctx.fillStyle = '#181c24';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle horizontal gridlines
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      for (let g = 1; g <= 2; g++) {
        const gy = panel.y + (chartH * g) / 3;
        ctx.beginPath();
        ctx.moveTo(padX + 6, gy);
        ctx.lineTo(padX + chartW - 6, gy);
        ctx.stroke();
      }

      series.forEach((fn, sIdx) => {
        const col = mapC(panel.cols[sIdx]);
        ctx.save();
        ctx.strokeStyle = rgbStr(col);
        ctx.lineWidth = 2.2;
        ctx.setLineDash(panel.dashes[sIdx]);
        ctx.beginPath();
        const pts = [];
        for (let i = 0; i <= 28; i++) {
          const u = i / 28;
          const px = padX + 10 + u * (chartW - 20);
          const py = panel.y + chartH - 8 - clamp(fn(u + t * 0.05), 0.08, 0.92) * (chartH - 16);
          pts.push({ x: px, y: py });
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (panel.glyphs) {
          ctx.fillStyle = rgbStr(col);
          for (let i = 4; i < pts.length; i += 7) {
            const p = pts[i];
            if (sIdx === 0) {
              ctx.beginPath();
              ctx.arc(p.x, p.y, 3.2, 0, TWO_PI);
              ctx.fill();
            } else if (sIdx === 1) {
              ctx.beginPath();
              ctx.moveTo(p.x, p.y - 3.8);
              ctx.lineTo(p.x + 3.5, p.y + 3);
              ctx.lineTo(p.x - 3.5, p.y + 3);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.fillRect(p.x - 2.8, p.y - 2.8, 5.6, 5.6);
            }
          }
        }
        ctx.restore();
      });
    });
  };

  // Left: Normal Trichromat
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, sx, h);
  ctx.clip();
  drawCharts(false);
  ctx.restore();

  // Right: Simulated Deuteranopia (Red-Green Blindness)
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, 0, w - sx, h);
  ctx.clip();
  drawCharts(true);
  ctx.restore();

  drawSplitCurtain(ctx, sx, h, 'NORMAL VISION', 'DEUTERANOPIA CVD', true);

  // Subtle row tags
  drawEditorialLabel(ctx, 'RED/GREEN (FAILS)', padX + 6, topY + 4, { dark: true, fontSize: 7.5, accent: '#ef4444' });
  drawEditorialLabel(ctx, 'OKABE-ITO + SHAPES', padX + 6, botY + 4, { dark: true, fontSize: 7.5, accent: '#22c55e' });
  drawBadge(ctx, `CVD SAFE · REDUNDANT ENCODING`, w, h, true);
}

// ── 24. multiply-blend ───────────────────────────────────────────────────────
function drawMultiplyBlend(ctx, w, h, t, state) {
  // Warm watercolor cold-press white paper
  ctx.fillStyle = '#f6f2e8';
  ctx.fillRect(0, 0, w, h);

  // Light botanical pencil grid on paper showing through white areas
  ctx.strokeStyle = 'rgba(130,122,110,0.14)';
  ctx.lineWidth = 0.8;
  for (let x = 20; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  const sheetW = w * 0.44;
  const sheetH = h * 0.58;

  // Sheet A (Cyan-Teal celluloid with pure white margin & white cutout circle)
  const ax = w * 0.20 + Math.sin(t * 0.75) * w * 0.04;
  const ay = h * 0.18 + Math.cos(t * 0.65) * h * 0.03;

  // Sheet B (Amber-Coral celluloid steered by pointer or smooth glide)
  const bx = state?.pointer?.inside
    ? clamp(state.pointer.x * w - sheetW * 0.5, 10, w - sheetW - 10)
    : w * 0.36 + Math.cos(t * 0.9) * w * 0.12;
  const by = state?.pointer?.inside
    ? clamp(state.pointer.y * h - sheetH * 0.5, 10, h - sheetH - 16)
    : h * 0.24 + Math.sin(t * 0.85) * h * 0.06;

  // Sheet C (Soft Rose floating accent film)
  const cx = w * 0.48 + Math.sin(t * 0.6 + 2) * w * 0.08;
  const cy = h * 0.14 + Math.cos(t * 0.7 + 1) * h * 0.04;

  const drawCelluloid = (x, y, sw, sh, fillCol, rot, motif) => {
    ctx.save();
    ctx.translate(x + sw * 0.5, y + sh * 0.5);
    ctx.rotate(rot);
    ctx.globalCompositeOperation = 'multiply';

    // Pure white outer film margin (becomes 100% invisible in Multiply!)
    roundRect(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Inner vibrant translucent glaze
    roundRect(ctx, -sw * 0.42, -sh * 0.40, sw * 0.84, sh * 0.80, 6);
    ctx.fillStyle = fillCol;
    ctx.fill();

    // Pure white geometric stencil inside (proves white = transparent!)
    ctx.fillStyle = '#ffffff';
    if (motif === 'circle') {
      ctx.beginPath();
      ctx.arc(-sw * 0.14, -sh * 0.12, Math.min(sw, sh) * 0.16, 0, TWO_PI);
      ctx.fill();
    } else if (motif === 'stripes') {
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(-sw * 0.32, -sh * 0.22 + i * 14, sw * 0.64, 4);
      }
    }

    // Subtle crisp border to show where invisible white margin lives
    ctx.globalCompositeOperation = 'source-over';
    roundRect(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 8);
    ctx.strokeStyle = 'rgba(42,38,32,0.22)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  };

  drawCelluloid(ax, ay, sheetW, sheetH, '#3bc8e6', -0.06, 'circle');
  drawCelluloid(cx, cy, sheetW * 0.82, sheetH * 0.82, '#f778a8', 0.08, 'none');
  drawCelluloid(bx, by, sheetW, sheetH, '#f8be38', 0.04, 'stripes');

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.18 });
  drawBadge(ctx, `MULTIPLY · A × B (WHITE = CLEAR)`, w, h, false);
}

// ── 25. screen-blend-glow ────────────────────────────────────────────────────
function drawScreenBlendGlow(ctx, w, h, t, state) {
  // Pitch-dark theater chamber
  ctx.fillStyle = '#06070b';
  ctx.fillRect(0, 0, w, h);

  // Convergence target controlled by pointer or gentle figure-eight sweep
  const tx = state?.pointer?.inside ? state.pointer.x * w : w * (0.5 + 0.24 * Math.sin(t * 0.9));
  const ty = state?.pointer?.inside ? state.pointer.y * h : h * (0.44 + 0.16 * Math.sin(t * 1.8) * 0.5);

  const p1 = { x: w * 0.14, y: h * 0.92 };
  const p2 = { x: w * 0.86, y: h * 0.92 };

  const drawProjectorBeam = (ox, oy, targetX, targetY, rgb) => {
    const ang = Math.atan2(targetY - oy, targetX - ox);
    const len = Math.hypot(w, h) * 1.05;
    const spread = 0.26;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Volumetric beam cone
    const bg = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len * 0.85, oy + Math.sin(ang) * len * 0.85);
    bg.addColorStop(0, rgbStr(rgb, 0.88));
    bg.addColorStop(0.48, rgbStr(rgb, 0.42));
    bg.addColorStop(1, rgbStr(rgb, 0));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(ang - spread) * len, oy + Math.sin(ang - spread) * len);
    ctx.lineTo(ox + Math.cos(ang + spread) * len, oy + Math.sin(ang + spread) * len);
    ctx.closePath();
    ctx.fill();

    // Soft circular stage spotlight orb at target
    const spotR = Math.min(w, h) * 0.34;
    const sg = ctx.createRadialGradient(targetX, targetY, 4, targetX, targetY, spotR);
    sg.addColorStop(0, rgbStr(rgb, 0.92));
    sg.addColorStop(0.55, rgbStr(rgb, 0.38));
    sg.addColorStop(1, rgbStr(rgb, 0));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(targetX, targetY, spotR, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // Projector lens housing
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(ox, oy, 7, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = rgbStr(rgb);
    ctx.beginPath();
    ctx.arc(ox, oy, 3.5, 0, TWO_PI);
    ctx.fill();
  };

  // Beam 1 (Cyan-Teal) & Beam 2 (Coral-Amber) + subtle violet ambient spot
  const sep = Math.min(w, h) * (0.11 + 0.08 * Math.cos(t * 1.1));
  drawProjectorBeam(p1.x, p1.y, tx - sep, ty, [38, 214, 242]);
  drawProjectorBeam(p2.x, p2.y, tx + sep, ty, [255, 118, 68]);

  // Third soft violet rim halo to enrich Screen chromaticity
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.25, 4, w * 0.5, h * 0.25, Math.min(w, h) * 0.45);
  vg.addColorStop(0, 'rgba(138,88,255,0.45)');
  vg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Illuminated dust motes inside overlapping cone
  const rng = mulberry32(250);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 24; i++) {
    const mx = rng() * w;
    const my = ((rng() * h - t * (6 + rng() * 6)) % h + h) % h;
    const near = smoothstep(Math.min(w, h) * 0.48, 0, Math.hypot(mx - tx, my - ty));
    if (near > 0.08) {
      ctx.fillStyle = `rgba(255,250,240,${(0.75 * near).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(mx, my, 1 + rng() * 1.4, 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.restore();

  drawBadge(ctx, `SCREEN · 1−(1−A)(1−B) (BLACK = CLEAR)`, w, h, true);
}

// ── 26. overlay-contrast-punch ───────────────────────────────────────────────
function drawOverlayContrastPunch(ctx, w, h, t, state) {
  // Base mid-tone architectural relief scene (intentionally flat mid-contrast before Overlay!)
  const baseG = ctx.createLinearGradient(0, 0, w, h);
  baseG.addColorStop(0, '#6e7e92');
  baseG.addColorStop(0.5, '#7e868e');
  baseG.addColorStop(1, '#586270');
  ctx.fillStyle = baseG;
  ctx.fillRect(0, 0, w, h);

  // Sculpted geometric relief columns & sphere in flat mid-tones
  for (let i = 0; i < 5; i++) {
    const rx = w * (0.10 + i * 0.17);
    const rg = ctx.createLinearGradient(rx, 0, rx + w * 0.12, 0);
    rg.addColorStop(0, '#9ba3ad');
    rg.addColorStop(0.5, '#757d88');
    rg.addColorStop(1, '#545b66');
    roundRect(ctx, rx, h * 0.14, w * 0.12, h * 0.72, 6);
    ctx.fillStyle = rg;
    ctx.fill();
  }

  // Center terracotta-slate sculptural sphere
  drawSpherePBR(ctx, w * 0.5, h * 0.50, Math.min(w, h) * 0.25, {
    albedo: '#9e7c6c',
    roughness: 0.62,
    metallic: 0.08,
    fresnel: 0.25,
    castShadow: false,
  });

  // 50% Neutral Grey Overlay Layer + Dodge (Light) & Burn (Dark) Brushes!
  // Untouched 50% grey (#808080) is 100% invisible under 'overlay'
  const burnMode = (state?.clickCount || 0) % 2 === 1;
  const bx1 = state?.pointer?.inside
    ? state.pointer.x * w
    : w * (0.34 + 0.16 * Math.sin(t * 1.15));
  const by1 = state?.pointer?.inside
    ? state.pointer.y * h
    : h * (0.36 + 0.14 * Math.cos(t * 0.95));

  const bx2 = w * (0.68 - 0.14 * Math.sin(t * 1.15));
  const by2 = h * (0.64 - 0.12 * Math.cos(t * 0.95));
  const brushR = Math.min(w, h) * 0.34;

  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  // Neutral 50% grey base (invisible!)
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  // Dodge light brush (punches bright highlights!)
  const dodgeG = ctx.createRadialGradient(bx1, by1, 4, bx1, by1, brushR);
  dodgeG.addColorStop(0, burnMode ? 'rgba(10,10,14,0.95)' : 'rgba(255,248,236,0.95)');
  dodgeG.addColorStop(0.55, burnMode ? 'rgba(38,38,44,0.55)' : 'rgba(235,232,226,0.55)');
  dodgeG.addColorStop(1, 'rgba(128,128,128,0)');
  ctx.fillStyle = dodgeG;
  ctx.beginPath();
  ctx.arc(bx1, by1, brushR, 0, TWO_PI);
  ctx.fill();

  // Complementary Burn / Dodge companion brush on opposite quadrant
  const burnG = ctx.createRadialGradient(bx2, by2, 4, bx2, by2, brushR * 0.92);
  burnG.addColorStop(0, burnMode ? 'rgba(255,248,236,0.92)' : 'rgba(14,14,18,0.92)');
  burnG.addColorStop(0.55, burnMode ? 'rgba(220,220,220,0.45)' : 'rgba(42,42,48,0.45)');
  burnG.addColorStop(1, 'rgba(128,128,128,0)');
  ctx.fillStyle = burnG;
  ctx.beginPath();
  ctx.arc(bx2, by2, brushR * 0.92, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Subtle brush rings
  ctx.strokeStyle = burnMode ? 'rgba(30,30,36,0.85)' : 'rgba(255,255,255,0.82)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(bx1, by1, brushR * 0.48, 0, TWO_PI);
  ctx.stroke();
  ctx.setLineDash([]);

  drawEditorialLabel(ctx, burnMode ? 'BURN BRUSH (DARK)' : 'DODGE BRUSH (LIGHT)', 10, 10, {
    dark: true, pill: true, accent: burnMode ? '#64748b' : '#fde047', fontSize: 8.5,
  });
  drawBadge(ctx, `OVERLAY · 50% GREY = TRANSPARENT`, w, h, true);
}

// ── 27. chromatic-aberration-color ───────────────────────────────────────────
function drawChromaticAberrationColor(ctx, w, h, t, state) {
  ctx.fillStyle = '#07080c';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const px = state?.pointer?.inside ? (state.pointer.x - 0.5) * 2 : Math.sin(t * 1.1) * 0.85;
  const py = state?.pointer?.inside ? (state.pointer.y - 0.5) * 2 : Math.cos(t * 0.85) * 0.55;
  const strength = 2.6 + Math.hypot(px, py) * 5.2;

  // Spectral prism fan shooting out from central glass prism
  drawPrismDispersion(ctx, cx, cy, Math.max(w, h) * 0.55, Math.atan2(py, px), 0.34, {
    alpha: 0.42,
    t,
  });

  // Render crisp white optical target geometry split into radial R, G, B passes!
  // Displacement scales linearly with distance from optical axis (true lateral CA!)
  const channels = [
    { col: 'rgba(255, 42, 42, 0.95)', scale: 1 + strength * 0.009, dx: px * strength * 0.55, dy: py * strength * 0.35 },
    { col: 'rgba(42, 255, 118, 0.95)', scale: 1.0, dx: 0, dy: 0 },
    { col: 'rgba(48, 138, 255, 0.95)', scale: 1 - strength * 0.009, dx: -px * strength * 0.55, dy: -py * strength * 0.35 },
  ];

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  channels.forEach((ch) => {
    ctx.save();
    ctx.translate(cx + ch.dx, cy + ch.dy);
    ctx.scale(ch.scale, ch.scale);
    ctx.strokeStyle = ch.col;
    ctx.fillStyle = ch.col;

    // Concentric optical rings (outer rings show dramatically stronger red/cyan fringe!)
    const maxR = Math.min(w, h) * 0.44;
    [0.24, 0.54, 0.84, 1.0].forEach((frac, idx) => {
      ctx.lineWidth = idx === 3 ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, maxR * frac, 0, TWO_PI);
      ctx.stroke();
    });

    // Outer geometric corner brackets (farthest from axis -> max dispersion)
    const bx = w * 0.42, by = h * 0.39, bl = 16;
    ctx.lineWidth = 2.2;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(sx * bx, sy * (by - bl));
      ctx.lineTo(sx * bx, sy * by);
      ctx.lineTo(sx * (bx - bl), sy * by);
      ctx.stroke();
    });

    // Crisp central triangular prism silhouette
    const pr = Math.min(w, h) * 0.14;
    const rot = t * 0.45 + px * 0.5;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = rot + (i * TWO_PI) / 3 - Math.PI / 2;
      const vx = Math.cos(a) * pr;
      const vy = Math.sin(a) * pr;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  });
  ctx.restore();

  drawBadge(ctx, `DISPERSION · ΔRGB ${strength.toFixed(1)}px`, w, h, true);
}

// ── 28. gradient-mesh-aurora ─────────────────────────────────────────────────
function drawGradientMeshAurora(ctx, w, h, t, state) {
  // Deep indigo velvet base
  ctx.fillStyle = '#090b16';
  ctx.fillRect(0, 0, w, h);

  // 4 animated aurora control anchors
  const anchors = [
    { x: w * (0.24 + 0.12 * Math.sin(t * 0.72)), y: h * (0.28 + 0.14 * Math.cos(t * 0.61)), col: [112, 68, 255], name: 'P1' },
    { x: w * (0.76 + 0.10 * Math.cos(t * 0.84)), y: h * (0.26 + 0.13 * Math.sin(t * 0.77)), col: [24, 218, 212], name: 'P2' },
    { x: w * (0.72 + 0.12 * Math.sin(t * 0.66 + 2)), y: h * (0.74 + 0.10 * Math.cos(t * 0.91)), col: [255, 92, 138], name: 'P3' },
    { x: w * (0.26 + 0.11 * Math.cos(t * 0.78 + 1)), y: h * (0.72 + 0.12 * Math.sin(t * 0.69)), col: [252, 184, 68], name: 'P4' },
  ];

  // Pointer smoothly grabs & steers nearest anchor
  let grabbed = -1;
  if (state?.pointer?.inside) {
    const px = state.pointer.x * w;
    const py = state.pointer.y * h;
    let bestD = 1e9;
    anchors.forEach((a, i) => {
      const d = Math.hypot(a.x - px, a.y - py);
      if (d < bestD) { bestD = d; grabbed = i; }
    });
    if (grabbed >= 0) {
      anchors[grabbed].x = lerp(anchors[grabbed].x, px, 0.78);
      anchors[grabbed].y = lerp(anchors[grabbed].y, py, 0.78);
    }
  }

  // Fluid multi-lobe diffusion clouds (screen + additive soft melt)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const baseR = Math.max(w, h) * 0.56;
  anchors.forEach((a, i) => {
    const rad = baseR * (0.85 + 0.14 * Math.sin(t * 1.1 + i * 1.6));
    const g = ctx.createRadialGradient(a.x, a.y, 6, a.x, a.y, rad);
    g.addColorStop(0, rgbStr(a.col, 0.92));
    g.addColorStop(0.45, rgbStr(a.col, 0.44));
    g.addColorStop(1, rgbStr(a.col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  ctx.restore();

  // Subtle curved Coons-patch control mesh lines & anchor nodes
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = anchors[i];
    const b = anchors[(i + 1) % 4];
    const mx = (a.x + b.x) * 0.5 + Math.sin(t + i) * 10;
    const my = (a.y + b.y) * 0.5 + Math.cos(t + i) * 8;
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
  }
  ctx.stroke();

  anchors.forEach((a, i) => {
    ctx.beginPath();
    ctx.arc(a.x, a.y, i === grabbed ? 6.5 : 4.8, 0, TWO_PI);
    ctx.fillStyle = rgbStr(a.col);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });
  ctx.restore();

  drawFilmGrain(ctx, w, h, t, 0.045);
  drawBadge(ctx, `MESH GRADIENT · 4 AURORA ANCHORS`, w, h, true);
}

// ── 29. tinted-shadow ────────────────────────────────────────────────────────
function drawTintedShadow(ctx, w, h, t, state) {
  // Clean warm-ivory matte studio tabletop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#faf7f2');
  bg.addColorStop(1, '#ede7dc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Orbiting or pointer-steered directional light
  const lx = state?.pointer?.inside ? state.pointer.x * w : w * (0.5 + 0.38 * Math.cos(t * 0.85));
  const ly = state?.pointer?.inside ? state.pointer.y * h : h * (0.20 + 0.14 * Math.sin(t * 0.85));

  // Light source indicator
  const sunG = ctx.createRadialGradient(lx, ly, 2, lx, ly, 28);
  sunG.addColorStop(0, 'rgba(255,244,210,0.95)');
  sunG.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = sunG;
  ctx.beginPath();
  ctx.arc(lx, ly, 28, 0, TWO_PI);
  ctx.fill();

  // Object 1: Translucent Cyan Glass Sphere (left)
  const gx = w * 0.33, gy = h * 0.50, gr = Math.min(w, h) * 0.19;
  const dx1 = gx - lx, dy1 = gy - ly;
  const dist1 = Math.max(24, Math.hypot(dx1, dy1));
  const sx1 = gx + (dx1 / dist1) * gr * 1.05;
  const sy1 = gy + (dy1 / dist1) * gr * 0.85 + gr * 0.42;

  // Tinted translucent cyan shadow + bright concentrated caustic focal spot!
  ctx.save();
  ctx.translate(sx1, sy1);
  ctx.rotate(Math.atan2(dy1, dx1));
  const sh1 = ctx.createRadialGradient(0, 0, 2, 0, 0, gr * 1.45);
  sh1.addColorStop(0, 'rgba(56, 224, 255, 0.58)');
  sh1.addColorStop(0.45, 'rgba(14, 152, 218, 0.36)');
  sh1.addColorStop(1, 'rgba(14, 152, 218, 0)');
  ctx.fillStyle = sh1;
  ctx.beginPath();
  ctx.ellipse(0, 0, gr * 1.45, gr * 0.88, 0, 0, TWO_PI);
  ctx.fill();

  // Bright caustic refracted beam core
  const caust = ctx.createRadialGradient(gr * 0.18, 0, 1, gr * 0.18, 0, gr * 0.55);
  caust.addColorStop(0, 'rgba(210, 252, 255, 0.92)');
  caust.addColorStop(0.5, 'rgba(84, 224, 255, 0.45)');
  caust.addColorStop(1, 'rgba(84, 224, 255, 0)');
  ctx.fillStyle = caust;
  ctx.beginPath();
  ctx.ellipse(gr * 0.18, 0, gr * 0.55, gr * 0.32, 0, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Glass sphere body
  const spG = ctx.createRadialGradient(gx - (dx1 / dist1) * gr * 0.38, gy - (dy1 / dist1) * gr * 0.38, 2, gx, gy, gr);
  spG.addColorStop(0, 'rgba(235,252,255,0.95)');
  spG.addColorStop(0.32, 'rgba(56,198,242,0.72)');
  spG.addColorStop(0.78, 'rgba(10,124,196,0.82)');
  spG.addColorStop(1, 'rgba(140,236,255,0.9)');
  ctx.fillStyle = spG;
  ctx.beginPath();
  ctx.arc(gx, gy, gr, 0, TWO_PI);
  ctx.fill();

  // Object 2: Vibrant Tangerine Translucent UI Icon Tile (right)
  const ix = w * 0.67, iy = h * 0.49, is = Math.min(w, h) * 0.31;
  const dx2 = ix - lx, dy2 = iy - ly;
  const dist2 = Math.max(24, Math.hypot(dx2, dy2));
  const offX = (dx2 / dist2) * 18;
  const offY = (dy2 / dist2) * 16 + 10;

  // Lush diffused orange tinted shadow (NO dirty grey!)
  for (let k = 3; k >= 1; k--) {
    const spread = k * 5;
    roundRect(ctx, ix - is * 0.5 + offX * (k * 0.48) - spread * 0.5, iy - is * 0.5 + offY * (k * 0.48) - spread * 0.5, is + spread, is + spread, 14 + k * 2);
    ctx.fillStyle = `rgba(249, 108, 24, ${(0.22 / k).toFixed(3)})`;
    ctx.fill();
  }

  // Tangerine icon body
  const icG = ctx.createLinearGradient(ix - is * 0.5, iy - is * 0.5, ix + is * 0.5, iy + is * 0.5);
  icG.addColorStop(0, '#ff9c3b');
  icG.addColorStop(1, '#f05418');
  roundRect(ctx, ix - is * 0.5, iy - is * 0.5, is, is, 13);
  ctx.fillStyle = icG;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Crisp white icon glyph inside tile
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(ix, iy, is * 0.20, 0, TWO_PI);
  ctx.fill();

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.08 });
  drawBadge(ctx, `TINTED SHADOW · CAUSTIC TRANSMISSION`, w, h, false);
}

// ── 30. overprint-trapping ───────────────────────────────────────────────────
function drawOverprintTrapping(ctx, w, h, t, state) {
  // Warm Risograph uncoated cream paper
  ctx.fillStyle = '#f5efe2';
  ctx.fillRect(0, 0, w, h);

  // Printmaker corner crop marks
  ctx.strokeStyle = 'rgba(34,30,26,0.35)';
  ctx.lineWidth = 1;
  const m = 12;
  [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]].forEach(([x, y, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * 8); ctx.lineTo(x, y); ctx.lineTo(x + sx * 8, y);
    ctx.stroke();
  });

  // Misregistration shift controlled by pointer or gentle rhythmic slip
  const ox = state?.pointer?.inside
    ? (state.pointer.x - 0.5) * w * 0.24
    : Math.sin(t * 1.05) * w * 0.09;
  const oy = state?.pointer?.inside
    ? (state.pointer.y - 0.5) * h * 0.20
    : Math.cos(t * 0.85) * h * 0.06;

  const cx = w * 0.5;
  const cy = h * 0.48;
  const size = Math.min(w, h) * 0.31;

  // Spot Plate 1: Fluorescent Pink (#ff48b0)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#ff48b0';
  ctx.beginPath();
  ctx.arc(cx - size * 0.34 + ox * 0.5, cy + oy * 0.5, size * 0.86, 0, TWO_PI);
  ctx.fill();

  // Typographic 'R' block on pink plate
  roundRect(ctx, cx - size * 1.15 + ox * 0.5, cy - size * 0.65 + oy * 0.5, size * 0.42, size * 1.3, 4);
  ctx.fill();

  // Spot Plate 2: Teal / Lake Blue (#0096cc) -> overlap births rich Royal Purple!
  ctx.fillStyle = '#0096cc';
  roundRect(ctx, cx - size * 0.25 - ox * 0.5, cy - size * 0.72 - oy * 0.5, size * 1.42, size * 1.44, 10);
  ctx.fill();

  // Subtle halftone ink screen over both plates
  drawHalftone(ctx, w * 0.14, h * 0.12, w * 0.72, h * 0.76, {
    spacing: 7,
    minRadius: 0.2,
    maxRadius: 1.2,
    color: 'rgba(42,16,86,0.16)',
    intensityFn: (nx, ny) => 1 - Math.hypot(nx - 0.5, ny - 0.5),
  });
  ctx.restore();

  // Registration crosshairs (Pink vs Blue showing exact plate misregistration!)
  const drawRegCross = (rx, ry, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, TWO_PI);
    ctx.moveTo(rx - 8, ry); ctx.lineTo(rx + 8, ry);
    ctx.moveTo(rx, ry - 8); ctx.lineTo(rx, ry + 8);
    ctx.stroke();
  };
  drawRegCross(w - 26 + ox * 0.14, 24 + oy * 0.14, '#ff48b0');
  drawRegCross(w - 26 - ox * 0.14, 24 - oy * 0.14, '#0096cc');

  // 3-swatch ink legend top-left: Pink + Blue = Free Deep Purple
  const chips = [
    { c: '#ff48b0', txt: 'INK 1' },
    { c: '#0096cc', txt: 'INK 2' },
    { c: '#542688', txt: '3RD COLOR' },
  ];
  chips.forEach((ch, i) => {
    const x = 18 + i * 24;
    roundRect(ctx, x, 14, 16, 11, 3);
    ctx.fillStyle = ch.c;
    ctx.fill();
  });

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.18 });
  const shiftMm = (Math.hypot(ox, oy) * 0.12).toFixed(1);
  drawBadge(ctx, `OVERPRINT · SHIFT ${shiftMm}mm → 3RD INK`, w, h, false);
}

// ── 31. iridescent-spectral-shift ────────────────────────────────────────────
function thinFilmRgb(phase) {
  // Physically inspired thin-film interference RGB cosine phase offsets (R=650nm, G=532nm, B=460nm)
  const r = Math.pow(0.5 + 0.5 * Math.cos(phase), 1.4);
  const g = Math.pow(0.5 + 0.5 * Math.cos(phase + 2.05), 1.4);
  const b = Math.pow(0.5 + 0.5 * Math.cos(phase + 4.15), 1.4);
  return [
    Math.round(lerp(42, 255, r)),
    Math.round(lerp(36, 248, g)),
    Math.round(lerp(68, 255, b)),
  ];
}

function drawIridescentSpectralShift(ctx, w, h, t, state) {
  ctx.fillStyle = '#090a10';
  ctx.fillRect(0, 0, w, h);

  const tiltX = state?.pointer?.inside
    ? (state.pointer.x - 0.5) * 2
    : Math.sin(t * 0.95);
  const tiltY = state?.pointer?.inside
    ? (state.pointer.y - 0.5) * 2
    : Math.cos(t * 0.72) * 0.6;
  const incidentDeg = Math.round(Math.abs(tiltX) * 48 + 12);

  // Perspective-tilted holographic foil card
  const cx = w * 0.5;
  const cy = h * 0.45;
  const cw = Math.min(w * 0.62, 220);
  const ch = cw * 0.60;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.transform(1, tiltY * 0.08, tiltX * 0.12, 1 - Math.abs(tiltY) * 0.08, 0, 0);

  // Ambient foil drop glow
  const ambCol = thinFilmRgb(tiltX * 3.4 + t * 0.8);
  const glow = ctx.createRadialGradient(0, 12, 8, 0, 12, cw * 0.72);
  glow.addColorStop(0, rgbStr(ambCol, 0.34));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-cw, -ch, cw * 2, ch * 2);

  // Clip card body
  roundRect(ctx, -cw * 0.5, -ch * 0.5, cw, ch, 12);
  ctx.save();
  ctx.clip();

  // Base metallic obsidian foil
  ctx.fillStyle = '#181a24';
  ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);

  // Diagonal thin-film interference spectral bands sweeping smoothly with incident angle
  const bands = 28;
  const diagG = ctx.createLinearGradient(-cw * 0.65, -ch * 0.65, cw * 0.65, ch * 0.65);
  for (let i = 0; i <= bands; i++) {
    const u = i / bands;
    const phase = u * 7.2 + tiltX * 4.2 + tiltY * 2.1 + t * 0.65;
    const rgb = thinFilmRgb(phase);
    diagG.addColorStop(u, rgbStr(rgb, 0.88));
  }
  ctx.fillStyle = diagG;
  ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);

  // Micro-diffraction brushed grating lines
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 0.7;
  for (let y = -ch * 0.5; y < ch * 0.5; y += 3.5) {
    ctx.beginPath();
    ctx.moveTo(-cw * 0.5, y);
    ctx.lineTo(cw * 0.5, y);
    ctx.stroke();
  }

  // Sharp specular foil flash sweeping across card
  const flashX = tiltX * cw * 0.45;
  const fg = ctx.createLinearGradient(flashX - 28, -ch * 0.6, flashX + 28, ch * 0.6);
  fg.addColorStop(0, 'rgba(255,255,255,0)');
  fg.addColorStop(0.5, 'rgba(255,255,255,0.48)');
  fg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fg;
  ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);

  // Holographic emblem & micro-serial
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(-cw * 0.28, -ch * 0.14, 11, 0, TWO_PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-cw * 0.28, -ch * 0.14, 6, 0, TWO_PI);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HOLO·480nm', -cw * 0.38, ch * 0.32);
  ctx.textAlign = 'right';
  ctx.fillText(`θ=${incidentDeg}°`, cw * 0.38, ch * 0.32);
  ctx.restore();

  // Crisp metallic card edge highlight
  roundRect(ctx, -cw * 0.5, -ch * 0.5, cw, ch, 12);
  ctx.strokeStyle = rgbStr(ambCol, 0.85);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Bottom phase spectrum readout strip
  const spW = w * 0.42, spX = w - spW - 12, spY = h - 22;
  for (let i = 0; i < 32; i++) {
    const u = i / 31;
    ctx.fillStyle = rgbStr(thinFilmRgb(u * 7.2 + tiltX * 4.2 + t * 0.65));
    ctx.fillRect(spX + u * spW, spY, spW / 31 + 0.8, 7);
  }

  drawBadge(ctx, `IRIDESCENCE · θ=${incidentDeg}° PHASE`, w, h, true);
}

// ── 32. atmospheric-color-fade ───────────────────────────────────────────────
function drawAtmosphericColorFade(ctx, w, h, t, state) {
  const haze = state?.pointer?.inside
    ? clamp(state.pointer.x, 0.12, 0.96)
    : 0.54 + 0.34 * Math.sin(t * 0.72);

  // Luminous cerulean morning sky
  const skyCol = mixRgb([138, 184, 218], [182, 212, 232], haze);
  const horCol = mixRgb([212, 228, 238], [234, 242, 248], haze);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  sky.addColorStop(0, rgbStr(skyCol));
  sky.addColorStop(1, rgbStr(horCol));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft sun glow high left
  const sunG = ctx.createRadialGradient(w * 0.24, h * 0.18, 4, w * 0.24, h * 0.18, Math.max(w, h) * 0.48);
  sunG.addColorStop(0, 'rgba(255,252,240,0.68)');
  sunG.addColorStop(1, 'rgba(255,252,240,0)');
  ctx.fillStyle = sunG;
  ctx.fillRect(0, 0, w, h);

  // 7 receding mountain ranges — black floor lifts & blends into cool sky mist exponentially!
  const nearInk = [16, 28, 34];
  const mistCol = mixRgb([154, 194, 222], [198, 220, 236], haze);
  const layers = 7;

  for (let i = layers - 1; i >= 0; i--) {
    const depth = i / (layers - 1); // 0 = nearest foreground, 1 = farthest horizon
    const fadeAmt = 1 - Math.exp(-depth * (1.2 + haze * 2.8));
    const ridgeCol = mixRgb(nearInk, mistCol, clamp(fadeAmt, 0, 0.96));

    const yBase = lerp(h * 0.84, h * 0.34, depth);
    const amp = lerp(h * 0.18, h * 0.10, depth);
    const freq = lerp(0.014, 0.0085, depth);
    const drift = t * (1 - depth) * 0.14;

    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const n =
        Math.sin(x * freq + i * 2.3 + drift) * amp * 0.62 +
        Math.cos(x * freq * 2.4 - i * 1.1) * amp * 0.26 +
        (fbm2D(x * 0.012 + i * 3.1, i * 1.7, { octaves: 3, seed: 320 + i * 11 }) - 0.5) * amp * 0.55;
      ctx.lineTo(x, yBase - Math.abs(n));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = rgbStr(ridgeCol);
    ctx.fill();

    // Soft valley atmospheric mist veil sitting between layers
    if (i > 0) {
      const vg = ctx.createLinearGradient(0, yBase - 10, 0, yBase + 22);
      vg.addColorStop(0, rgbStr(horCol, 0));
      vg.addColorStop(0.55, rgbStr(horCol, (0.14 + haze * 0.22) * depth));
      vg.addColorStop(1, rgbStr(horCol, 0));
      ctx.fillStyle = vg;
      ctx.fillRect(0, yBase - 10, w, 32);
    }
  }

  // Subtle depth contrast ramp top-right (7 vertical pills showing black-floor lift)
  for (let i = 0; i < layers; i++) {
    const depth = i / (layers - 1);
    const fadeAmt = 1 - Math.exp(-depth * (1.2 + haze * 2.8));
    const c = mixRgb(nearInk, mistCol, clamp(fadeAmt, 0, 0.96));
    roundRect(ctx, w - 14 - (layers - i) * 9, 12, 7, 14, 2);
    ctx.fillStyle = rgbStr(c);
    ctx.fill();
  }

  drawSubtleVignette(ctx, w, h, 0.12);
  drawBadge(ctx, `AERIAL HAZE · ${Math.round(haze * 100)}% DEPTH FADE`, w, h, true);
}

// ── Exports ──────────────────────────────────────────────────────────────────

export const DEMOS = {
  'selective-desaturation': drawSelectiveDesaturation,
  'day-for-night-blue': drawDayForNightBlue,
  'morandi-muted-palette': drawMorandiMutedPalette,
  'pastel-macaron': drawPastelMacaron,
  'earth-tone-palette': drawEarthTonePalette,
  'jewel-tones': drawJewelTones,
  'chinese-mineral-palette': drawChineseMineralPalette,
  'japanese-wabi-palette': drawJapaneseWabiPalette,
  'nordic-desaturated': drawNordicDesaturated,
  'acid-fluo-palette': drawAcidFluoPalette,
  'kodachrome-warmth': drawKodachromeWarmth,
  'duotone-poster': drawDuotonePoster,
  'bauhaus-primary-grid': drawBauhausPrimaryGrid,
  'perceptual-oklch': drawPerceptualOklch,
  'gamut-clipping': drawGamutClipping,
  'vibrance-vs-saturation': drawVibranceVsSaturation,
  'color-banding-dither': drawColorBandingDither,
  'additive-vs-subtractive': drawAdditiveVsSubtractive,
  'wcag-contrast-ratio': drawWcagContrastRatio,
  'dark-mode-desaturation': drawDarkModeDesaturation,
  'color-interpolation-mud': drawColorInterpolationMud,
  'semantic-color-tokens': drawSemanticColorTokens,
  'cvd-colorblind-safety': drawCvdColorblindSafety,
  'multiply-blend': drawMultiplyBlend,
  'screen-blend-glow': drawScreenBlendGlow,
  'overlay-contrast-punch': drawOverlayContrastPunch,
  'chromatic-aberration-color': drawChromaticAberrationColor,
  'gradient-mesh-aurora': drawGradientMeshAurora,
  'tinted-shadow': drawTintedShadow,
  'overprint-trapping': drawOverprintTrapping,
  'iridescent-spectral-shift': drawIridescentSpectralShift,
  'atmospheric-color-fade': drawAtmosphericColorFade,
};

export const META = {
  'selective-desaturation': { goldenTime: 0.2 },
  'day-for-night-blue': { goldenTime: 0.1 },
  'morandi-muted-palette': { goldenTime: 1.8 },
  'pastel-macaron': { goldenTime: 1.5 },
  'earth-tone-palette': { goldenTime: 1.6 },
  'jewel-tones': { goldenTime: 1.7 },
  'chinese-mineral-palette': { goldenTime: 1.2 },
  'japanese-wabi-palette': { goldenTime: 1.8 },
  'nordic-desaturated': { goldenTime: 1.6 },
  'acid-fluo-palette': { goldenTime: 1.4 },
  'kodachrome-warmth': { goldenTime: 0.05 },
  'duotone-poster': { goldenTime: 1.1 },
  'bauhaus-primary-grid': { goldenTime: 1.6 },
  'perceptual-oklch': { goldenTime: 1.8 },
  'gamut-clipping': { goldenTime: 1.1 },
  'vibrance-vs-saturation': { goldenTime: 1.6 },
  'color-banding-dither': { goldenTime: 0.05 },
  'additive-vs-subtractive': { goldenTime: 1.4 },
  'wcag-contrast-ratio': { goldenTime: 0.7 },
  'dark-mode-desaturation': { goldenTime: 1.8 },
  'color-interpolation-mud': { goldenTime: 1.5 },
  'semantic-color-tokens': { goldenTime: 1.4 },
  'cvd-colorblind-safety': { goldenTime: 0.05 },
  'multiply-blend': { goldenTime: 1.6 },
  'screen-blend-glow': { goldenTime: 1.5 },
  'overlay-contrast-punch': { goldenTime: 1.4 },
  'chromatic-aberration-color': { goldenTime: 1.5 },
  'gradient-mesh-aurora': { goldenTime: 1.6 },
  'tinted-shadow': { goldenTime: 1.4 },
  'overprint-trapping': { goldenTime: 1.5 },
  'iridescent-spectral-shift': { goldenTime: 1.4 },
  'atmospheric-color-fade': { goldenTime: 1.6 },
};

export default DEMOS;
