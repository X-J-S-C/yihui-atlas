// Photo-backed cinema optics, grading, scope telemetry, and composition overlay engine
// for Yihui Atlas v4.0.
// Pure Canvas 2D, zero network dependencies, 60fps HiDPI-safe, bounded 24-slot LRU offscreen caches.

const MAX_CACHE_SLOTS = 24;
const GRADE_MAX_DIM = 560;
const STATS_SAMPLE_DIM = 96;

let nextImgId = 1;
const imgIdMap = new WeakMap();
const gradedCache = new Map();
const statsCache = new Map();
const reliefCache = new Map();

function getImgId(img) {
  if (!img || typeof img !== 'object') return 0;
  let id = imgIdMap.get(img);
  if (!id) {
    id = nextImgId++;
    imgIdMap.set(img, id);
  }
  return id;
}

function lruGet(cache, key) {
  if (!cache.has(key)) return undefined;
  const val = cache.get(key);
  cache.delete(key);
  cache.set(key, val);
  return val;
}

function lruSet(cache, key, val) {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_CACHE_SLOTS) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, val);
  return val;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampNum(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep01(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function getSourceDims(img) {
  if (!img) return { iw: 0, ih: 0 };
  const iw = img.naturalWidth || img.videoWidth || img.width || 0;
  const ih = img.naturalHeight || img.videoHeight || img.height || 0;
  return { iw, ih };
}

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }
  return null;
}

