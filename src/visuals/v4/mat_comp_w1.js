// Wave 1: material studies and the photo-backed composition series.
import { COMPOSITION_A } from './composition_a.js';

import {
  clamp,
  lerp,
  smoothstep,
  easeOutCubic,
  springEval,
  roundRect,
  drawBadge,
  mulberry32,
  hash2D,
  valueNoise2D,
  fbm2D,
  drawPaperGrain,
  drawHalftone,
  drawFilmGrain,
  drawSpherePBR,
  createCamera3D,
  project3D,
  drawEditorialLabel,
} from '../engine.js';

const TWO_PI = Math.PI * 2;

function getPtr(state) {
  const p = state && state.pointer ? state.pointer : null;
  return {
    x: p && Number.isFinite(p.x) ? clamp(p.x, 0, 1) : 0.5,
    y: p && Number.isFinite(p.y) ? clamp(p.y, 0, 1) : 0.5,
    inside: Boolean(p && p.inside),
    down: Boolean(p && p.down),
    clicks: state && Number.isFinite(state.clickCount) ? state.clickCount : 0,
  };
}

function getCustom(state, key, initFn) {
  if (!state) return initFn();
  if (!state.custom) state.custom = {};
  if (!state.custom[key]) state.custom[key] = initFn();
  return state.custom[key];
}

