// High-craft procedural art, optics, 3D projection, industrial curvature,
// audio, flow-field, and editorial primitives for Yihui Atlas v4.0.
// Pure Canvas 2D, zero network dependencies, deterministic, 60fps-safe.

const TWO_PI = Math.PI * 2;
const MAX_TILE_CACHE = 16;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampVal(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerpVal(a, b, t) {
  return a + (b - a) * t;
}

function safeRoundRect(ctx, x, y, w, h, r) {
  const sw = Math.max(0, w);
  const sh = Math.max(0, h);
  const rad = Math.max(0, Math.min(r || 0, sw / 2, sh / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, sw, sh, rad);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + sw, y, x + sw, y + sh, rad);
    ctx.arcTo(x + sw, y + sh, x, y + sh, rad);
    ctx.arcTo(x, y + sh, x, y, rad);
    ctx.arcTo(x, y, x + sw, y, rad);
    ctx.closePath();
  }
}

function seedToUint32(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0) || 0x9e3779b9;
  }
  const str = String(seed ?? 'yihui');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseHexOrRgb(color, fallback = [200, 100, 66]) {
  if (Array.isArray(color) && color.length >= 3) {
    return [clampVal(color[0], 0, 255), clampVal(color[1], 0, 255), clampVal(color[2], 0, 255)];
  }
  if (typeof color !== 'string') return fallback;
  const s = color.trim();
  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    if (hex.length >= 6) {
      const n = parseInt(hex.slice(0, 6), 16);
      if (!Number.isNaN(n)) {
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
    }
  }
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (m) {
    return [clampVal(Number(m[1]), 0, 255), clampVal(Number(m[2]), 0, 255), clampVal(Number(m[3]), 0, 255)];
  }
  const csv = s.match(/^([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)$/);
  if (csv) {
    return [clampVal(Number(csv[1]), 0, 255), clampVal(Number(csv[2]), 0, 255), clampVal(Number(csv[3]), 0, 255)];
  }
  return fallback;
}

function rgbaStr(rgb, a) {
  return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${clamp01(a).toFixed(4)})`;
}

function mixRgb(a, b, t) {
  const k = clamp01(t);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function createScratchCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

function cacheSet(map, key, value) {
  if (map.size >= MAX_TILE_CACHE) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
  map.set(key, value);
}

// ── 1. Deterministic Noise & Art Textures ────────────────────────────────────

/**
 * Deterministic PRNG returning floats in [0, 1).
 * Accepts numeric or string seed.
 */
export function mulberry32(seed = 1) {
  let a = seedToUint32(seed);
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic 2D integer-lattice hash returning [0, 1).
 */
export function hash2D(x, y, seed = 0) {
  let h = Math.imul((x | 0) ^ 0x9e3779b1, 374761393);
  h = (h + Math.imul((y | 0) ^ 0x85ebca77, 668265263)) | 0;
  h = (h + Math.imul(seed | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fadeQuintic(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Smooth C2-continuous 2D value noise returning [0, 1].
 */
export function valueNoise2D(x, y, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = fadeQuintic(xf);
  const v = fadeQuintic(yf);

  const n00 = hash2D(xi, yi, seed);
  const n10 = hash2D(xi + 1, yi, seed);
  const n01 = hash2D(xi, yi + 1, seed);
  const n11 = hash2D(xi + 1, yi + 1, seed);

  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

/**
 * Normalized 2D fractal Brownian motion returning [0, 1].
 * Supports fbm2D(x, y, { octaves, lacunarity, gain, seed }) or positional args.
 */
export function fbm2D(x, y, optsOrOctaves = 4, lacunarityArg = 2, gainArg = 0.5, seedArg = 0) {
  let octaves = 4;
  let lacunarity = 2;
  let gain = 0.5;
  let seed = 0;
  if (optsOrOctaves && typeof optsOrOctaves === 'object') {
    octaves = optsOrOctaves.octaves ?? 4;
    lacunarity = optsOrOctaves.lacunarity ?? 2;
    gain = optsOrOctaves.gain ?? 0.5;
    seed = optsOrOctaves.seed ?? 0;
  } else {
    octaves = optsOrOctaves ?? 4;
    lacunarity = lacunarityArg ?? 2;
    gain = gainArg ?? 0.5;
    seed = seedArg ?? 0;
  }
  octaves = clampVal(Math.floor(octaves), 1, 8);

  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 1013);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0.5;
}

const paperTileCache = new Map();

function getPaperTile(style, tone, seed, tileSize, fiberCount) {
  const key = `${style}|${tone}|${seed}|${tileSize}|${fiberCount}`;
  if (paperTileCache.has(key)) return paperTileCache.get(key);

  const tile = createScratchCanvas(tileSize, tileSize);
  if (!tile) return null;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const rng = mulberry32(seed);
  const imgData = tctx.createImageData(tileSize, tileSize);
  const data = imgData.data;

  const isDark = tone === 'dark';
  const warmTint = tone === 'cool' ? [-4, 0, 8] : [8, 4, -5];
  const grainScale = style === 'coldpress' ? 0.19 : style === 'linen' ? 0.25 : 0.14;

  for (let py = 0; py < tileSize; py++) {
    for (let px = 0; px < tileSize; px++) {
      const idx = (py * tileSize + px) * 4;
      let n;
      if (style === 'linen') {
        const warp = Math.sin(px * 0.78) * 0.5 + 0.5;
        const weft = Math.sin(py * 0.78) * 0.5 + 0.5;
        n = (warp * 0.4 + weft * 0.4 + rng() * 0.2);
      } else if (style === 'coldpress') {
        // Cold-press watercolor paper: pitted valley/ridge tooth
        const coarse = valueNoise2D(px * grainScale, py * grainScale, seed);
        const fine = rng();
        n = coarse * 0.68 + fine * 0.32;
      } else {
        // Xuan / parchment organic cloudy pulp
        const pulp = valueNoise2D(px * grainScale, py * grainScale, seed + 17);
        const fine = rng();
        n = pulp * 0.55 + fine * 0.45;
      }
      const centered = (n - 0.5) * 2;
      const base = isDark ? (centered > 0 ? 225 : 20) : (centered > 0 ? 250 : 60);
      data[idx] = clampVal(base + warmTint[0], 0, 255);
      data[idx + 1] = clampVal(base + warmTint[1], 0, 255);
      data[idx + 2] = clampVal(base + warmTint[2], 0, 255);
      data[idx + 3] = Math.round(Math.abs(centered) * (style === 'coldpress' ? 165 : 125));
    }
  }
  tctx.putImageData(imgData, 0, 0);

  // Subtle organic mulberry/cellulose fibers (wrapped across tile seams)
  const fCount = style === 'xuan' ? fiberCount : Math.round(fiberCount * 0.55);
  tctx.lineCap = 'round';
  for (let i = 0; i < fCount; i++) {
    const fx = rng() * tileSize;
    const fy = rng() * tileSize;
    const ang = rng() * TWO_PI;
    const len = (style === 'xuan' ? 8 : 5) + rng() * (style === 'xuan' ? 18 : 9);
    const bend = (rng() - 0.5) * len * 0.45;
    const lw = 0.45 + rng() * 0.75;
    const lightFiber = rng() > 0.45;
    tctx.strokeStyle = isDark
      ? (lightFiber ? 'rgba(245,236,220,0.22)' : 'rgba(12,10,8,0.28)')
      : (lightFiber ? 'rgba(255,252,244,0.34)' : 'rgba(116,96,74,0.22)');
    tctx.lineWidth = lw;

    const ex = fx + Math.cos(ang) * len;
    const ey = fy + Math.sin(ang) * len;
    const cx = (fx + ex) * 0.5 - Math.sin(ang) * bend;
    const cy = (fy + ey) * 0.5 + Math.cos(ang) * bend;

    for (let ox = -tileSize; ox <= tileSize; ox += tileSize) {
      for (let oy = -tileSize; oy <= tileSize; oy += tileSize) {
        if (
          Math.max(fx + ox, ex + ox) < -4 || Math.min(fx + ox, ex + ox) > tileSize + 4 ||
          Math.max(fy + oy, ey + oy) < -4 || Math.min(fy + oy, ey + oy) > tileSize + 4
        ) continue;
        tctx.beginPath();
        tctx.moveTo(fx + ox, fy + oy);
        tctx.quadraticCurveTo(cx + ox, cy + oy, ex + ox, ey + oy);
        tctx.stroke();
      }
    }
  }

  cacheSet(paperTileCache, key, tile);
  return tile;
}

/**
 * Draw organic Xuan paper, cold-press watercolor paper, parchment, or linen grain.
 * Cached offscreen tile ensures 60fps with zero per-frame allocation.
 */
export function drawPaperGrain(ctx, w, h, opts = {}) {
  const {
    style = 'xuan',
    tone = 'warm',
    alpha = 0.16,
    seed = 42,
    tileSize = 128,
    fiberCount = 28,
    x = 0,
    y = 0,
  } = opts;
  if (w <= 0 || h <= 0 || alpha <= 0) return;

  const tile = getPaperTile(style, tone, seed, tileSize, fiberCount);
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(x, y, w, h);
    }
  } else {
    // Graceful non-DOM fallback
    const rng = mulberry32(seed);
    ctx.fillStyle = tone === 'dark' ? 'rgba(240,234,220,0.25)' : 'rgba(92,78,60,0.25)';
    for (let i = 0; i < 120; i++) {
      ctx.fillRect(x + rng() * w, y + rng() * h, 1.2, 1.2);
    }
  }
  ctx.restore();
}

/**
 * Draw printmaking / comic halftone dot screen (monochrome or 4-plate CMYK rosette).
 */
export function drawHalftone(ctx, x, y, w, h, opts = {}) {
  const {
    spacing = 7,
    angle = Math.PI / 6,
    minRadius = 0.4,
    maxRadius = 3.1,
    color = 'rgba(28, 26, 23, 0.78)',
    intensityFn = null,
    shape = 'circle',
    cmyk = false,
    alpha = 1,
  } = opts;
  if (w <= 0 || h <= 0 || spacing < 2) return;

  const defaultIntensity = (nx, ny) => clamp01(1 - Math.hypot(nx - 0.35, ny - 0.35) * 0.92);
  const sampleFn = typeof intensityFn === 'function' ? intensityFn : defaultIntensity;

  const plates = cmyk
    ? [
        { ang: (15 * Math.PI) / 180, col: 'rgba(0, 174, 239, 0.62)', ox: 0, oy: 0 },
        { ang: (75 * Math.PI) / 180, col: 'rgba(236, 0, 140, 0.56)', ox: spacing * 0.25, oy: 0 },
        { ang: 0, col: 'rgba(255, 221, 0, 0.58)', ox: 0, oy: spacing * 0.25 },
        { ang: (45 * Math.PI) / 180, col: 'rgba(24, 22, 20, 0.48)', ox: spacing * 0.35, oy: spacing * 0.35 },
      ]
    : [{ ang: angle, col: color, ox: 0, oy: 0 }];

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const diag = Math.hypot(w, h) * 0.55;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = clamp01(alpha);
  if (cmyk) ctx.globalCompositeOperation = 'multiply';

  for (const plate of plates) {
    const cos = Math.cos(plate.ang);
    const sin = Math.sin(plate.ang);
    ctx.fillStyle = plate.col;
    ctx.beginPath();

    for (let gy = -diag; gy <= diag; gy += spacing) {
      for (let gx = -diag; gx <= diag; gx += spacing) {
        const px = cx + (gx + plate.ox) * cos - (gy + plate.oy) * sin;
        const py = cy + (gx + plate.ox) * sin + (gy + plate.oy) * cos;
        if (px < x - maxRadius || px > x + w + maxRadius || py < y - maxRadius || py > y + h + maxRadius) {
          continue;
        }
        const nx = (px - x) / w;
        const ny = (py - y) / h;
        const v = clamp01(sampleFn(nx, ny));
        const r = lerpVal(minRadius, maxRadius, v);
        if (r <= 0.15) continue;

        if (shape === 'diamond') {
          ctx.moveTo(px, py - r * 1.2);
          ctx.lineTo(px + r * 1.2, py);
          ctx.lineTo(px, py + r * 1.2);
          ctx.lineTo(px - r * 1.2, py);
          ctx.closePath();
        } else if (shape === 'line') {
          const halfL = spacing * 0.48;
          const halfT = r * 0.55;
          const lx = cos * halfL;
          const ly = sin * halfL;
          const tx = -sin * halfT;
          const ty = cos * halfT;
          ctx.moveTo(px - lx - tx, py - ly - ty);
          ctx.lineTo(px + lx - tx, py + ly - ty);
          ctx.lineTo(px + lx + tx, py + ly + ty);
          ctx.lineTo(px - lx + tx, py - ly + ty);
          ctx.closePath();
        } else {
          ctx.moveTo(px + r, py);
          ctx.arc(px, py, r, 0, TWO_PI);
        }
      }
    }
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw hand-carved woodcut chisel hatching / cross-hatching strokes.
 */
export function drawWoodcutHatch(ctx, x, y, w, h, opts = {}) {
  const {
    angle = -Math.PI / 5,
    spacing = 6,
    lineWidth = 1.6,
    color = 'rgba(24, 20, 16, 0.85)',
    taper = true,
    jitter = 0.35,
    crossHatch = false,
    crossAngle = null,
    densityFn = null,
    seed = 101,
    alpha = 1,
  } = opts;
  if (w <= 0 || h <= 0 || spacing < 2) return;

  const rng = mulberry32(seed);
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const diag = Math.hypot(w, h) * 0.58;

  const passes = [angle];
  if (crossHatch) passes.push(crossAngle ?? (angle + Math.PI * 0.42));

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = clamp01(alpha);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';

  for (let pIdx = 0; pIdx < passes.length; pIdx++) {
    const ang = passes[pIdx];
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const perpX = -sin;
    const perpY = cos;
    const passAlpha = pIdx === 0 ? 1 : 0.72;
    ctx.globalAlpha = clamp01(alpha * passAlpha);

    for (let off = -diag; off <= diag; off += spacing) {
      const jitterOff = (rng() - 0.5) * spacing * jitter;
      const ox = cx + perpX * (off + jitterOff);
      const oy = cy + perpY * (off + jitterOff);

      // Break each line into carved gouge strokes
      let pos = -diag;
      while (pos < diag) {
        const segLen = spacing * (2.6 + rng() * 4.5);
        const gapLen = spacing * (0.35 + rng() * 0.75);
        const mid = pos + segLen * 0.5;
        const mx = ox + cos * mid;
        const my = oy + sin * mid;
        const nx = clamp01((mx - x) / w);
        const ny = clamp01((my - y) / h);
        const density = typeof densityFn === 'function' ? clamp01(densityFn(nx, ny)) : 0.8;

        if (density > 0.12 && rng() < density * 1.15) {
          const sx = ox + cos * pos;
          const sy = oy + sin * pos;
          const ex = ox + cos * (pos + segLen);
          const ey = oy + sin * (pos + segLen);
          const arch = (rng() - 0.5) * spacing * jitter * 0.7;
          const lw = Math.max(0.45, lineWidth * (0.45 + density * 0.85));

          if (taper) {
            // Chisel-tapered carved polygon
            const cpx = mx + perpX * (arch + lw * 0.5);
            const cpy = my + perpY * (arch + lw * 0.5);
            const cpx2 = mx + perpX * (arch - lw * 0.5);
            const cpy2 = my + perpY * (arch - lw * 0.5);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(cpx, cpy, ex, ey);
            ctx.quadraticCurveTo(cpx2, cpy2, sx, sy);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(mx + perpX * arch, my + perpY * arch, ex, ey);
            ctx.stroke();
          }
        }
        pos += segLen + gapLen;
      }
    }
  }
  ctx.restore();
}

const filmTileCache = new Map();

function getFilmGrainRing(monochrome, tileSize) {
  const key = `${monochrome ? 'm' : 'c'}|${tileSize}`;
  if (filmTileCache.has(key)) return filmTileCache.get(key);

  const ring = [];
  const frames = 6;
  for (let f = 0; f < frames; f++) {
    const tile = createScratchCanvas(tileSize, tileSize);
    if (!tile) break;
    const tctx = tile.getContext('2d');
    if (!tctx) break;
    const img = tctx.createImageData(tileSize, tileSize);
    const d = img.data;
    const rng = mulberry32(7001 + f * 997);
    for (let i = 0; i < d.length; i += 4) {
      if (monochrome) {
        const g = (rng() + rng() - 1) * 128 + 128;
        d[i] = g;
        d[i + 1] = g;
        d[i + 2] = g;
        d[i + 3] = 255;
      } else {
        d[i] = Math.floor(rng() * 255);
        d[i + 1] = Math.floor(rng() * 255);
        d[i + 2] = Math.floor(rng() * 255);
        d[i + 3] = 255;
      }
    }
    tctx.putImageData(img, 0, 0);
    ring.push(tile);
  }
  cacheSet(filmTileCache, key, ring);
  return ring;
}

/**
 * Draw deterministic animated photographic film grain (zero per-frame ImageData allocation).
 */
export function drawFilmGrain(ctx, w, h, t = 0, alpha = 0.08, opts = {}) {
  const {
    monochrome = true,
    fps = 18,
    tileSize = 96,
    blend = 'overlay',
    x = 0,
    y = 0,
  } = opts;
  if (w <= 0 || h <= 0 || alpha <= 0) return;

  const ring = getFilmGrainRing(monochrome, tileSize);
  if (!ring.length) return;

  const frameIdx = Math.abs(Math.floor(t * fps));
  const tile = ring[frameIdx % ring.length];
  const ox = Math.floor(hash2D(frameIdx, 13, 5) * tileSize);
  const oy = Math.floor(hash2D(frameIdx, 37, 9) * tileSize);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = clamp01(alpha);
  ctx.globalCompositeOperation = blend;
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.translate(x - ox, y - oy);
    ctx.fillStyle = pat;
    ctx.fillRect(ox, oy, w + tileSize, h + tileSize);
  }
  ctx.restore();
}

// ── 2. Optics, Color & Procedural Materials ──────────────────────────────────

/**
 * Draw volumetric Tyndall light rays (god rays) with optional illuminated dust motes.
 */
export function drawVolumetricRays(ctx, ox, oy, w, h, opts = {}) {
  const {
    rayCount = 7,
    spread = 0.92,
    baseAngle = Math.PI * 0.42,
    length = Math.hypot(w, h) * 1.15,
    color = '#ffe0a8',
    alpha = 0.24,
    t = 0,
    shimmer = 0.3,
    dustCount = 18,
    blend = 'screen',
    seed = 7,
  } = opts;
  if (w <= 0 || h <= 0 || alpha <= 0) return;

  const rgb = parseHexOrRgb(color, [255, 224, 168]);
  const rng = mulberry32(seed);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = blend;

  // Source atmospheric halo
  const haloR = Math.min(w, h) * 0.42;
  const halo = ctx.createRadialGradient(ox, oy, 2, ox, oy, haloR);
  halo.addColorStop(0, rgbaStr(rgb, alpha * 0.95));
  halo.addColorStop(0.45, rgbaStr(rgb, alpha * 0.35));
  halo.addColorStop(1, rgbaStr(rgb, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < rayCount; i++) {
    const frac = rayCount === 1 ? 0.5 : i / (rayCount - 1);
    const jitterAng = (rng() - 0.5) * (spread / Math.max(rayCount, 2)) * 0.65;
    const ang = baseAngle + (frac - 0.5) * spread + jitterAng;
    const halfBeam = (0.03 + rng() * 0.055) * (1 + 0.12 * Math.sin(t * 0.9 + i * 1.7));
    const rayLen = length * (0.72 + rng() * 0.35);
    const wave = 1 - shimmer * 0.5 + shimmer * 0.5 * Math.sin(t * (0.7 + rng() * 0.7) + i * 2.1);
    const rayAlpha = alpha * (0.45 + rng() * 0.55) * wave;

    const ex = ox + Math.cos(ang) * rayLen;
    const ey = oy + Math.sin(ang) * rayLen;
    const grad = ctx.createLinearGradient(ox, oy, ex, ey);
    grad.addColorStop(0, rgbaStr(rgb, rayAlpha));
    grad.addColorStop(0.55, rgbaStr(rgb, rayAlpha * 0.38));
    grad.addColorStop(1, rgbaStr(rgb, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(ang - halfBeam) * rayLen, oy + Math.sin(ang - halfBeam) * rayLen);
    ctx.lineTo(ox + Math.cos(ang + halfBeam) * rayLen, oy + Math.sin(ang + halfBeam) * rayLen);
    ctx.closePath();
    ctx.fill();
  }

  // Tyndall floating dust motes caught inside the cone
  if (dustCount > 0) {
    for (let i = 0; i < dustCount; i++) {
      const dist = (0.14 + rng() * 0.78) * Math.min(length, Math.hypot(w, h) * 0.9);
      const a0 = baseAngle + (rng() - 0.5) * spread * 0.9;
      const driftX = Math.sin(t * (0.4 + rng() * 0.5) + i * 3.1) * 8;
      const driftY = Math.cos(t * (0.35 + rng() * 0.45) + i * 2.3) * 6 - t * 3;
      const dx = ox + Math.cos(a0) * dist + driftX;
      const dy = oy + Math.sin(a0) * dist + ((driftY % h) + h) % h * 0.08;
      if (dx < -4 || dx > w + 4 || dy < -4 || dy > h + 4) continue;
      const r = 0.7 + rng() * 1.5;
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 4.7));
      ctx.fillStyle = rgbaStr(rgb, alpha * 2.1 * twinkle);
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draw realistic optical bokeh orbs (soft core + bright spherical-aberration rim,
 * circular or polygonal iris aperture).
 */
export function drawBokehLayer(ctx, w, h, t = 0, opts = {}) {
  const {
    count = 16,
    colors = ['#ffd89b', '#ff9e7d', '#9dd6ff', '#f5e6ca'],
    minRadius = 7,
    maxRadius = 30,
    alpha = 0.3,
    drift = 10,
    rim = true,
    apertureBlades = 0,
    blend = 'screen',
    seed = 19,
  } = opts;
  if (w <= 0 || h <= 0 || count <= 0) return;

  const rng = mulberry32(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = blend;

  for (let i = 0; i < count; i++) {
    const depth = rng(); // 0 = far/small, 1 = close/large
    const r = lerpVal(minRadius, maxRadius, depth * depth * 0.7 + depth * 0.3);
    const bx = rng() * w + Math.sin(t * (0.35 + depth * 0.4) + i * 2.3) * drift * (0.5 + depth);
    const by = rng() * h + Math.cos(t * (0.28 + depth * 0.35) + i * 1.7) * drift * 0.7 * (0.5 + depth);
    const col = colors[Math.floor(rng() * colors.length)] || '#ffd89b';
    const rgb = parseHexOrRgb(col, [255, 216, 155]);
    const orbAlpha = alpha * (0.45 + 0.55 * (1 - depth * 0.35)) * (0.82 + 0.18 * Math.sin(t * 1.4 + i));

    const grad = ctx.createRadialGradient(bx, by, r * 0.08, bx, by, r);
    grad.addColorStop(0, rgbaStr(rgb, orbAlpha * 0.52));
    grad.addColorStop(0.72, rgbaStr(rgb, orbAlpha * 0.42));
    grad.addColorStop(0.92, rgbaStr(rgb, rim ? orbAlpha * 0.92 : orbAlpha * 0.35));
    grad.addColorStop(1, rgbaStr(rgb, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    if (apertureBlades >= 5) {
      const rot = (i * 0.5) + 0.2;
      for (let b = 0; b < apertureBlades; b++) {
        const a = rot + (b / apertureBlades) * TWO_PI;
        const px = bx + Math.cos(a) * r;
        const py = by + Math.sin(a) * r;
        if (b === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      ctx.arc(bx, by, r, 0, TWO_PI);
    }
    ctx.fill();

    if (rim) {
      ctx.strokeStyle = rgbaStr(rgb, orbAlpha * 0.55);
      ctx.lineWidth = Math.max(0.7, r * 0.045);
      ctx.stroke();
    }
  }
  ctx.restore();
}

const PRISM_SPECTRUM = [
  [255, 58, 48],   // Red ~660nm
  [255, 138, 32],  // Orange ~610nm
  [255, 218, 48],  // Yellow ~575nm
  [68, 226, 118],  // Green ~530nm
  [48, 204, 245],  // Cyan ~490nm
  [76, 114, 255],  // Blue ~455nm
  [162, 76, 255],  // Violet ~415nm
];

/**
 * Draw physical spectral prism dispersion fan from (x, y) along `angle` with angular `spread`.
 */
export function drawPrismDispersion(ctx, x, y, len, angle = 0, spread = 0.28, opts = {}) {
  const {
    alpha = 0.78,
    widthStart = 3.5,
    blend = 'screen',
    glow = true,
    t = 0,
  } = opts;
  if (len <= 0 || alpha <= 0) return;

  ctx.save();
  ctx.globalCompositeOperation = blend;

  const n = PRISM_SPECTRUM.length;
  for (let i = 0; i < n; i++) {
    const u0 = i / n - 0.5;
    const u1 = (i + 1) / n - 0.5;
    const um = (u0 + u1) * 0.5;
    const a0 = angle + u0 * spread;
    const a1 = angle + u1 * spread;
    const am = angle + um * spread;
    const pad = (spread / n) * (glow ? 0.35 : 0.08);
    const pulse = 0.92 + 0.08 * Math.sin(t * 2.2 - i * 0.65);

    const ex = x + Math.cos(am) * len;
    const ey = y + Math.sin(am) * len;
    const grad = ctx.createLinearGradient(x, y, ex, ey);
    const rgb = PRISM_SPECTRUM[i];
    grad.addColorStop(0, rgbaStr(rgb, alpha * 0.9 * pulse));
    grad.addColorStop(0.55, rgbaStr(rgb, alpha * 0.68 * pulse));
    grad.addColorStop(1, rgbaStr(rgb, 0));

    const px0 = x + Math.cos(am - Math.PI / 2) * (widthStart * 0.5);
    const py0 = y + Math.sin(am - Math.PI / 2) * (widthStart * 0.5);
    const px1 = x + Math.cos(am + Math.PI / 2) * (widthStart * 0.5);
    const py1 = y + Math.sin(am + Math.PI / 2) * (widthStart * 0.5);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(px0, py0);
    ctx.lineTo(x + Math.cos(a0 - pad) * len, y + Math.sin(a0 - pad) * len);
    ctx.lineTo(x + Math.cos(a1 + pad) * len, y + Math.sin(a1 + pad) * len);
    ctx.lineTo(px1, py1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw a precision color-grading wheel with highlighted hue nodes and harmony chords.
 * `highlights`: array of angles in degrees, or `{ angle, radius?, label?, color? }`.
 */
export function drawColorWheel(ctx, cx, cy, r, highlights = [], opts = {}) {
  const {
    innerRatio = 0.58,
    segments = 72,
    saturation = 84,
    lightness = 54,
    showCrosshair = true,
    showHarmonies = true,
    dark = true,
    rotation = 0,
  } = opts;
  if (r <= 4) return;

  const innerR = r * clampVal(innerRatio, 0, 0.92);
  const step = TWO_PI / segments;

  ctx.save();

  // Chromatic ring built with crisp overlapping wedges (works on all Canvas 2D engines)
  for (let i = 0; i < segments; i++) {
    const a0 = rotation + i * step - 0.008;
    const a1 = rotation + (i + 1) * step + 0.008;
    const hue = ((i / segments) * 360) % 360;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    if (innerR > 0.5) {
      ctx.arc(cx, cy, innerR, a1, a0, true);
    } else {
      ctx.lineTo(cx, cy);
    }
    ctx.closePath();
    ctx.fillStyle = `hsl(${hue.toFixed(1)}, ${saturation}%, ${lightness}%)`;
    ctx.fill();
  }

  // Subtle radial saturation depth inside ring
  const depthGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, r);
  depthGrad.addColorStop(0, 'rgba(255,255,255,0.18)');
  depthGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
  depthGrad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TWO_PI);
  if (innerR > 0.5) ctx.arc(cx, cy, innerR, 0, TWO_PI, true);
  ctx.fillStyle = depthGrad;
  ctx.fill('evenodd');

  // Inner dark/light well
  if (innerR > 2) {
    ctx.beginPath();
    ctx.arc(cx, cy, innerR - 0.5, 0, TWO_PI);
    ctx.fillStyle = dark ? '#161513' : '#f5f2eb';
    ctx.fill();
  }

  // Outer & inner hairline bezels
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.18)' : 'rgba(28,26,23,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TWO_PI);
  ctx.stroke();
  if (innerR > 2) {
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, TWO_PI);
    ctx.stroke();
  }

  if (showCrosshair && innerR > 10) {
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(28,26,23,0.12)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx - innerR * 0.72, cy);
    ctx.lineTo(cx + innerR * 0.72, cy);
    ctx.moveTo(cx, cy - innerR * 0.72);
    ctx.lineTo(cx, cy + innerR * 0.72);
    ctx.stroke();
  }

  // Normalize highlight descriptors
  const normPts = (highlights || []).map((item) => {
    const obj = typeof item === 'number' ? { angle: item } : (item || {});
    const deg = typeof obj.angle === 'number' ? obj.angle : 0;
    const rad = rotation + (deg * Math.PI) / 180;
    const ringMid = innerR > 0.5 ? (innerR + r) * 0.5 : r * 0.72;
    const radDist = typeof obj.radius === 'number' ? r * clamp01(obj.radius) : ringMid;
    return {
      x: cx + Math.cos(rad) * radDist,
      y: cy + Math.sin(rad) * radDist,
      deg,
      color: obj.color || `hsl(${((deg % 360) + 360) % 360}, ${saturation}%, ${lightness}%)`,
      label: obj.label || '',
    };
  });

  if (showHarmonies && normPts.length >= 2) {
    ctx.save();
    ctx.strokeStyle = dark ? 'rgba(248,244,236,0.58)' : 'rgba(28,26,23,0.48)';
    ctx.lineWidth = 1.15;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (let i = 0; i < normPts.length; i++) {
      const p = normPts[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    if (normPts.length > 2) ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  for (const p of normPts) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5.2, 0, TWO_PI);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = dark ? '#ffffff' : '#1c1a17';
    ctx.stroke();

    if (p.label) {
      ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = dark ? 'rgba(245,242,235,0.88)' : 'rgba(28,26,23,0.82)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(p.label, p.x, p.y - 7);
    }
  }
  ctx.restore();
}

/**
 * Real-time procedural PBR material sphere supporting roughness, metallic,
 * Fresnel rim light, subsurface scattering (SSS), clearcoat, and anisotropic sheen.
 */
export function drawSpherePBR(ctx, cx, cy, r, opts = {}) {
  const {
    albedo = '#c86442',
    roughness = 0.35,
    metallic = 0.15,
    fresnel = 0.65,
    fresnelColor = '#d8ecff',
    sss = 0,
    sssColor = '#ff5a2a',
    clearcoat = 0,
    lightAngle = -Math.PI * 0.72,
    lightElevation = 0.56,
    ambientColor = '#1b2230',
    castShadow = true,
    anisotropy = 0,
  } = opts;
  if (r <= 2) return;

  const rough = clampVal(roughness, 0.03, 1);
  const metal = clamp01(metallic);
  const fres = clamp01(fresnel);
  const sssAmt = clamp01(sss);
  const coat = clamp01(clearcoat);
  const aniso = clamp01(anisotropy);

  const baseRgb = parseHexOrRgb(albedo, [200, 100, 66]);
  const ambRgb = parseHexOrRgb(ambientColor, [27, 34, 48]);
  const fresRgb = parseHexOrRgb(fresnelColor, [216, 236, 255]);
  const sssRgb = parseHexOrRgb(sssColor, [255, 90, 42]);
  const white = [255, 255, 255];

  const lx = Math.cos(lightAngle) * (1 - lightElevation * 0.45);
  const ly = Math.sin(lightAngle) * (1 - lightElevation * 0.45);
  const hlX = cx + lx * r * 0.52;
  const hlY = cy + ly * r * 0.52;

  ctx.save();

  // 1. Ground contact & cast shadow
  if (castShadow) {
    const shX = cx - lx * r * 0.32;
    const shY = cy + r * 0.96;
    const shRx = r * (0.95 + Math.abs(lx) * 0.22);
    const shRy = r * 0.24;
    ctx.save();
    ctx.translate(shX, shY);
    ctx.scale(1, shRy / shRx);
    const shGrad = ctx.createRadialGradient(0, 0, shRx * 0.08, 0, 0, shRx);
    shGrad.addColorStop(0, 'rgba(6, 5, 4, 0.58)');
    shGrad.addColorStop(0.55, 'rgba(6, 5, 4, 0.22)');
    shGrad.addColorStop(1, 'rgba(6, 5, 4, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.arc(0, 0, shRx, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // Clip all shading layers inside exact sphere silhouette
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TWO_PI);
  ctx.clip();

  // 2. Diffuse + metallic core shading
  const litDiffuse = mixRgb(baseRgb, white, (1 - metal) * (0.28 - rough * 0.14));
  const midTone = mixRgb(baseRgb, ambRgb, metal * 0.45 + 0.12);
  const shadowTone = mixRgb(ambRgb, baseRgb, 0.14 + sssAmt * 0.18);

  const baseGrad = ctx.createRadialGradient(
    hlX,
    hlY,
    r * (0.04 + rough * 0.08),
    cx - lx * r * 0.14,
    cy - ly * r * 0.14,
    r * (1.28 + rough * 0.25)
  );
  baseGrad.addColorStop(0, rgbaStr(litDiffuse, 1));
  baseGrad.addColorStop(0.42, rgbaStr(midTone, 1));
  baseGrad.addColorStop(0.82, rgbaStr(shadowTone, 1));
  baseGrad.addColorStop(1, rgbaStr(mixRgb(shadowTone, [10, 12, 16], 0.45), 1));
  ctx.fillStyle = baseGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // 3. Metallic studio environment horizon reflection band
  if (metal > 0.05) {
    const envGrad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    const skyTint = mixRgb(fresRgb, baseRgb, 0.45);
    const horizonDark = mixRgb(ambRgb, [10, 12, 16], 0.65);
    const bounceTint = mixRgb(baseRgb, [230, 210, 185], 0.32);
    const envAlpha = metal * (0.85 - rough * 0.55);
    envGrad.addColorStop(0, rgbaStr(skyTint, envAlpha));
    envGrad.addColorStop(0.46, rgbaStr(mixRgb(skyTint, white, 0.35), envAlpha * 0.72));
    envGrad.addColorStop(0.54, rgbaStr(horizonDark, envAlpha * 0.92));
    envGrad.addColorStop(0.84, rgbaStr(bounceTint, envAlpha * 0.55));
    envGrad.addColorStop(1, rgbaStr(horizonDark, envAlpha * 0.65));
    ctx.fillStyle = envGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // 4. Anisotropic brushed metal radial sheen
  if (aniso > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bands = 10;
    for (let i = 0; i < bands; i++) {
      const rr = r * (0.12 + (i / bands) * 0.85);
      ctx.strokeStyle = rgbaStr(mixRgb(baseRgb, white, 0.5), aniso * (0.12 + 0.08 * Math.sin(i * 2.1)));
      ctx.lineWidth = Math.max(0.6, r * 0.018);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, lightAngle - 0.8, lightAngle + 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, rr, lightAngle + Math.PI - 0.6, lightAngle + Math.PI + 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. Subsurface scattering (SSS) warm terminator glow & backlit translucency
  if (sssAmt > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    // Terminator scatter band
    const termX = cx - lx * r * 0.12;
    const termY = cy - ly * r * 0.12;
    const termGrad = ctx.createRadialGradient(termX, termY, r * 0.15, termX, termY, r * 1.05);
    termGrad.addColorStop(0, rgbaStr(sssRgb, 0));
    termGrad.addColorStop(0.48, rgbaStr(sssRgb, sssAmt * 0.36));
    termGrad.addColorStop(0.82, rgbaStr(sssRgb, sssAmt * 0.54));
    termGrad.addColorStop(1, rgbaStr(sssRgb, sssAmt * 0.18));
    ctx.fillStyle = termGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Opposite backlit translucent rim crescent
    const backX = cx - lx * r * 0.72;
    const backY = cy - ly * r * 0.72;
    const backGrad = ctx.createRadialGradient(backX, backY, r * 0.05, backX, backY, r * 0.72);
    backGrad.addColorStop(0, rgbaStr(mixRgb(sssRgb, [255, 220, 160], 0.3), sssAmt * 0.68));
    backGrad.addColorStop(0.55, rgbaStr(sssRgb, sssAmt * 0.25));
    backGrad.addColorStop(1, rgbaStr(sssRgb, 0));
    ctx.fillStyle = backGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  }

  // 6. GGX-like dual-lobe specular highlight (broad roughness lobe + tight core)
  const specColor = mixRgb(white, baseRgb, metal * 0.82);
  const specPower = 1 - rough;
  const broadR = r * lerpVal(0.24, 0.92, rough);
  const tightR = r * lerpVal(0.08, 0.42, rough * rough);
  const specX = cx + lx * r * 0.48;
  const specY = cy + ly * r * 0.48;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const broadGrad = ctx.createRadialGradient(specX, specY, 0, specX, specY, broadR);
  broadGrad.addColorStop(0, rgbaStr(specColor, (0.28 + metal * 0.35) * (0.35 + specPower * 0.65)));
  broadGrad.addColorStop(0.45, rgbaStr(specColor, (0.1 + metal * 0.14) * (0.4 + specPower * 0.6)));
  broadGrad.addColorStop(1, rgbaStr(specColor, 0));
  ctx.fillStyle = broadGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  if (specPower > 0.12) {
    const tightGrad = ctx.createRadialGradient(specX, specY, 0, specX, specY, tightR);
    tightGrad.addColorStop(0, rgbaStr(specColor, clamp01(0.95 * Math.pow(specPower, 1.35))));
    tightGrad.addColorStop(0.4, rgbaStr(specColor, clamp01(0.45 * Math.pow(specPower, 1.6))));
    tightGrad.addColorStop(1, rgbaStr(specColor, 0));
    ctx.fillStyle = tightGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // 7. Clearcoat sharp secondary lacquer specular
  if (coat > 0.02) {
    const coatR = r * 0.16;
    const coatGrad = ctx.createRadialGradient(specX, specY, 0, specX, specY, coatR);
    coatGrad.addColorStop(0, rgbaStr(white, coat * 0.96));
    coatGrad.addColorStop(0.32, rgbaStr(white, coat * 0.42));
    coatGrad.addColorStop(1, rgbaStr(white, 0));
    ctx.fillStyle = coatGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // 8. Fresnel grazing-angle rim light
  if (fres > 0.01) {
    const rimTint = mixRgb(fresRgb, baseRgb, metal * 0.55);
    const fresGrad = ctx.createRadialGradient(cx, cy, r * 0.62, cx, cy, r * 1.01);
    fresGrad.addColorStop(0, rgbaStr(rimTint, 0));
    fresGrad.addColorStop(0.55, rgbaStr(rimTint, fres * (0.14 + (1 - rough) * 0.14)));
    fresGrad.addColorStop(0.88, rgbaStr(rimTint, fres * (0.48 + (1 - rough) * 0.34)));
    fresGrad.addColorStop(1, rgbaStr(rimTint, fres * 0.72));
    ctx.fillStyle = fresGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.restore();

  // Subtle anti-aliased sphere contour
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.4, 0, TWO_PI);
  ctx.stroke();

  ctx.restore();
}

// ── 3. Spatial Perspective, 3D Projection & Industrial Curvature ─────────────

/**
 * Create a lightweight deterministic 3D perspective or axonometric camera.
 */
export function createCamera3D(opts = {}) {
  const {
    yaw = 0.65,
    pitch = 0.36,
    roll = 0,
    dist = 5.5,
    fov = 48,
    target = [0, 0, 0],
    ortho = false,
    orthoScale = 110,
    zoom = 1,
    near = 0.08,
  } = opts;

  const tx = Array.isArray(target) ? target[0] : (target.x ?? 0);
  const ty = Array.isArray(target) ? target[1] : (target.y ?? 0);
  const tz = Array.isArray(target) ? target[2] : (target.z ?? 0);

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);

  // Eye orbits around target
  const eyeX = tx + dist * cp * sy;
  const eyeY = ty + dist * sp;
  const eyeZ = tz + dist * cp * cy;

  // Forward (eye -> target)
  let fx = tx - eyeX;
  let fy = ty - eyeY;
  let fz = tz - eyeZ;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;

  // Right = normalize(cross(forward, worldUp(0,1,0)))
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;

  // Up = cross(right, forward)
  let ux = ry * fz - rz * fy;
  let uy = rz * fx - rx * fz;
  let uz = rx * fy - ry * fx;

  // Optional camera roll around forward axis
  if (roll) {
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const nrx = rx * cr + ux * sr;
    const nry = ry * cr + uy * sr;
    const nrz = rz * cr + uz * sr;
    const nux = ux * cr - rx * sr;
    const nuy = uy * cr - ry * sr;
    const nuz = uz * cr - rz * sr;
    rx = nrx; ry = nry; rz = nrz;
    ux = nux; uy = nuy; uz = nuz;
  }

  const focal = zoom / Math.tan(((clampVal(fov, 10, 140) * Math.PI) / 180) * 0.5);

  return {
    eye: [eyeX, eyeY, eyeZ],
    target: [tx, ty, tz],
    right: [rx, ry, rz],
    up: [ux, uy, uz],
    forward: [fx, fy, fz],
    focal,
    ortho: !!ortho,
    orthoScale: orthoScale * zoom,
    near,
    yaw,
    pitch,
    roll,
    dist,
    fov,
  };
}

/**
 * Project a 3D point ([x,y,z] or {x,y,z}) through `cam` onto a (w × h) canvas.
 * Returns { x, y, z, scale, visible }.
 */
export function project3D(pt, cam, w, h) {
  const px = Array.isArray(pt) ? pt[0] : (pt.x ?? 0);
  const py = Array.isArray(pt) ? pt[1] : (pt.y ?? 0);
  const pz = Array.isArray(pt) ? pt[2] : (pt.z ?? 0);

  const dx = px - cam.eye[0];
  const dy = py - cam.eye[1];
  const dz = pz - cam.eye[2];

  const vx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
  const vy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
  const vz = dx * cam.forward[0] + dy * cam.forward[1] + dz * cam.forward[2];

  const halfMin = Math.min(w, h) * 0.5;
  if (cam.ortho) {
    const scale = cam.orthoScale;
    return {
      x: w * 0.5 + vx * scale,
      y: h * 0.5 - vy * scale,
      z: vz,
      scale,
      visible: vz > -1e6,
    };
  }

  const safeZ = Math.max(vz, cam.near);
  const scale = (cam.focal * halfMin) / safeZ;
  return {
    x: w * 0.5 + vx * scale,
    y: h * 0.5 - vy * scale,
    z: vz,
    scale,
    visible: vz > cam.near,
  };
}

/**
 * Draw 1-point or 2-point architectural perspective ground/ceiling grid with horizon and vanishing points.
 */
export function drawPerspectiveGrid(ctx, w, h, vpX, vpY, opts = {}) {
  const {
    horizonY = vpY,
    vp2X = null,
    divisions = 12,
    depthSteps = 10,
    color = 'rgba(216, 206, 190, 0.24)',
    accentColor = 'rgba(232, 168, 92, 0.62)',
    showHorizon = true,
    showVP = true,
    ceiling = false,
    yBottom = h,
    lineWidth = 1,
  } = opts;
  if (w <= 0 || h <= 0) return;

  ctx.save();
  ctx.lineWidth = lineWidth;

  if (showHorizon) {
    ctx.strokeStyle = accentColor;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = color;

  if (typeof vp2X === 'number') {
    // 2-point perspective ground fan from VP1 and VP2
    const span = yBottom - horizonY;
    for (let i = 1; i <= divisions; i++) {
      const u = i / (divisions + 1);
      const bx = lerpVal(-w * 0.35, w * 1.35, u);
      ctx.beginPath();
      ctx.moveTo(vpX, horizonY);
      ctx.lineTo(bx, yBottom);
      ctx.moveTo(vp2X, horizonY);
      ctx.lineTo(bx, yBottom);
      ctx.stroke();
    }
    if (ceiling && horizonY > 8) {
      for (let i = 1; i <= Math.max(4, Math.floor(divisions * 0.6)); i++) {
        const u = i / (divisions * 0.6 + 1);
        const tx = lerpVal(-w * 0.2, w * 1.2, u);
        ctx.beginPath();
        ctx.moveTo(vpX, horizonY);
        ctx.lineTo(tx, Math.max(0, horizonY - span * 0.7));
        ctx.moveTo(vp2X, horizonY);
        ctx.lineTo(tx, Math.max(0, horizonY - span * 0.7));
        ctx.stroke();
      }
    }
  } else {
    // 1-point perspective radial rays + foreshortened transverse depth lines
    for (let i = -divisions; i <= divisions; i++) {
      const bx = vpX + (i / divisions) * w * 1.65;
      ctx.beginPath();
      ctx.moveTo(vpX, vpY);
      ctx.lineTo(bx, yBottom);
      if (ceiling) {
        ctx.moveTo(vpX, vpY);
        ctx.lineTo(bx, 0);
      }
      ctx.stroke();
    }
    // Foreshortened horizontal transversals (1/z perspective progression)
    for (let d = 1; d <= depthSteps; d++) {
      const z = d / depthSteps;
      const persp = z * z;
      const gy = lerpVal(vpY, yBottom, persp);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      if (ceiling) {
        const cy = lerpVal(vpY, 0, persp);
        ctx.moveTo(0, cy);
        ctx.lineTo(w, cy);
      }
      ctx.stroke();
    }
  }

  if (showVP) {
    const vps = typeof vp2X === 'number' ? [[vpX, horizonY], [vp2X, horizonY]] : [[vpX, vpY]];
    for (const [vx, vy] of vps) {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(vx, vy, 3.2, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(vx, vy, 6.5, 0, TWO_PI);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Industrial-design G1/G2/G3 curvature comb visualization along a polyline `pts`
 * (`[{x,y}]` or `[[x,y]]`). Uses Menger discrete signed curvature to render normal
 * quills, translucent comb fill, outer envelope, and optional continuity-jump markers.
 */
export function drawCurvatureComb(ctx, pts, scale = 32, color = '#38bdf8', opts = {}) {
  const {
    strokeCurve = true,
    curveColor = '#f5f2eb',
    curveWidth = 2,
    envelope = true,
    fillAlpha = 0.16,
    step = 1,
    maxComb = 76,
    invert = false,
    highlightJumps = false,
    jumpColor = '#f97316',
  } = opts;
  if (!Array.isArray(pts) || pts.length < 3) return;

  const norm = pts.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }));
  const n = norm.length;
  const combPts = [];
  const kappas = new Float64Array(n);

  for (let i = 1; i < n - 1; i++) {
    const p0 = norm[i - 1];
    const p1 = norm[i];
    const p2 = norm[i + 1];
    const ax = p1.x - p0.x;
    const ay = p1.y - p0.y;
    const bx = p2.x - p1.x;
    const by = p2.y - p1.y;
    const cx = p2.x - p0.x;
    const cy = p2.y - p0.y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    const lc = Math.hypot(cx, cy);
    const denom = la * lb * lc;
    const cross = ax * by - ay * bx;
    kappas[i] = denom > 1e-6 ? (2 * cross) / denom : 0;
  }
  kappas[0] = kappas[1];
  kappas[n - 1] = kappas[n - 2];

  const sign = invert ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const prev = norm[Math.max(0, i - 1)];
    const next = norm[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const nx = -ty;
    const ny = tx;
    const len = clampVal(kappas[i] * scale * 28 * sign, -maxComb, maxComb);
    combPts.push({
      bx: norm[i].x,
      by: norm[i].y,
      ex: norm[i].x + nx * len,
      ey: norm[i].y + ny * len,
      kappa: kappas[i],
    });
  }

  const rgb = parseHexOrRgb(color, [56, 189, 248]);
  ctx.save();

  // Translucent comb ribbon fill
  if (fillAlpha > 0) {
    ctx.beginPath();
    ctx.moveTo(combPts[0].bx, combPts[0].by);
    for (let i = 1; i < n; i++) ctx.lineTo(combPts[i].bx, combPts[i].by);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(combPts[i].ex, combPts[i].ey);
    ctx.closePath();
    ctx.fillStyle = rgbaStr(rgb, fillAlpha);
    ctx.fill();
  }

  // Normal curvature quills
  const stride = Math.max(1, Math.floor(step));
  ctx.strokeStyle = rgbaStr(rgb, 0.72);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < n; i += stride) {
    ctx.moveTo(combPts[i].bx, combPts[i].by);
    ctx.lineTo(combPts[i].ex, combPts[i].ey);
  }
  ctx.stroke();

  // Outer curvature envelope
  if (envelope) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (i === 0) ctx.moveTo(combPts[i].ex, combPts[i].ey);
      else ctx.lineTo(combPts[i].ex, combPts[i].ey);
    }
    ctx.stroke();
  }

  // Optional G1/G2 discontinuity highlight
  if (highlightJumps) {
    let maxJump = 0;
    let jumpIdx = -1;
    for (let i = 2; i < n - 2; i++) {
      const dk = Math.abs(kappas[i] - kappas[i - 1]);
      if (dk > maxJump) {
        maxJump = dk;
        jumpIdx = i;
      }
    }
    if (jumpIdx > 0 && maxJump > 0.008) {
      const jp = combPts[jumpIdx];
      ctx.strokeStyle = jumpColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(jp.bx, jp.by);
      ctx.lineTo(jp.ex, jp.ey);
      ctx.stroke();
      ctx.fillStyle = jumpColor;
      ctx.beginPath();
      ctx.arc(jp.ex, jp.ey, 3, 0, TWO_PI);
      ctx.fill();
    }
  }

  // Base surface profile curve
  if (strokeCurve) {
    ctx.strokeStyle = curveColor;
    ctx.lineWidth = curveWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (i === 0) ctx.moveTo(norm[i].x, norm[i].y);
      else ctx.lineTo(norm[i].x, norm[i].y);
    }
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw classical photography & design composition guides:
 * 'thirds' | 'golden' | 'spiral' | 'diagonal' | 'dynamic' | 'center'
 */
export function drawCompositionGuides(ctx, w, h, mode = 'thirds', opts = {}) {
  const {
    color = 'rgba(245, 222, 179, 0.45)',
    accentColor = 'rgba(245, 180, 90, 0.88)',
    lineWidth = 1,
    flipX = false,
    flipY = false,
    inset = 0,
    showNodes = true,
  } = opts;
  const x = inset;
  const y = inset;
  const gw = w - inset * 2;
  const gh = h - inset * 2;
  if (gw <= 4 || gh <= 4) return;

  ctx.save();
  ctx.translate(flipX ? w : 0, flipY ? h : 0);
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;

  const m = String(mode || 'thirds').toLowerCase();

  if (m === 'thirds') {
    const x1 = x + gw / 3, x2 = x + (gw * 2) / 3;
    const y1 = y + gh / 3, y2 = y + (gh * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(x1, y); ctx.lineTo(x1, y + gh);
    ctx.moveTo(x2, y); ctx.lineTo(x2, y + gh);
    ctx.moveTo(x, y1); ctx.lineTo(x + gw, y1);
    ctx.moveTo(x, y2); ctx.lineTo(x + gw, y2);
    ctx.stroke();
    if (showNodes) {
      ctx.fillStyle = accentColor;
      for (const px of [x1, x2]) {
        for (const py of [y1, y2]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.8, 0, TWO_PI);
          ctx.fill();
        }
      }
    }
  } else if (m === 'golden' || m === 'phi') {
    const invPhi = 1 / 1.61803398875;
    const x1 = x + gw * (1 - invPhi), x2 = x + gw * invPhi;
    const y1 = y + gh * (1 - invPhi), y2 = y + gh * invPhi;
    ctx.beginPath();
    ctx.moveTo(x1, y); ctx.lineTo(x1, y + gh);
    ctx.moveTo(x2, y); ctx.lineTo(x2, y + gh);
    ctx.moveTo(x, y1); ctx.lineTo(x + gw, y1);
    ctx.moveTo(x, y2); ctx.lineTo(x + gw, y2);
    ctx.stroke();
    if (showNodes) {
      ctx.fillStyle = accentColor;
      for (const px of [x1, x2]) {
        for (const py of [y1, y2]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.6, 0, TWO_PI);
          ctx.fill();
        }
      }
    }
  } else if (m === 'spiral' || m === 'golden-spiral') {
    // Nested Fibonacci / Golden rectangle subdivisions + quarter-circle spiral
    const invPhi = 1 / 1.61803398875;
    let rx = x, ry = y, rw = gw, rh = gh;
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.stroke();

    const arcs = [];
    for (let i = 0; i < 7; i++) {
      const dir = i % 4;
      if (dir === 0) {
        const sq = rw * invPhi;
        ctx.beginPath();
        ctx.moveTo(rx + sq, ry);
        ctx.lineTo(rx + sq, ry + rh);
        ctx.stroke();
        arcs.push({ cx: rx + sq, cy: ry + rh, rx: sq, ry: rh, a0: Math.PI, a1: Math.PI * 1.5 });
        rx += sq;
        rw -= sq;
      } else if (dir === 1) {
        const sq = rh * invPhi;
        ctx.beginPath();
        ctx.moveTo(rx, ry + sq);
        ctx.lineTo(rx + rw, ry + sq);
        ctx.stroke();
        arcs.push({ cx: rx, cy: ry + sq, rx: rw, ry: sq, a0: Math.PI * 1.5, a1: TWO_PI });
        ry += sq;
        rh -= sq;
      } else if (dir === 2) {
        const sq = rw * invPhi;
        ctx.beginPath();
        ctx.moveTo(rx + rw - sq, ry);
        ctx.lineTo(rx + rw - sq, ry + rh);
        ctx.stroke();
        arcs.push({ cx: rx + rw - sq, cy: ry, rx: sq, ry: rh, a0: 0, a1: Math.PI * 0.5 });
        rw -= sq;
      } else {
        const sq = rh * invPhi;
        ctx.beginPath();
        ctx.moveTo(rx, ry + rh - sq);
        ctx.lineTo(rx + rw, ry + rh - sq);
        ctx.stroke();
        arcs.push({ cx: rx + rw, cy: ry + rh - sq, rx: rw, ry: sq, a0: Math.PI * 0.5, a1: Math.PI });
        rh -= sq;
      }
    }
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = lineWidth * 1.5;
    ctx.beginPath();
    for (const a of arcs) {
      ctx.ellipse(a.cx, a.cy, Math.max(0.5, a.rx), Math.max(0.5, a.ry), 0, a.a0, a.a1);
    }
    ctx.stroke();
  } else if (m === 'diagonal') {
    ctx.beginPath();
    ctx.moveTo(x, y + gh); ctx.lineTo(x + gw, y); // Baroque ascending diagonal
    ctx.moveTo(x, y); ctx.lineTo(x + gw, y + gh); // Sinister diagonal
    ctx.stroke();
    if (showNodes) {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(x + gw * 0.5, y + gh * 0.5, 3, 0, TWO_PI);
      ctx.fill();
    }
  } else if (m === 'dynamic' || m === 'dynamic-symmetry') {
    // Dynamic symmetry armature: main diagonals + reciprocal perpendiculars
    const diag2 = gw * gw + gh * gh;
    const t = (gh * gh) / diag2;
    const p1x = x + gw * t, p1y = y + gh * (1 - t);
    const p2x = x + gw * (1 - t), p2y = y + gh * t;

    ctx.beginPath();
    ctx.moveTo(x, y + gh); ctx.lineTo(x + gw, y);
    ctx.moveTo(x, y); ctx.lineTo(x + gw, y + gh);
    ctx.stroke();

    ctx.strokeStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(p1x, p1y);
    ctx.moveTo(x + gw, y + gh); ctx.lineTo(p2x, p2y);
    ctx.moveTo(x + gw, y); ctx.lineTo(p2x, p1y);
    ctx.moveTo(x, y + gh); ctx.lineTo(p1x, p2y);
    ctx.stroke();

    if (showNodes) {
      ctx.fillStyle = accentColor;
      for (const [nx, ny] of [[p1x, p1y], [p2x, p2y], [p2x, p1y], [p1x, p2y]]) {
        ctx.beginPath();
        ctx.arc(nx, ny, 2.6, 0, TWO_PI);
        ctx.fill();
      }
    }
  } else {
    // Center crosshair & safe frame
    const cx = x + gw * 0.5;
    const cy = y + gh * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, y); ctx.lineTo(cx, y + gh);
    ctx.moveTo(x, cy); ctx.lineTo(x + gw, cy);
    ctx.rect(x + gw * 0.1, y + gh * 0.1, gw * 0.8, gh * 0.8);
    ctx.stroke();
  }

  ctx.restore();
}

// ── 4. Audio Fields, Particle Flows & System Graphs ──────────────────────────

/**
 * Draw precision acoustic / oscilloscope waveform from a function `fn(u, i, samples)`
 * or numeric array of samples in [-1, 1].
 */
export function drawWaveform(ctx, x, y, w, h, fn, opts = {}) {
  const {
    samples = 140,
    color = '#60a5fa',
    lineWidth = 1.8,
    fill = true,
    fillAlpha = 0.16,
    glow = true,
    centerLine = true,
    grid = false,
    amplitude = 0.44,
  } = opts;
  if (w <= 2 || h <= 2) return;

  const midY = y + h * 0.5;
  const ampPx = h * amplitude;
  const rgb = parseHexOrRgb(color, [96, 165, 250]);

  const count = Array.isArray(fn) ? fn.length : Math.max(8, samples);
  if (count < 2) return;

  const pts = new Array(count);
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const val = Array.isArray(fn)
      ? fn[i]
      : typeof fn === 'function'
        ? fn(u, i, count)
        : Math.sin(u * TWO_PI * 3);
    pts[i] = { x: x + u * w, y: midY - clampVal(val, -1.2, 1.2) * ampPx };
  }

  ctx.save();
  if (grid) {
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      const gy = y + (h * i) / 4;
      ctx.moveTo(x, gy); ctx.lineTo(x + w, gy);
    }
    for (let i = 1; i < 8; i++) {
      const gx = x + (w * i) / 8;
      ctx.moveTo(gx, y); ctx.lineTo(gx, y + h);
    }
    ctx.stroke();
  }

  if (centerLine) {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, midY);
    ctx.lineTo(x + w, midY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (fill) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, rgbaStr(rgb, fillAlpha * 1.4));
    grad.addColorStop(0.5, rgbaStr(rgb, fillAlpha * 0.25));
    grad.addColorStop(1, rgbaStr(rgb, fillAlpha * 1.4));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, midY);
    for (let i = 0; i < count; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[count - 1].x, midY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  if (glow) {
    ctx.strokeStyle = rgbaStr(rgb, 0.28);
    ctx.lineWidth = lineWidth * 3.1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw frequency spectrum equalizer bars with gradient fills and crisp peak caps.
 */
export function drawSpectrumBars(ctx, x, y, w, h, vals, opts = {}) {
  const {
    gap = 3,
    radius = 2,
    colorBottom = '#38bdf8',
    colorTop = '#f472b6',
    peakCaps = true,
    peakColor = '#fef3c7',
    mirror = false,
    baseline = true,
  } = opts;
  if (w <= 2 || h <= 2 || !Array.isArray(vals) || !vals.length) return;

  const n = vals.length;
  const barW = Math.max(1.5, (w - gap * (n - 1)) / n);
  const grad = ctx.createLinearGradient(x, y + h, x, y);
  grad.addColorStop(0, colorBottom);
  grad.addColorStop(1, colorTop);

  ctx.save();
  if (baseline) {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    const by = mirror ? y + h * 0.5 : y + h;
    ctx.beginPath();
    ctx.moveTo(x, by);
    ctx.lineTo(x + w, by);
    ctx.stroke();
  }

  for (let i = 0; i < n; i++) {
    const v = clamp01(vals[i] ?? 0);
    const bx = x + i * (barW + gap);
    ctx.fillStyle = grad;

    if (mirror) {
      const halfH = Math.max(1.5, v * h * 0.48);
      const midY = y + h * 0.5;
      safeRoundRect(ctx, bx, midY - halfH, barW, halfH * 2, radius);
      ctx.fill();
    } else {
      const bh = Math.max(1.5, v * (h - 4));
      const by = y + h - bh;
      safeRoundRect(ctx, bx, by, barW, bh, radius);
      ctx.fill();
      if (peakCaps && v > 0.03) {
        ctx.fillStyle = peakColor;
        ctx.fillRect(bx, Math.max(y, by - 3.5), barW, 1.8);
      }
    }
  }
  ctx.restore();
}

/**
 * Draw animated vector flow-field streamlines driven by smooth 2D noise or custom `angleFn`.
 */
export function drawFlowField(ctx, x, y, w, h, t = 0, opts = {}) {
  const {
    lineCount = 34,
    steps = 20,
    stepLen = 6,
    scale = 0.014,
    speed = 0.42,
    color = '#7dd3fc',
    accentColor = '#fdba74',
    lineWidth = 1.25,
    angleFn = null,
    showArrows = false,
    seed = 31,
    alpha = 0.72,
  } = opts;
  if (w <= 4 || h <= 4 || lineCount <= 0) return;

  const rng = mulberry32(seed);
  const rgbMain = parseHexOrRgb(color, [125, 211, 252]);
  const rgbAcc = parseHexOrRgb(accentColor, [253, 186, 116]);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < lineCount; i++) {
    const phase = rng();
    const travel = (t * speed + phase) % 1;
    let px = x + rng() * w;
    let py = y + rng() * h;
    const isAccent = i % 5 === 0;
    const rgb = isAccent ? rgbAcc : rgbMain;

    const pts = [{ x: px, y: py }];
    for (let s = 0; s < steps; s++) {
      const ang = typeof angleFn === 'function'
        ? angleFn(px - x, py - y, t)
        : (fbm2D(px * scale + t * 0.16, py * scale - t * 0.11, 2, 2, 0.5, seed) * TWO_PI * 1.85);
      px += Math.cos(ang) * stepLen;
      py += Math.sin(ang) * stepLen;
      pts.push({ x: px, y: py });
    }

    // Subtle trail body
    ctx.strokeStyle = rgbaStr(rgb, alpha * (isAccent ? 0.52 : 0.34));
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let s = 0; s < pts.length; s++) {
      if (s === 0) ctx.moveTo(pts[s].x, pts[s].y);
      else ctx.lineTo(pts[s].x, pts[s].y);
    }
    ctx.stroke();

    // Illuminated moving advection head segment
    const headIdx = clampVal(Math.floor(travel * (pts.length - 1)), 1, pts.length - 1);
    const tailIdx = Math.max(0, headIdx - 4);
    ctx.strokeStyle = rgbaStr(rgb, alpha);
    ctx.lineWidth = lineWidth * 1.45;
    ctx.beginPath();
    for (let s = tailIdx; s <= headIdx; s++) {
      if (s === tailIdx) ctx.moveTo(pts[s].x, pts[s].y);
      else ctx.lineTo(pts[s].x, pts[s].y);
    }
    ctx.stroke();

    const head = pts[headIdx];
    const prev = pts[Math.max(0, headIdx - 1)];
    if (showArrows) {
      const a = Math.atan2(head.y - prev.y, head.x - prev.x);
      ctx.fillStyle = rgbaStr(rgb, alpha);
      ctx.beginPath();
      ctx.moveTo(head.x, head.y);
      ctx.lineTo(head.x - Math.cos(a - 0.55) * 4.5, head.y - Math.sin(a - 0.55) * 4.5);
      ctx.lineTo(head.x - Math.cos(a + 0.55) * 4.5, head.y - Math.sin(a + 0.55) * 4.5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = rgbaStr(rgb, alpha);
      ctx.beginPath();
      ctx.arc(head.x, head.y, lineWidth * 1.25, 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draw architecture / multi-agent topology node graph with animated data-pulse packets.
 */
export function drawNodeGraph(ctx, nodes, edges, t = 0, opts = {}) {
  const {
    edgeColor = 'rgba(214, 211, 205, 0.28)',
    pulseColor = '#38bdf8',
    nodeColor = '#1e2024',
    nodeStroke = 'rgba(245, 242, 235, 0.65)',
    activeColor = '#f59e0b',
    textColor = 'rgba(245, 242, 235, 0.9)',
    nodeRadius = 11,
    pulseSpeed = 0.55,
    fontSize = 8.5,
  } = opts;
  if (!Array.isArray(nodes) || !nodes.length) return;

  const byId = new Map();
  nodes.forEach((n, idx) => {
    byId.set(idx, n);
    if (n && n.id !== undefined) byId.set(n.id, n);
  });

  ctx.save();

  // 1. Edges & traveling data-pulse particles
  if (Array.isArray(edges)) {
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const fromKey = Array.isArray(e) ? e[0] : e.from;
      const toKey = Array.isArray(e) ? e[1] : e.to;
      const eOpts = Array.isArray(e) ? (e[2] || {}) : e;
      const a = byId.get(fromKey);
      const b = byId.get(toKey);
      if (!a || !b) continue;

      const curve = eOpts.curve ?? 0;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const cpx = mx - dy * curve;
      const cpy = my + dx * curve;

      ctx.save();
      ctx.strokeStyle = eOpts.color || edgeColor;
      ctx.lineWidth = eOpts.lineWidth || 1.25;
      if (eOpts.dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (curve) ctx.quadraticCurveTo(cpx, cpy, b.x, b.y);
      else ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();

      // Animated data pulse along edge
      if (eOpts.pulse !== false) {
        const spd = eOpts.speed ?? pulseSpeed;
        const pCol = eOpts.pulseColor || pulseColor;
        const pRgb = parseHexOrRgb(pCol, [56, 189, 248]);
        const dirs = eOpts.bidirectional ? [1, -1] : [1];

        for (let dIdx = 0; dIdx < dirs.length; dIdx++) {
          let u = ((t * spd + i * 0.23 + dIdx * 0.5) % 1 + 1) % 1;
          if (dirs[dIdx] < 0) u = 1 - u;
          const inv = 1 - u;
          const px = curve
            ? inv * inv * a.x + 2 * inv * u * cpx + u * u * b.x
            : lerpVal(a.x, b.x, u);
          const py = curve
            ? inv * inv * a.y + 2 * inv * u * cpy + u * u * b.y
            : lerpVal(a.y, b.y, u);

          const glow = ctx.createRadialGradient(px, py, 0.5, px, py, 7);
          glow.addColorStop(0, rgbaStr(pRgb, 0.95));
          glow.addColorStop(0.5, rgbaStr(pRgb, 0.35));
          glow.addColorStop(1, rgbaStr(pRgb, 0));
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(px, py, 7, 0, TWO_PI);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 2.1, 0, TWO_PI);
          ctx.fill();
        }
      }
    }
  }

  // 2. Nodes
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const r = n.r ?? nodeRadius;
    const isActive = !!n.active;
    const stroke = n.stroke || (isActive ? activeColor : nodeStroke);

    if (isActive || n.ring) {
      const pulseR = r + 3.5 + Math.sin(t * 3.2 + i) * 1.8;
      const aRgb = parseHexOrRgb(isActive ? activeColor : stroke, [245, 158, 11]);
      ctx.strokeStyle = rgbaStr(aRgb, 0.45);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(n.x, n.y, pulseR, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.fillStyle = n.color || nodeColor;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = stroke;
    ctx.lineWidth = isActive ? 1.8 : 1.25;
    ctx.stroke();

    if (n.label) {
      ctx.fillStyle = n.textColor || textColor;
      if (n.labelBelow) {
        ctx.textBaseline = 'top';
        ctx.fillText(n.label, n.x, n.y + r + 4);
      } else {
        ctx.textBaseline = 'middle';
        ctx.fillText(n.label, n.x, n.y + 0.5);
      }
    }
  }
  ctx.restore();
}

/**
 * Draw restrained editorial magazine-grade corner label, kicker, hairline rule, or tick ruler.
 */
export function drawEditorialLabel(ctx, text, x, y, opts = {}) {
  const {
    subtext = '',
    kicker = '',
    align = 'left',
    dark = true,
    accent = null,
    ruleWidth = 0,
    ticks = 0,
    fontSize = 10,
    pill = false,
    alpha = 1,
  } = opts;
  if (!text && !kicker) return;

  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  const fg = dark ? 'rgba(245, 242, 235, 0.92)' : 'rgba(28, 26, 23, 0.88)';
  const subFg = dark ? 'rgba(214, 211, 205, 0.68)' : 'rgba(68, 64, 58, 0.65)';
  const ruleFg = dark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(28, 26, 23, 0.18)';

  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const mainW = ctx.measureText(String(text || '')).width;
  const kickerStr = kicker ? `${kicker}  ` : '';
  const kickerW = kickerStr ? ctx.measureText(kickerStr).width : 0;
  const dotW = accent ? 9 : 0;
  const totalW = dotW + kickerW + mainW;

  let startX = x;
  if (align === 'center') startX = x - totalW * 0.5;
  else if (align === 'right') startX = x - totalW;

  if (pill) {
    const padX = 7;
    const ph = fontSize + (subtext ? 17 : 8);
    safeRoundRect(ctx, startX - padX, y - 4, totalW + padX * 2, ph, 5);
    ctx.fillStyle = dark ? 'rgba(16, 15, 13, 0.76)' : 'rgba(246, 243, 236, 0.88)';
    ctx.fill();
    ctx.strokeStyle = ruleFg;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  let cx = startX;
  const midY = y + fontSize * 0.5;
  if (accent) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx + 3, midY, 2.5, 0, TWO_PI);
    ctx.fill();
    cx += dotW;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (kickerStr) {
    ctx.fillStyle = accent || subFg;
    ctx.fillText(kickerStr, cx, midY);
    cx += kickerW;
  }
  if (text) {
    ctx.fillStyle = fg;
    ctx.fillText(String(text), cx, midY);
  }

  let ruleY = y + fontSize + 4;
  if (subtext) {
    ctx.font = `500 ${Math.max(8, fontSize - 1.5)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.fillStyle = subFg;
    ctx.fillText(String(subtext), startX, y + fontSize + 7);
    ruleY += fontSize + 2;
  }

  if (ruleWidth > 0) {
    const rx = align === 'right' ? x - ruleWidth : align === 'center' ? x - ruleWidth * 0.5 : startX;
    ctx.strokeStyle = ruleFg;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx, ruleY);
    ctx.lineTo(rx + ruleWidth, ruleY);
    if (ticks > 1) {
      for (let i = 0; i <= ticks; i++) {
        const tx = rx + (ruleWidth * i) / ticks;
        const th = i === 0 || i === ticks || i === Math.floor(ticks / 2) ? 4 : 2.2;
        ctx.moveTo(tx, ruleY);
        ctx.lineTo(tx, ruleY + th);
      }
    }
    ctx.stroke();
  }

  ctx.restore();
}