function drawRoundedPath(ctx, x, y, w, h, r) {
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

export function clearPhotoFxCache() {
  gradedCache.clear();
  statsCache.clear();
  reliefCache.clear();
}

// ── 1. HUD Visibility Gate ───────────────────────────────────────────────────

/**
 * Returns false in grid card mode, static clean-thumbnail renders, or narrow viewports (<240px)
 * so editorial HUD pills never pollute gallery thumbnails.
 */
export function shouldShowHud(state, w) {
  return !(state?.isCard || state?.isCleanThumb || (typeof w === 'number' && w < 240));
}

// ── 2. Photo Base & Coordinate Mapper ────────────────────────────────────────

function computePhotoMapping(img, w, h, opts = {}) {
  const fit = opts.fit || 'cover';
  const alignX = opts.alignX ?? 0.5;
  const alignY = opts.alignY ?? 0.5;
  const zoom = Math.max(0.25, opts.zoom ?? 1);
  const panX = opts.panX ?? 0;
  const panY = opts.panY ?? 0;

  const { iw, ih } = getSourceDims(img);
  if (!iw || !ih) {
    return {
      ready: false,
      iw: 0,
      ih: 0,
      rx: 0,
      ry: 0,
      rw: w,
      rh: h,
      sx: 0,
      sy: 0,
      sw: 0,
      sh: 0,
      mx: (nx) => nx * w,
      my: (ny) => ny * h,
      ms: (n) => n * Math.min(w, h),
      toImgX: (cx) => cx,
      toImgY: (cy) => cy,
    };
  }

  const srcRatio = iw / ih;
  const dstRatio = w / h;

  if (fit === 'contain') {
    let rw = w;
    let rh = h;
    let rx = 0;
    let ry = 0;
    if (srcRatio > dstRatio) {
      rh = w / srcRatio;
      ry = (h - rh) / 2;
    } else {
      rw = h * srcRatio;
      rx = (w - rw) / 2;
    }
    const zw = rw * zoom;
    const zh = rh * zoom;
    const zx = rx - (zw - rw) / 2 + panX;
    const zy = ry - (zh - rh) / 2 + panY;
    return {
      ready: true,
      iw,
      ih,
      fit: 'contain',
      rx: zx,
      ry: zy,
      rw: zw,
      rh: zh,
      sx: 0,
      sy: 0,
      sw: iw,
      sh: ih,
      mx: (nx) => zx + nx * zw,
      my: (ny) => zy + ny * zh,
      ms: (n) => n * Math.min(zw, zh),
      toImgX: (cx) => ((cx - zx) / zw) * iw,
      toImgY: (cy) => ((cy - zy) / zh) * ih,
    };
  }

  // Cover mode
  let csx = 0;
  let csy = 0;
  let csw = iw;
  let csh = ih;
  if (srcRatio > dstRatio) {
    csw = ih * dstRatio;
    csx = (iw - csw) * alignX;
  } else {
    csh = iw / dstRatio;
    csy = (ih - csh) * alignY;
  }

  const zcsw = csw / zoom;
  const zcsh = csh / zoom;
  const zcsx = clampNum(csx + (csw - zcsw) / 2 - (panX / Math.max(1, w)) * zcsw, 0, Math.max(0, iw - zcsw));
  const zcsy = clampNum(csy + (csh - zcsh) / 2 - (panY / Math.max(1, h)) * zcsh, 0, Math.max(0, ih - zcsh));

  return {
    ready: true,
    iw,
    ih,
    fit: 'cover',
    rx: 0,
    ry: 0,
    rw: w,
    rh: h,
    sx: zcsx,
    sy: zcsy,
    sw: zcsw,
    sh: zcsh,
    mx: (nx) => ((nx * iw - zcsx) / zcsw) * w,
    my: (ny) => ((ny * ih - zcsy) / zcsh) * h,
    ms: (n) => n * (w / (zcsw / iw)),
    toImgX: (cx) => zcsx + (cx / Math.max(1, w)) * zcsw,
    toImgY: (cy) => zcsy + (cy / Math.max(1, h)) * zcsh,
  };
}

/**
 * Draws the reference artwork/photograph onto canvas with cover/contain, align, zoom, pan,
 * and subtle cinema vignette. Gracefully renders a warm-black film matte if `img` is not yet ready.
 * Returns a precise coordinate mapper `{ rx, ry, rw, rh, mx, my, ms, ready, iw, ih }`.
 */
export function drawPhotoBase(ctx, img, w, h, opts = {}) {
  const mapper = computePhotoMapping(img, w, h, opts);
  const vignette = opts.vignette ?? 0.22;
  const alpha = opts.alpha ?? 1;

  ctx.save();
  if (!mapper.ready) {
    // Tasteful warm-black analog film matte fallback while image loads
    const g = ctx.createRadialGradient(
      w * 0.5,
      h * 0.45,
      Math.min(w, h) * 0.08,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78
    );
    g.addColorStop(0, opts.bgCenter || '#23201d');
    g.addColorStop(1, opts.bg || '#121110');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return mapper;
  }

  if (mapper.fit === 'contain' && opts.fillBg !== false) {
    ctx.fillStyle = opts.bg || '#131210';
    ctx.fillRect(0, 0, w, h);
  }

  if (alpha < 1) ctx.globalAlpha *= clamp01(alpha);
  if (opts.filter && 'filter' in ctx) ctx.filter = opts.filter;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(
    img,
    mapper.sx,
    mapper.sy,
    mapper.sw,
    mapper.sh,
    mapper.rx,
    mapper.ry,
    mapper.rw,
    mapper.rh
  );
  ctx.restore();

  if (vignette > 0) {
    ctx.save();
    const rOuter = Math.hypot(w, h) * 0.58;
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, rOuter * 0.42, w * 0.5, h * 0.5, rOuter);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.72, `rgba(10,9,8,${(vignette * 0.35).toFixed(3)})`);
    vg.addColorStop(1, `rgba(8,7,6,${clamp01(vignette).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  return mapper;
}

// ── 3. DaVinci Resolve-Style Interactive Split Wipe ──────────────────────────

/**
 * Interactive before/after split wipe with 1px ivory hairline, centered drag knob,
 * and optional corner labels shown only when `shouldShowHud(opts.state, w)` is true.
 */
export function drawSplitWipe(ctx, w, h, splitRatio, drawLeft, drawRight, opts = {}) {
  const orientation = opts.orientation || 'vertical'; // 'vertical' = left|right divider
  const state = opts.state;
  const minRatio = opts.minRatio ?? 0.06;
  const maxRatio = opts.maxRatio ?? 0.94;

  let ratio = splitRatio;
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
    if (state?.pointer?.inside) {
      ratio = orientation === 'horizontal' ? state.pointer.y : state.pointer.x;
    } else {
      const t = opts.t ?? 0;
      const speed = opts.speed ?? 0.65;
      ratio = 0.5 + Math.sin(t * speed) * (opts.sweepAmp ?? 0.34);
    }
  }
  ratio = clampNum(ratio, minRatio, maxRatio);

  if (orientation === 'horizontal') {
    const sy = Math.round(h * ratio);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, sy);
    ctx.clip();
    if (typeof drawLeft === 'function') drawLeft(ctx, w, h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, sy, w, h - sy);
    ctx.clip();
    if (typeof drawRight === 'function') drawRight(ctx, w, h);
    ctx.restore();

    // Hairline divider
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, sy + 0.5);
    ctx.lineTo(w, sy + 0.5);
    ctx.stroke();

    ctx.strokeStyle = opts.lineColor || 'rgba(248, 244, 236, 0.92)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, sy + 0.5);
    ctx.lineTo(w, sy + 0.5);
    ctx.stroke();

    if (opts.showHandle !== false) {
      const kx = w * 0.5;
      const kr = clampNum(Math.min(w, h) * 0.048, 8, 12);
      ctx.beginPath();
      ctx.arc(kx, sy, kr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(18, 17, 15, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(248, 244, 236, 0.9)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 244, 236, 0.92)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(kx - 3, sy - 2.5);
      ctx.lineTo(kx, sy - 5.2);
      ctx.lineTo(kx + 3, sy - 2.5);
      ctx.moveTo(kx - 3, sy + 2.5);
      ctx.lineTo(kx, sy + 5.2);
      ctx.lineTo(kx + 3, sy + 2.5);
      ctx.stroke();
    }
    ctx.restore();
    return { splitY: sy, ratio };
  }

  // Default vertical split (left vs right)
  const sx = Math.round(w * ratio);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, sx, h);
  ctx.clip();
  if (typeof drawLeft === 'function') drawLeft(ctx, w, h);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, 0, w - sx, h);
  ctx.clip();
  if (typeof drawRight === 'function') drawRight(ctx, w, h);
  ctx.restore();

  // Subtle shadow + 1px ivory hairline
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.46)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(sx + 0.5, 0);
  ctx.lineTo(sx + 0.5, h);
  ctx.stroke();

  ctx.strokeStyle = opts.lineColor || 'rgba(248, 244, 236, 0.92)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx + 0.5, 0);
  ctx.lineTo(sx + 0.5, h);
  ctx.stroke();

  // Center refined drag knob
  if (opts.showHandle !== false) {
    const ky = h * (opts.handleY ?? 0.5);
    const kr = clampNum(Math.min(w, h) * 0.05, 8.5, 12.5);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(sx, ky, kr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 17, 15, 0.78)';
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(sx, ky, kr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(248, 244, 236, 0.9)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Left / right precision chevrons
    ctx.strokeStyle = 'rgba(248, 244, 236, 0.92)';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 2.6, ky - 3);
    ctx.lineTo(sx - 5.4, ky);
    ctx.lineTo(sx - 2.6, ky + 3);
    ctx.moveTo(sx + 2.6, ky - 3);
    ctx.lineTo(sx + 5.4, ky);
    ctx.lineTo(sx + 2.6, ky + 3);
    ctx.stroke();
  }

  // Minimalist left/right corner captions — strictly hidden on cards & clean thumbs
  if (shouldShowHud(state, w)) {
    const drawCornerTag = (label, alignRight) => {
      if (!label) return;
      ctx.save();
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      const tw = ctx.measureText(label).width;
      const padX = 6;
      const bh = 17;
      const bx = alignRight ? w - tw - padX * 2 - 10 : 10;
      const by = 10;
      if (alignRight && bx < sx + 6) {
        ctx.restore();
        return;
      }
      if (!alignRight && bx + tw + padX * 2 > sx - 6) {
        ctx.restore();
        return;
      }
      drawRoundedPath(ctx, bx, by, tw + padX * 2, bh, 4);
      ctx.fillStyle = 'rgba(16, 15, 13, 0.66)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.fillStyle = 'rgba(246, 242, 234, 0.88)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + padX, by + bh * 0.5 + 0.5);
      ctx.restore();
    };
    drawCornerTag(opts.leftLabel, false);
    drawCornerTag(opts.rightLabel, true);
  }

  ctx.restore();
  return { splitX: sx, ratio };
}

// ── 4. Museum Optical Glass Macro Loupe ──────────────────────────────────────

/**
 * Museum optical glass macro loupe magnifying real photo details (2.5x–4.5x)
 * with specular glass arc, subtle chromatic rim, soft shadow, and precision crosshair.
 */
export function drawOpticalLoupe(ctx, img, w, h, cx, cy, r, zoom = 3.2, opts = {}) {
  const { iw, ih } = getSourceDims(img);
  if (!iw || !ih || r <= 4) return;

  const mapper = opts.mapper || computePhotoMapping(img, w, h, opts);
  const mag = clampNum(zoom, 1.5, 6.0);
  if (opts.followPointer && opts.state?.pointer?.inside) {
    const px = opts.state.pointer.x * w;
    const py = opts.state.pointer.y * h;
    const smooth = clamp01(opts.pointerSmooth ?? 0.25);
    const custom = (opts.state.custom ||= {});
    const prev = custom._loupePos || { x: cx ?? px, y: cy ?? py };
    prev.x = lerpNum(prev.x, px, smooth);
    prev.y = lerpNum(prev.y, py, smooth);
    custom._loupePos = prev;
    cx = prev.x;
    cy = prev.y;
  }
  const targetX = opts.sampleX ?? cx;
  const targetY = opts.sampleY ?? cy;

  // Source center in native image pixels
  const imgX = mapper.toImgX(targetX);
  const imgY = mapper.toImgY(targetY);

  // Determine how many source pixels correspond to radius r on canvas, then divide by mag
  const pxPerCanvasX = mapper.sw / Math.max(1, mapper.rw);
  const pxPerCanvasY = mapper.sh / Math.max(1, mapper.rh);
  const srcW = (r * 2 * pxPerCanvasX) / mag;
  const srcH = (r * 2 * pxPerCanvasY) / mag;
  const srcX = clampNum(imgX - srcW * 0.5, 0, Math.max(0, iw - srcW));
  const srcY = clampNum(imgY - srcH * 0.5, 0, Math.max(0, ih - srcH));

  ctx.save();

  // Optional subtle tether line if loupe is offset from inspected point
  if (Math.hypot(cx - targetX, cy - targetY) > r * 0.9) {
    ctx.strokeStyle = 'rgba(246, 241, 232, 0.5)';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.moveTo(targetX, targetY);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(targetX, targetY, 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(246, 241, 232, 0.85)';
    ctx.stroke();
  }

  // Soft elevation shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.max(10, r * 0.36);
  ctx.shadowOffsetY = Math.max(3, r * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#141312';
  ctx.fill();
  ctx.restore();

  // Clipped magnified real photo content
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  ctx.clip();

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, srcX, srcY, srcW, srcH, cx - r, cy - r, r * 2, r * 2);

  // Subtle internal edge curvature shading (spherical glass depth)
  const rimShade = ctx.createRadialGradient(cx, cy, r * 0.62, cx, cy, r);
  rimShade.addColorStop(0, 'rgba(0,0,0,0)');
  rimShade.addColorStop(0.84, 'rgba(0,0,0,0.12)');
  rimShade.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = rimShade;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Specular optical glass highlight arc (top-left)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.24, cy - r * 0.34, r * 0.58, r * 0.26, -0.52, 0, Math.PI * 2);
  const specG = ctx.createLinearGradient(cx - r * 0.7, cy - r * 0.7, cx + r * 0.2, cy);
  specG.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
  specG.addColorStop(0.55, 'rgba(255, 255, 255, 0.06)');
  specG.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = specG;
  ctx.fill();
  ctx.restore();

  // Delicate target crosshair with open center
  if (opts.crosshair !== false) {
    const gap = Math.max(4, r * 0.14);
    const arm = Math.max(8, r * 0.28);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - gap - arm, cy); ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + arm, cy);
    ctx.moveTo(cx, cy - gap - arm); ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + arm);
    ctx.stroke();

    ctx.strokeStyle = opts.crosshairColor || 'rgba(248, 244, 236, 0.78)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
  ctx.restore();

  // Subtle chromatic dispersion double-fringe around optical glass bevel
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx - 0.65, cy - 0.35, r + 0.4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(110, 215, 255, 0.24)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx + 0.65, cy + 0.35, r + 0.4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 165, 95, 0.24)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Brushed metallic / ivory lens bezel
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = opts.ringColor || 'rgba(244, 239, 228, 0.88)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r + 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(15, 14, 12, 0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Optional tiny zoom readout beneath loupe (only in full detail view)
  if (opts.showZoomLabel !== false && shouldShowHud(opts.state, w) && cy + r + 18 < h) {
    const label = opts.label || `${mag.toFixed(1)}×`;
    ctx.save();
    ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const tw = ctx.measureText(label).width + 10;
    const bx = cx - tw * 0.5;
    const by = cy + r + 5;
    drawRoundedPath(ctx, bx, by, tw, 15, 4);
    ctx.fillStyle = 'rgba(15, 14, 12, 0.72)';
    ctx.fill();
    ctx.fillStyle = 'rgba(246, 242, 234, 0.86)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, by + 7.8);
    ctx.restore();
  }

  ctx.restore();
}

// ── 5. Offscreen-Cached Pixel & Optical Grading Engine (24-slot LRU) ─────────

export const PHOTO_GRADE_PRESETS = Object.freeze([
  'teal-orange',
  'bleach-bypass',
  'halation',
  'cross-process',
  'high-key',
  'low-key',
  'monochrome',
  'deuteranopia',
  'protanopia',
  'tritanopia',
  'warm-3200k',
  'cool-7500k',
  'desaturate',
  'vintage-fade',
  'crisp-contrast',
  'tilt-shift',
  'split-diopter',
]);

function sCurve(v, amount = 0.25) {
  const x = clamp01(v);
  const s = x * x * (3 - 2 * x);
  return lerpNum(x, s, amount);
}

// Linearize sRGB channel (fast approx gamma 2.2) for color-blindness matrices
function srgbToLin(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function linToSrgb(v) {
  const c = clamp01(v);
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return clampByte(Math.round(s * 255));
}

// Viénot 1999 linear-RGB dichromacy simulation matrices
const CVD_MATRICES = {
  protanopia: [
    0.152286, 1.052583, -0.204868,
    0.114503, 0.786281,  0.099216,
   -0.003882, -0.048116, 1.051998,
  ],
  deuteranopia: [
    0.367322, 0.860646, -0.227968,
    0.280085, 0.672501,  0.047413,
   -0.011820, 0.042940,  0.968881,
  ],
  tritanopia: [
    1.255528, -0.076749, -0.178779,
   -0.078411,  0.930809,  0.147602,
    0.004733,  0.691367,  0.303900,
  ],
};

function createBlurCanvas(srcCanvas, radiusPx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const out = makeCanvas(w, h);
  if (!out) return srcCanvas;
  const octx = out.getContext('2d');
  if (!octx) return srcCanvas;

  // Multi-scale down/up box-Gaussian approximation + native CSS blur for guaranteed smoothness
  const scale = clampNum(1 / (1 + radiusPx * 0.22), 0.12, 0.5);
  const sw = Math.max(8, Math.round(w * scale));
  const sh = Math.max(8, Math.round(h * scale));
  const small = makeCanvas(sw, sh);
  if (small) {
    const sctx = small.getContext('2d');
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    if ('filter' in sctx) sctx.filter = `blur(${Math.max(1, radiusPx * scale * 0.75).toFixed(1)}px)`;
    sctx.drawImage(srcCanvas, 0, 0, sw, sh);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    if ('filter' in octx) octx.filter = `blur(${Math.max(1.2, radiusPx * 0.45).toFixed(1)}px)`;
    octx.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
    octx.filter = 'none';
  } else {
    if ('filter' in octx) octx.filter = `blur(${radiusPx}px)`;
    octx.drawImage(srcCanvas, 0, 0);
    octx.filter = 'none';
  }
  return out;
}

function applyPixelPreset(data, w, h, key, opts) {
  const strength = clamp01(opts.strength ?? 1);
  const customFn = typeof opts.pixelFn === 'function' ? opts.pixelFn : null;
  const cvd = CVD_MATRICES[key] || null;
  const desatAmt = clamp01(opts.amount ?? 0.74);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r0 = data[i];
    const g0 = data[i + 1];
    const b0 = data[i + 2];

    let r = r0;
    let g = g0;
    let b = b0;

    if (customFn) {
      const x = p % w;
      const y = (p / w) | 0;
      const res = customFn(r0, g0, b0, x, y, w, h);
      if (Array.isArray(res) && res.length >= 3) {
        r = res[0];
        g = res[1];
        b = res[2];
      }
    } else if (cvd) {
      const lr = srgbToLin(r0);
      const lg = srgbToLin(g0);
      const lb = srgbToLin(b0);
      r = linToSrgb(cvd[0] * lr + cvd[1] * lg + cvd[2] * lb);
      g = linToSrgb(cvd[3] * lr + cvd[4] * lg + cvd[5] * lb);
      b = linToSrgb(cvd[6] * lr + cvd[7] * lg + cvd[8] * lb);
    } else {
      const rf = r0 / 255;
      const gf = g0 / 255;
      const bf = b0 / 255;
      const luma = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;

      switch (key) {
        case 'teal-orange': {
          // Shadows -> rich cinematic cyan-teal, highlights/skin -> luminous warm amber-orange
          const sh = Math.pow(1 - luma, 1.35);
          const hi = Math.pow(luma, 1.15);
          const rc = sCurve(rf, 0.32) - sh * 0.16 + hi * 0.20;
          const gc = sCurve(gf, 0.26) + sh * 0.05 + hi * 0.04;
          const bc = sCurve(bf, 0.28) + sh * 0.22 - hi * 0.20;
          r = rc * 255;
          g = gc * 255;
          b = bc * 255;
          break;
        }
        case 'bleach-bypass': {
          // Silver-retention: ~58% desat, crushed blacks, punchy metallic S-curve
          const desR = lerpNum(rf, luma, 0.58);
          const desG = lerpNum(gf, luma, 0.58);
          const desB = lerpNum(bf, luma, 0.54);
          r = sCurve(desR * 1.04 - 0.04, 0.72) * 255;
          g = sCurve(desG * 1.04 - 0.04, 0.72) * 255;
          b = sCurve(desB * 1.06 - 0.03, 0.68) * 255;
          break;
        }
        case 'cross-process': {
          // E-6 in C-41: cyan-green deep shadows, golden-magenta upper mids
          const rc = sCurve(rf, 0.55) * 1.06 + (luma > 0.5 ? 0.06 : -0.05);
          const gc = sCurve(gf, 0.42) + 0.05 * (1 - Math.abs(luma - 0.45));
          const bc = Math.pow(clamp01(bf), 0.86) * 0.88 + 0.14 * (1 - luma) - 0.10 * luma;
          r = rc * 255;
          g = gc * 255;
          b = bc * 255;
          break;
        }
        case 'high-key': {
          // Airy lifted exposure with gentle pastel highlight roll-off
          const lift = 0.16;
          const rc = Math.pow(clamp01(rf * 0.92 + lift), 0.78);
          const gc = Math.pow(clamp01(gf * 0.92 + lift), 0.78);
          const bc = Math.pow(clamp01(bf * 0.94 + lift), 0.79);
          r = lerpNum(rc, Math.min(1, luma * 0.9 + 0.22), 0.14) * 255;
          g = lerpNum(gc, Math.min(1, luma * 0.9 + 0.22), 0.14) * 255;
          b = lerpNum(bc, Math.min(1, luma * 0.9 + 0.22), 0.12) * 255;
          break;
        }
        case 'low-key': {
          // Chiaroscuro shadow depth, concentrated mid-highlight glow
          const rc = Math.pow(clamp01(rf * 1.03 - 0.06), 1.55);
          const gc = Math.pow(clamp01(gf * 1.01 - 0.065), 1.58);
          const bc = Math.pow(clamp01(bf * 0.98 - 0.06), 1.62);
          r = rc * 255;
          g = gc * 255;
          b = bc * 255;
          break;
        }
        case 'monochrome': {
          // Classic silver-gelatin B&W with subtle warm paper tone
          const bw = sCurve(0.26 * rf + 0.64 * gf + 0.10 * bf, 0.36);
          r = (bw * 1.02 + 0.008) * 255;
          g = (bw * 1.005 + 0.004) * 255;
          b = (bw * 0.96) * 255;
          break;
        }
        case 'warm-3200k': {
          // Tungsten 3200K warm amber shift
          r = clamp01(rf * 1.24 + 0.03) * 255;
          g = clamp01(gf * 1.03 + 0.01) * 255;
          b = clamp01(bf * 0.70) * 255;
          break;
        }
        case 'cool-7500k': {
          // Shade / moonlight 7500K crisp steel-blue shift
          r = clamp01(rf * 0.78) * 255;
          g = clamp01(gf * 0.97 + 0.01) * 255;
          b = clamp01(bf * 1.26 + 0.03) * 255;
          break;
        }
        case 'desaturate': {
          r = lerpNum(rf, luma, desatAmt) * 255;
          g = lerpNum(gf, luma, desatAmt) * 255;
          b = lerpNum(bf, luma, desatAmt) * 255;
          break;
        }
        case 'vintage-fade': {
          // Lifted matte blacks, warm cream highlights, subtle muted film stock
          const mr = lerpNum(rf, luma, 0.24);
          const mg = lerpNum(gf, luma, 0.24);
          const mb = lerpNum(bf, luma, 0.28);
          r = (0.10 + mr * 0.84 + 0.03 * luma) * 255;
          g = (0.095 + mg * 0.82 + 0.015 * luma) * 255;
          b = (0.115 + mb * 0.74 - 0.02 * luma) * 255;
          break;
        }
        case 'crisp-contrast': {
          // Medium-format tonal punch + clean saturation lift
          const sr = sCurve(rf, 0.62);
          const sg = sCurve(gf, 0.62);
          const sb = sCurve(bf, 0.62);
          const sl = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb;
          r = lerpNum(sl, sr, 1.14) * 255;
          g = lerpNum(sl, sg, 1.14) * 255;
          b = lerpNum(sl, sb, 1.14) * 255;
          break;
        }
        default:
          break;
      }
    }

    if (strength < 1) {
      r = lerpNum(r0, r, strength);
      g = lerpNum(g0, g, strength);
      b = lerpNum(b0, b, strength);
    }

    data[i] = clampByte(Math.round(r));
    data[i + 1] = clampByte(Math.round(g));
    data[i + 2] = clampByte(Math.round(b));
  }
}

function buildHalationCanvas(baseCanvas, opts = {}) {
  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const threshold = opts.threshold ?? 0.68;
  const intensity = opts.intensity ?? 0.92;
  const radius = opts.radius ?? Math.max(8, Math.round(Math.min(w, h) * 0.045));

  const out = makeCanvas(w, h);
  if (!out) return baseCanvas;
  const octx = out.getContext('2d');
  octx.drawImage(baseCanvas, 0, 0);

  // Extract bright highlight mask tinted Kodak Vision3 vermilion-red / amber-orange
  const mask = makeCanvas(w, h);
  if (!mask) return out;
  const mctx = mask.getContext('2d');
  mctx.drawImage(baseCanvas, 0, 0);
  const imgData = mctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const luma = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    const excess = smoothstep01(threshold, 1.0, luma);
    if (excess <= 0.002) {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = 0;
    } else {
      d[i] = 255;
      d[i + 1] = clampByte(Math.round(58 + excess * 72));
      d[i + 2] = clampByte(Math.round(16 + excess * 18));
      d[i + 3] = clampByte(Math.round(excess * 255));
    }
  }
  mctx.putImageData(imgData, 0, 0);

  const glowWide = createBlurCanvas(mask, radius * 1.45);
  const glowTight = createBlurCanvas(mask, Math.max(3, radius * 0.5));

  octx.save();
  octx.globalCompositeOperation = 'screen';
  octx.globalAlpha = clamp01(intensity * 0.82);
  octx.drawImage(glowWide, 0, 0);
  octx.globalCompositeOperation = 'lighter';
  octx.globalAlpha = clamp01(intensity * 0.42);
  octx.drawImage(glowTight, 0, 0);
  octx.restore();
  return out;
}

function buildTiltShiftCanvas(baseCanvas, opts = {}) {
  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const focusY = clamp01(opts.focusY ?? 0.5);
  const bandHalf = clampNum(opts.bandHalf ?? 0.16, 0.05, 0.42);
  const feather = clampNum(opts.feather ?? 0.22, 0.06, 0.45);
  const blurRadius = opts.blurRadius ?? Math.max(7, Math.round(Math.min(w, h) * 0.032));

  const blurred = createBlurCanvas(baseCanvas, blurRadius);
  const out = makeCanvas(w, h);
  if (!out) return baseCanvas;
  const octx = out.getContext('2d');

  // Start with blurred background
  octx.drawImage(blurred, 0, 0);

  // Build sharp center-band mask canvas
  const sharpLayer = makeCanvas(w, h);
  if (!sharpLayer) return out;
  const sctx = sharpLayer.getContext('2d');
  sctx.drawImage(baseCanvas, 0, 0);

  sctx.globalCompositeOperation = 'destination-in';
  const g = sctx.createLinearGradient(0, 0, 0, h);
  const topFadeStart = clamp01(focusY - bandHalf - feather);
  const topSharp = clamp01(focusY - bandHalf);
  const botSharp = clamp01(focusY + bandHalf);
  const botFadeEnd = clamp01(focusY + bandHalf + feather);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(topFadeStart, 'rgba(0,0,0,0)');
  g.addColorStop(topSharp, 'rgba(0,0,0,1)');
  g.addColorStop(botSharp, 'rgba(0,0,0,1)');
  g.addColorStop(botFadeEnd, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = g;
  sctx.fillRect(0, 0, w, h);

  octx.drawImage(sharpLayer, 0, 0);
  return out;
}

function buildSplitDiopterCanvas(baseCanvas, opts = {}) {
  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const splitX = clampNum(opts.splitX ?? 0.5, 0.15, 0.85);
  const blurSide = opts.blurSide || 'center-seam'; // 'left' | 'right' | 'center-seam'
  const blurRadius = opts.blurRadius ?? Math.max(6, Math.round(Math.min(w, h) * 0.028));

  const blurred = createBlurCanvas(baseCanvas, blurRadius);
  const out = makeCanvas(w, h);
  if (!out) return baseCanvas;
  const octx = out.getContext('2d');

  if (blurSide === 'left' || blurSide === 'right') {
    octx.drawImage(baseCanvas, 0, 0);
    const layer = makeCanvas(w, h);
    const lctx = layer.getContext('2d');
    lctx.drawImage(blurred, 0, 0);
    lctx.globalCompositeOperation = 'destination-in';
    const g = lctx.createLinearGradient(0, 0, w, 0);
    const f = 0.06;
    if (blurSide === 'left') {
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(clamp01(splitX - f), 'rgba(0,0,0,1)');
      g.addColorStop(clamp01(splitX + f), 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(clamp01(splitX - f), 'rgba(0,0,0,0)');
      g.addColorStop(clamp01(splitX + f), 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,1)');
    }
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, w, h);
    octx.drawImage(layer, 0, 0);
  } else {
    // Classic split-diopter: BOTH left foreground & right background sharp, with soft refractive optical seam band in the middle
    octx.drawImage(baseCanvas, 0, 0);
    const seamLayer = makeCanvas(w, h);
    const sctx = seamLayer.getContext('2d');
    sctx.drawImage(blurred, 0, 0);
    sctx.globalCompositeOperation = 'destination-in';
    const band = clampNum(opts.seamWidth ?? 0.075, 0.03, 0.16);
    const g = sctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(clamp01(splitX - band), 'rgba(0,0,0,0)');
    g.addColorStop(splitX, 'rgba(0,0,0,0.92)');
    g.addColorStop(clamp01(splitX + band), 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, w, h);
    octx.drawImage(seamLayer, 0, 0);

    // Subtle glass refraction highlight along split edge
    const sx = splitX * w;
    const sheen = octx.createLinearGradient(sx - 8, 0, sx + 8, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,252,244,0.16)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    octx.fillStyle = sheen;
    octx.fillRect(sx - 8, 0, 16, h);
  }
  return out;
}

/**
 * Returns an offscreen-cached graded Canvas copy of `img` for the given preset `key`
 * (or custom `opts.pixelFn`). Bounded at 24 LRU slots for 60fps zero-stutter playback.
 */
export function getGradedPhoto(img, key, opts = {}) {
  const { iw, ih } = getSourceDims(img);
  if (!iw || !ih) return null;

  const imgId = getImgId(img);
  const strength = Number((opts.strength ?? 1).toFixed(2));
  const extraTag =
    opts.cacheKey ||
    [
      opts.amount != null ? `a${Number(opts.amount).toFixed(2)}` : '',
      opts.focusY != null ? `fy${Number(opts.focusY).toFixed(2)}` : '',
      opts.bandHalf != null ? `bh${Number(opts.bandHalf).toFixed(2)}` : '',
      opts.splitX != null ? `sx${Number(opts.splitX).toFixed(2)}` : '',
      opts.blurSide ? `bs${opts.blurSide}` : '',
      opts.threshold != null ? `th${Number(opts.threshold).toFixed(2)}` : '',
      opts.intensity != null ? `in${Number(opts.intensity).toFixed(2)}` : '',
    ]
      .filter(Boolean)
      .join('_');

  const cacheKey = `${imgId}|${key}|${strength}|${extraTag}`;
  const hit = lruGet(gradedCache, cacheKey);
  if (hit) return hit;

  const maxDim = clampNum(opts.maxDim ?? GRADE_MAX_DIM, 160, 960);
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const cw = Math.max(16, Math.round(iw * scale));
  const ch = Math.max(16, Math.round(ih * scale));

  const work = makeCanvas(cw, ch);
  if (!work) return null;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (!wctx) return null;

  wctx.imageSmoothingEnabled = true;
  wctx.imageSmoothingQuality = 'high';
  wctx.drawImage(img, 0, 0, cw, ch);

  let finalCanvas = work;
  if (key === 'halation') {
    finalCanvas = buildHalationCanvas(work, opts);
  } else if (key === 'tilt-shift') {
    finalCanvas = buildTiltShiftCanvas(work, opts);
  } else if (key === 'split-diopter') {
    finalCanvas = buildSplitDiopterCanvas(work, opts);
  } else {
    try {
      const imgData = wctx.getImageData(0, 0, cw, ch);
      applyPixelPreset(imgData.data, cw, ch, key, opts);
      wctx.putImageData(imgData, 0, 0);
    } catch {
      // Cross-origin tainted canvas fallback: return unmodified work copy safely
      return work;
    }
  }

  return lruSet(gradedCache, cacheKey, finalCanvas);
}

/**
 * Convenience helper: grades `img` via the 24-slot LRU cache and draws it with `drawPhotoBase`.
 */
export function drawGradedPhoto(ctx, img, w, h, key, opts = {}) {
  const graded = getGradedPhoto(img, key, opts);
  return drawPhotoBase(ctx, graded || img, w, h, opts);
}

// ── 6. Real Photo Pixel Telemetry: Histogram & Vectorscope ───────────────────

export function getPhotoColorStats(img) {
  const { iw, ih } = getSourceDims(img);
  if (!iw || !ih) return null;

  const imgId = getImgId(img);
  const hit = lruGet(statsCache, imgId);
  if (hit) return hit;

  const c = makeCanvas(STATS_SAMPLE_DIM, STATS_SAMPLE_DIM);
  if (!c) return null;
  const sctx = c.getContext('2d', { willReadFrequently: true });
  if (!sctx) return null;
  sctx.drawImage(img, 0, 0, STATS_SAMPLE_DIM, STATS_SAMPLE_DIM);

  let data;
  try {
    data = sctx.getImageData(0, 0, STATS_SAMPLE_DIM, STATS_SAMPLE_DIM).data;
  } catch {
    return null;
  }

  const BINS = 64;
  const rBins = new Float32Array(BINS);
  const gBins = new Float32Array(BINS);
  const bBins = new Float32Array(BINS);
  const lBins = new Float32Array(BINS);

  // 48x48 Cb/Cr vectorscope density + color accumulator
  const VGRID = 48;
  const vCount = new Float32Array(VGRID * VGRID);
  const vSumR = new Float32Array(VGRID * VGRID);
  const vSumG = new Float32Array(VGRID * VGRID);
  const vSumB = new Float32Array(VGRID * VGRID);

  let maxV = 1;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    rBins[r >> 2]++;
    gBins[g >> 2]++;
    bBins[b >> 2]++;
    lBins[clampByte(Math.round(luma)) >> 2]++;

    // Rec.709 Cb, Cr in [-0.5, 0.5]
    const rf = r / 255;
    const gf = g / 255;
    const bf = b / 255;
    const cb = -0.1146 * rf - 0.3854 * gf + 0.5 * bf;
    const cr = 0.5 * rf - 0.4542 * gf - 0.0458 * bf;

    // Map Cb -> X (right), Cr -> -Y (up) matching SMPTE vectorscope orientation
    const gx = clampNum(Math.floor((cb + 0.5) * VGRID), 0, VGRID - 1);
    const gy = clampNum(Math.floor((0.5 - cr) * VGRID), 0, VGRID - 1);
    const idx = gy * VGRID + gx;
    const cnt = ++vCount[idx];
    vSumR[idx] += r;
    vSumG[idx] += g;
    vSumB[idx] += b;
    if (cnt > maxV) maxV = cnt;
  }

  // Smooth & normalize histogram bins using 98th-percentile-like robust peak so spikes don't crush midtones
  const smoothNorm = (arr) => {
    const out = new Float32Array(BINS);
    let peak = 1;
    for (let i = 0; i < BINS; i++) {
      const prev = arr[Math.max(0, i - 1)];
      const cur = arr[i];
      const next = arr[Math.min(BINS - 1, i + 1)];
      const v = prev * 0.22 + cur * 0.56 + next * 0.22;
      out[i] = v;
      if (i > 1 && i < BINS - 2 && v > peak) peak = v;
    }
    const maxEdge = Math.max(peak * 1.15, out[0] * 0.45, out[BINS - 1] * 0.45, 1);
    for (let i = 0; i < BINS; i++) {
      out[i] = clamp01(out[i] / maxEdge);
    }
    return out;
  };

  // Collect non-empty vectorscope cells
  const vCells = [];
  const logMax = Math.log1p(maxV);
  for (let gy = 0; gy < VGRID; gy++) {
    for (let gx = 0; gx < VGRID; gx++) {
      const idx = gy * VGRID + gx;
      const cnt = vCount[idx];
      if (cnt <= 0) continue;
      const nx = ((gx + 0.5) / VGRID - 0.5) * 2; // -1..1
      const ny = ((gy + 0.5) / VGRID - 0.5) * 2; // -1..1
      const density = Math.log1p(cnt) / Math.max(0.001, logMax);
      vCells.push({
        nx,
        ny,
        density,
        r: Math.round(vSumR[idx] / cnt),
        g: Math.round(vSumG[idx] / cnt),
        b: Math.round(vSumB[idx] / cnt),
      });
    }
  }

  const stats = {
    bins: BINS,
    r: smoothNorm(rBins),
    g: smoothNorm(gBins),
    b: smoothNorm(bBins),
    luma: smoothNorm(lBins),
    vCells,
  };
  return lruSet(statsCache, imgId, stats);
}

/**
 * Draws a real RGB + Luma histogram computed from `img` pixels (cached).
 */
export function drawRealHistogram(ctx, img, x, y, w, h, opts = {}) {
  const stats = getPhotoColorStats(img);
  const pad = opts.padding ?? 8;
  const mode = opts.mode || 'both'; // 'rgb' | 'luma' | 'both'
  const progress = clamp01(opts.progress ?? 1);

  ctx.save();
  // Translucent scope housing
  if (opts.background !== false) {
    drawRoundedPath(ctx, x, y, w, h, opts.radius ?? 8);
    ctx.fillStyle = opts.bgColor || 'rgba(14, 13, 12, 0.78)';
    ctx.fill();
    ctx.strokeStyle = opts.borderColor || 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const ix = x + pad;
  const iy = y + pad;
  const iw = Math.max(8, w - pad * 2);
  const ih = Math.max(8, h - pad * 2);

  // Subtle IRE / tonal zone grid
  if (opts.showGrid !== false) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let i = 1; i <= 3; i++) {
      const gx = ix + (iw * i) / 4;
      ctx.moveTo(gx, iy);
      ctx.lineTo(gx, iy + ih);
    }
    const gy = iy + ih * 0.5;
    ctx.moveTo(ix, gy);
    ctx.lineTo(ix + iw, gy);
    ctx.stroke();
  }

  if (!stats) {
    ctx.restore();
    return;
  }

  const drawCurve = (bins, fillStyle, strokeStyle, lineWidth = 1) => {
    const n = bins.length;
    ctx.beginPath();
    ctx.moveTo(ix, iy + ih);
    for (let i = 0; i < n; i++) {
      const px = ix + (i / (n - 1)) * iw;
      const py = iy + ih - bins[i] * progress * ih * 0.94;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(ix + iw, iy + ih);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const px = ix + (i / (n - 1)) * iw;
        const py = iy + ih - bins[i] * progress * ih * 0.94;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  };

  if (mode === 'rgb' || mode === 'both') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawCurve(stats.r, 'rgba(235, 78, 74, 0.44)', 'rgba(255, 115, 108, 0.75)', 0.9);
    drawCurve(stats.g, 'rgba(92, 196, 106, 0.42)', 'rgba(130, 230, 145, 0.72)', 0.9);
    drawCurve(stats.b, 'rgba(72, 158, 248, 0.46)', 'rgba(116, 188, 255, 0.76)', 0.9);
    ctx.restore();
  }

  if (mode === 'luma' || mode === 'both') {
    drawCurve(
      stats.luma,
      mode === 'luma' ? 'rgba(244, 240, 232, 0.24)' : null,
      'rgba(248, 244, 236, 0.88)',
      1.15
    );
  }

  ctx.restore();
}

/**
 * Draws a cinema-grade Rec.709 Vectorscope from real `img` pixel chroma,
 * complete with SMPTE color target boxes and the 11 o'clock Skin-Tone I-Line.
 */
export function drawRealVectorscope(ctx, img, cx, cy, r, opts = {}) {
  const stats = getPhotoColorStats(img);
  const gain = opts.gain ?? 1.45;
  const progress = clamp01(opts.progress ?? 1);

  ctx.save();

  // Circular precision scope dial
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = opts.bgColor || 'rgba(13, 12, 11, 0.82)';
  ctx.fill();
  ctx.strokeStyle = opts.borderColor || 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Clip inside graticule
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  ctx.clip();

  // Concentric saturation rings & center crosshairs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 0.75;
  for (const frac of [0.33, 0.66, 0.9]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
  ctx.stroke();

  // 11 o'clock Skin-Tone Reference Line (I-Line: ~123 deg CCW from +X -> ~-123 deg in canvas Y-down)
  const iAngle = (-123 * Math.PI) / 180;
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 186, 134, 0.82)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 2.5]);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(iAngle) * r * 0.92, cy + Math.sin(iAngle) * r * 0.92);
  ctx.stroke();
  ctx.setLineDash([]);
  if (r >= 40) {
    ctx.fillStyle = 'rgba(244, 186, 134, 0.88)';
    ctx.font = '600 8px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('I', cx + Math.cos(iAngle) * r * 0.82 - 7, cy + Math.sin(iAngle) * r * 0.82 + 2);
  }
  ctx.restore();

  // 6 Standard Rec.709 SMPTE target markers (R, Mg, B, Cy, G, Yl)
  const targets = [
    { label: 'R',  cb: -0.1146, cr:  0.5000, col: '#f0625d' },
    { label: 'Mg', cb:  0.3854, cr:  0.4542, col: '#df6ce0' },
    { label: 'B',  cb:  0.5000, cr: -0.0458, col: '#5aa6ff' },
    { label: 'Cy', cb:  0.1146, cr: -0.5000, col: '#54d9e8' },
    { label: 'G',  cb: -0.3854, cr: -0.4542, col: '#69db7c' },
    { label: 'Yl', cb: -0.5000, cr:  0.0458, col: '#f2d05a' },
  ];
  const boxHalf = clampNum(r * 0.055, 2.5, 4.5);
  for (const tg of targets) {
    const tx = cx + tg.cb * 1.48 * r;
    const ty = cy - tg.cr * 1.48 * r;
    ctx.strokeStyle = tg.col;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(tx - boxHalf, ty - boxHalf, boxHalf * 2, boxHalf * 2);
    if (r >= 44) {
      ctx.fillStyle = tg.col;
      ctx.font = '600 7.5px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tg.label, cx + tg.cb * 1.72 * r, cy - tg.cr * 1.72 * r);
    }
  }
  ctx.globalAlpha = 1;

  // Real photo chroma scatter cloud
  if (stats && stats.vCells.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const dotR = clampNum(r * 0.032, 1.3, 2.8);
    for (let i = 0; i < stats.vCells.length; i++) {
      const c = stats.vCells[i];
      const px = cx + c.nx * r * gain * progress;
      const py = cy + c.ny * r * gain * progress;
      const dist = Math.hypot(px - cx, py - cy);
      if (dist > r * 0.95) continue;
      const a = clamp01(0.18 + c.density * 0.72);
      ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, dotR * (0.7 + c.density * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

// ── 7. 2.5D Raking Light Sweep Over Real Artwork ─────────────────────────────

function getReliefNormalMap(img) {
  const { iw, ih } = getSourceDims(img);
  if (!iw || !ih) return null;
  const imgId = getImgId(img);
  const hit = lruGet(reliefCache, imgId);
  if (hit) return hit;

  const maxD = 220;
  const scale = Math.min(1, maxD / Math.max(iw, ih));
  const cw = Math.max(24, Math.round(iw * scale));
  const ch = Math.max(24, Math.round(ih * scale));
  const c = makeCanvas(cw, ch);
  if (!c) return null;
  const sctx = c.getContext('2d', { willReadFrequently: true });
  if (!sctx) return null;
  sctx.drawImage(img, 0, 0, cw, ch);

  let data;
  try {
    data = sctx.getImageData(0, 0, cw, ch).data;
  } catch {
    return null;
  }

  // Precompute normalized luminance field & Sobel edge magnitude for fast directional shimmer
  const lum = new Float32Array(cw * ch);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    lum[p] = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  }

  const edgeCanvas = makeCanvas(cw, ch);
  if (!edgeCanvas) return null;
  const ectx = edgeCanvas.getContext('2d');
  const outImg = ectx.createImageData(cw, ch);
  const od = outImg.data;
  for (let y = 1; y < ch - 1; y++) {
    for (let x = 1; x < cw - 1; x++) {
      const idx = y * cw + x;
      const gx = lum[idx + 1] - lum[idx - 1];
      const gy = lum[idx + cw] - lum[idx - cw];
      const mag = clamp01(Math.hypot(gx, gy) * 3.2);
      const o = idx * 4;
      od[o] = 255;
      od[o + 1] = 244;
      od[o + 2] = 222;
      od[o + 3] = clampByte(Math.round(mag * 185));
    }
  }
  ectx.putImageData(outImg, 0, 0);
  return lruSet(reliefCache, imgId, edgeCanvas);
}

/**
 * Casts an interactive 2.5D raking light beam across the real photo `img`,
 * combining peripheral tone falloff, warm/cool specular beam, and relief edge shimmer.
 */
export function drawLightSweep25D(ctx, img, w, h, lx = 0.5, ly = 0.38, opts = {}) {
  const nx = lx > 1 ? clamp01(lx / Math.max(1, w)) : clamp01(lx);
  const ny = ly > 1 ? clamp01(ly / Math.max(1, h)) : clamp01(ly);
  const px = nx * w;
  const py = ny * h;

  let mapper = opts.mapper;
  if (opts.drawBase !== false) {
    mapper = drawPhotoBase(ctx, img, w, h, {
      ...opts,
      vignette: opts.vignette ?? 0.14,
    });
  }

  const radius = opts.radius ?? Math.max(w, h) * 0.62;
  const shadowStrength = clamp01(opts.shadowStrength ?? 0.58);
  const lightIntensity = clamp01(opts.intensity ?? 0.42);
  const tint = opts.color || [255, 232, 194];

  ctx.save();

  // 1. Directional gallery shadow falloff outside the beam
  const darkG = ctx.createRadialGradient(px, py, radius * 0.14, px, py, radius * 1.12);
  darkG.addColorStop(0, 'rgba(0, 0, 0, 0)');
  darkG.addColorStop(0.52, `rgba(10, 9, 8, ${(shadowStrength * 0.34).toFixed(3)})`);
  darkG.addColorStop(1, `rgba(7, 6, 5, ${shadowStrength.toFixed(3)})`);
  ctx.fillStyle = darkG;
  ctx.fillRect(0, 0, w, h);

  // 2. Micro-relief impasto / surface edge highlight caught inside the raking beam
  const relief = opts.relief !== false ? getReliefNormalMap(img) : null;
  if (relief && mapper?.ready) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.72, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = clamp01(lightIntensity * 0.55);
    ctx.drawImage(relief, mapper.rx, mapper.ry, mapper.rw, mapper.rh);
    ctx.restore();
  }

  // 3. Soft directional raking beam glow (screen composite)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beamG = ctx.createRadialGradient(px, py, 0, px, py, radius * 0.78);
  beamG.addColorStop(0, `rgba(${tint[0]},${tint[1]},${tint[2]},${(lightIntensity * 0.75).toFixed(3)})`);
  beamG.addColorStop(0.38, `rgba(${tint[0]},${tint[1]},${tint[2]},${(lightIntensity * 0.24).toFixed(3)})`);
  beamG.addColorStop(1, `rgba(${tint[0]},${tint[1]},${tint[2]},0)`);
  ctx.fillStyle = beamG;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Optional subtle light-origin indicator ring (restrained hairline)
  if (opts.showSourceDot) {
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},0.82)`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},0.45)`;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  ctx.restore();
  return mapper;
}

// ── 8. ARRI / Leica Hairline Composition Analysis Overlays ───────────────────

function hairlineStroke(ctx, drawPathFn, color, lw = 1, dash = null) {
  ctx.save();
  if (dash) ctx.setLineDash(dash);
  // Subtle dark under-stroke guarantees contrast on bright marble & dark shadows alike
  ctx.strokeStyle = 'rgba(10, 9, 8, 0.36)';
  ctx.lineWidth = lw + 1.25;
  ctx.beginPath();
  drawPathFn();
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  drawPathFn();
  ctx.stroke();
  ctx.restore();
}

/**
 * ARRI / Leica hairline editorial composition guides overlaid subtly on top of real imagery.
 * Modes: 'thirds' | 'golden-spiral' | 'headroom' | 'lead-room' | 'gaze-vector' |
 *        'diagonal' | 'triangle' | 'tangent' | 'horizon' | 'frame-in-frame'
 */
export function drawCinemaGuides(ctx, w, h, mode = 'thirds', opts = {}) {
  const b = opts.bounds || { rx: 0, ry: 0, rw: w, rh: h };
  const x0 = b.rx ?? 0;
  const y0 = b.ry ?? 0;
  const bw = b.rw ?? w;
  const bh = b.rh ?? h;

  const alpha = clamp01(opts.alpha ?? 0.82);
  const progress = clamp01(opts.progress ?? 1);
  const lineCol = opts.color || `rgba(246, 240, 224, ${(0.72 * alpha).toFixed(3)})`;
  const accentCol = opts.accentColor || `rgba(236, 188, 98, ${(0.88 * alpha).toFixed(3)})`;
  const lw = opts.lineWidth ?? 0.95;

  ctx.save();

  switch (mode) {
    case 'thirds': {
      const x1 = x0 + bw / 3;
      const x2 = x0 + (bw * 2) / 3;
      const y1 = y0 + bh / 3;
      const y2 = y0 + (bh * 2) / 3;
      hairlineStroke(ctx, () => {
        ctx.moveTo(x1, y0); ctx.lineTo(x1, y0 + bh * progress);
        ctx.moveTo(x2, y0); ctx.lineTo(x2, y0 + bh * progress);
        ctx.moveTo(x0, y1); ctx.lineTo(x0 + bw * progress, y1);
        ctx.moveTo(x0, y2); ctx.lineTo(x0 + bw * progress, y2);
      }, lineCol, lw);

      const pts = [[x1, y1], [x2, y1], [x1, y2], [x2, y2]];
      const focusIdx = opts.focusPoint ?? -1;
      for (let i = 0; i < pts.length; i++) {
        const [px, py] = pts[i];
        const isFocus = i === focusIdx;
        const r = isFocus ? 6.5 : 3.5;
        hairlineStroke(ctx, () => {
          ctx.arc(px, py, r, 0, Math.PI * 2);
        }, isFocus ? accentCol : lineCol, isFocus ? 1.2 : 0.85);
      }
      break;
    }

    case 'golden-spiral': {
      const phi = 1.61803398875;
      let rx = x0;
      let ry = y0;
      let rw = bw;
      let rh = bh;
      const flipX = Boolean(opts.flipX);
      const flipY = Boolean(opts.flipY);

      ctx.save();
      if (flipX || flipY) {
        ctx.translate(flipX ? x0 * 2 + bw : 0, flipY ? y0 * 2 + bh : 0);
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      }

      // Draw nested golden subdivisions + smooth quarter-circle Fibonacci spiral
      const arcs = [];
      const divisions = [];
      for (let step = 0; step < 6; step++) {
        const dir = step % 4;
        if (dir === 0) {
          const sq = rw / phi;
          divisions.push([rx + sq, ry, rx + sq, ry + rh]);
          arcs.push({ cx: rx + sq, cy: ry + rh, r: Math.min(sq, rh), a0: Math.PI, a1: Math.PI * 1.5 });
          rx += sq;
          rw -= sq;
        } else if (dir === 1) {
          const sq = rh / phi;
          divisions.push([rx, ry + sq, rx + rw, ry + sq]);
          arcs.push({ cx: rx, cy: ry + sq, r: Math.min(rw, sq), a0: Math.PI * 1.5, a1: Math.PI * 2 });
          ry += sq;
          rh -= sq;
        } else if (dir === 2) {
          const sq = rw / phi;
          divisions.push([rx + rw - sq, ry, rx + rw - sq, ry + rh]);
          arcs.push({ cx: rx + rw - sq, cy: ry, r: Math.min(sq, rh), a0: 0, a1: Math.PI * 0.5 });
          rw -= sq;
        } else {
          const sq = rh / phi;
          divisions.push([rx, ry + rh - sq, rx + rw, ry + rh - sq]);
          arcs.push({ cx: rx + rw, cy: ry + rh - sq, r: Math.min(rw, sq), a0: Math.PI * 0.5, a1: Math.PI });
          rh -= sq;
        }
      }

      hairlineStroke(ctx, () => {
        for (const [ax, ay, bx, by] of divisions) {
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        }
      }, `rgba(246, 240, 224, ${(0.36 * alpha).toFixed(3)})`, 0.75);

      const maxSteps = Math.max(1, Math.ceil(arcs.length * progress));
      hairlineStroke(ctx, () => {
        for (let i = 0; i < maxSteps; i++) {
          const a = arcs[i];
          const frac = i === maxSteps - 1 ? clamp01(arcs.length * progress - i) : 1;
          const endA = lerpNum(a.a0, a.a1, frac);
          ctx.moveTo(a.cx + Math.cos(a.a0) * a.r, a.cy + Math.sin(a.a0) * a.r);
          ctx.arc(a.cx, a.cy, a.r, a.a0, endA, false);
        }
      }, accentCol, 1.25);

      ctx.restore();
      break;
    }

    case 'headroom': {
      const topR = clampNum(opts.topRatio ?? 0.14, 0.04, 0.35);
      const eyeR = clampNum(opts.eyeRatio ?? 0.33, 0.18, 0.55);
      const topY = y0 + bh * topR;
      const eyeY = y0 + bh * eyeR;

      // Subtle top headroom safety wash
      ctx.fillStyle = `rgba(236, 188, 98, ${(0.10 * alpha).toFixed(3)})`;
      ctx.fillRect(x0, y0, bw, topY - y0);

      hairlineStroke(ctx, () => {
        ctx.moveTo(x0, topY); ctx.lineTo(x0 + bw * progress, topY);
      }, accentCol, lw, [4, 3]);

      hairlineStroke(ctx, () => {
        ctx.moveTo(x0 + bw * 0.08, eyeY); ctx.lineTo(x0 + bw * (0.08 + 0.84 * progress), eyeY);
      }, lineCol, lw);

      // Vertical headroom dimension caliper
      const cx = x0 + bw * (opts.caliperX ?? 0.86);
      hairlineStroke(ctx, () => {
        ctx.moveTo(cx, y0 + 2); ctx.lineTo(cx, topY - 2);
        ctx.moveTo(cx - 4, y0 + 2); ctx.lineTo(cx + 4, y0 + 2);
        ctx.moveTo(cx - 4, topY - 2); ctx.lineTo(cx + 4, topY - 2);
      }, accentCol, 0.9);
      break;
    }

    case 'lead-room': {
      const dir = (opts.dir ?? 1) >= 0 ? 1 : -1; // 1 = looking right, -1 = looking left
      const subjX = x0 + bw * (opts.subjectX ?? (dir > 0 ? 0.34 : 0.66));
      const gazeY = y0 + bh * (opts.gazeY ?? 0.38);
      const targetX = dir > 0 ? x0 + bw * 0.92 : x0 + bw * 0.08;

      // Subject vertical anchor
      hairlineStroke(ctx, () => {
        ctx.moveTo(subjX, y0 + bh * 0.1);
        ctx.lineTo(subjX, y0 + bh * 0.9);
      }, lineCol, lw, [3, 3]);

      // Lead-room directional breath vector
      const endX = lerpNum(subjX, targetX, progress);
      hairlineStroke(ctx, () => {
        ctx.moveTo(subjX, gazeY);
        ctx.lineTo(endX, gazeY);
        if (progress > 0.2) {
          ctx.moveTo(endX - dir * 7, gazeY - 4);
          ctx.lineTo(endX, gazeY);
          ctx.lineTo(endX - dir * 7, gazeY + 4);
        }
      }, accentCol, 1.15);

      // Open negative-space bracket
      const bY = y0 + bh * 0.82;
      hairlineStroke(ctx, () => {
        ctx.moveTo(subjX, bY - 4); ctx.lineTo(subjX, bY);
        ctx.lineTo(targetX, bY); ctx.lineTo(targetX, bY - 4);
      }, lineCol, 0.85);
      break;
    }

    case 'gaze-vector': {
      const from = opts.from || { x: 0.34, y: 0.38 };
      const to = opts.to || { x: 0.76, y: 0.48 };
      const fx = x0 + bw * from.x;
      const fy = y0 + bh * from.y;
      const tx = x0 + bw * to.x;
      const ty = y0 + bh * to.y;
      const ex = lerpNum(fx, tx, progress);
      const ey = lerpNum(fy, ty, progress);

      hairlineStroke(ctx, () => {
        ctx.moveTo(fx, fy);
        ctx.lineTo(ex, ey);
      }, accentCol, 1.1, [4, 3]);

      // Origin iris ring
      hairlineStroke(ctx, () => {
        ctx.arc(fx, fy, 5, 0, Math.PI * 2);
      }, accentCol, 1.0);

      // Target lock reticle
      if (progress > 0.65) {
        hairlineStroke(ctx, () => {
          ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
          ctx.moveTo(tx - 10, ty); ctx.lineTo(tx - 4, ty);
          ctx.moveTo(tx + 4, ty); ctx.lineTo(tx + 10, ty);
          ctx.moveTo(tx, ty - 10); ctx.lineTo(tx, ty - 4);
          ctx.moveTo(tx, ty + 4); ctx.lineTo(tx, ty + 10);
        }, lineCol, 0.9);
      }
      break;
    }

    case 'diagonal': {
      const flip = Boolean(opts.flip);
      const ax = flip ? x0 + bw : x0;
      const ay = y0 + bh;
      const bx = flip ? x0 : x0 + bw;
      const by = y0;

      // Main Baroque diagonal
      hairlineStroke(ctx, () => {
        ctx.moveTo(ax, ay);
        ctx.lineTo(lerpNum(ax, bx, progress), lerpNum(ay, by, progress));
      }, accentCol, 1.1);

      // Reciprocal perpendiculars from opposite corners (dynamic symmetry)
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy || 1;
      const corners = flip
        ? [[x0 + bw, y0], [x0, y0 + bh]]
        : [[x0, y0], [x0 + bw, y0 + bh]];
      hairlineStroke(ctx, () => {
        for (const [cx, cy] of corners) {
          const proj = ((cx - ax) * dx + (cy - ay) * dy) / lenSq;
          const px = ax + proj * dx;
          const py = ay + proj * dy;
          ctx.moveTo(cx, cy);
          ctx.lineTo(lerpNum(cx, px, progress), lerpNum(cy, py, progress));
        }
      }, lineCol, 0.85, [3, 3]);
      break;
    }

    case 'triangle': {
      const pts = opts.points || [
        { x: 0.5, y: 0.16 },
        { x: 0.16, y: 0.88 },
        { x: 0.84, y: 0.88 },
      ];
      const mapped = pts.map((p) => [x0 + bw * p.x, y0 + bh * p.y]);
      hairlineStroke(ctx, () => {
        ctx.moveTo(mapped[0][0], mapped[0][1]);
        ctx.lineTo(mapped[1][0], mapped[1][1]);
        ctx.lineTo(mapped[2][0], mapped[2][1]);
        ctx.closePath();
      }, accentCol, 1.1);

      // Subtle central plumb line
      const midX = (mapped[1][0] + mapped[2][0]) * 0.5;
      const midY = (mapped[1][1] + mapped[2][1]) * 0.5;
      hairlineStroke(ctx, () => {
        ctx.moveTo(mapped[0][0], mapped[0][1]);
        ctx.lineTo(midX, midY);
      }, lineCol, 0.8, [3, 3]);

      for (const [px, py] of mapped) {
        hairlineStroke(ctx, () => {
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        }, accentCol, 1.0);
      }
      break;
    }

    case 'tangent': {
      const pts = opts.points || [
        { x: 0.5, y: 0.04 },
        { x: 0.96, y: 0.52 },
      ];
      const warnCol = opts.warnColor || `rgba(244, 128, 92, ${(0.92 * alpha).toFixed(3)})`;
      for (const pt of pts) {
        const px = x0 + bw * pt.x;
        const py = y0 + bh * pt.y;
        const r = 10 + Math.sin((opts.t ?? 0) * 3.5) * 1.6;
        hairlineStroke(ctx, () => {
          ctx.arc(px, py, r, 0, Math.PI * 2);
        }, warnCol, 1.15, [3, 2]);
        hairlineStroke(ctx, () => {
          ctx.moveTo(px - 4, py - 4); ctx.lineTo(px + 4, py + 4);
          ctx.moveTo(px + 4, py - 4); ctx.lineTo(px - 4, py + 4);
        }, warnCol, 1.0);
      }
      break;
    }

    case 'horizon': {
      const yRatio = clampNum(opts.yRatio ?? 0.38, 0.08, 0.92);
      const tiltRad = ((opts.tiltDeg ?? 0) * Math.PI) / 180;
      const cx = x0 + bw * 0.5;
      const cy = y0 + bh * yRatio;
      const span = bw * 0.46 * progress;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltRad);
      // Leica-style electronic horizon bar with open center reticle
      const gap = 14;
      hairlineStroke(ctx, () => {
        ctx.moveTo(-span, 0); ctx.lineTo(-gap, 0);
        ctx.moveTo(gap, 0); ctx.lineTo(span, 0);
        ctx.moveTo(-gap, -4); ctx.lineTo(-gap, 4);
        ctx.moveTo(gap, -4); ctx.lineTo(gap, 4);
        ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
      }, Math.abs(opts.tiltDeg ?? 0) < 0.8 ? accentCol : lineCol, 1.05);
      ctx.restore();
      break;
    }

    case 'frame-in-frame': {
      const ir = opts.innerRect || { x: 0.16, y: 0.14, w: 0.68, h: 0.72 };
      const ix = x0 + bw * ir.x;
      const iy = y0 + bh * ir.y;
      const iw = bw * ir.w;
      const ih = bh * ir.h;
      const len = Math.min(iw, ih) * 0.16 * progress;

      // Subtle peripheral matte wash outside inner portal
      ctx.save();
      ctx.fillStyle = `rgba(10, 9, 8, ${(0.22 * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.rect(x0, y0, bw, bh);
      ctx.rect(ix, iy, iw, ih);
      ctx.fill('evenodd');
      ctx.restore();

      // Inner portal hairline frame
      hairlineStroke(ctx, () => {
        ctx.rect(ix, iy, iw, ih);
      }, `rgba(246, 240, 224, ${(0.38 * alpha).toFixed(3)})`, 0.75);

      // Crisp ARRI corner brackets
      hairlineStroke(ctx, () => {
        ctx.moveTo(ix, iy + len); ctx.lineTo(ix, iy); ctx.lineTo(ix + len, iy);
        ctx.moveTo(ix + iw - len, iy); ctx.lineTo(ix + iw, iy); ctx.lineTo(ix + iw, iy + len);
        ctx.moveTo(ix, iy + ih - len); ctx.lineTo(ix, iy + ih); ctx.lineTo(ix + len, iy + ih);
        ctx.moveTo(ix + iw - len, iy + ih); ctx.lineTo(ix + iw, iy + ih); ctx.lineTo(ix + iw, iy + ih - len);
      }, accentCol, 1.35);
      break;
    }

    default:
      break;
  }

  ctx.restore();
}