function mixRGB(a, b, t) {
  const k = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function rgbCss(c, a = 1) {
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(a, 0, 1).toFixed(3)})`;
}

// Small bounded offscreen scratch cache for smooth 60fps procedural fields
const scratchMap = new Map();
function getScratch(key, cw, ch) {
  if (typeof document === 'undefined') return null;
  const hit = scratchMap.get(key);
  if (hit && hit.width === cw && hit.height === ch) return hit;
  if (scratchMap.size >= 24) {
    const oldest = scratchMap.keys().next().value;
    scratchMap.delete(oldest);
  }
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  scratchMap.set(key, c);
  return c;
}

// ═══════════════════════════════════════════════════════════════════════════
// PART A · MATERIAL — 纸张织物与有机肌理 (10 terms)
// ═══════════════════════════════════════════════════════════════════════════

// 1. shou-sugi-ban — 烧杉板炭化裂纹
function drawShouSugiBan(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const lx = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 0.72) * 0.38;
  const ly = ptr.inside ? ptr.y : 0.42 + Math.cos(t * 0.54) * 0.24;
  const lightX = lx * w;
  const lightY = ly * h;

  // Base deep charred cedar backdrop
  ctx.fillStyle = '#090808';
  ctx.fillRect(0, 0, w, h);

  // Generate deterministic alligator-skin char plates across vertical plank strips
  const cols = 15;
  const rows = 9;
  const cw = w / cols;
  const ch = h / rows;

  // Compute jittered cell centers
  const pts = [];
  for (let r = -1; r <= rows + 1; r++) {
    for (let c = -1; c <= cols + 1; c++) {
      const jx = (hash2D(c, r, 11) - 0.5) * 0.68;
      const jy = (hash2D(c, r, 29) - 0.5) * 0.62;
      pts.push({
        c,
        r,
        x: (c + 0.5 + jx) * cw,
        y: (r + 0.5 + jy) * ch,
        tiltX: (hash2D(c, r, 43) - 0.5) * 0.55,
        tiltY: (hash2D(c, r, 59) - 0.5) * 0.45,
        elev: 0.5 + hash2D(c, r, 73) * 0.5,
      });
    }
  }

  // Plank vertical seams
  for (let i = 1; i < 4; i++) {
    const sx = (i / 4) * w;
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(sx - 1.5, 0, 3, h);
  }

  // Draw each charred polygon scale with low-angle grazing silver-amber specular
  const stride = cols + 3;
  for (let r = 0; r < rows + 1; r++) {
    for (let c = 0; c < cols + 1; c++) {
      const p = pts[(r + 1) * stride + (c + 1)];
      if (!p) continue;
      const dx = lightX - p.x;
      const dy = lightY - p.y;
      const dist = Math.hypot(dx, dy) + 1;
      const nx = dx / dist;
      const ny = dy / dist;

      // Grazing specular along char plate ridges
      const falloff = Math.exp(-(dist * dist) / (w * w * 0.34));
      const spec = clamp(Math.pow(clamp(nx * p.tiltX + ny * p.tiltY + 0.52, 0, 1), 2.4) * falloff, 0, 1);
      const sheen = clamp(falloff * 0.65 + spec * 0.9, 0, 1);

      const rx = cw * (0.42 + hash2D(c, r, 91) * 0.14);
      const ry = ch * (0.43 + hash2D(c, r, 107) * 0.14);

      // Build organic 6-sided alligator char plate
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * TWO_PI + (hash2D(c * 7 + k, r, 131) - 0.5) * 0.32;
        const radScale = 0.8 + hash2D(c, r * 7 + k, 149) * 0.34;
        const vx = p.x + Math.cos(ang) * rx * radScale;
        const vy = p.y + Math.sin(ang) * ry * radScale;
        if (k === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();

      // Plate body fill: obsidian charcoal with metallic graphite glint near light
      const baseL = 13 + Math.round(p.elev * 12 + sheen * 34);
      const warmR = Math.round(baseL + spec * 52 + falloff * 18);
      const warmG = Math.round(baseL + spec * 44 + falloff * 10);
      const warmB = Math.round(baseL + spec * 48 + falloff * 6);
      ctx.fillStyle = `rgb(${clamp(warmR, 8, 215)},${clamp(warmG, 8, 200)},${clamp(warmB, 9, 205)})`;
      ctx.fill();

      // Subtle vertical cedar grain striations inside plate
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = `rgba(210, 220, 232, ${(0.04 + spec * 0.24).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      for (let g = -2; g <= 2; g++) {
        const gx = p.x + g * (rx * 0.34);
        ctx.beginPath();
        ctx.moveTo(gx, p.y - ry);
        ctx.quadraticCurveTo(gx + Math.sin(r + g) * 2.5, p.y, gx, p.y + ry);
        ctx.stroke();
      }
      ctx.restore();

      // Ridge highlight facing grazing light (silvery graphite + warm amber kiss)
      ctx.strokeStyle = `rgba(${Math.round(168 + spec * 80)}, ${Math.round(164 + spec * 60)}, ${Math.round(166 + spec * 45)}, ${(0.08 + spec * 0.62).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }

  // Grazing warm amber directional glow
  const glow = ctx.createRadialGradient(lightX, lightY, 4, lightX, lightY, Math.max(w, h) * 0.62);
  glow.addColorStop(0, 'rgba(255, 196, 128, 0.28)');
  glow.addColorStop(0.32, 'rgba(214, 152, 92, 0.10)');
  glow.addColorStop(1, 'rgba(8, 8, 10, 0.42)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Light source marker dot
  ctx.beginPath();
  ctx.arc(lightX, lightY, 4.5, 0, TWO_PI);
  ctx.fillStyle = 'rgba(255, 224, 174, 0.9)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(lightX, lightY, 9.5, 0, TWO_PI);
  ctx.strokeStyle = 'rgba(255, 198, 124, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'dark', alpha: 0.14, seed: 701 });
  const angDeg = Math.round(Math.atan2(ly - 0.5, lx - 0.5) * (180 / Math.PI));
  drawBadge(ctx, `YAKISUGI CHAR · GRAZE ${angDeg}°`, w, h, true);
}

// 2. linen-slub-weave — 亚麻粗节平纹织造
function drawLinenSlubWeave(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const mx = ptr.inside ? ptr.x * w : w * (0.5 + Math.sin(t * 0.78) * 0.28);
  const my = ptr.inside ? ptr.y * h : h * (0.5 + Math.cos(t * 0.61) * 0.22);

  // Dark linen backing visible through breathable micro-gaps
  ctx.fillStyle = '#3a3127';
  ctx.fillRect(0, 0, w, h);

  const drawWeave = (scale, ox, oy, regionW, regionH) => {
    const pitch = 7.2 * scale;
    const cols = Math.ceil(regionW / pitch) + 2;
    const rows = Math.ceil(regionH / pitch) + 2;

    // Horizontal weft yarns first, then interlaced warp over-segments
    for (let r = -1; r < rows; r++) {
      const yBase = oy + r * pitch;
      const slubRow = hash2D(r, 7, 21) > 0.72;
      const slubPos = hash2D(r, 13, 21) * regionW;
      const slubLen = (24 + hash2D(r, 19, 21) * 34) * scale;
      const tone = hash2D(r, 31, 21);

      for (let c = -1; c < cols; c++) {
        const x = ox + c * pitch;
        const distSlub = Math.abs(x - slubPos);
        const slubBoost = slubRow && distSlub < slubLen ? (1 - distSlub / slubLen) * 1.9 : 0;
        const thickness = (2.7 + hash2D(c, r, 5) * 0.9 + slubBoost) * scale;
        const over = (r + c) % 2 === 0;
        const shade = over ? 1.0 : 0.79;
        const base = mixRGB([224, 211, 190], [242, 234, 218], tone);
        const col = [base[0] * shade, base[1] * shade, base[2] * shade];

        ctx.fillStyle = rgbCss(col, 1);
        ctx.fillRect(x - pitch * 0.5, yBase - thickness * 0.5, pitch + 0.6, thickness);

        // Soft fiber highlight ridge
        ctx.fillStyle = `rgba(255, 250, 240, ${(over ? 0.34 : 0.1).toFixed(2)})`;
        ctx.fillRect(x - pitch * 0.5, yBase - thickness * 0.35, pitch + 0.4, Math.max(0.7, thickness * 0.22));
      }
    }

    // Vertical warp yarns (draw over-crossing segments cleanly)
    for (let c = -1; c < cols; c++) {
      const xBase = ox + c * pitch;
      const slubCol = hash2D(c, 53, 88) > 0.74;
      const slubPos = hash2D(c, 67, 88) * regionH;
      const slubLen = (22 + hash2D(c, 71, 88) * 30) * scale;
      const tone = hash2D(c, 79, 88);

      for (let r = -1; r < rows; r++) {
        if ((r + c) % 2 === 0) continue; // Weft is on top here
        const y = oy + r * pitch;
        const distSlub = Math.abs(y - slubPos);
        const slubBoost = slubCol && distSlub < slubLen ? (1 - distSlub / slubLen) * 1.85 : 0;
        const thickness = (2.65 + hash2D(c, r, 9) * 0.85 + slubBoost) * scale;
        const base = mixRGB([218, 204, 182], [238, 228, 210], tone);

        // Interlace drop shadow onto weft
        ctx.fillStyle = 'rgba(42, 33, 24, 0.32)';
        ctx.fillRect(xBase - thickness * 0.5 - 0.8 * scale, y - pitch * 0.55, thickness + 1.6 * scale, pitch * 1.1);

        ctx.fillStyle = rgbCss(base, 1);
        ctx.fillRect(xBase - thickness * 0.5, y - pitch * 0.56, thickness, pitch * 1.12);

        ctx.fillStyle = 'rgba(255, 252, 244, 0.32)';
        ctx.fillRect(xBase - thickness * 0.28, y - pitch * 0.52, Math.max(0.7, thickness * 0.25), pitch * 1.04);
      }
    }
  };

  drawWeave(1, 0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'warm', alpha: 0.14, seed: 302 });

  // Warm ambient vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.15, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(255, 248, 232, 0.06)');
  vig.addColorStop(1, 'rgba(38, 30, 22, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Interactive 2.3x Optical Loupe Magnifier
  const loupeR = Math.min(w, h) * 0.27;
  ctx.save();
  // Drop shadow under brass loupe
  ctx.beginPath();
  ctx.arc(mx + 3, my + 5, loupeR + 3, 0, TWO_PI);
  ctx.fillStyle = 'rgba(22, 16, 10, 0.36)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(mx, my, loupeR, 0, TWO_PI);
  ctx.clip();

  ctx.fillStyle = '#2d241b';
  ctx.fillRect(mx - loupeR, my - loupeR, loupeR * 2, loupeR * 2);
  const mag = 2.25;
  drawWeave(mag, mx - mx * mag, my - my * mag, w * mag, h * mag);

  // Subtle lens glass curvature reflection
  const glass = ctx.createRadialGradient(mx - loupeR * 0.32, my - loupeR * 0.32, 2, mx, my, loupeR);
  glass.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  glass.addColorStop(0.55, 'rgba(255, 255, 255, 0.02)');
  glass.addColorStop(1, 'rgba(40, 30, 18, 0.26)');
  ctx.fillStyle = glass;
  ctx.fillRect(mx - loupeR, my - loupeR, loupeR * 2, loupeR * 2);
  ctx.restore();

  // Brass loupe bezel
  ctx.beginPath();
  ctx.arc(mx, my, loupeR, 0, TWO_PI);
  ctx.strokeStyle = '#c9a66b';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, my, loupeR - 2, 0, TWO_PI);
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  drawBadge(ctx, '1/1 PLAIN WEAVE · 2.3x SLUB LOUPE', w, h, true);
}

// 3. denim-twill-fade — 丹宁斜纹落色猫须
function drawDenimTwillFade(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const wearState = getCustom(state, 'denimWear', () => ({
    rubX: 0.45,
    rubY: 0.52,
    extraWear: 0,
    lastX: 0.5,
    lastY: 0.5,
  }));

  if (ptr.inside) {
    const move = Math.hypot(ptr.x - wearState.lastX, ptr.y - wearState.lastY);
    wearState.extraWear = clamp(wearState.extraWear + move * 1.4, 0, 0.55);
    wearState.rubX = lerp(wearState.rubX, ptr.x, 0.16);
    wearState.rubY = lerp(wearState.rubY, ptr.y, 0.16);
    wearState.lastX = ptr.x;
    wearState.lastY = ptr.y;
  } else {
    wearState.extraWear = lerp(wearState.extraWear, 0, 0.02);
  }

  const autoCycle = 0.52 + Math.sin(t * 0.9) * 0.34;
  const wearIntensity = clamp(autoCycle + wearState.extraWear, 0.18, 1);
  const focusX = ptr.inside ? wearState.rubX * w : w * (0.48 + Math.sin(t * 0.7) * 0.12);
  const focusY = ptr.inside ? wearState.rubY * h : h * (0.5 + Math.cos(t * 0.55) * 0.08);

  // Render authentic 3x1 diagonal twill + white-core whisker fade on crisp low-res field
  const cw = 160;
  const ch = 100;
  const sc = getScratch('denim', cw, ch);
  if (sc) {
    const sctx = sc.getContext('2d');
    const img = sctx.createImageData(cw, ch);
    const d = img.data;
    const fxN = focusX / w;
    const fyN = focusY / h;

    for (let y = 0; y < ch; y++) {
      const ny = y / ch;
      for (let x = 0; x < cw; x++) {
        const nx = x / cw;
        // 3x1 right-hand 45-degree twill pattern
        const twillPhase = (x + y) % 4;
        const isWarp = twillPhase !== 0; // 3 indigo warp, 1 white weft peek
        const yarnMicro = valueNoise2D(x * 0.35, y * 0.18, 17);

        // Crease cat-whiskers radiating from hip/focus fold
        const dx = nx - fxN;
        const dy = ny - fyN;
        const whisker1 = Math.exp(-Math.pow((dy - dx * 0.22 + Math.sin(nx * 9) * 0.025) * 14, 2)) * Math.exp(-dx * dx * 3.8);
        const whisker2 = Math.exp(-Math.pow((dy + 0.13 + dx * 0.16) * 16, 2)) * Math.exp(-dx * dx * 4.5);
        const whisker3 = Math.exp(-Math.pow((dy - 0.14 - dx * 0.26) * 15, 2)) * Math.exp(-dx * dx * 4.2);
        const honeycomb = Math.pow(Math.abs(Math.sin((nx * 11 + ny * 7) * 1.1) * Math.cos((nx * 9 - ny * 11) * 1.1)), 2.2) * Math.exp(-Math.hypot(nx - 0.72, ny - 0.52) * 3.5);

        const creaseFade = clamp((whisker1 * 0.95 + whisker2 * 0.75 + whisker3 * 0.72 + honeycomb * 0.58) * wearIntensity, 0, 1);
        const coreExpose = clamp(creaseFade * (0.72 + yarnMicro * 0.45), 0, 1);

        // Rope-dyed indigo outer shell -> bright white cotton core
        const rawIndigo = isWarp ? [22, 39, 71] : [132, 146, 170];
        const midFade = isWarp ? [72, 108, 156] : [196, 206, 220];
        const whiteCore = [234, 232, 226];

        let col;
        if (coreExpose < 0.5) {
          col = mixRGB(rawIndigo, midFade, coreExpose * 2);
        } else {
          col = mixRGB(midFade, whiteCore, (coreExpose - 0.5) * 2);
        }

        const slub = (yarnMicro - 0.5) * 18;
        const idx = (y * cw + x) * 4;
        d[idx] = clamp(col[0] + slub, 0, 255);
        d[idx + 1] = clamp(col[1] + slub, 0, 255);
        d[idx + 2] = clamp(col[2] + slub * 0.9, 0, 255);
        d[idx + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sc, 0, 0, w, h);
  }

  // Crisp 45° diagonal twill micro-lines overlay
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 0.8;
  for (let i = -h; i < w + h; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - h, h);
    ctx.stroke();
  }

  // Signature tobacco-gold double chainstitch outseam on the left margin
  const seamX = w * 0.13;
  ctx.fillStyle = 'rgba(12, 22, 42, 0.45)';
  ctx.fillRect(seamX - 6, 0, 12, h);
  ctx.strokeStyle = '#d49038';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(seamX - 3, 0);
  ctx.lineTo(seamX - 3, h);
  ctx.moveTo(seamX + 3, 0);
  ctx.lineTo(seamX + 3, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Copper denim rivet detail
  ctx.beginPath();
  ctx.arc(seamX, h * 0.24, 5.5, 0, TWO_PI);
  const riv = ctx.createRadialGradient(seamX - 1.5, h * 0.24 - 1.5, 0.5, seamX, h * 0.24, 5.5);
  riv.addColorStop(0, '#f0b882');
  riv.addColorStop(0.65, '#a85f32');
  riv.addColorStop(1, '#4f2814');
  ctx.fillStyle = riv;
  ctx.fill();
  ctx.restore();

  drawBadge(ctx, `3x1 TWILL · FADE ${Math.round(wearIntensity * 100)}%`, w, h, true);
}

// 4. vegetable-tanned-leather — 植鞣革养色包浆
function drawVegetableTannedLeather(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const patina = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 0.68) * 0.42;

  // Color progression from raw blush cowhide -> honey -> caramel -> deep amber patina
  const rawCol = [234, 200, 174];
  const honeyCol = [202, 134, 72];
  const amberCol = [122, 58, 24];

  const getPatinaColor = (p) => (p < 0.5 ? mixRGB(rawCol, honeyCol, p * 2) : mixRGB(honeyCol, amberCol, (p - 0.5) * 2));

  // Horizontal gradient showing continuous patina aging anchored by patina slider
  const grad = ctx.createLinearGradient(0, 0, w, h * 0.4);
  grad.addColorStop(0, rgbCss(getPatinaColor(clamp(patina - 0.26, 0, 1))));
  grad.addColorStop(0.5, rgbCss(getPatinaColor(patina)));
  grad.addColorStop(1, rgbCss(getPatinaColor(clamp(patina + 0.26, 0, 1))));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic leather skin folds & creases
  ctx.save();
  for (let i = 0; i < 11; i++) {
    const y0 = (i / 10) * h + (hash2D(i, 3, 51) - 0.5) * 18;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(
      w * 0.33, y0 + (hash2D(i, 7, 51) - 0.5) * 26,
      w * 0.66, y0 + (hash2D(i, 11, 51) - 0.5) * 26,
      w, y0 + (hash2D(i, 15, 51) - 0.5) * 20
    );
    ctx.strokeStyle = `rgba(68, 28, 10, ${(0.06 + patina * 0.11).toFixed(3)})`;
    ctx.lineWidth = 1.2 + hash2D(i, 19, 51) * 1.4;
    ctx.stroke();
  }

  // Fine natural hair follicles / leather pores
  const rng = mulberry32(404);
  for (let i = 0; i < 420; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const pr = 0.5 + rng() * 1.05;
    ctx.fillStyle = `rgba(54, 24, 8, ${(0.08 + patina * 0.14).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TWO_PI);
    ctx.fill();
  }

  // Glossy oil-rubbed patina sheen that grows tighter & warmer as patina advances
  const sheenX = w * (0.28 + patina * 0.46);
  const sheenY = h * (0.36 + Math.sin(t * 0.7) * 0.08);
  const sheenR = Math.max(w, h) * lerp(0.62, 0.36, patina);
  const sheen = ctx.createRadialGradient(sheenX, sheenY, 4, sheenX, sheenY, sheenR);
  sheen.addColorStop(0, `rgba(255, 232, 194, ${(0.12 + patina * 0.36).toFixed(3)})`);
  sheen.addColorStop(0.45, `rgba(244, 178, 112, ${(0.05 + patina * 0.14).toFixed(3)})`);
  sheen.addColorStop(1, 'rgba(42, 16, 6, 0.28)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Hand-stitched waxed linen saddle stitch border
  const pad = 14;
  ctx.strokeStyle = 'rgba(58, 25, 10, 0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, 10);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(248, 236, 214, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 5]);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, 10);
  ctx.stroke();
  ctx.setLineDash([]);

  // Timeline patina progress track along bottom-right above corner
  const barW = Math.min(132, w * 0.4);
  const bx = w - barW - 14;
  const by = 18;
  const barGrad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  barGrad.addColorStop(0, rgbCss(rawCol));
  barGrad.addColorStop(0.5, rgbCss(honeyCol));
  barGrad.addColorStop(1, rgbCss(amberCol));
  roundRect(ctx, bx, by, barW, 6, 3);
  ctx.fillStyle = barGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const knobX = bx + patina * barW;
  ctx.beginPath();
  ctx.arc(knobX, by + 3, 5, 0, TWO_PI);
  ctx.fillStyle = '#fff5e4';
  ctx.fill();
  ctx.strokeStyle = '#5c280e';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  const months = Math.round(patina * 36);
  drawBadge(ctx, `VEG-TAN PATINA · ${months} MO`, w, h, true);
}

// 5. suede-nap-direction — 麂皮绒顺逆毛变色
function drawSuedeNapDirection(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const cols = 42;
  const rows = 26;
  const nap = getCustom(state, 'suedeNap', () => {
    const arr = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Initialize with two iconic opposing swipes so frame 0 already tells the story
        const nx = c / cols;
        const ny = r / rows;
        const d1 = Math.abs(ny - (0.36 + Math.sin(nx * 5) * 0.08));
        const d2 = Math.abs(ny - (0.64 - Math.sin(nx * 5) * 0.08));
        let v = (hash2D(c, r, 61) - 0.5) * 0.14;
        if (d1 < 0.12) v += (1 - d1 / 0.12) * 0.78; // with-nap bright
        if (d2 < 0.12) v -= (1 - d2 / 0.12) * 0.82; // against-nap dark
        arr[r * cols + c] = clamp(v, -1, 1);
      }
    }
    return { arr, lastX: 0.5, lastY: 0.5, lastT: 0 };
  });

  // Brush stroke from pointer or automated sweeping finger
  const bx = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 1.15) * 0.36;
  const by = ptr.inside ? ptr.y : 0.5 + Math.sin(t * 2.3) * 0.24;
  const vx = bx - nap.lastX;
  const vy = by - nap.lastY;
  const speed = Math.hypot(vx, vy);

  if (speed > 0.001) {
    // Moving right/down lays nap smoothly (+1 bright); left/up ruffles against nap (-1 dark)
    const dirSign = (vx * 0.85 + vy * 0.35) >= 0 ? 1 : -1;
    const rad = 0.14;
    for (let r = 0; r < rows; r++) {
      const ny = (r + 0.5) / rows;
      for (let c = 0; c < cols; c++) {
        const nx = (c + 0.5) / cols;
        const d = Math.hypot(nx - bx, ny - by);
        if (d < rad) {
          const wgt = smoothstep(rad, 0, d) * 0.45;
          nap.arr[r * cols + c] = lerp(nap.arr[r * cols + c], dirSign, wgt);
        }
      }
    }
  }
  nap.lastX = bx;
  nap.lastY = by;

  // Base caramel suede tone
  ctx.fillStyle = '#8f582c';
  ctx.fillRect(0, 0, w, h);

  const cw = w / cols;
  const ch = h / rows;
  const darkSuede = [74, 38, 16];
  const midSuede = [158, 98, 52];
  const lightSuede = [226, 174, 120];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = nap.arr[r * cols + c];
      const jitter = (hash2D(c, r, 103) - 0.5) * 0.12;
      const nv = clamp(v + jitter, -1, 1);
      const col = nv >= 0 ? mixRGB(midSuede, lightSuede, nv) : mixRGB(midSuede, darkSuede, -nv);

      const x = c * cw;
      const y = r * ch;
      ctx.fillStyle = rgbCss(col, 1);
      ctx.fillRect(x - 0.5, y - 0.5, cw + 1.2, ch + 1.2);

      // Directional velvet micro-hairs
      const ang = nv >= 0 ? 0.25 : Math.PI + 0.25;
      ctx.strokeStyle = nv >= 0 ? 'rgba(255, 232, 198, 0.28)' : 'rgba(34, 14, 4, 0.34)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(x + cw * 0.5, y + ch * 0.5);
      ctx.lineTo(x + cw * 0.5 + Math.cos(ang) * cw * 0.55, y + ch * 0.5 + Math.sin(ang) * ch * 0.55);
      ctx.stroke();
    }
  }

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.16, seed: 505 });

  // Soft tactile fingertip contact indicator
  const fx = bx * w;
  const fy = by * h;
  ctx.beginPath();
  ctx.arc(fx, fy, 11, 0, TWO_PI);
  ctx.strokeStyle = 'rgba(255, 240, 214, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(fx, fy, 3, 0, TWO_PI);
  ctx.fillStyle = 'rgba(255, 240, 214, 0.9)';
  ctx.fill();

  drawBadge(ctx, 'SUEDE NAP · WITH (+) / AGAINST (-)', w, h, true);
}

