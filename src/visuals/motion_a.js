// Motion Visual Demos (Part A) — 8 high-craft 60fps Canvas demos for Yihui Atlas.


import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  springEval,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';
import interpolateZoom from './vendor/d3-zoom-interpolator.js';
import bezier from './vendor/bezier-easing.js';
import interpolateBasis from './vendor/d3-basis.js';

// Muybridge, Animal Locomotion, Plate 163 (1887): 12 ground-aligned lateral frames (6×2).
// Phase 1 (u 0..0.46 -> F01..F04): ease-out deceleration holding the deep crouch & backward arm draw.
// Phase 2 (u 0.46..0.78 -> F04..F08): snappy launch burst through takeoff and airborne apex.
// Phase 3 (u 0.78..1.00 -> F08..F12): smooth landing absorption and recovery.
const ANTICIPATE_EASE = bezier(0.25, 0.80, 0.42, 1.0);
const LAUNCH_EASE = bezier(0.56, 0.0, 0.18, 1.0);
const SETTLE_EASE = bezier(0.22, 0.55, 0.45, 1.0);

// Measured directly from Plate 163's 12 aligned cells (normalized to cell width/height):
// Horizontal wrist offset relative to shoulder (negative = drawn back opposite to jump).
const PLATE163_ARM_SWING = [0.31, 0.01, -0.34, -0.42, 0.27, 0.29, 0.28, 0.42, 0.34, 0.46, 0.37, 0.37];
// Vertical shoulder position from top of cell (0.17 standing -> 0.48 peak crouch -> 0.25 apex).
const PLATE163_SHOULDER_Y = [0.17, 0.21, 0.34, 0.48, 0.41, 0.28, 0.25, 0.33, 0.48, 0.62, 0.56, 0.44];
const armSwingBasis = interpolateBasis(PLATE163_ARM_SWING);
const shoulderYBasis = interpolateBasis(PLATE163_SHOULDER_Y);

function anticipationFramePos(u) {
  u = clamp(u, 0, 1);
  if (u <= 0.46) return 3 * ANTICIPATE_EASE(u / 0.46);
  if (u <= 0.78) return 3 + 4 * LAUNCH_EASE((u - 0.46) / 0.32);
  return 7 + 4 * SETTLE_EASE((u - 0.78) / 0.22);
}

// Exact 1D cubic-bezier solver for CSS timing functions (e.g., ease-in-out: 0.42, 0, 0.58, 1)
function sampleBezier(a, b, t) {
  const mt = 1 - t;
  return 3 * mt * mt * t * a + 3 * mt * t * t * b + t * t * t;
}

function sampleBezierDeriv(a, b, t) {
  const mt = 1 - t;
  return 3 * mt * mt * a + 6 * mt * t * (b - a) + 3 * t * t * (1 - b);
}

function evalCubicBezier(x1, y1, x2, y2, x) {
  x = clamp(x, 0, 1);
  if (x <= 0) return { y: 0, slope: 0 };
  if (x >= 1) return { y: 1, slope: 0 };
  let t = x;
  for (let i = 0; i < 6; i++) {
    const cx = sampleBezier(x1, x2, t) - x;
    const dx = sampleBezierDeriv(x1, x2, t);
    if (Math.abs(dx) < 1e-6) break;
    t = clamp(t - cx / dx, 0, 1);
  }
  const y = sampleBezier(y1, y2, t);
  const dx = Math.max(sampleBezierDeriv(x1, x2, t), 1e-4);
  const dy = sampleBezierDeriv(y1, y2, t);
  return { y, slope: dy / dx };
}

