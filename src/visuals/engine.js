// High-craft 60fps Canvas / SVG visual engine core for Yihui Atlas.
// Handles HiDPI scaling, ResizeObserver, reference image caching, easing/spring math,
// crisp editorial HUD helpers, clean lifecycle teardown, and v4 art primitives re-export.

export * from './art_primitives.js';
export * from './photo_fx.js';

const imgCache = new Map();

export function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (imgCache.has(url)) return imgCache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imgCache.set(url, p);
  return p;
}

export function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t) {
  t = clamp(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t) {
  t = clamp(t);
  return 1 - Math.pow(1 - t, 3);
}

export function easeInCubic(t) {
  t = clamp(t);
  return t * t * t;
}

export function easeOutBack(t, s = 1.70158) {
  t = clamp(t);
  return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
}

// Damped harmonic spring: 0 -> 1 with natural overshoot & settle
export function springEval(t, stiffness = 180, damping = 12) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness);
  const zeta = damping / (2 * w0);
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

export function roundRect(ctx, x, y, w, h, r) {
  const safeW = Math.max(0, w);
  const safeH = Math.max(0, h);
  const rad = typeof r === 'number'
    ? Math.max(0, Math.min(r, safeW / 2, safeH / 2))
    : Array.isArray(r)
      ? r.map((v) => Math.max(0, Math.min(v, safeW / 2, safeH / 2)))
      : 0;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, safeW, safeH, rad);
  } else {
    const rr = typeof rad === 'number' ? rad : 0;
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + safeW, y, x + safeW, y + safeH, rr);
    ctx.arcTo(x + safeW, y + safeH, x, y + safeH, rr);
    ctx.arcTo(x, y + safeH, x, y, rr);
    ctx.arcTo(x, y, x + safeW, y, rr);
    ctx.closePath();
  }
}

// Draw image with cover or contain fit inside target rect (dx, dy, dw, dh),
// optionally cropping a normalized source rect {sx, sy, sw, sh} in 0..1.
export function drawImageFit(ctx, img, dx, dy, dw, dh, opts = {}) {
  if (!img) return;
  const iw = img.naturalWidth || img.width || 0;
  const ih = img.naturalHeight || img.height || 0;
  if (!iw || !ih) return;
  const sx = (opts.sx ?? 0) * iw;
  const sy = (opts.sy ?? 0) * ih;
  const sw = (opts.sw ?? 1) * iw;
  const sh = (opts.sh ?? 1) * ih;
  const fit = opts.fit || 'cover';
  const srcRatio = sw / sh;
  const dstRatio = dw / dh;

  let rw = dw, rh = dh, rx = dx, ry = dy;
  if (fit === 'contain') {
    if (srcRatio > dstRatio) {
      rh = dw / srcRatio;
      ry = dy + (dh - rh) / 2;
    } else {
      rw = dh * srcRatio;
      rx = dx + (dw - rw) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, rx, ry, rw, rh);
  } else {
    // cover: crop source to match destination aspect ratio
    let csx = sx, csy = sy, csw = sw, csh = sh;
    if (srcRatio > dstRatio) {
      csw = sh * dstRatio;
      csx = sx + (sw - csw) * (opts.alignX ?? 0.5);
    } else {
      csh = sw / dstRatio;
      csy = sy + (sh - csh) * (opts.alignY ?? 0.5);
    }
    ctx.drawImage(img, csx, csy, csw, csh, dx, dy, dw, dh);
  }
}

// Editorial bottom-left telemetry pill (never overlaps bottom-right .visual-tabs)
export function drawBadge(ctx, text, w, h, dark = true) {
  if (!text) return;
  ctx.save();
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const tw = ctx.measureText(text).width;
  const padX = 8, bh = 20;
  const bx = 10, by = h - bh - 10;
  roundRect(ctx, bx, by, tw + padX * 2, bh, 6);
  ctx.fillStyle = dark ? 'rgba(18, 17, 15, 0.72)' : 'rgba(246, 243, 236, 0.88)';
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(28, 26, 23, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = dark ? 'rgba(245, 242, 235, 0.88)' : 'rgba(28, 26, 23, 0.78)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + padX, by + bh / 2 + 0.5);
  ctx.restore();
}

// Mounts a 60fps HiDPI canvas loop inside `container`.
// `drawFn(ctx, w, h, t, state)` is called every frame (t = elapsed seconds).
// `state` includes { img, pointer: { x, y, down, inside }, clickCount, isCard }.
export function mountCanvas(container, refImgUrl, drawFn, opts = {}) {
  if (!container) return () => {};
  const canvas = container.querySelector('canvas.vcanvas');
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCard = !!container.closest('.term-card');
  const state = {
    img: null,
    pointer: { x: 0.5, y: 0.5, down: false, inside: false },
    clickCount: 0,
    isCard,
    custom: {},
  };

  let rafId = 0;
  let running = !isCard && !reduced;
  let disposed = false;
  let startTime = performance.now();
  let lastT = running ? 0 : (opts.staticTime ?? 1.2);
  let w = 320, h = 200;

  function resize() {
    const rect = container.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    w = Math.round(rect.width);
    h = Math.round(rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderFrame(lastT);
  }

  function renderFrame(t) {
    if (disposed || w < 4 || h < 4) return;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    try {
      drawFn(ctx, w, h, t, state);
    } catch (e) {
      // Never crash the app UI if a single frame throws
    }
    ctx.restore();
  }

  function loop(now) {
    if (disposed || !running) return;
    lastT = (now - startTime) / 1000;
    renderFrame(lastT);
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (disposed || running || reduced) return;
    running = true;
    startTime = performance.now() - lastT * 1000;
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  // Pointer interactivity (hover/scrub/click)
  const onPointerMove = (e) => {
    const r = canvas.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      state.pointer.x = clamp((e.clientX - r.left) / r.width);
      state.pointer.y = clamp((e.clientY - r.top) / r.height);
      state.pointer.inside = true;
      if (!running) renderFrame(lastT);
    }
  };
  const onPointerLeave = () => {
    state.pointer.inside = false;
    state.pointer.down = false;
    if (reduced) renderFrame(lastT);
  };
  const onPointerDown = (e) => {
    state.pointer.down = true;
    state.clickCount++;
    onPointerMove(e);
  };
  const onPointerUp = () => {
    state.pointer.down = false;
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  // For cards in the grid, animate on hover to keep CPU cool
  const cardEl = isCard ? container.closest('.term-card') : null;
  const onCardEnter = () => start();
  const onCardLeave = () => stop();
  if (cardEl) {
    cardEl.addEventListener('mouseenter', onCardEnter);
    cardEl.addEventListener('mouseleave', onCardLeave);
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(container);

  if (refImgUrl) {
    loadImage(refImgUrl).then((img) => {
      if (disposed) return;
      state.img = img;
      renderFrame(lastT);
    });
  }

  resize();
  if (running) rafId = requestAnimationFrame(loop);

  return () => {
    disposed = true;
    stop();
    if (ro) ro.disconnect();
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    if (cardEl) {
      cardEl.removeEventListener('mouseenter', onCardEnter);
      cardEl.removeEventListener('mouseleave', onCardLeave);
    }
  };
}