// 6. knit-cable-stitch — 针织绞花立体线圈
function drawKnitCableStitch(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const stretch = ptr.inside ? Math.abs(ptr.x - 0.5) * 2 : 0.45 + Math.sin(t * 1.15) * 0.45;

  // Deep shadow gap underneath knit fabric (revealed as loops stretch open)
  ctx.fillStyle = '#241d17';
  ctx.fillRect(0, 0, w, h);

  const cols = 6;
  const colW = (w / cols) * lerp(0.96, 1.14, stretch);
  const startX = (w - colW * cols) * 0.5;
  const rowH = 14;
  const rows = Math.ceil(h / rowH) + 3;

  for (let c = 0; c < cols; c++) {
    const cx = startX + (c + 0.5) * colW;
    const isCable = c % 2 === 1;

    if (isCable) {
      // Chunky 3D twisted cable braid column
      const amp = colW * lerp(0.32, 0.25, stretch);
      const stepY = 5;
      for (let strand = 0; strand < 2; strand++) {
        const phaseOff = strand * Math.PI;
        for (let y = -12; y < h + 16; y += stepY) {
          const ph = y * 0.085 + phaseOff;
          const x1 = cx + Math.sin(ph) * amp;
          const depth = Math.cos(ph); // >0 front, <0 back
          const shade = lerp(0.68, 1.04, (depth + 1) * 0.5);
          const plyW = colW * lerp(0.27, 0.21, stretch);

          // Cast shadow into knit trough
          ctx.beginPath();
          ctx.arc(x1 + 2.5, y + 2, plyW * 0.62, 0, TWO_PI);
          ctx.fillStyle = `rgba(38, 28, 20, ${(0.28 + stretch * 0.22).toFixed(2)})`;
          ctx.fill();

          // Twisted merino yarn segment
          const base = [238 * shade, 228 * shade, 211 * shade];
          ctx.beginPath();
          ctx.ellipse(x1, y, plyW * 0.62, stepY * 0.95, Math.cos(ph) * 0.35, 0, TWO_PI);
          ctx.fillStyle = rgbCss(base, 1);
          ctx.fill();

          // Twist fiber ridges & fuzzy wool rim highlight
          ctx.strokeStyle = `rgba(255, 250, 240, ${(0.24 * shade).toFixed(2)})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(x1 - plyW * 0.35, y - 2);
          ctx.lineTo(x1 + plyW * 0.35, y + 2);
          ctx.stroke();
        }
      }
    } else {
      // Knit V-stitch rib column flanking the cables
      for (let r = -1; r < rows; r++) {
        const y = r * rowH;
        const gap = lerp(1.5, 5.2, stretch);
        const loopW = colW * 0.22;

        // Left & right arms of V stitch
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(cx + side * (loopW * 0.8 + gap * 0.25), y);
          ctx.rotate(side * -0.34);

          // Fuzzy wool halo
          ctx.strokeStyle = 'rgba(255, 248, 236, 0.22)';
          ctx.lineWidth = loopW * 1.15;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, -rowH * 0.42);
          ctx.lineTo(0, rowH * 0.42);
          ctx.stroke();

          // Main yarn leg
          const grad = ctx.createLinearGradient(-loopW * 0.5, 0, loopW * 0.5, 0);
          grad.addColorStop(0, '#b5a38d');
          grad.addColorStop(0.45, '#ece2d1');
          grad.addColorStop(1, '#9c8a73');
          ctx.strokeStyle = grad;
          ctx.lineWidth = loopW * 0.82;
          ctx.beginPath();
          ctx.moveTo(0, -rowH * 0.44);
          ctx.lineTo(0, rowH * 0.44);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  // Rim-lit fine wool fuzz stray fibers
  const rng = mulberry32(606);
  ctx.strokeStyle = 'rgba(255, 250, 240, 0.26)';
  ctx.lineWidth = 0.65;
  for (let i = 0; i < 95; i++) {
    const fx = rng() * w;
    const fy = rng() * h;
    const fa = rng() * TWO_PI;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * 5.5, fy + Math.sin(fa) * 5.5);
    ctx.stroke();
  }

  drawBadge(ctx, `CABLE KNIT · TENSION ${Math.round(stretch * 100)}%`, w, h, true);
}

// 7. silk-chiffon-sheer — 真丝雪纺薄纱叠透
function drawSilkChiffonSheer(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const windX = ptr.inside ? (ptr.x - 0.5) * 2.2 : Math.sin(t * 0.82) * 0.9;
  const windY = ptr.inside ? (ptr.y - 0.5) * 1.6 : Math.cos(t * 0.64) * 0.55;

  // Soft studio dusk backdrop so translucent layering & moire read immediately
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#181a24');
  bg.addColorStop(0.55, '#25222d');
  bg.addColorStop(1, '#151822');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Backlit soft horizon glow behind the silk
  const backGlow = ctx.createRadialGradient(w * 0.52, h * 0.48, 8, w * 0.52, h * 0.48, w * 0.58);
  backGlow.addColorStop(0, 'rgba(255, 232, 212, 0.28)');
  backGlow.addColorStop(0.55, 'rgba(182, 168, 214, 0.08)');
  backGlow.addColorStop(1, 'rgba(18, 20, 28, 0)');
  ctx.fillStyle = backGlow;
  ctx.fillRect(0, 0, w, h);

  const layers = [
    { col: [218, 186, 198], rim: 'rgba(255, 235, 240, 0.52)', freq: 2.1, phase: 0.2, yOff: 0.36, meshAng: 0.14 },
    { col: [176, 198, 224], rim: 'rgba(224, 242, 255, 0.48)', freq: 2.6, phase: 2.1, yOff: 0.52, meshAng: -0.18 },
    { col: [244, 226, 196], rim: 'rgba(255, 248, 230, 0.58)', freq: 1.85, phase: 4.0, yOff: 0.64, meshAng: 0.07 },
  ];

  layers.forEach((L, idx) => {
    const steps = 42;
    const topPts = [];
    const botPts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = -12 + u * (w + 24);
      const wave1 = Math.sin(u * L.freq * Math.PI + t * (1.2 + idx * 0.25) + L.phase + windX * 1.4) * (20 + idx * 4);
      const wave2 = Math.cos(u * 4.2 + t * 0.9 - idx) * 9;
      const thick = h * (0.28 + Math.sin(u * Math.PI + t * 0.7 + idx) * 0.07);
      const cy = h * L.yOff + wave1 + wave2 + windY * (14 + idx * 6);
      topPts.push([x, cy - thick * 0.5]);
      botPts.push([x, cy + thick * 0.5]);
    }

    ctx.save();
    ctx.beginPath();
    topPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
    ctx.closePath();

    // Sheer body fill with subtle fold shading
    const lg = ctx.createLinearGradient(0, h * (L.yOff - 0.22), 0, h * (L.yOff + 0.22));
    lg.addColorStop(0, rgbCss(L.col, 0.36));
    lg.addColorStop(0.35, rgbCss(L.col, 0.14));
    lg.addColorStop(0.68, rgbCss(L.col, 0.28));
    lg.addColorStop(1, rgbCss(L.col, 0.42));
    ctx.fillStyle = lg;
    ctx.fill();

    // Fine sheer mesh lines (when layers cross at slight angles, genuine moire emerges!)
    ctx.clip();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(L.meshAng + windX * 0.06);
    ctx.strokeStyle = rgbCss(L.col, 0.26);
    ctx.lineWidth = 0.7;
    const spacing = 4.2 + idx * 0.45;
    for (let m = -w; m < w; m += spacing) {
      ctx.beginPath();
      ctx.moveTo(m, -h);
      ctx.lineTo(m + Math.sin(t + m * 0.04) * 5, h);
      ctx.stroke();
    }
    ctx.restore();

    // Specular pearl fold edges along top & bottom hems
    ctx.strokeStyle = L.rim;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    topPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.beginPath();
    botPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  });

  drawBadge(ctx, 'SILK ORGANZA · SHEER MOIRE', w, h, true);
}

// 8. cork-cellular-granule — 软木蜂窝颗粒肌理
function drawCorkCellularGranule(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const press = getCustom(state, 'corkPress', () => ({
    x: 0.5,
    y: 0.5,
    startT: -10,
    lastClicks: 0,
  }));

  if (ptr.clicks !== press.lastClicks || ptr.down) {
    press.x = ptr.x;
    press.y = ptr.y;
    press.startT = t;
    press.lastClicks = ptr.clicks;
  }

  // Periodic gentle elastic press & spring rebound if user isn't clicking
  const autoCycle = t % 2.4;
  const dtClick = t - press.startT;
  const activeDt = dtClick < 1.6 ? dtClick : autoCycle;
  const px = dtClick < 1.6 ? press.x * w : w * (0.5 + Math.sin(Math.floor(t / 2.4) * 1.9) * 0.16);
  const py = dtClick < 1.6 ? press.y * h : h * (0.5 + Math.cos(Math.floor(t / 2.4) * 1.4) * 0.12);

  // Soft damped indentation depth (0..1)
  const indent = activeDt < 0.35
    ? easeOutCubic(activeDt / 0.35)
    : Math.max(0, 1 - springEval((activeDt - 0.35) * 1.7, 130, 11));

  // Warm cork binder background
  ctx.fillStyle = '#5c391e';
  ctx.fillRect(0, 0, w, h);

  const palette = [
    [208, 162, 110],
    [186, 132, 82],
    [164, 108, 60],
    [222, 180, 128],
    [138, 86, 44],
    [194, 145, 94],
  ];

  // Pressed polygonal cork bark granules
  const cols = 14;
  const rows = 9;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      let cx = (c + (hash2D(c, r, 13) - 0.5) * 0.72) * cw;
      let cy = (r + (hash2D(c, r, 29) - 0.5) * 0.72) * ch;
      const dist = Math.hypot(cx - px, cy - py);
      const pressRad = Math.min(w, h) * 0.34;
      let shadeMul = 1;
      if (dist < pressRad) {
        const k = smoothstep(pressRad, 0, dist) * indent;
        // Pull granules slightly inward toward indentation center & darken concave pocket
        cx = lerp(cx, px, k * 0.14);
        cy = lerp(cy, py, k * 0.14);
        shadeMul = 1 - k * 0.32;
      }

      const baseCol = palette[Math.floor(hash2D(c, r, 41) * palette.length)];
      const col = [baseCol[0] * shadeMul, baseCol[1] * shadeMul, baseCol[2] * shadeMul];
      const rx = cw * (0.56 + hash2D(c, r, 53) * 0.28);
      const ry = ch * (0.52 + hash2D(c, r, 67) * 0.26);

      ctx.beginPath();
      const sides = 6;
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * TWO_PI + hash2D(c, r * 5 + k, 79) * 0.55;
        const rr = 0.78 + hash2D(c * 5 + k, r, 83) * 0.35;
        const vx = cx + Math.cos(ang) * rx * rr;
        const vy = cy + Math.sin(ang) * ry * rr;
        if (k === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fillStyle = rgbCss(col, 1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(66, 38, 18, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Natural dark cork lenticel pores inside granules
      if (hash2D(c, r, 97) > 0.42) {
        ctx.fillStyle = 'rgba(54, 28, 12, 0.58)';
        ctx.fillRect(cx - 2, cy - 1, 3 + hash2D(c, r, 101) * 4, 1.4);
      }
    }
  }

  // Elastic press concavity shadow & soft rebound ring
  if (indent > 0.02) {
    const rPress = Math.min(w, h) * 0.28;
    const g = ctx.createRadialGradient(px, py, 2, px, py, rPress);
    g.addColorStop(0, `rgba(38, 18, 6, ${(indent * 0.42).toFixed(3)})`);
    g.addColorStop(0.65, `rgba(74, 42, 18, ${(indent * 0.16).toFixed(3)})`);
    g.addColorStop(0.88, `rgba(255, 224, 178, ${(indent * 0.18).toFixed(3)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rPress, 0, TWO_PI);
    ctx.fill();
  }

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.15, seed: 808 });
  drawBadge(ctx, `CORK GRANULE · REBOUND ${Math.round(indent * 100)}%`, w, h, true);
}

// 9. bamboo-node-fiber — 竹节纤维纵丝光泽
function drawBambooNodeFiber(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const lightU = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 0.85) * 0.34;

  // Zen dark slate studio background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#121815');
  bg.addColorStop(1, '#1c2620');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Main cylindrical green bamboo culm on left-center
  const culmX = w * 0.12;
  const culmW = w * 0.52;
  const nodeY = h * 0.52;

  // Cylindrical base shading reacting to lightU
  const hlPos = clamp(0.18 + lightU * 0.64, 0.1, 0.9);
  const cylGrad = ctx.createLinearGradient(culmX, 0, culmX + culmW, 0);
  cylGrad.addColorStop(0, '#1e3522');
  cylGrad.addColorStop(Math.max(0.05, hlPos - 0.25), '#3c6b3a');
  cylGrad.addColorStop(hlPos, '#b9de8e');
  cylGrad.addColorStop(Math.min(0.95, hlPos + 0.18), '#4d8246');
  cylGrad.addColorStop(1, '#1a2e1e');
  ctx.fillStyle = cylGrad;
  ctx.fillRect(culmX, 0, culmW, h);

  // Fine parallel longitudinal bamboo fibers converging tightly at the node
  ctx.save();
  ctx.beginPath();
  ctx.rect(culmX, 0, culmW, h);
  ctx.clip();

  const fiberCount = 64;
  for (let i = 0; i < fiberCount; i++) {
    const u = i / (fiberCount - 1);
    const fx = culmX + u * culmW;
    const distHL = Math.abs(u - hlPos);
    const bright = Math.exp(-distHL * distHL * 32);
    const alpha = 0.08 + bright * 0.44 + hash2D(i, 7, 91) * 0.08;
    ctx.strokeStyle = bright > 0.32
      ? `rgba(236, 255, 206, ${alpha.toFixed(3)})`
      : `rgba(24, 52, 26, ${(0.18 + hash2D(i, 11, 91) * 0.2).toFixed(3)})`;
    ctx.lineWidth = 0.8 + hash2D(i, 17, 91) * 0.7;

    // Slight pinch inward at the bamboo node
    const pinch = (0.5 - u) * 7;
    ctx.beginPath();
    ctx.moveTo(fx, 0);
    ctx.bezierCurveTo(fx, nodeY - 26, fx + pinch, nodeY - 8, fx + pinch, nodeY);
    ctx.bezierCurveTo(fx + pinch, nodeY + 8, fx, nodeY + 26, fx, h);
    ctx.stroke();
  }

  // Crisp vertical anisotropic silk highlight strip
  const specX = culmX + hlPos * culmW;
  const specG = ctx.createLinearGradient(specX - 18, 0, specX + 18, 0);
  specG.addColorStop(0, 'rgba(235, 255, 215, 0)');
  specG.addColorStop(0.5, 'rgba(242, 255, 224, 0.56)');
  specG.addColorStop(1, 'rgba(235, 255, 215, 0)');
  ctx.fillStyle = specG;
  ctx.fillRect(specX - 18, 0, 36, h);

  // Double-ridge sculpted bamboo node ring (竹节双环)
  for (const off of [-6, 4]) {
    ctx.beginPath();
    ctx.moveTo(culmX - 4, nodeY + off);
    ctx.quadraticCurveTo(culmX + culmW * 0.5, nodeY + off + 7, culmX + culmW + 4, nodeY + off);
    ctx.strokeStyle = off < 0 ? 'rgba(18, 34, 18, 0.78)' : 'rgba(210, 232, 168, 0.65)';
    ctx.lineWidth = off < 0 ? 4.5 : 2.8;
    ctx.stroke();
  }
  // White powdery sheath bloom under the node
  const bloom = ctx.createLinearGradient(0, nodeY + 4, 0, nodeY + 22);
  bloom.addColorStop(0, 'rgba(228, 240, 212, 0.38)');
  bloom.addColorStop(1, 'rgba(228, 240, 212, 0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(culmX, nodeY + 4, culmW, 18);
  ctx.restore();

  // Right-side cross-section inset displaying dense outer vascular bundle dots (维管束斑点)
  const cx = w * 0.81;
  const cy = h * 0.5;
  const outerR = Math.min(w, h) * 0.24;
  const innerR = outerR * 0.48;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR + 3, 0, TWO_PI);
  ctx.fillStyle = '#2d572f';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, TWO_PI);
  ctx.fillStyle = '#e6d8a8';
  ctx.fill();

  // Vascular bundle dots: sparse near inner cavity, densely packed toward outer rind
  const rng = mulberry32(909);
  for (let i = 0; i < 160; i++) {
    const u = Math.pow(rng(), 0.42); // bias strongly toward outer rim
    const rr = lerp(innerR + 2.5, outerR - 2.2, u);
    const a = rng() * TWO_PI;
    const dotR = lerp(1.3, 0.65, u);
    ctx.fillStyle = u > 0.72 ? '#594224' : '#8a6b3e';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, dotR, 0, TWO_PI);
    ctx.fill();
  }

  // Hollow bamboo pith center
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, TWO_PI);
  ctx.fillStyle = '#1b241d';
  ctx.fill();
  ctx.strokeStyle = '#c4b17a';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawEditorialLabel(ctx, 'VASCULAR BUNDLES', cx, cy + outerR + 14, { align: 'center', fontSize: 8.5, dark: true });
  ctx.restore();

  drawBadge(ctx, 'BAMBOO · LONGITUDINAL SILK', w, h, true);
}