function lerpColor(c1, c2, t) {
  t = clamp(t);
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r},${g},${b})`;
}

// Crisp vector pointer cursor for micro-interaction demos
function drawCursor(ctx, x, y, scale = 1, pressed = false) {
  ctx.save();
  ctx.translate(x, y);
  const s = scale * (pressed ? 0.9 : 1);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 15);
  ctx.lineTo(3.6, 11.8);
  ctx.lineTo(6.6, 17.6);
  ctx.lineTo(9.2, 16.3);
  ctx.lineTo(6.2, 10.6);
  ctx.lineTo(11.2, 10.4);
  ctx.closePath();
  ctx.fillStyle = '#18181b';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

// The plot and the traveller use the same displacement, including overshoot.
function drawTravel(ctx, w, h, t, state, spring) {
  const pos = spring ? u => springEval(1.25 * u, 180, 9)
    : u => evalCubicBezier(.42, 0, .58, 1, u).y;
  const u = state.isCleanThumb ? (spring ? .2 : .62) : state.pointer.inside
    ? clamp((state.pointer.x - .1) / .8) : clamp((t % 3.2) / 2.65);
  const x = p => w * (.1 + .8 * p);
  const y = p => h * (.65 - (spring ? .39 : .51) * p);
  const track = p => w * (.1 + (spring ? .57 : .8) * p);
  const ink = '#155957', accent = '#c55731';
  ctx.save();
  ctx.fillStyle = '#faf6ed';
  ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#dad5c8';
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    ctx.moveTo(x(i / 8), h * .09);
    ctx.lineTo(x(i / 8), y(0));
  }
  for (const v of [0, .5, 1]) {
    ctx.moveTo(x(0), y(v)); ctx.lineTo(x(1), y(v));
  }
  ctx.moveTo(x(0), h * .83); ctx.lineTo(x(1), h * .83);
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x(0), y(1)); ctx.lineTo(x(1), y(1));
  ctx.moveTo(track(1), h * .75); ctx.lineTo(track(1), h * .91);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = Math.max(2, w / 125);
  ctx.lineCap = 'round';
  for (const end of [1, u]) {
    ctx.strokeStyle = end === u ? ink : '#a1bab2';
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const p = end * i / 120;
      ctx.lineTo(x(p), y(pos(p)));
    }
    ctx.stroke();
  }
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.arc(x(u), y(pos(u)), h * .029, 0, Math.PI * 2); ctx.fill();
  // Equal time samples make acceleration visible even on a still cover.
  for (let i = 0; i <= 12; i++) {
    ctx.fillStyle = '#15595766';
    ctx.beginPath(); ctx.arc(track(pos(i / 12)), h * .83, h * .012, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = ink;
  roundRect(ctx, track(pos(u)) - w * .047, h * .776, w * .094, h * .108, h * .022);
  ctx.fill();
  ctx.restore();
}

export const DEMOS = {
  'ease-in-out': (ctx, w, h, t, state) => drawTravel(ctx, w, h, t, state, false),
  'overshoot-spring': (ctx, w, h, t, state) => drawTravel(ctx, w, h, t, state, true),
  'stagger': (ctx, w, h, t, state) => {
    const u = state.isCleanThumb ? .67 : state.pointer.inside
      ? clamp((state.pointer.x - .08) / .84) : clamp((t % 3.4) / 2.6);
    ctx.save();
    ctx.fillStyle = '#f6f0e3'; ctx.fillRect(0, 0, w, h);
    const colors = ['#19484c', '#ad462d', '#47716a', '#b18e52'];
    colors.forEach((color, i) => {
      const p = easeInOutCubic(clamp((u - i * .19) / .43));
      const size = w * .185, left = w * (.08 + i * .218);
      const top = h * (.45 - .27 * p);
      ctx.fillStyle = '#ded6c5';
      roundRect(ctx, left, h * .18, size, size, 4); ctx.fill();
      ctx.save();
      ctx.globalAlpha = p;
      roundRect(ctx, left, top, size, size, 4); ctx.clip();
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = '#fff2d6'; ctx.lineWidth = size * .025;
      for (let k = 0; k < 8; k++) {
        ctx.beginPath(); ctx.arc(left + size * (.25 + i * .18), top + size * .75,
          size * (.12 + k * .09), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      const start = w * (.08 + .84 * i * .19), row = h * (.67 + i * .066);
      ctx.fillStyle = '#ded6c5'; ctx.fillRect(start, row, w * .84 * .43, h * .024);
      ctx.fillStyle = color; ctx.fillRect(start, row, w * .84 * clamp(u - i * .19, 0, .43), h * .024);
    });
    ctx.fillStyle = '#342e28'; ctx.fillRect(w * (.08 + .84 * u), h * .63, 1.5, h * .3);
    ctx.restore();
  },

  // The same canvas image travels from its catalogue slot to the lightbox.
  'shared-element-transition': (ctx, w, h, t, { img, pointer }) => {
    ctx.fillStyle = '#eee7d8'; ctx.fillRect(0, 0, w, h);
    if (!img?.naturalWidth) return;
    const u = t % 5.4;
    const p = pointer.inside ? pointer.x : smoothstep(.55, 2.15, u) - smoothstep(3.35, 4.95, u);
    // Catalogue crops in the 340 × 420 study's coordinates.
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const unit = ih / 420, fishX = iw * 154 / 340, fishY = unit * 127;
    const tileH = Math.min(h * .62, w * .39), tileW = tileH * .64;
    const step = tileW * 1.12, cx = w / 2, cy = h / 2, rowY = h * .55;
    const margin = cx - step - tileW / 2;
    ctx.save();
    if (p < 1) {
      ctx.fillStyle = '#51483d';
      ctx.font = '600 ' + Math.max(10, tileH * .095) + 'px Georgia,serif';
      ctx.fillText('CHARDIN', margin, h * .163);
      ctx.textAlign = 'right';
      ctx.font = 'italic ' + Math.max(10, tileH * .095) + 'px Georgia,serif';
      ctx.fillText('Nature morte', w - margin, h * .163);
      const detail = (x, y, height, center) => {
        const sh = unit * height, sw = sh * tileW / tileH;
        ctx.drawImage(img, iw * x / 340 - sw / 2, unit * y - sh / 2, sw, sh,
          center - tileW / 2, rowY - tileH / 2, tileW, tileH);
      };
      detail(65, 260, 180, cx);
      detail(240, 236, 200, cx + step);
    }
    ctx.globalAlpha = p; ctx.fillStyle = '#171a19'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;

    // D3 views describe the screen centre and width relative to the hanging fish.
    const start = tileH / (240 * unit), fit = Math.min(w * .9 / iw, h * .9 / ih);
    const [vx, vy, span] = interpolateZoom(
      [step / start, (cy - rowY) / start, w / start],
      [iw / 2 - fishX, ih / 2 - fishY, w / fit]
    )(p);
    const scale = w / span;
    const sx = (fishX - tileW / (2 * start)) * (1 - p);
    const sy = (fishY - tileH / (2 * start)) * (1 - p);
    const sw = lerp(tileW / start, iw, p), sh = lerp(tileH / start, ih, p);
    ctx.shadowColor = '#17120b77'; ctx.shadowBlur = 12*p; ctx.shadowOffsetY = 5*p;
    ctx.drawImage(img, sx, sy, sw, sh,
      cx + (sx - fishX - vx) * scale, cy + (sy - fishY - vy) * scale, sw * scale, sh * scale);
    ctx.restore();
  },

  // 5. SKELETON SCREEN — MUI 3-column video grid with shimmer sweep -> zero-CLS content reveal
  'skeleton-screen': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Clean MUI paper-white backdrop
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 0, w, h);

    // Cycle: 0..2.6s shimmer loading, 2.6..4.8s loaded cards, 4.8..5.4s fade back
    const cycle = 5.4;
    const ct = t % cycle;
    const manual = state.pointer.inside;
    const revealGlobal = manual
      ? smoothstep(0.35, 0.72, state.pointer.x)
      : ct < 2.4
        ? 0
        : ct < 3.1
          ? smoothstep(2.4, 3.1, ct)
          : ct < 4.7
            ? 1
            : 1 - smoothstep(4.7, 5.25, ct);

    // 3-column MUI layout geometry
    const padX = compact ? 14 : 24;
    const padTop = compact ? 16 : 26;
    const gap = compact ? 8 : 12;
    const cardW = (w - padX * 2 - gap * 2) / 3;
    const thumbH = Math.min(cardW * 0.92, h * (compact ? 0.46 : 0.48));
    const bar1Y = padTop + thumbH + (compact ? 8 : 12);
    const bar1H = compact ? 8 : 11;
    const bar2Y = bar1Y + bar1H + (compact ? 6 : 8);
    const bar2H = compact ? 8 : 11;

    // Loaded card editorial presets (zero layout shift!)
    const cards = [
      {
        bg1: '#1e3a5f',
        bg2: '#3b82f6',
        accent: '#93c5fd',
        dur: '04:12',
        title: 'Motion Curves 101',
        sub: 'Design Lab · 24K',
      },
      {
        bg1: '#3b1d4a',
        bg2: '#c026d3',
        accent: '#f0abfc',
        dur: '08:45',
        title: 'Spring Physics UI',
        sub: 'Craft Studio · 18K',
      },
      {
        bg1: '#143d32',
        bg2: '#10b981',
        accent: '#6ee7b7',
        dur: '03:28',
        title: 'Layout Transitions',
        sub: 'UI Weekly · 31K',
      },
    ];

    // Shimmer wave position sweeping left -> right
    const shimmerPhase = ((t * 0.85) % 1.45) - 0.22;
    const shimmerX = shimmerPhase * w;
    const shimmerW = w * 0.28;

    for (let i = 0; i < 3; i++) {
      const cx = padX + i * (cardW + gap);
      const localReveal = manual
        ? revealGlobal
        : clamp((revealGlobal - i * 0.14) / 0.72, 0, 1);

      // --- 1) SKELETON LAYER (crisp editorial warm-stone placeholders) ---
      if (localReveal < 0.99) {
        ctx.save();
        ctx.globalAlpha = 1 - localReveal;

        // Thumbnail stone rect with hairline border
        roundRect(ctx, cx, padTop, cardW, thumbH, 5);
        ctx.fillStyle = '#cbc4b8';
        ctx.fill();
        ctx.strokeStyle = 'rgba(28, 26, 23, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Line 1 (full width rounded bar)
        roundRect(ctx, cx, bar1Y, cardW, bar1H, 4);
        ctx.fillStyle = '#d3cdc2';
        ctx.fill();

        // Line 2 (60% width rounded bar)
        roundRect(ctx, cx, bar2Y, cardW * 0.6, bar2H, 4);
        ctx.fillStyle = '#dad4ca';
        ctx.fill();

        // Clip to the 3 skeleton shapes & paint angled shimmer wave
        ctx.beginPath();
        roundRect(ctx, cx, padTop, cardW, thumbH, 3);
        ctx.clip();
        const sg = ctx.createLinearGradient(shimmerX - shimmerW, padTop, shimmerX + shimmerW, padTop + thumbH * 0.35);
        sg.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sg.addColorStop(0.5, 'rgba(255, 255, 255, 0.68)');
        sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(cx, padTop, cardW, thumbH);
        ctx.restore();

        // Shimmer on text bars too
        ctx.save();
        ctx.globalAlpha = 1 - localReveal;
        const sgBar = ctx.createLinearGradient(shimmerX - shimmerW, 0, shimmerX + shimmerW, 0);
        sgBar.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sgBar.addColorStop(0.5, 'rgba(255, 255, 255, 0.72)');
        sgBar.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sgBar;
        roundRect(ctx, cx, bar1Y, cardW, bar1H, 4);
        ctx.fill();
        roundRect(ctx, cx, bar2Y, cardW * 0.6, bar2H, 4);
        ctx.fill();
        ctx.restore();
      }

      // --- 2) LOADED LAYER (exact same bounding boxes -> CLS 0.00) ---
      if (localReveal > 0.01) {
        const c = cards[i];
        ctx.save();
        ctx.globalAlpha = localReveal;

        // Thumbnail rich gradient artwork
        roundRect(ctx, cx, padTop, cardW, thumbH, 4);
        const tg = ctx.createLinearGradient(cx, padTop, cx + cardW, padTop + thumbH);
        tg.addColorStop(0, c.bg1);
        tg.addColorStop(1, c.bg2);
        ctx.fillStyle = tg;
        ctx.fill();

        // Minimal geometric visual inside thumbnail
        ctx.save();
        roundRect(ctx, cx, padTop, cardW, thumbH, 4);
        ctx.clip();
        ctx.fillStyle = c.accent;
        ctx.globalAlpha = localReveal * 0.25;
        ctx.beginPath();
        ctx.arc(cx + cardW * 0.75, padTop + thumbH * 0.3, cardW * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = localReveal * 0.85;
        // Center play triangle
        const pcx = cx + cardW / 2;
        const pcy = padTop + thumbH / 2;
        const pr = compact ? 7 : 10;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.moveTo(pcx - pr * 0.35, pcy - pr * 0.52);
        ctx.lineTo(pcx + pr * 0.62, pcy);
        ctx.lineTo(pcx - pr * 0.35, pcy + pr * 0.52);
        ctx.closePath();
        ctx.fill();

        // Duration pill
        if (!compact) {
          roundRect(ctx, cx + cardW - 32, padTop + thumbH - 16, 28, 12, 3);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '600 7.5px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(c.dur, cx + cardW - 18, padTop + thumbH - 10);
        }
        ctx.restore();

        // Title & subtitle aligned 1:1 with the skeleton bars
        ctx.fillStyle = '#18181b';
        ctx.font = `600 ${compact ? 7.5 : 9.5}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(compact ? c.title.slice(0, 10) : c.title, cx + 1, bar1Y + bar1H / 2);

        ctx.fillStyle = '#71717a';
        ctx.font = `500 ${compact ? 6.5 : 8}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(compact ? c.sub.slice(0, 9) : c.sub, cx + 1, bar2Y + bar2H / 2);

        ctx.restore();
      }
    }

    const phaseText = revealGlobal < 0.5 ? 'Shimmer Loading…' : 'Loaded (CLS 0.00)';
    if (!state.isCleanThumb) drawBadge(ctx, `Skeleton · ${phaseText}`, w, h, false);
  },

  // Muybridge Plate 163 (1887): 12 lateral frames of a standing broad jump.
  // Locked camera framing; bezier-easing paces crouch hold -> explosive launch;
  // d3-interpolate basis spline plots the measured backward-to-forward arm drive.
  'anticipation': (ctx, w, h, t, state) => {
    const { img } = state;
    ctx.fillStyle = '#1d1a16';
    ctx.fillRect(0, 0, w, h);
    if (!img?.naturalWidth) return;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (iw !== 1680 || ih !== 736) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'contain' });
      return;
    }

    const compact = w < 320;
    const period = 3.6;
    const u = state.isCleanThumb ? 0.34 : state.pointer.inside ? clamp(state.pointer.x, 0, 1) : (t % period) / period;
    const framePos = anticipationFramePos(u);
    const frameIdx = Math.max(0, Math.min(11, Math.round(framePos)));
    const phase = frameIdx <= 3 ? 0 : frameIdx <= 7 ? 1 : 2;
    const phaseColor = phase === 0 ? '#df7a52' : phase === 1 ? '#7bc2a2' : '#b7ab96';

    const pad = compact ? 7 : 12;
    const gap = compact ? 7 : 12;
    const barH = compact ? 22 : 28;
    const topH = h - barH - pad * 2;
    const cellAspect = 280 / 368;
    const stageW = Math.min(Math.round(topH * cellAspect), Math.round(w * 0.43));
    const stageH = Math.min(topH, Math.round(stageW / cellAspect));
    const stageX = pad;
    const stageY = pad + Math.round((topH - stageH) / 2);

    const drawCell = (idx, dx, dy, dw, dh) => {
      const col = idx % 6, row = Math.floor(idx / 6);
      const inset = 0.004;
      ctx.drawImage(
        img,
        (col + inset) * 280, (row + inset) * 368, (1 - 2 * inset) * 280, (1 - 2 * inset) * 368,
        dx, dy, dw, dh
      );
    };

    ctx.save();
    // 1. Main locked-camera stage showing the live real Muybridge photograph
    roundRect(ctx, stageX, stageY, stageW, stageH, 4);
    ctx.save();
    ctx.clip();
    drawCell(frameIdx, stageX, stageY, stageW, stageH);

    // Subtle standing-shoulder reference tick & live crouch depth indicator on left margin
    const standY = stageY + PLATE163_SHOULDER_Y[0] * stageH;
    const curY = stageY + shoulderYBasis(framePos / 11) * stageH;
    ctx.strokeStyle = 'rgba(247, 238, 215, 0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(stageX + 2, standY);
    ctx.lineTo(stageX + (compact ? 14 : 22), standY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = phaseColor;
    ctx.lineWidth = compact ? 1.5 : 2;
    ctx.beginPath();
    ctx.moveTo(stageX + 5, standY);
    ctx.lineTo(stageX + 5, curY);
    ctx.stroke();
    ctx.fillStyle = phaseColor;
    ctx.beginPath();
    ctx.arc(stageX + 5, curY, compact ? 2.2 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    roundRect(ctx, stageX, stageY, stageW, stageH, 4);
    ctx.strokeStyle = phaseColor;
    ctx.lineWidth = compact ? 1.2 : 1.6;
    ctx.stroke();

    // 2. Right study panel: 3 real keyframe anchors (top) + measured B-spline curve (bottom)
    const rightX = stageX + stageW + gap;
    const rightW = w - rightX - pad;
    const stripGap = compact ? 4 : 7;
    const keyW = Math.floor((rightW - stripGap * 2) / 3);
    const keyH = Math.min(Math.round(keyW / cellAspect), Math.round(topH * 0.50));
    const keyWFit = Math.round(keyH * cellAspect);
    const keysTotalW = keyWFit * 3 + stripGap * 2;
    const keysStartX = rightX + Math.round((rightW - keysTotalW) / 2);
    const keyDefs = [
      { idx: 0, label: '01 起势', match: frameIdx <= 1, color: '#c4b8a2' },
      { idx: 3, label: '04 预备', match: frameIdx >= 2 && frameIdx <= 3, color: '#df7a52' },
      { idx: 6, label: '07 腾空', match: frameIdx >= 4 && frameIdx <= 7, color: '#7bc2a2' },
    ];
    for (let k = 0; k < 3; k++) {
      const kd = keyDefs[k];
      const kx = keysStartX + k * (keyWFit + stripGap);
      const ky = stageY;
      ctx.save();
      roundRect(ctx, kx, ky, keyWFit, keyH, 3);
      ctx.clip();
      drawCell(kd.idx, kx, ky, keyWFit, keyH);
      if (!kd.match) {
        ctx.fillStyle = 'rgba(20, 17, 13, 0.44)';
        ctx.fillRect(kx, ky, keyWFit, keyH);
      }
      if (!compact) {
        ctx.fillStyle = 'rgba(20, 17, 13, 0.72)';
        ctx.fillRect(kx, ky + keyH - 15, keyWFit, 15);
        ctx.fillStyle = kd.match ? kd.color : '#cfc5b4';
        ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(kd.label, kx + keyWFit / 2, ky + keyH - 7.5);
      }
      ctx.restore();
      roundRect(ctx, kx, ky, keyWFit, keyH, 3);
      ctx.strokeStyle = kd.match ? kd.color : 'rgba(240, 232, 214, 0.18)';
      ctx.lineWidth = kd.match ? 1.5 : 1;
      ctx.stroke();
    }

    // 3. Measured B-spline arm-swing curve (negative trough = anticipation wind-up, positive = main action)
    const plotY = stageY + keyH + (compact ? 6 : 10);
    const plotH = Math.max(28, stageY + stageH - plotY);
    roundRect(ctx, rightX, plotY, rightW, plotH, 4);
    ctx.fillStyle = '#25211c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 232, 214, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const px0 = rightX + (compact ? 6 : 10);
    const px1 = rightX + rightW - (compact ? 6 : 10);
    const pyTop = plotY + (compact ? 7 : 14);
    const pyBot = plotY + plotH - (compact ? 6 : 12);
    const valToY = (v) => lerp(pyBot, pyTop, (v + 0.5) / 1.05);
    const zeroY = valToY(0);
    const uToX = (p) => lerp(px0, px1, p);

    // Phase boundary vertical hairlines (u = 0.46 launch, u = 0.78 settle)
    ctx.strokeStyle = 'rgba(240, 232, 214, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(uToX(0.46), plotY + 3); ctx.lineTo(uToX(0.46), plotY + plotH - 3);
    ctx.moveTo(uToX(0.78), plotY + 3); ctx.lineTo(uToX(0.78), plotY + plotH - 3);
    ctx.stroke();

    // Dashed zero baseline (arms vertical)
    ctx.strokeStyle = 'rgba(240, 232, 214, 0.34)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px0, zeroY);
    ctx.lineTo(px1, zeroY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shaded negative anticipation trough (< 0) and positive forward drive (> 0)
    const SAMPLES = 80;
    const pts = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const p = i / SAMPLES;
      const v = armSwingBasis(anticipationFramePos(p) / 11);
      pts.push([uToX(p), valToY(v), v]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(px0, zeroY, px1 - px0, plotY + plotH - zeroY);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(px0, zeroY);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(px1, zeroY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(223, 122, 82, 0.28)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(px0, plotY, px1 - px0, zeroY - plotY);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(px0, zeroY);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(px1, zeroY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(123, 194, 162, 0.18)';
    ctx.fill();
    ctx.restore();

    // Stroke continuous B-spline trajectory
    ctx.strokeStyle = '#ece2cc';
    ctx.lineWidth = compact ? 1.4 : 1.8;
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();

    // Live playhead & dot
    const curVal = armSwingBasis(framePos / 11);
    const curX = uToX(u), curPlotY = valToY(curVal);
    ctx.strokeStyle = phaseColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(curX, plotY + 2);
    ctx.lineTo(curX, plotY + plotH - 2);
    ctx.stroke();
    ctx.fillStyle = phaseColor;
    ctx.beginPath();
    ctx.arc(curX, curPlotY, compact ? 2.6 : 3.4, 0, Math.PI * 2);
    ctx.fill();

    if (!compact) {
      ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, sans-serif';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(123, 194, 162, 0.88)';
      ctx.fillText('前摆爆发 +', px0 + 2, plotY + 4);
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(223, 122, 82, 0.92)';
      ctx.fillText('后摆蓄力 −', px0 + 2, plotY + plotH - 3);
    }

    // 4. Bottom 12-frame phase bar
    const barY = h - barH;
    ctx.fillStyle = '#15120f';
    ctx.fillRect(0, barY, w, barH);
    const labelReserve = compact ? 48 : 96;
    const trackX = pad;
    const trackW = w - pad * 2 - labelReserve;
    const segGap = compact ? 2 : 3;
    const segW = (trackW - segGap * 11) / 12;
    const segH = compact ? 6 : 8;
    const segY = barY + (barH - segH) / 2;
    for (let i = 0; i < 12; i++) {
      const sx = trackX + i * (segW + segGap);
      const isAct = i === frameIdx;
      const baseCol = i <= 3 ? '#945136' : i <= 7 ? '#4a7d67' : '#655e53';
      ctx.fillStyle = isAct ? '#fff3d4' : baseCol;
      ctx.fillRect(sx, isAct ? segY - 1.5 : segY, segW, isAct ? segH + 3 : segH);
    }

    const fLabel = 'F' + String(frameIdx + 1).padStart(2, '0') + '/12';
    const phaseText = compact ? fLabel : fLabel + (phase === 0 ? ' 预备' : phase === 1 ? ' 爆发' : ' 缓冲');
    ctx.font = compact ? '600 9.5px ui-monospace, monospace' : '600 10.5px ui-monospace, monospace';
    ctx.fillStyle = phaseColor;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(phaseText, w - pad, barY + barH / 2 + 0.5);
    ctx.restore();
  },

  // 7. MICRO-INTERACTION — Bootstrap Switch (OFF grey left <-> ON blue right) with pointer tap, squash & ripple
  'micro-interaction': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Clean warm-white UI canvas
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 0, w, h);

    // Support direct click toggling OR automatic 3.8s tactile demo loop
    const custom = state.custom;
    if (custom.lastClick === undefined) {
      custom.lastClick = state.clickCount;
    }
    if (custom.lastClick !== state.clickCount) {
      custom.lastClick = state.clickCount;
      custom.manualMode = true;
      custom.on = !custom.on;
      custom.toggleT = t;
    }

    let isOn = false;
    let pressDepth = 0;
    let rippleAge = 99;
    let springP = 0;
    let cursorX = w * 0.65;
    let cursorY = h * 0.72;
    const showCursor = !state.isCleanThumb && !custom.manualMode;

    const swW = compact ? 86 : 126;
    const swH = compact ? 44 : 62;
    const swX = (w - swW) / 2;
    const swY = (h - swH) / 2 - (compact ? 4 : 6);
    const swCX = swX + swW / 2;
    const swCY = swY + swH / 2;

    if (custom.manualMode) {
      const dt = Math.max(0, t - (custom.toggleT || 0));
      isOn = custom.on;
      const sp = springEval(dt, 280, 18);
      springP = isOn ? sp : 1 - sp;
      rippleAge = dt;
      pressDepth = state.pointer.down ? 1 : dt < 0.09 ? 1 - dt / 0.09 : 0;
    } else {
      // Auto-loop: 0..1.9s toggle ON, 1.9..3.8s toggle OFF
      const cycle = 3.8;
      const ct = t % cycle;
      const half = ct >= 1.9;
      const lt = half ? ct - 1.9 : ct;

      // Cursor approach (0..0.45s), press (0.45..0.62s), release & toggle at 0.62s
      const targetX = half ? swX + swW * 0.72 : swX + swW * 0.3;
      const targetY = swCY + 4;
      const restX = swX + swW + (compact ? 16 : 28);
      const restY = swY + swH + (compact ? 10 : 18);

      if (lt < 0.45) {
        const a = easeInOutCubic(lt / 0.45);
        cursorX = lerp(restX, targetX, a);
        cursorY = lerp(restY, targetY, a);
      } else if (lt < 1.2) {
        cursorX = targetX;
        cursorY = targetY;
      } else {
        const a = easeInOutCubic((lt - 1.2) / 0.55);
        cursorX = lerp(targetX, restX, a);
        cursorY = lerp(targetY, restY, a);
      }

      if (lt >= 0.45 && lt < 0.62) {
        pressDepth = smoothstep(0.45, 0.54, lt);
      } else if (lt >= 0.62 && lt < 0.72) {
        pressDepth = 1 - (lt - 0.62) / 0.1;
      }

      const toggled = lt >= 0.62;
      isOn = half ? !toggled : toggled;
      const dt = toggled ? lt - 0.62 : 0;
      const sp = toggled ? springEval(dt, 280, 17) : 0;
      springP = half ? (toggled ? 1 - sp : 1) : (toggled ? sp : 0);
      rippleAge = toggled ? dt : 99;
    }

    const pClamped = clamp(springP, 0, 1);
    if (!custom.manualMode) custom.on = pClamped > 0.5;

    ctx.save();

    // Expanding tactile ripple ring on toggle
    if (rippleAge < 0.55) {
      const rp = easeOutCubic(rippleAge / 0.55);
      const rr = swH * (0.55 + rp * 0.95);
      ctx.strokeStyle = isOn
        ? `rgba(13, 110, 253, ${(1 - rp) * 0.42})`
        : `rgba(108, 117, 125, ${(1 - rp) * 0.35})`;
      ctx.lineWidth = 2.2 * (1 - rp) + 0.6;
      ctx.beginPath();
      ctx.arc(swCX, swCY, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bootstrap focus halo during press / toggle
    const haloAlpha = Math.max(pressDepth * 0.32, rippleAge < 0.4 ? (1 - rippleAge / 0.4) * 0.25 : 0);
    if (haloAlpha > 0.01) {
      roundRect(ctx, swX - 5, swY - 5, swW + 10, swH + 10, (swH + 10) / 2);
      ctx.fillStyle = `rgba(13, 110, 253, ${haloAlpha})`;
      ctx.fill();
    }

    // Switch track (OFF: white + #cfd4da border -> ON: Bootstrap Blue #0d6efd)
    const trackFill = lerpColor([255, 255, 255], [13, 110, 253], pClamped);
    const trackStroke = lerpColor([207, 212, 218], [13, 110, 253], pClamped);
    roundRect(ctx, swX, swY, swW, swH, swH / 2);
    ctx.fillStyle = trackFill;
    ctx.fill();
    ctx.strokeStyle = trackStroke;
    ctx.lineWidth = compact ? 2.4 : 3.2;
    ctx.stroke();

    // Switch knob (OFF: grey #b8bcc2 on left -> ON: pure white #ffffff on right)
    // Subtle pill squash-stretch when pressed!
    const pad = swH * 0.14;
    const knobD = swH - pad * 2;
    const stretch = pressDepth * (knobD * 0.22);
    const knobW = knobD + stretch;
    const travel = swW - pad * 2 - knobD;
    const baseKX = swX + pad + travel * springP;
    const kx = clamp(baseKX - stretch * pClamped, swX + pad, swX + swW - pad - knobW);
    const ky = swY + pad;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    roundRect(ctx, kx, ky, knobW, knobD, knobD / 2);
    ctx.fillStyle = lerpColor([184, 188, 194], [255, 255, 255], pClamped);
    ctx.fill();
    ctx.restore();

    // Crisp state pill above switch: OFF / ON
    const pillY = swY - (compact ? 18 : 26);
    ctx.font = `700 ${compact ? 10 : 11.5}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pClamped > 0.5 ? '#0d6efd' : '#71717a';
    ctx.fillText(pClamped > 0.5 ? '● ON' : '○ OFF', swCX, pillY);

    // Animated pointer cursor
    if (showCursor) {
      drawCursor(ctx, cursorX, cursorY, compact ? 0.9 : 1.15, pressDepth > 0.35);
    }

    ctx.restore();

    if (!state.isCleanThumb) drawBadge(
      ctx,
      custom.manualMode
        ? `Switch · ${pClamped > 0.5 ? 'ON' : 'OFF'} (click to toggle)`
        : `Switch · ${pClamped > 0.5 ? 'ON (#0d6efd)' : 'OFF'} · 180ms`,
      w,
      h,
      false
    );
  },

  // 8. SCROLL-DRIVEN ANIMATION — Ferry journal with a reading progress bar
  'scroll-driven-animation': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Warm editorial desk backdrop
    ctx.fillStyle = '#eeebe3';
    ctx.fillRect(0, 0, w, h);

    // Scroll progress 0 -> 1 -> 0 (or direct vertical pointer scrub!)
    const cycle = 5.4;
    const ct = t % cycle;
    let progress;
    if (state.pointer.inside) {
      progress = clamp((state.pointer.y - 0.12) / 0.76, 0, 1);
    } else if (ct < 2.6) {
      progress = easeInOutCubic(ct / 2.6);
    } else if (ct < 3.1) {
      progress = 1;
    } else if (ct < 5.0) {
      progress = 1 - easeInOutCubic((ct - 3.1) / 1.9);
    } else {
      progress = 0;
    }

    // Mini browser viewport centered
    const padX = compact ? 12 : 22;
    const padTop = compact ? 10 : 14;
    const padBot = state.isCleanThumb ? padTop : compact ? 34 : 38;
    const vx = padX;
    const vy = padTop;
    const vw = w - padX * 2;
    const vh = h - padTop - padBot;

    // Browser shadow & frame
    ctx.save();
    ctx.shadowColor = 'rgba(24, 24, 27, 0.12)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, vx, vy, vw, vh, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    // Clip to browser viewport
    ctx.save();
    roundRect(ctx, vx, vy, vw, vh, 8);
    ctx.clip();

    // White article page background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(vx, vy, vw, vh);

    // Pinned RED reading progress bar at the very top
    const barH = compact ? 5 : 7;
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(vx, vy, vw, barH);
    ctx.fillStyle = '#e61919';
    ctx.fillRect(vx, vy, Math.max(2, vw * progress), barH);

    // Scrollable journal content (clipped below the red bar)
    const contentTop = vy + barH;
    const contentH = vh - barH;
    const scrollBarW = compact ? 7 : 10;
    const artX = vx + (compact ? 12 : 22);
    const artW = vw - scrollBarW - (compact ? 22 : 42);

    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, contentTop, vw - scrollBarW, contentH);
    ctx.clip();

    // Virtual document height & scroll offset
    const docH = compact ? 235 : 370;
    const maxScroll = Math.max(40, docH - contentH);
    const scrollY = progress * maxScroll;

    let cy = contentTop + (compact ? 16 : 22) - scrollY;

    const sections = [
      {
        heading: 'The last ferry',
        lines: [
          'At six the deckhand folded the wet rope into a coil.',
          'We stood by the rail and watched the landing stage',
          'drift away. A bicycle bell rang on the far bank.',
          'From here it sounded like a spoon in a cup.',
        ],
      },
      {
        heading: 'Midstream',
        lines: [
          'Halfway across, the engine fell quiet for a breath.',
          'A narrow wake passed under the bow. In its folds',
          'each lamp on the quay broke into a handful of coins',
          'and came together again behind us.',
        ],
      },
      {
        heading: 'The east bank',
        lines: [
          'The ramp met the stones with a hollow knock.',
          'I waited for the bicycles to pass, then walked up',
          'the hill with the sound of water still in my ears.',
        ],
      },
    ];

    const hSize = compact ? 11.5 : 16;
    const pSize = compact ? 7.5 : 10;
    const lineH = compact ? 10.5 : 14.5;

    for (const sec of sections) {
      // Serif heading
      ctx.fillStyle = '#09090b';
      ctx.font = `700 ${hSize}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(sec.heading, artX, cy);

      // Subtle hairline rule under heading
      cy += compact ? 4 : 6;
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(artX, cy);
      ctx.lineTo(artX + artW, cy);
      ctx.stroke();

      // Clean sans-serif paragraph
      cy += compact ? 12 : 16;
      ctx.fillStyle = '#3f3f46';
      ctx.font = `400 ${pSize}px system-ui, -apple-system, sans-serif`;
      for (const line of sec.lines) {
        if (cy > contentTop - 16 && cy < vy + vh + 16) {
          ctx.fillText(line, artX, cy, artW);
        }
        cy += lineH;
      }
      cy += compact ? 10 : 16;
    }

    ctx.restore();

    // Authentic right-side scrollbar track + thumb locked 1:1 with red progress bar
    const trackX = vx + vw - scrollBarW;
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(trackX, contentTop, scrollBarW, contentH);
    const thumbH = Math.max(18, contentH * 0.28);
    const thumbY = contentTop + 2 + (contentH - thumbH - 4) * progress;
    roundRect(ctx, trackX + 2, thumbY, scrollBarW - 4, thumbH, 3);
    ctx.fillStyle = state.pointer.inside ? '#e61919' : '#a1a1aa';
    ctx.fill();

    // Floating red percentage pill tucked cleanly at top-right inside viewport
    if (!compact) {
      const pctStr = `${Math.round(progress * 100)}%`;
      const pxPill = vx + vw - scrollBarW - 36;
      const pyPill = contentTop + 6;
      roundRect(ctx, pxPill, pyPill, 30, 15, 4);
      ctx.fillStyle = 'rgba(230, 25, 25, 0.1)';
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.font = '700 8.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pctStr, pxPill + 15, pyPill + 8);
    }

    ctx.restore();

    // Browser outer hairline border
    roundRect(ctx, vx, vy, vw, vh, 8);
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!state.isCleanThumb) drawBadge(ctx, `scroll() · progress ${Math.round(progress * 100)}%`, w, h, false);
  },
};