// 10. moss-velvet-biophilia — 苔藓绒毯有机附着
function drawMossVelvetBiophilia(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const mistX = ptr.inside ? ptr.x * w : w * (0.5 + Math.sin(t * 0.75) * 0.34);
  const mistY = ptr.inside ? ptr.y * h : h * (0.48 + Math.cos(t * 0.58) * 0.24);

  // Dark damp bluestone slabs with diagonal organic mortar fissure
  ctx.fillStyle = '#181e24';
  ctx.fillRect(0, 0, w, h);

  const slabs = [
    [[0, 0], [w * 0.52, 0], [w * 0.44, h * 0.54], [0, h * 0.48]],
    [[w * 0.55, 0], [w, 0], [w, h * 0.46], [w * 0.48, h * 0.53]],
    [[0, h * 0.52], [w * 0.44, h * 0.58], [w * 0.49, h], [0, h]],
    [[w * 0.48, h * 0.57], [w, h * 0.50], [w, h], [w * 0.53, h]],
  ];

  slabs.forEach((poly, i) => {
    ctx.beginPath();
    poly.forEach(([x, y], j) => (j === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    const g = ctx.createLinearGradient(poly[0][0], poly[0][1], poly[2][0], poly[2][1]);
    g.addColorStop(0, i % 2 === 0 ? '#313c46' : '#2b353e');
    g.addColorStop(1, '#1e252c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 155, 178, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });

  // Stone damp specular sheen near mist
  const wet = ctx.createRadialGradient(mistX, mistY, 6, mistX, mistY, Math.min(w, h) * 0.55);
  wet.addColorStop(0, 'rgba(170, 215, 240, 0.16)');
  wet.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wet;
  ctx.fillRect(0, 0, w, h);

  // Organic velvet cushion-moss colonies creeping along the stone crevices
  const rng = mulberry32(1010);
  const cushions = [];
  for (let i = 0; i < 165; i++) {
    const alongHoriz = i % 2 === 0;
    const u = rng();
    const baseX = alongHoriz ? u * w : lerp(w * 0.52, w * 0.47, u);
    const baseY = alongHoriz ? lerp(h * 0.50, h * 0.54, u) : u * h;
    const spread = 5 + Math.pow(rng(), 1.4) * 32;
    const cx = baseX + (rng() - 0.5) * spread * 2.2;
    const cy = baseY + (rng() - 0.5) * spread * 1.7;
    const rad = 4.5 + rng() * 10.5;
    cushions.push({ cx, cy, rad, seed: i, depth: rng() });
  }

  // Soft dark soil & moss under-shadow hugging the stone crevices
  for (const m of cushions) {
    ctx.beginPath();
    ctx.arc(m.cx + 1.5, m.cy + 2, m.rad * 1.15, 0, TWO_PI);
    ctx.fillStyle = 'rgba(10, 20, 11, 0.42)';
    ctx.fill();
  }

  // Matte velvety botanical moss tufts (no plastic specular balls!)
  for (const m of cushions) {
    const dMist = Math.hypot(m.cx - mistX, m.cy - mistY);
    const hydration = smoothstep(Math.min(w, h) * 0.46, 0, dMist);
    const baseDark = mixRGB([24, 52, 24], [38, 86, 32], hydration * 0.7);
    const baseMid = mixRGB([46, 92, 36], [88, 152, 46], hydration * 0.8 + m.depth * 0.25);

    ctx.fillStyle = rgbCss(baseDark, 0.92);
    ctx.beginPath();
    ctx.ellipse(m.cx, m.cy, m.rad * 1.05, m.rad * 0.82, m.depth * Math.PI, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = rgbCss(baseMid, 0.88);
    ctx.beginPath();
    ctx.ellipse(m.cx - m.rad * 0.12, m.cy - m.rad * 0.14, m.rad * 0.78, m.rad * 0.62, m.depth * Math.PI, 0, TWO_PI);
    ctx.fill();

    // Dense velvety micro-floret moss tips & tiny upright bryophyte shoots
    const shootCount = 8;
    for (let s = 0; s < shootCount; s++) {
      const a = hash2D(m.seed, s, 19) * TWO_PI;
      const rr = Math.sqrt(hash2D(m.seed, s, 29)) * m.rad * 0.86;
      const sx = m.cx + Math.cos(a) * rr;
      const sy = m.cy + Math.sin(a) * rr * 0.85;
      const len = 1.6 + hydration * 2.6;
      const tipCol = mixRGB([86, 138, 48], [184, 232, 92], hydration * 0.85 + hash2D(m.seed, s, 41) * 0.3);
      ctx.strokeStyle = rgbCss(tipCol, 0.85);
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.sin(t * 2 + m.seed + s) * 0.6, sy - len);
      ctx.stroke();

      // Tiny dew sparkle only inside mist zone
      if (hydration > 0.55 && s === 0) {
        ctx.fillStyle = `rgba(232, 255, 210, ${(hydration * 0.72).toFixed(3)})`;
        ctx.fillRect(sx, sy - len, 1.3, 1.3);
      }
    }
  }

  // Sparkling water mist spray around pointer
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * TWO_PI + t * 0.9;
    const rr = ((t * 26 + i * 7.3) % 34) + 3;
    const alpha = (1 - rr / 38) * 0.72;
    ctx.fillStyle = `rgba(224, 248, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(mistX + Math.cos(ang) * rr, mistY + Math.sin(ang) * rr, 1.2, 0, TWO_PI);
    ctx.fill();
  }

  drawBadge(ctx, 'BIOPHILIC MOSS · MIST HYDRATION', w, h, true);
}

// ═══════════════════════════════════════════════════════════════════════════
// PART B · MATERIAL — 数字程序化与微表面 (12 terms)
// ═══════════════════════════════════════════════════════════════════════════

// 11. film-grain-organic — 有机银盐胶片颗粒
function drawFilmGrainOrganic(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const split = ptr.inside ? clamp(ptr.x, 0.14, 0.86) : 0.5 + Math.sin(t * 0.85 - 1.28) * 0.28;
  const splitX = split * w;
  const frameIdx = Math.floor(t * 16);

  // Underlying warm-to-cool cinematic tonal backdrop + illuminated portrait sphere
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f1219');
  bg.addColorStop(0.5, '#3b3736');
  bg.addColorStop(1, '#c99768');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Sculpted tonal sphere in center so deep blacks, midtones, and highlights are all visible
  const sr = Math.min(w, h) * 0.34;
  drawSpherePBR(ctx, w * 0.5, h * 0.5, sr, {
    albedo: '#c9885b',
    roughness: 0.42,
    metallic: 0.05,
    fresnel: 0.38,
    lightAngle: -Math.PI * 0.72,
    ambientColor: '#161b26',
    castShadow: true,
  });

  // LEFT HALF: Harsh RGB digital chroma static (loud even in dark shadows)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();

  const cw = 96;
  const ch = 60;
  const scDig = getScratch('film_dig', cw, ch);
  if (scDig) {
    const sctx = scDig.getContext('2d');
    const img = sctx.createImageData(cw, ch);
    const d = img.data;
    const rng = mulberry32(frameIdx * 7919 + 11);
    for (let i = 0; i < cw * ch; i++) {
      const idx = i * 4;
      d[idx] = rng() > 0.5 ? 255 : 15;
      d[idx + 1] = rng() > 0.5 ? 245 : 10;
      d[idx + 2] = rng() > 0.5 ? 255 : 20;
      d[idx + 3] = Math.round(32 + rng() * 52);
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scDig, 0, 0, w, h);
  }
  drawEditorialLabel(ctx, 'RGB DIGITAL NOISE', 12, 16, { fontSize: 8.5, dark: true, accent: '#f87171' });
  ctx.restore();

  // RIGHT HALF: Organic silver-halide film grain (peaking in midtones, restrained in blacks/highlights)
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();

  drawFilmGrain(ctx, w, h, t, 0.24, { monochrome: true, fps: 18, tileSize: 96, blend: 'overlay' });
  // Midtone bell-curve organic silver halide grain micro-clumps
  const rng2 = mulberry32(frameIdx * 3571 + 29);
  for (let i = 0; i < 240; i++) {
    const gx = splitX + rng2() * (w - splitX);
    const gy = rng2() * h;
    // Approximate tonal weight (peaks around midtones)
    const lumApprox = clamp((gx / w) * 0.45 + (gy / h) * 0.55, 0, 1);
    const midBell = 4 * lumApprox * (1 - lumApprox);
    const alpha = midBell * 0.28;
    const bright = rng2() > 0.48;
    ctx.fillStyle = bright
      ? `rgba(255, 246, 232, ${alpha.toFixed(3)})`
      : `rgba(24, 20, 16, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(gx, gy, 0.9 + rng2() * 1.1, 0, TWO_PI);
    ctx.fill();
  }
  drawEditorialLabel(ctx, '35MM SILVER HALIDE', w - 12, 16, { align: 'right', fontSize: 8.5, dark: true, accent: '#fbbf24' });
  ctx.restore();

  // Crisp split comparator divider
  ctx.strokeStyle = 'rgba(255, 248, 235, 0.82)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, h);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(splitX, h * 0.5, 9, 0, TWO_PI);
  ctx.fillStyle = '#181614';
  ctx.fill();
  ctx.strokeStyle = '#f5f0e6';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 9px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('<>', splitX, h * 0.5 + 0.5);

  drawBadge(ctx, 'ORGANIC FILM GRAIN · MIDTONE PEAK', w, h, true);
}

// 12. halftone-screen-grain — 印刷网点肌理
function drawHalftoneScreenGrain(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const zoomNorm = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 0.85) * 0.42;
  const spacing = lerp(4.2, 11.2, zoomNorm);

  // Vintage warm newsprint paper stock
  ctx.fillStyle = '#f1eadc';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.22, seed: 1201 });

  // Soft CMYK subtle offset accent halo
  const cx = w * 0.5;
  const cy = h * 0.48;
  const rad = Math.min(w, h) * 0.36;
  const lightX = cx - rad * 0.48 + Math.sin(t * 0.9) * 14;
  const lightY = cy - rad * 0.46;

  // 45-degree rotated halftone intensity field sculpting a 3D sphere + cast shadow
  const intensityFn = (nx, ny) => {
    const px = nx * w;
    const py = ny * h;
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);

    if (d < rad) {
      const nz = Math.sqrt(Math.max(0.001, 1 - (d / rad) ** 2));
      const nX = dx / rad;
      const nY = dy / rad;
      const ldx = (lightX - px) / rad;
      const ldy = (lightY - py) / rad;
      const ldz = 1.15;
      const lLen = Math.hypot(ldx, ldy, ldz);
      const diff = clamp((nX * ldx + nY * ldy + nz * ldz) / lLen, 0, 1);
      return clamp(1 - Math.pow(diff, 0.85) * 0.96, 0.04, 0.96);
    }

    // Elliptical cast shadow on paper
    const sdx = (px - (cx + rad * 0.34)) / (rad * 1.08);
    const sdy = (py - (cy + rad * 0.86)) / (rad * 0.24);
    const sd = Math.hypot(sdx, sdy);
    const shadow = sd < 1 ? (1 - sd * sd) * 0.68 : 0;

    // Subtle editorial vertical tone ramp in background
    const bgTone = 0.08 + ny * 0.24;
    return clamp(bgTone + shadow, 0.04, 0.88);
  };

  // Secondary warm cyan/vermilion duotone registration plate shifted slightly
  drawHalftone(ctx, 0, 0, w, h, {
    spacing: spacing * 1.02,
    angle: (15 * Math.PI) / 180,
    minRadius: 0.2,
    maxRadius: spacing * 0.43,
    color: 'rgba(196, 68, 48, 0.32)',
    intensityFn: (nx, ny) => clamp(intensityFn(nx - 0.008, ny + 0.005) * 0.65, 0, 0.72),
  });

  // Primary 45° carbon-black ink halftone screen
  drawHalftone(ctx, 0, 0, w, h, {
    spacing,
    angle: Math.PI / 4,
    minRadius: 0.35,
    maxRadius: spacing * 0.48,
    color: 'rgba(24, 22, 20, 0.92)',
    intensityFn,
  });

  // Crisp registration crop marks in corners
  ctx.strokeStyle = 'rgba(28, 25, 22, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w - 22, 16); ctx.lineTo(w - 10, 16);
  ctx.moveTo(w - 16, 10); ctx.lineTo(w - 16, 22);
  ctx.stroke();

  const lpi = Math.round(lerp(133, 38, zoomNorm));
  drawBadge(ctx, `45° HALFTONE · ${lpi} LPI`, w, h, true);
}

// 13. procedural-perlin-noise — 柏林连续自然噪声
function drawProceduralPerlinNoise(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const octFloat = ptr.inside ? lerp(1, 6, ptr.x) : 1 + ((Math.sin(t * 0.75) + 1) * 0.5) * 5;
  const octaves = clamp(Math.round(octFloat), 1, 6);
  const freqScale = ptr.inside ? lerp(1.8, 5.2, ptr.y) : 3.2 + Math.cos(t * 0.6) * 0.8;

  // Render smooth topographic fBm field into cached low-res buffer for 60fps performance
  const cw = 96;
  const ch = 60;
  const sc = getScratch('perlin_fbm', cw, ch);
  const scrollX = t * 0.32;
  const scrollY = t * 0.14;

  if (sc) {
    const sctx = sc.getContext('2d');
    const img = sctx.createImageData(cw, ch);
    const d = img.data;
    const stops = [
      [18, 30, 56],   // deep valley
      [34, 78, 108],  // slate fjord
      [74, 134, 136], // mist teal
      [196, 178, 138],// alpine ridge
      [246, 236, 214],// cloud snow crest
    ];

    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const nx = (x / cw) * freqScale + scrollX;
        const ny = (y / ch) * freqScale * 0.65 + scrollY;
        const v = fbm2D(nx, ny, { octaves, lacunarity: 2.08, gain: 0.52, seed: 31 });
        // Iso-elevation contour line accent
        const contour = Math.abs(((v * 10) % 1) - 0.5);
        const isLine = contour < 0.045;
        const scaled = clamp(v, 0, 0.999) * (stops.length - 1);
        const i0 = Math.floor(scaled);
        const f = scaled - i0;
        let col = mixRGB(stops[i0], stops[Math.min(stops.length - 1, i0 + 1)], f);
        if (isLine) col = mixRGB(col, [255, 246, 224], 0.42);
        const idx = (y * cw + x) * 4;
        d[idx] = Math.round(col[0]);
        d[idx + 1] = Math.round(col[1]);
        d[idx + 2] = Math.round(col[2]);
        d[idx + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sc, 0, 0, w, h);
  }

  // Bottom translucent elevation cross-section profile showing real-time jaggedness vs octaves
  const sliceH = h * 0.32;
  const baseY = h - 10;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 3) {
    const nx = (x / w) * freqScale + scrollX;
    const v = fbm2D(nx, 1.5 + scrollY, { octaves, lacunarity: 2.08, gain: 0.52, seed: 31 });
    ctx.lineTo(x, baseY - v * sliceH);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = 'rgba(14, 18, 26, 0.72)';
  ctx.fill();

  ctx.beginPath();
  for (let x = 0; x <= w; x += 3) {
    const nx = (x / w) * freqScale + scrollX;
    const v = fbm2D(nx, 1.5 + scrollY, { octaves, lacunarity: 2.08, gain: 0.52, seed: 31 });
    const py = baseY - v * sliceH;
    if (x === 0) ctx.moveTo(x, py);
    else ctx.lineTo(x, py);
  }
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  drawBadge(ctx, `FBM PERLIN · OCT ${octaves} · FREQ ${freqScale.toFixed(1)}`, w, h, true);
}

// 14. voronoi-cellular-pattern — 沃罗诺伊细胞裂纹
function drawVoronoiCellularPattern(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const count = 16;
  const seeds = [];

  for (let i = 0; i < count; i++) {
    const bx = hash2D(i, 3, 141);
    const by = hash2D(i, 9, 141);
    const ph = hash2D(i, 17, 141) * TWO_PI;
    const ox = Math.sin(t * 0.75 + ph) * 0.055;
    const oy = Math.cos(t * 0.65 + ph * 1.3) * 0.065;
    seeds.push({
      x: clamp(bx + ox, 0.05, 0.95),
      y: clamp(by + oy, 0.06, 0.94),
      hueShift: hash2D(i, 23, 141),
    });
  }
  // Seed 0 is the live interactive nucleus dragged by pointer or orbiting gracefully
  seeds[0].x = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 1.05) * 0.28;
  seeds[0].y = ptr.inside ? ptr.y : 0.5 + Math.cos(t * 0.85) * 0.24;

  // Render crisp Voronoi F2-F1 cellular ridges & caustic-terracotta interior cells
  const cw = 112;
  const ch = 70;
  const sc = getScratch('voronoi', cw, ch);
  const aspect = w / h;

  if (sc) {
    const sctx = sc.getContext('2d');
    const img = sctx.createImageData(cw, ch);
    const d = img.data;

    for (let y = 0; y < ch; y++) {
      const ny = y / ch;
      for (let x = 0; x < cw; x++) {
        const nx = x / cw;
        let d1 = 99;
        let d2 = 99;
        let bestIdx = 0;

        for (let i = 0; i < count; i++) {
          const dx = (nx - seeds[i].x) * aspect;
          const dy = ny - seeds[i].y;
          const dist = Math.hypot(dx, dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            bestIdx = i;
          } else if (dist < d2) {
            d2 = dist;
          }
        }

        const edge = d2 - d1;
        const crack = smoothstep(0.055, 0.008, edge);
        const isHero = bestIdx === 0;
        const base = isHero
          ? [196, 122, 64]
          : mixRGB([34, 62, 82], [68, 128, 138], seeds[bestIdx].hueShift);
        // Subtle radial bowl shading inside each cell
        const bowl = clamp(1 - d1 * 2.1, 0.35, 1.08);
        let col = [base[0] * bowl, base[1] * bowl, base[2] * bowl];
        // Luminous golden-ivory caustic ridge along cell walls
        col = mixRGB(col, [248, 224, 174], crack * 0.92);

        const idx = (y * cw + x) * 4;
        d[idx] = clamp(Math.round(col[0]), 0, 255);
        d[idx + 1] = clamp(Math.round(col[1]), 0, 255);
        d[idx + 2] = clamp(Math.round(col[2]), 0, 255);
        d[idx + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sc, 0, 0, w, h);
  }

  // Draw crisp Voronoi seed nuclei
  for (let i = 0; i < count; i++) {
    const sx = seeds[i].x * w;
    const sy = seeds[i].y * h;
    ctx.beginPath();
    ctx.arc(sx, sy, i === 0 ? 5.2 : 2.3, 0, TWO_PI);
    ctx.fillStyle = i === 0 ? '#fef3c7' : 'rgba(248, 236, 212, 0.72)';
    ctx.fill();
    if (i === 0) {
      ctx.beginPath();
      ctx.arc(sx, sy, 10.5, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  drawBadge(ctx, 'VORONOI F2-F1 · LIVE CELLULAR MESH', w, h, true);
}

// 15. displacement-parallax — 置换起伏深度立体
function drawDisplacementParallax(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const yaw = ptr.inside ? (ptr.x - 0.5) * 1.15 : Math.sin(t * 0.85) * 0.48;
  const pitch = ptr.inside ? lerp(0.28, 0.86, ptr.y) : 0.56 + Math.cos(t * 0.65) * 0.14;

  // Dark engineering studio background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#13161d');
  bg.addColorStop(1, '#1e222c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Left inset: Grayscale Heightmap driving the 3D displacement
  const hmW = Math.min(72, w * 0.22);
  const hmH = Math.min(92, h * 0.52);
  const hmX = 12;
  const hmY = 18;
  roundRect(ctx, hmX - 3, hmY - 3, hmW + 6, hmH + 6, 6);
  ctx.fillStyle = 'rgba(10, 12, 16, 0.76)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const bRows = 5;
  const bCols = 4;
  const heights = [];
  for (let r = 0; r < bRows; r++) {
    for (let c = 0; c < bCols; c++) {
      const hVal = 0.25 + hash2D(c, r, 151) * 0.75;
      heights.push({ r, c, hVal });
      const bx = hmX + (c / bCols) * hmW + 1.5;
      const by = hmY + (r / bRows) * hmH + 1.5;
      const bw = hmW / bCols - 3;
      const bh = hmH / bRows - 3;
      const g = Math.round(hVal * 235);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(bx, by, bw, bh);
    }
  }
  drawEditorialLabel(ctx, 'HEIGHTMAP', hmX + hmW * 0.5, hmY + hmH + 12, { align: 'center', fontSize: 8, dark: true });

  // Right 3D displaced stone brick relief slab projected with true height extrusion & self-occlusion
  const cam = createCamera3D({
    yaw: 0.42 + yaw,
    pitch,
    dist: 6.2,
    fov: 42,
    target: [-0.35, 0.1, 0],
  });

  // Painter's algorithm sort bricks back-to-front by camera distance
  const bricks = [];
  const gap = 0.12;
  const stepX = 0.82;
  const stepZ = 0.64;
  for (const item of heights) {
    const stagger = (item.r % 2) * 0.22;
    const cx = (item.c - (bCols - 1) * 0.5) * stepX + stagger + 0.55;
    const cz = (item.r - (bRows - 1) * 0.5) * stepZ;
    const pCenter = project3D([cx, item.hVal * 0.35, cz], cam, w, h);
    bricks.push({ ...item, cx, cz, depth: pCenter.z });
  }
  bricks.sort((a, b) => b.depth - a.depth);

  // Base mortar bed plane
  const bedPts = [
    [-1.4, 0, -1.7], [2.4, 0, -1.7], [2.4, 0, 1.7], [-1.4, 0, 1.7],
  ].map((p) => project3D(p, cam, w, h));
  ctx.beginPath();
  bedPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = '#20242c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 222, 179, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const drawFace = (pts3d, fill, stroke) => {
    const pts = pts3d.map((p) => project3D(p, cam, w, h));
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
  };

  const hw = (stepX - gap) * 0.5;
  const hz = (stepZ - gap) * 0.5;
  for (const b of bricks) {
    const yTop = b.hVal * 0.82;
    const x0 = b.cx - hw, x1 = b.cx + hw;
    const z0 = b.cz - hz, z1 = b.cz + hz;

    const tone = lerp(128, 224, b.hVal);
    // Cast dark self-shadow onto mortar bed
    drawFace(
      [[x0 + 0.08, 0.01, z0 + 0.08], [x1 + 0.14, 0.01, z0 + 0.08], [x1 + 0.14, 0.01, z1 + 0.14], [x0 + 0.08, 0.01, z1 + 0.14]],
      'rgba(8, 10, 14, 0.58)'
    );

    // Visible extruded vertical side faces (true geometric silhouette!)
    const sideDark = `rgb(${Math.round(tone * 0.52)},${Math.round(tone * 0.48)},${Math.round(tone * 0.43)})`;
    const sideMid = `rgb(${Math.round(tone * 0.68)},${Math.round(tone * 0.63)},${Math.round(tone * 0.56)})`;
    const topCol = `rgb(${Math.round(tone)},${Math.round(tone * 0.93)},${Math.round(tone * 0.84)})`;

    drawFace([[x0, 0, z1], [x1, 0, z1], [x1, yTop, z1], [x0, yTop, z1]], sideMid, 'rgba(0,0,0,0.22)');
    drawFace([[x1, 0, z0], [x1, 0, z1], [x1, yTop, z1], [x1, yTop, z0]], sideDark, 'rgba(0,0,0,0.28)');
    drawFace([[x0, 0, z0], [x0, 0, z1], [x0, yTop, z1], [x0, yTop, z0]], sideDark, 'rgba(0,0,0,0.28)');
    drawFace([[x0, yTop, z0], [x1, yTop, z0], [x1, yTop, z1], [x0, yTop, z1]], topCol, 'rgba(255,248,236,0.34)');
  }

  drawBadge(ctx, `TRUE DISPLACEMENT · YAW ${Math.round(yaw * 57)}°`, w, h, true);
}

// 16. micro-surface-orange-peel — 漆面微橘皮波动
function drawMicroSurfaceOrangePeel(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const amp = ptr.inside ? ptr.x : 0.48 + Math.sin(t * 0.82) * 0.46;

  // Deep glossy automotive cherry-crimson metallic lacquer panel
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, '#2a070d');
  baseGrad.addColorStop(0.42, '#690f1e');
  baseGrad.addColorStop(0.72, '#450914');
  baseGrad.addColorStop(1, '#1d0509');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic crimson flake glow
  const flake = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.45, w * 0.65);
  flake.addColorStop(0, 'rgba(218, 48, 68, 0.34)');
  flake.addColorStop(1, 'rgba(20, 4, 8, 0)');
  ctx.fillStyle = flake;
  ctx.fillRect(0, 0, w, h);

  // Subtle low-frequency clearcoat orange-peel dimple micro-shading across panel
  const peelAlpha = clamp(amp * 0.14, 0, 0.16);
  if (peelAlpha > 0.005) {
    const cw = 96;
    const ch = 60;
    const sc = getScratch('orange_peel', cw, ch);
    if (sc) {
      const sctx = sc.getContext('2d');
      const img = sctx.createImageData(cw, ch);
      const d = img.data;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const v = valueNoise2D(x * 0.36, y * 0.36, 161);
          const idx = (y * cw + x) * 4;
          const b = v > 0.5 ? 255 : 0;
          d[idx] = b;
          d[idx + 1] = b;
          d[idx + 2] = b;
          d[idx + 3] = Math.round(Math.abs(v - 0.5) * 2 * peelAlpha * 255);
        }
      }
      sctx.putImageData(img, 0, 0);
      ctx.drawImage(sc, 0, 0, w, h);
    }
  }

  // Studio straight fluorescent overhead light tubes reflected across the paint
  const tubeShift = Math.sin(t * 0.7) * 14;
  const drawReflectedTube = (yCenter, thickness, opacity) => {
    const segs = 110;
    const maxWobble = amp * 6.8;
    const topPts = [];
    const botPts = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = u * w;
      // Realistic millimeter-scale lacquer orange-peel normal distortion along straight reflection edge
      const n1 = (valueNoise2D(u * 26 + t * 0.25, yCenter * 0.06, 162) - 0.5) * 2;
      const n2 = (valueNoise2D(u * 52 - t * 0.15, yCenter * 0.12 + 9, 163) - 0.5) * 2;
      const wobbleTop = (n1 * 0.68 + n2 * 0.32) * maxWobble;
      const wobbleBot = ((valueNoise2D(u * 26 + t * 0.25, yCenter * 0.06 + 4.2, 164) - 0.5) * 2) * maxWobble;

      const tiltY = yCenter + (u - 0.5) * h * 0.34 + tubeShift;
      topPts.push([x, tiltY - thickness * 0.5 + wobbleTop]);
      botPts.push([x, tiltY + thickness * 0.5 + wobbleBot]);
    }

    // Soft clearcoat halo around light reflection
    ctx.save();
    ctx.beginPath();
    topPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y - 5) : ctx.lineTo(x, y - 5)));
    for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1] + 5);
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 224, 218, ${(opacity * 0.22).toFixed(3)})`;
    ctx.fill();

    // Crisp distorted light tube body
    ctx.beginPath();
    topPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
    ctx.closePath();
    const tg = ctx.createLinearGradient(0, yCenter - thickness, 0, yCenter + thickness);
    tg.addColorStop(0, `rgba(255, 240, 236, ${(opacity * 0.72).toFixed(3)})`);
    tg.addColorStop(0.5, `rgba(255, 252, 248, ${opacity.toFixed(3)})`);
    tg.addColorStop(1, `rgba(255, 226, 220, ${(opacity * 0.72).toFixed(3)})`);
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.restore();
  };

  drawReflectedTube(h * 0.36, 17, 0.94);
  drawReflectedTube(h * 0.65, 9, 0.52);

  // Amplitude status cue
  const label = amp < 0.14 ? 'STERILE CG MIRROR' : amp < 0.55 ? 'AUTHENTIC CLEARCOAT' : 'HEAVY SPRAY PEEL';
  drawEditorialLabel(ctx, label, w - 12, 16, {
    align: 'right',
    fontSize: 8.5,
    dark: true,
    accent: amp < 0.14 ? '#94a3b8' : amp < 0.55 ? '#34d399' : '#f97316',
  });
  drawBadge(ctx, `ORANGE PEEL · AMP ${Math.round(amp * 100)}%`, w, h, true);
}

// 17. fingerprint-smudge-map — 微污迹粗糙度扰动
function drawFingerprintSmudgeMap(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const lampX = ptr.inside ? ptr.x * w : w * (0.5 + Math.sin(t * 0.85) * 0.38);
  const lampY = ptr.inside ? ptr.y * h : h * (0.48 + Math.cos(t * 0.62) * 0.24);

  // Dark obsidian smartphone display glass (spotless in ambient areas)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#090b0f');
  bg.addColorStop(0.5, '#10131a');
  bg.addColorStop(1, '#07090d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle chamfered device bezel frame
  ctx.strokeStyle = 'rgba(180, 196, 218, 0.16)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 10, 10, w - 20, h - 20, 14);
  ctx.stroke();

  // Broad grazing warm desk-lamp reflection band across the dark glass
  const beamR = Math.min(w, h) * 0.62;
  const beam = ctx.createRadialGradient(lampX, lampY, 6, lampX, lampY, beamR);
  beam.addColorStop(0, 'rgba(255, 244, 224, 0.34)');
  beam.addColorStop(0.45, 'rgba(218, 226, 240, 0.12)');
  beam.addColorStop(1, 'rgba(10, 12, 18, 0)');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, w, h);

  // Hidden micro-imperfections ONLY revealed where grazing specular lamp illuminates them!
  const prints = [
    { x: w * 0.34, y: h * 0.44, r: 24, tilt: -0.35 },
    { x: w * 0.62, y: h * 0.56, r: 28, tilt: 0.42 },
    { x: w * 0.48, y: h * 0.34, r: 19, tilt: 0.15 },
  ];

  prints.forEach((fp) => {
    const dist = Math.hypot(fp.x - lampX, fp.y - lampY);
    const vis = smoothstep(beamR * 0.92, beamR * 0.08, dist);
    if (vis <= 0.01) return;

    ctx.save();
    ctx.translate(fp.x, fp.y);
    ctx.rotate(fp.tilt);

    // Oil smudge roughness bloom patch
    const oil = ctx.createRadialGradient(0, 0, 2, 0, 0, fp.r * 1.15);
    oil.addColorStop(0, `rgba(235, 226, 210, ${(vis * 0.24).toFixed(3)})`);
    oil.addColorStop(0.7, `rgba(190, 204, 222, ${(vis * 0.12).toFixed(3)})`);
    oil.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = oil;
    ctx.beginPath();
    ctx.ellipse(0, 0, fp.r * 0.85, fp.r * 1.18, 0, 0, TWO_PI);
    ctx.fill();

    // Concentric whorl fingerprint ridges
    ctx.strokeStyle = `rgba(255, 248, 234, ${(vis * 0.42).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    for (let k = 1; k <= 8; k++) {
      const rx = k * (fp.r * 0.105);
      const ry = k * (fp.r * 0.145);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0.2 + k * 0.15, TWO_PI - 0.35);
      ctx.stroke();
    }
    ctx.restore();
  });

  // Diagonal microfiber cloth wipe micro-streaks catching grazing light
  const rng = mulberry32(1717);
  for (let i = 0; i < 36; i++) {
    const sx = rng() * w;
    const sy = rng() * h;
    const dist = Math.hypot(sx - lampX, sy - lampY);
    const vis = smoothstep(beamR * 0.85, 0, dist);
    if (vis <= 0.02) continue;
    const len = 18 + rng() * 34;
    ctx.strokeStyle = `rgba(242, 246, 255, ${(vis * 0.26).toFixed(3)})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(sx - len * 0.5, sy + len * 0.24);
    ctx.quadraticCurveTo(sx, sy, sx + len * 0.5, sy - len * 0.24);
    ctx.stroke();
  }

  // Grazing lamp reflection icon
  ctx.beginPath();
  ctx.arc(lampX, lampY, 4, 0, TWO_PI);
  ctx.fillStyle = 'rgba(255, 246, 226, 0.9)';
  ctx.fill();

  drawBadge(ctx, 'ROUGHNESS IMPERFECTION · GRAZING REVEAL', w, h, true);
}

// 18. metallic-chrome-liquid — 液态铬金属镜面
function drawMetallicChromeLiquid(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const gx = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 1.1) * 0.28;
  const gy = ptr.inside ? ptr.y : 0.5 + Math.cos(t * 0.86) * 0.22;

  // High-contrast studio environment backdrop (dark with faint horizon softbox lines)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#090b10');
  bg.addColorStop(0.46, '#151923');
  bg.addColorStop(0.5, '#252b38');
  bg.addColorStop(1, '#080a0f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle reflected studio horizon lines behind the blob
  ctx.strokeStyle = 'rgba(215, 228, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const yy = (i / 6) * h;
    ctx.beginPath();
    ctx.moveTo(0, yy);
    ctx.lineTo(w, yy);
    ctx.stroke();
  }

  // Sculptural liquid mercury metaball field rendered into smooth offscreen buffer
  const cw = 136;
  const ch = 85;
  const sc = getScratch('liquid_chrome', cw, ch);
  const aspect = w / h;

  const balls = [
    { x: 0.48 + Math.sin(t * 0.9) * 0.06, y: 0.5 + Math.cos(t * 0.7) * 0.04, r: 0.23 },
    { x: lerp(0.52, gx, 0.72), y: lerp(0.5, gy, 0.72), r: 0.165 },
    { x: 0.36 + Math.cos(t * 1.2) * 0.08, y: 0.44 + Math.sin(t * 1.0) * 0.09, r: 0.135 },
    { x: 0.64 + Math.sin(t * 1.35) * 0.07, y: 0.56 + Math.cos(t * 1.15) * 0.08, r: 0.125 },
  ];

  if (sc) {
    const sctx = sc.getContext('2d');
    const img = sctx.createImageData(cw, ch);
    const d = img.data;

    for (let y = 0; y < ch; y++) {
      const ny = y / ch;
      for (let x = 0; x < cw; x++) {
        const nx = x / cw;
        let field = 0;
        let gradX = 0;
        let gradY = 0;

        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          const dx = (nx - b.x) * aspect;
          const dy = ny - b.y;
          const d2 = dx * dx + dy * dy + 0.0008;
          const contrib = (b.r * b.r) / d2;
          field += contrib;
          const gMul = -2 * contrib / d2;
          gradX += dx * gMul;
          gradY += dy * gMul;
        }

        const idx = (y * cw + x) * 4;
        if (field > 1.0) {
          // Compute true 3D surface normal from metaball implicit gradient
          const nz = clamp(Math.sqrt(Math.max(0.015, (field - 1.0) * 1.15)), 0.06, 1.9);
          const nLen = Math.hypot(gradX, gradY, nz) || 1;
          const nX = -gradX / nLen;
          const nY = -gradY / nLen;
          const nZ = nz / nLen;

          // Reflect view vector (0,0,1) around surface normal -> R = 2*(N.V)*N - V
          const rx = 2 * nZ * nX;
          const ry = 2 * nZ * nY;
          const rz = 2 * nZ * nZ - 1;

          // Rich studio HDRI black-and-white softbox ribbons + sharp metallic horizon break
          const envCoord = ry * 2.8 + rx * 1.15 + Math.sin(rx * 3.5 + t * 0.6) * 0.35;
          const stripeWave = Math.sin(envCoord * 4.4);
          const softbox = smoothstep(0.18, 0.72, stripeWave);
          const darkRibbon = smoothstep(-0.35, 0.15, Math.sin(envCoord * 2.1 - 0.6));
          const horizonDark = 1 - Math.exp(-Math.pow((ry + 0.08) * 7.5, 2)) * 0.88;

          const baseEnv = (0.12 + softbox * 0.72 + darkRibbon * 0.16) * horizonDark;
          const specSpot1 = Math.pow(clamp(rx * -0.45 + ry * -0.58 + rz * 0.67, 0, 1), 18);
          const specSpot2 = Math.pow(clamp(rx * 0.62 + ry * 0.38 + rz * 0.68, 0, 1), 14) * 0.65;
          const fresnel = Math.pow(1 - clamp(nZ, 0, 1), 2.4);

          const lum = clamp(baseEnv * 0.84 + specSpot1 * 0.95 + specSpot2 * 0.7 + fresnel * 0.35, 0.05, 0.98);
          const edgeAlpha = smoothstep(1.0, 1.14, field);

          d[idx] = Math.round(clamp(lum * 228 + fresnel * 22, 0, 255));
          d[idx + 1] = Math.round(clamp(lum * 236 + fresnel * 36, 0, 255));
          d[idx + 2] = Math.round(clamp(lum * 248 + fresnel * 54, 0, 255));
          d[idx + 3] = Math.round(edgeAlpha * 255);
        } else {
          d[idx + 3] = 0;
        }
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sc, 0, 0, w, h);
  }

  drawBadge(ctx, 'LIQUID CHROME · F0 0.96 SPECULAR', w, h, true);
}

// 19. acrylic-caustic-prism — 亚克力切边聚光
function drawAcrylicCausticPrism(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const yaw = ptr.inside ? (ptr.x - 0.5) * 1.1 : Math.sin(t * 0.78) * 0.46;
  const pitch = ptr.inside ? lerp(0.18, 0.72, ptr.y) : 0.42 + Math.cos(t * 0.62) * 0.1;

  // Dark matte exhibition tabletop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.55, 8, w * 0.5, h * 0.55, w * 0.72);
  bg.addColorStop(0, '#122122');
  bg.addColorStop(0.6, '#0b1014');
  bg.addColorStop(1, '#06080b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fluorescent caustic spill cast onto the dark tabletop
  const spill = ctx.createRadialGradient(w * 0.52 + yaw * 35, h * 0.68, 4, w * 0.52 + yaw * 35, h * 0.68, w * 0.42);
  spill.addColorStop(0, 'rgba(34, 245, 198, 0.32)');
  spill.addColorStop(0.5, 'rgba(16, 185, 162, 0.10)');
  spill.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spill;
  ctx.fillRect(0, 0, w, h);

  const cam = createCamera3D({ yaw: 0.38 + yaw, pitch, dist: 5.2, fov: 44, target: [0, 0, 0] });
  const bw = 1.65, bh = 1.08, th = 0.16;

  // 8 corners of beveled fluorescent PMMA acrylic slab
  const front = [[-bw, bh, th], [bw, bh, th], [bw, -bh, th], [-bw, -bh, th]].map((p) => project3D(p, cam, w, h));
  const back = [[-bw, bh, -th], [bw, bh, -th], [bw, -bh, -th], [-bw, -bh, -th]].map((p) => project3D(p, cam, w, h));

  // Back faint face
  ctx.beginPath();
  back.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = 'rgba(20, 238, 194, 0.06)';
  ctx.fill();

  // Internal Total Internal Reflection (TIR) light ray bouncing softly inside the clear slab
  ctx.save();
  ctx.strokeStyle = 'rgba(104, 255, 224, 0.28)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([4, 4]);
  const rayPts = [
    [-bw * 0.9, bh * 0.4, 0],
    [-bw * 0.25, bh * 0.95, 0],
    [bw * 0.35, -bh * 0.95, 0],
    [bw * 0.98, 0.15, 0],
  ].map((p) => project3D(p, cam, w, h));
  ctx.beginPath();
  rayPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Polished thick acrylic side edges — blazing bright from Total Internal Reflection!
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(front[i].x, front[i].y);
    ctx.lineTo(front[j].x, front[j].y);
    ctx.lineTo(back[j].x, back[j].y);
    ctx.lineTo(back[i].x, back[i].y);
    ctx.closePath();
    ctx.shadowColor = '#22ffd0';
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(56, 255, 214, 0.78)';
    ctx.fill();
    ctx.strokeStyle = '#d4fff5';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // Crystal-clear front acrylic face (almost invisible except subtle diagonal reflection)
  ctx.save();
  ctx.beginPath();
  front.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  const faceG = ctx.createLinearGradient(front[0].x, front[0].y, front[2].x, front[2].y);
  faceG.addColorStop(0, 'rgba(204, 255, 244, 0.16)');
  faceG.addColorStop(0.45, 'rgba(30, 232, 190, 0.04)');
  faceG.addColorStop(0.58, 'rgba(240, 255, 252, 0.14)');
  faceG.addColorStop(1, 'rgba(20, 210, 178, 0.06)');
  ctx.fillStyle = faceG;
  ctx.fill();

  // Laser-engraved geometric ring & cross grooves glowing inside the clear plate
  ctx.shadowColor = '#34ffd8';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgba(176, 255, 238, 0.92)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let k = 0; k <= 36; k++) {
    const a = (k / 36) * TWO_PI;
    const p = project3D([Math.cos(a) * 0.62, Math.sin(a) * 0.62, th], cam, w, h);
    if (k === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  // Glowing front chamfer outline
  ctx.beginPath();
  front.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = '#9cffea';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  drawBadge(ctx, 'PMMA IOR 1.49 · EDGE-LIT TIR GLOW', w, h, true);
}

// 20. soft-touch-elastomer — 类肤亲肤哑光涂层
function drawSoftTouchElastomer(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const lightU = ptr.inside ? ptr.x : 0.5 + Math.sin(t * 0.9) * 0.36;

  // Clean dark industrial CMF studio backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#14171d');
  bg.addColorStop(1, '#0d0f14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cylW = w * 0.34;
  const cylH = h * 0.56;
  const topY = h * 0.24;
  const leftX = w * 0.10;
  const rightX = w * 0.56;
  const hlFrac = clamp(0.18 + lightU * 0.64, 0.12, 0.88);

  // LEFT CYLINDER: Hard glossy ABS plastic (narrow harsh specular spike, cold look)
  ctx.save();
  roundRect(ctx, leftX, topY, cylW, cylH, 16);
  ctx.clip();
  const gHard = ctx.createLinearGradient(leftX, 0, leftX + cylW, 0);
  gHard.addColorStop(0, '#0a0c10');
  gHard.addColorStop(Math.max(0.02, hlFrac - 0.14), '#171b22');
  gHard.addColorStop(Math.max(0.04, hlFrac - 0.04), '#4c5563');
  gHard.addColorStop(hlFrac, '#f4f7fc'); // harsh sharp white specular line
  gHard.addColorStop(Math.min(0.96, hlFrac + 0.045), '#464f5c');
  gHard.addColorStop(Math.min(0.98, hlFrac + 0.16), '#14181f');
  gHard.addColorStop(1, '#080a0e');
  ctx.fillStyle = gHard;
  ctx.fillRect(leftX, topY, cylW, cylH);
  ctx.restore();

  roundRect(ctx, leftX, topY, cylW, cylH, 16);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // RIGHT CYLINDER: Soft-touch velvet elastomer coating (ultra-wide creamy diffuse lobe + micro-grain)
  ctx.save();
  roundRect(ctx, rightX, topY, cylW, cylH, 16);
  ctx.clip();
  const gSoft = ctx.createLinearGradient(rightX, 0, rightX + cylW, 0);
  gSoft.addColorStop(0, '#14161a');
  gSoft.addColorStop(Math.max(0.05, hlFrac - 0.36), '#22262c');
  gSoft.addColorStop(hlFrac, '#515762'); // wide velvety warm-charcoal lobe (no harsh white!)
  gSoft.addColorStop(Math.min(0.95, hlFrac + 0.36), '#22252b');
  gSoft.addColorStop(1, '#16191e');
  ctx.fillStyle = gSoft;
  ctx.fillRect(rightX, topY, cylW, cylH);

  // Tactile micro-elastomer fine peach-skin grain + subtle grazing rim sheen
  drawPaperGrain(ctx, cylW, cylH, { style: 'coldpress', tone: 'dark', alpha: 0.24, seed: 2020, x: rightX, y: topY });
  const rimL = ctx.createLinearGradient(rightX, 0, rightX + 12, 0);
  rimL.addColorStop(0, 'rgba(218, 214, 206, 0.16)');
  rimL.addColorStop(1, 'rgba(218, 214, 206, 0)');
  ctx.fillStyle = rimL;
  ctx.fillRect(rightX, topY, 12, cylH);
  ctx.restore();

  roundRect(ctx, rightX, topY, cylW, cylH, 16);
  ctx.strokeStyle = 'rgba(244, 226, 198, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Light source arc indicator above both grips
  const lx = lerp(w * 0.16, w * 0.84, lightU);
  ctx.beginPath();
  ctx.arc(lx, 12, 4, 0, TWO_PI);
  ctx.fillStyle = '#fde68a';
  ctx.fill();

  drawEditorialLabel(ctx, 'HARD ABS (R 0.08)', leftX + cylW * 0.5, topY - 12, { align: 'center', fontSize: 8, dark: true, accent: '#94a3b8' });
  drawEditorialLabel(ctx, 'SOFT-TOUCH (R 0.68)', rightX + cylW * 0.5, topY - 12, { align: 'center', fontSize: 8, dark: true, accent: '#fbbf24' });
  drawBadge(ctx, 'ELASTOMER · WIDE DIFFUSE LOBE', w, h, true);
}

// 21. carbon-fiber-weave — 碳纤维斜纹编织
function drawCarbonFiberWeave(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const lightAngle = ptr.inside ? (ptr.x - 0.5) * Math.PI * 1.4 : t * 0.95;
  const sweepU = ptr.inside ? ptr.y : (Math.sin(t * 0.85) + 1) * 0.5;

  // Deep epoxy base
  ctx.fillStyle = '#0a0c0f';
  ctx.fillRect(0, 0, w, h);

  // Opposing anisotropic reflectances for warp (vertical) vs weft (horizontal) carbon tows
  const anisoH = 0.5 + 0.5 * Math.cos(lightAngle * 2);
  const anisoV = 1 - anisoH;

  const cellW = 14;
  const cellH = 14;
  const cols = Math.ceil(w / cellW) + 2;
  const rows = Math.ceil(h / cellH) + 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Classic 2x2 twill carbon weave shift
      const twill = ((c + r) % 4 + 4) % 4;
      const isHoriz = twill < 2;
      const x = c * cellW;
      const y = r * cellH;
      const aniso = isHoriz ? anisoH : anisoV;

      // Directional tow sheen gradient (cylinder micro-bundle reflection)
      const g = isHoriz
        ? ctx.createLinearGradient(x, y, x + cellW, y)
        : ctx.createLinearGradient(x, y, x, y + cellH);

      const dark = Math.round(16 + aniso * 24);
      const mid = Math.round(32 + aniso * 84);
      const hi = Math.round(46 + aniso * 138);

      g.addColorStop(0, `rgb(${dark},${dark + 2},${dark + 5})`);
      g.addColorStop(0.45, `rgb(${hi},${hi + 3},${hi + 8})`);
      g.addColorStop(0.75, `rgb(${mid},${mid + 2},${mid + 5})`);
      g.addColorStop(1, `rgb(${Math.round(dark * 0.7)},${Math.round(dark * 0.75)},${Math.round(dark * 0.85)})`);

      ctx.fillStyle = g;
      ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);

      // Fine parallel carbon filament micro-striations inside each tow
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.05 + aniso * 0.14).toFixed(3)})`;
      ctx.lineWidth = 0.6;
      if (isHoriz) {
        for (let k = 2; k < cellH - 1; k += 3) {
          ctx.beginPath();
          ctx.moveTo(x + 1, y + k);
          ctx.lineTo(x + cellW - 1, y + k);
          ctx.stroke();
        }
      } else {
        for (let k = 2; k < cellW - 1; k += 3) {
          ctx.beginPath();
          ctx.moveTo(x + k, y + 1);
          ctx.lineTo(x + k, y + cellH - 1);
          ctx.stroke();
        }
      }
    }
  }

  // Glossy epoxy clearcoat diagonal specular sweep floating ABOVE the weave
  const sweepPos = lerp(-w * 0.35, w * 1.35, sweepU);
  ctx.save();
  const clearG = ctx.createLinearGradient(sweepPos - 65, 0, sweepPos + 65, h);
  clearG.addColorStop(0, 'rgba(220, 236, 255, 0)');
  clearG.addColorStop(0.44, 'rgba(220, 236, 255, 0.08)');
  clearG.addColorStop(0.5, 'rgba(248, 252, 255, 0.38)');
  clearG.addColorStop(0.56, 'rgba(220, 236, 255, 0.08)');
  clearG.addColorStop(1, 'rgba(220, 236, 255, 0)');
  ctx.fillStyle = clearG;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  const deg = Math.round(((lightAngle * 180) / Math.PI) % 360);
  drawBadge(ctx, `2x2 CARBON TWILL · ANISO ${deg}°`, w, h, true);
}

// 22. plaster-limewash-cloud — 莱姆石石灰刷痕云影
function drawPlasterLimewashCloud(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const sunX = ptr.inside ? ptr.x : 0.25 + ((Math.sin(t * 0.65) + 1) * 0.5) * 0.55;
  const sunY = ptr.inside ? ptr.y : 0.22 + Math.cos(t * 0.5) * 0.14;

  // Warm travertine / Roman clay base wash
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#ddd4c6');
  base.addColorStop(0.5, '#cec3b1');
  base.addColorStop(1, '#b8ab97');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Soft cloudy mineral fBm pigment pooling
  const cw = 96;
  const ch = 60;
  const sc = getScratch('limewash', cw, ch);
  if (sc) {
    const sctx = sc.getContext('2d');
    const img = sctx.createImageData(cw, ch);
    const d = img.data;
    const warmLight = [242, 234, 220];
    const coolClay = [168, 156, 140];

    for (let y = 0; y < ch; y++) {
      const ny = y / ch;
      for (let x = 0; x < cw; x++) {
        const nx = x / cw;
        const cloud = fbm2D(nx * 2.8, ny * 2.3, { octaves: 4, seed: 221 });
        // Directional raking sunlight relief approximation
        const cRight = fbm2D((nx + 0.025) * 2.8, ny * 2.3, { octaves: 3, seed: 221 });
        const slope = (cRight - cloud) * (sunX - 0.5) * 9.5;
        const lit = clamp(cloud + slope * 0.45, 0, 1);
        const col = mixRGB(coolClay, warmLight, lit);
        const idx = (y * cw + x) * 4;
        d[idx] = Math.round(col[0]);
        d[idx + 1] = Math.round(col[1]);
        d[idx + 2] = Math.round(col[2]);
        d[idx + 3] = 220;
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.drawImage(sc, 0, 0, w, h);
  }

  // Broad hand-brushed X-pattern cross-hatch limewash strokes
  const rng = mulberry32(2222);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 44; i++) {
    const bx = rng() * w;
    const by = rng() * h;
    const ang = (i % 2 === 0 ? 0.55 : -0.62) + (rng() - 0.5) * 0.45;
    const len = 34 + rng() * 58;
    const lightStroke = rng() > 0.46;
    ctx.strokeStyle = lightStroke
      ? `rgba(250, 245, 236, ${(0.08 + rng() * 0.14).toFixed(3)})`
      : `rgba(132, 118, 100, ${(0.06 + rng() * 0.12).toFixed(3)})`;
    ctx.lineWidth = 8 + rng() * 14;
    ctx.beginPath();
    ctx.moveTo(bx - Math.cos(ang) * len * 0.5, by - Math.sin(ang) * len * 0.5);
    ctx.lineTo(bx + Math.cos(ang) * len * 0.5, by + Math.sin(ang) * len * 0.5);
    ctx.stroke();
  }
  ctx.restore();

  // Diagonal architectural window sunbeam sweeping across the chalky plaster wall
  const sx = sunX * w;
  const sy = sunY * h;
  const beam = ctx.createRadialGradient(sx, sy, 8, sx, sy, w * 0.72);
  beam.addColorStop(0, 'rgba(255, 246, 224, 0.42)');
  beam.addColorStop(0.5, 'rgba(255, 236, 204, 0.14)');
  beam.addColorStop(1, 'rgba(72, 62, 50, 0.18)');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, w, h);

  drawPaperGrain(ctx, w, h, { style: 'coldpress', tone: 'warm', alpha: 0.22, seed: 2223 });
  drawBadge(ctx, `LIMEWASH PLASTER · SUN ${Math.round(sunX * 90)}°`, w, h, true);
}

// ═══════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

export const DEMOS = {
  // Material — 纸张织物与有机肌理 (10)
  'shou-sugi-ban': drawShouSugiBan,
  'linen-slub-weave': drawLinenSlubWeave,
  'denim-twill-fade': drawDenimTwillFade,
  'vegetable-tanned-leather': drawVegetableTannedLeather,
  'suede-nap-direction': drawSuedeNapDirection,
  'knit-cable-stitch': drawKnitCableStitch,
  'silk-chiffon-sheer': drawSilkChiffonSheer,
  'cork-cellular-granule': drawCorkCellularGranule,
  'bamboo-node-fiber': drawBambooNodeFiber,
  'moss-velvet-biophilia': drawMossVelvetBiophilia,

  // Material — 数字程序化与微表面 (12)
  'film-grain-organic': drawFilmGrainOrganic,
  'halftone-screen-grain': drawHalftoneScreenGrain,
  'procedural-perlin-noise': drawProceduralPerlinNoise,
  'voronoi-cellular-pattern': drawVoronoiCellularPattern,
  'displacement-parallax': drawDisplacementParallax,
  'micro-surface-orange-peel': drawMicroSurfaceOrangePeel,
  'fingerprint-smudge-map': drawFingerprintSmudgeMap,
  'metallic-chrome-liquid': drawMetallicChromeLiquid,
  'acrylic-caustic-prism': drawAcrylicCausticPrism,
  'soft-touch-elastomer': drawSoftTouchElastomer,
  'carbon-fiber-weave': drawCarbonFiberWeave,
  'plaster-limewash-cloud': drawPlasterLimewashCloud,

  ...COMPOSITION_A,
};

export const META = {
  'shou-sugi-ban': { goldenTime: 1.45 },
  'linen-slub-weave': { goldenTime: 1.65 },
  'denim-twill-fade': { goldenTime: 1.55 },
  'vegetable-tanned-leather': { goldenTime: 1.85 },
  'suede-nap-direction': { goldenTime: 1.6 },
  'knit-cable-stitch': { goldenTime: 1.4 },
  'silk-chiffon-sheer': { goldenTime: 1.7 },
  'cork-cellular-granule': { goldenTime: 0.45 },
  'bamboo-node-fiber': { goldenTime: 1.5 },
  'moss-velvet-biophilia': { goldenTime: 1.65 },
  'film-grain-organic': { goldenTime: 1.5 },
  'halftone-screen-grain': { goldenTime: 1.65 },
  'procedural-perlin-noise': { goldenTime: 1.8 },
  'voronoi-cellular-pattern': { goldenTime: 1.6 },
  'displacement-parallax': { goldenTime: 1.45 },
  'micro-surface-orange-peel': { goldenTime: 1.55 },
  'fingerprint-smudge-map': { goldenTime: 1.5 },
  'metallic-chrome-liquid': { goldenTime: 1.7 },
  'acrylic-caustic-prism': { goldenTime: 1.5 },
  'soft-touch-elastomer': { goldenTime: 1.6 },
  'carbon-fiber-weave': { goldenTime: 1.55 },
  'plaster-limewash-cloud': { goldenTime: 1.65 },
  'visual-weight-balance': { goldenTime: 1.62 },
  'figure-ground-separation': { goldenTime: 1.2 },
  'lead-room-looking-space': { goldenTime: 1.55 },
  'headroom-framing': { goldenTime: 1.82 },
  'eye-line-gaze-vector': { goldenTime: 0.85 },
  'tangent-avoidance': { goldenTime: 2.0 },
  'rule-of-odds': { goldenTime: 2.0 },
  'dynamic-diagonal': { goldenTime: 1.65 },
  'triangular-stability': { goldenTime: 1.2 },
  's-curve-flow': { goldenTime: 1.75 },
  'focal-point-isolation': { goldenTime: 1.5 },
  'horizon-placement': { goldenTime: 1.8 },
  'cropped-tension': { goldenTime: 1.85 },
  'breathing-room-margin': { goldenTime: 1.75 },
  'radial-convergence': { goldenTime: 1.6 },
};

export default DEMOS;
