// High-craft 60fps Canvas live demos — Motion (Part B: 7 terms)
// Slugs: beat-sync, follow-through, squash-and-stretch, kinetic-blur,
//        morphing, speed-ramp, secondary-action

import {
  clamp,
  lerp,
  smoothstep,
  easeOutCubic,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';
import { sinIn, sinOut } from './vendor/d3-ease-sin.js';
import { interpolateRings } from './vendor/flubber-rings.js';
import interpolateDiscrete from './vendor/d3-discrete.js';
import interpolateZoom from './vendor/d3-zoom-interpolator.js';
import bezier from './vendor/bezier-easing.js';
import { monotoneX } from './vendor/d3-monotone.js';
import interpolateBasis from './vendor/d3-basis.js';

const FONT_MONO = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// Deterministic pseudo-random helper for repeatable waveforms & spray particles
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// These studies use playback time OR the pointer, never both at once.
function progress(state, time, period, cover) {
  if (state.isCleanThumb) return cover;
  return state.pointer.inside ? state.pointer.x : (time % period) / period;
}

function disc(ctx, x, y, radius, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
}

// Bird on Pomegranate, CMA 2025.108: branch, wing, gaze, wider view.
// Each four-beat shot has an independent zoom in the print's 840 × 682 coordinates.
const beatShot = interpolateDiscrete([
  interpolateZoom([218,208,410], [222,196,340]),
  interpolateZoom([448,350,253], [426,362,218]),
  interpolateZoom([382,457,304], [375,476,236]),
  interpolateZoom([421,394,699], [420,382,840]),
]);

function drawBeatSync(ctx, w, h, t, state) {
  if (!state.img) return;
  const u = progress(state, t, 8, .504), beat = u*16;
  const index = Math.min(15, Math.floor(beat));
  const localBeat = (index % 4) + (beat - index);
  const [cx,cy,width] = beatShot(u)(localBeat/4);
  const bar = Math.min(38, Math.round(h*.17)), viewH = h - bar;
  ctx.fillStyle = '#282b27'; ctx.fillRect(0,0,w,h);
  drawImageFit(ctx, state.img, 0, 0, w, viewH, {
    sx: (cx-width/2)/840, sy: (cy-width*.32)/682, sw: width/840, sh: width*.64/682,
  });
  const step = (w-74)/16, y = viewH + bar/2;
  for (let i=0; i<16; i++) {
    const strong = i%4===0, height = bar*(strong ? .52 : .25);
    ctx.fillStyle = i===index ? '#fff3c5' : strong ? '#dc8760' : '#888978';
    ctx.fillRect(10+i*step, y-height/2, strong ? 3 : 1.5, height);
  }
  disc(ctx, 11+beat*step, viewH+bar*.86, 1.8, '#fff3c5');
  ctx.font = '600 11px ui-monospace, monospace'; ctx.fillStyle = '#f7edcf'; ctx.textAlign = 'right';
  ctx.textBaseline = 'middle'; ctx.fillText('120 BPM',w-10,y);
}

// Weisensee et al. (2016), Scientific Reports, DOI:10.1038/srep30328 (CC BY 4.0).
// 60 frames (10×6, 240×180 per cell) of a water droplet impacting a superhydrophobic surface.
// Measured dimensionless width W/D0, height H/D0, and normalized droplet bounding boxes.
const DROP_W = [1.01,1.01,1,1,1,1,1,0.98,1,1.09,1.34,1.53,1.63,1.73,1.79,1.84,1.87,1.87,1.85,1.82,1.79,1.73,1.67,1.56,1.46,1.37,1.31,1.21,1.15,1.07,1.03,0.98,0.97,0.92,0.89,0.84,0.83,0.81,0.79,0.81,0.78,0.73,0.73,0.72,0.69,0.67,0.69,0.7,0.7,0.69,0.69,0.7,0.73,0.75,0.75,0.78,0.81,0.81,0.83,0.84];
const DROP_H = [0.98,1,1,1,1.01,1.01,1.07,0.97,0.84,0.73,0.62,0.51,0.42,0.34,0.3,0.2,0.19,0.2,0.22,0.23,0.27,0.28,0.3,0.33,0.34,0.39,0.64,0.86,1.06,1.23,1.4,1.56,1.7,1.84,1.96,2.04,2.04,2.04,2.04,2.04,2.04,2.04,2.04,2.04,2.04,2.04,1.95,1.88,1.84,1.77,1.71,1.65,1.59,1.54,1.46,1.4,1.34,1.28,1.2,1.18];
const DROP_BOX = [[0.35,0.1,0.621,0.45],[0.35,0.139,0.621,0.494],[0.354,0.178,0.621,0.533],[0.354,0.222,0.621,0.578],[0.354,0.261,0.621,0.622],[0.354,0.3,0.621,0.661],[0.354,0.344,0.621,0.728],[0.358,0.383,0.621,0.728],[0.358,0.428,0.625,0.728],[0.346,0.467,0.638,0.728],[0.313,0.506,0.671,0.728],[0.288,0.544,0.696,0.728],[0.275,0.578,0.713,0.728],[0.263,0.606,0.725,0.728],[0.254,0.622,0.733,0.728],[0.25,0.656,0.742,0.728],[0.246,0.661,0.746,0.728],[0.246,0.656,0.746,0.728],[0.25,0.65,0.746,0.728],[0.254,0.644,0.742,0.728],[0.258,0.633,0.738,0.728],[0.267,0.628,0.729,0.728],[0.275,0.622,0.721,0.728],[0.288,0.611,0.704,0.728],[0.3,0.606,0.692,0.728],[0.313,0.589,0.679,0.728],[0.321,0.5,0.671,0.728],[0.333,0.422,0.658,0.728],[0.342,0.35,0.65,0.728],[0.35,0.289,0.638,0.728],[0.358,0.228,0.633,0.728],[0.367,0.172,0.629,0.728],[0.375,0.122,0.633,0.728],[0.383,0.072,0.629,0.728],[0.392,0.028,0.629,0.728],[0.404,0,0.629,0.728],[0.404,0,0.625,0.728],[0.404,0,0.621,0.728],[0.404,0,0.617,0.728],[0.396,0,0.613,0.728],[0.396,0,0.604,0.728],[0.4,0,0.596,0.728],[0.404,0,0.6,0.728],[0.408,0,0.6,0.728],[0.417,0,0.6,0.728],[0.425,0,0.604,0.728],[0.425,0,0.608,0.694],[0.425,0,0.613,0.672],[0.425,0,0.613,0.656],[0.425,0,0.608,0.633],[0.421,0,0.604,0.611],[0.417,0,0.604,0.589],[0.408,0,0.604,0.567],[0.404,0,0.604,0.55],[0.408,0,0.608,0.522],[0.408,0,0.617,0.5],[0.408,0,0.625,0.478],[0.413,0,0.629,0.456],[0.413,0,0.633,0.428],[0.408,0,0.633,0.422]];
const SQUASH_DROP = bezier(0.30, 0.0, 0.24, 1.0);
const SQUASH_REBOUND = bezier(0.42, 0.04, 0.24, 1.0);

function squashFramePos(u) {
  u = clamp(u, 0, 1);
  if (u <= 0.42) return 18 * SQUASH_DROP(u / 0.42);
  return 18 + 41 * SQUASH_REBOUND((u - 0.42) / 0.58);
}

function drawSquashAndStretch(ctx, w, h, t, state) {
  const { img } = state;
  ctx.fillStyle = '#15171a';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (iw !== 2400 || ih !== 1080) {
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'contain' });
    return;
  }

  const compact = w < 320;
  const u = progress(state, t, 3.6, 0.34);
  const fPos = squashFramePos(u);
  const idx = Math.max(0, Math.min(59, Math.round(fPos)));
  const wR = DROP_W[idx], hR = DROP_H[idx];
  const isSquash = wR / hR > 1.35;
  const isStretch = hR / wR > 1.35;
  const accent = isSquash ? '#e27850' : isStretch ? '#6cc4a8' : '#d6cdb8';

  const pad = compact ? 7 : 12;
  const gap = compact ? 7 : 12;
  const barH = compact ? 22 : 26;
  const topH = h - barH - pad * 2;
  const cellAspect = 240 / 180;
  const stageW = Math.min(Math.round(w * 0.52), Math.round(topH * cellAspect));
  const stageH = Math.min(topH, Math.round(stageW / cellAspect));
  const stageX = pad;
  const stageY = pad + Math.round((topH - stageH) / 2);

  const drawCell = (f, dx, dy, dw, dh) => {
    const col = f % 10, row = Math.floor(f / 10);
    const inset = 0.004;
    ctx.drawImage(
      img,
      (col + inset) * 240, (row + inset) * 180, (1 - 2 * inset) * 240, (1 - 2 * inset) * 180,
      dx, dy, dw, dh
    );
  };

  ctx.save();
  // 1. Main locked-camera droplet frame with subtle real-measured caliper ticks
  roundRect(ctx, stageX, stageY, stageW, stageH, 4);
  ctx.save();
  ctx.clip();
  drawCell(idx, stageX, stageY, stageW, stageH);

  const [bx0, by0, bx1, by1] = DROP_BOX[idx];
  const lx = stageX + bx0 * stageW, rx = stageX + bx1 * stageW;
  const ty = stageY + by0 * stageH, by = stageY + by1 * stageH;
  // Horizontal width caliper along bottom edge (terracotta)
  const wy = Math.min(stageY + stageH - 5, by + (compact ? 4 : 6));
  ctx.strokeStyle = '#e27850';
  ctx.lineWidth = compact ? 1.5 : 2;
  ctx.beginPath();
  ctx.moveTo(lx, wy - 3); ctx.lineTo(lx, wy + 2);
  ctx.moveTo(lx, wy); ctx.lineTo(rx, wy);
  ctx.moveTo(rx, wy - 3); ctx.lineTo(rx, wy + 2);
  ctx.stroke();
  // Vertical height caliper along left side of droplet (teal)
  const hx = Math.max(stageX + 5, lx - (compact ? 5 : 8));
  ctx.strokeStyle = '#6cc4a8';
  ctx.beginPath();
  ctx.moveTo(hx - 2, ty); ctx.lineTo(hx + 3, ty);
  ctx.moveTo(hx, ty); ctx.lineTo(hx, by);
  ctx.moveTo(hx - 2, by); ctx.lineTo(hx + 3, by);
  ctx.stroke();
  ctx.restore();

  roundRect(ctx, stageX, stageY, stageW, stageH, 4);
  ctx.strokeStyle = accent;
  ctx.lineWidth = compact ? 1.2 : 1.6;
  ctx.stroke();

  // 2. Right study panel: 2 real key-pose anchors (top) + d3-shape monotoneX dual curve (bottom)
  const rightX = stageX + stageW + gap;
  const rightW = w - rightX - pad;
  const kGap = compact ? 5 : 8;
  const kW = Math.floor((rightW - kGap) / 2);
  const kH = Math.min(Math.round(kW / cellAspect), Math.round(topH * 0.44));
  const kWFit = Math.round(kH * cellAspect);
  const kStartX = rightX + Math.round((rightW - (kWFit * 2 + kGap)) / 2);
  const anchors = [
    { f: 16, label: '压扁 1.87×', active: isSquash, color: '#e27850' },
    { f: 36, label: '拉长 2.04×', active: isStretch, color: '#6cc4a8' },
  ];
  for (let a = 0; a < 2; a++) {
    const an = anchors[a];
    const ax = kStartX + a * (kWFit + kGap);
    const ay = stageY;
    ctx.save();
    roundRect(ctx, ax, ay, kWFit, kH, 3);
    ctx.clip();
    drawCell(an.f, ax, ay, kWFit, kH);
    if (!an.active) {
      ctx.fillStyle = 'rgba(15, 17, 20, 0.42)';
      ctx.fillRect(ax, ay, kWFit, kH);
    }
    if (!compact) {
      ctx.fillStyle = 'rgba(15, 17, 20, 0.74)';
      ctx.fillRect(ax, ay + kH - 14, kWFit, 14);
      ctx.fillStyle = an.active ? an.color : '#c7ccd1';
      ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(an.label, ax + kWFit / 2, ay + kH - 7);
    }
    ctx.restore();
    roundRect(ctx, ax, ay, kWFit, kH, 3);
    ctx.strokeStyle = an.active ? an.color : 'rgba(220, 226, 232, 0.2)';
    ctx.lineWidth = an.active ? 1.5 : 1;
    ctx.stroke();
  }

  // 3. Real measured anti-phase W/D0 & H/D0 curves drawn with d3-shape monotoneX
  const plotY = stageY + kH + (compact ? 6 : 10);
  const plotH = Math.max(30, stageY + stageH - plotY);
  roundRect(ctx, rightX, plotY, rightW, plotH, 4);
  ctx.fillStyle = '#1e2126';
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 226, 232, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const px0 = rightX + (compact ? 6 : 10);
  const px1 = rightX + rightW - (compact ? 6 : 10);
  const pyTop = plotY + (compact ? 6 : 14);
  const pyBot = plotY + plotH - (compact ? 6 : 10);
  const ratioToY = (r) => lerp(pyBot, pyTop, clamp((r - 0.1) / 2.1, 0, 1));
  const oneY = ratioToY(1.0);

  // Dashed 1.0x spherical baseline
  ctx.strokeStyle = 'rgba(220, 226, 232, 0.34)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px0, oneY); ctx.lineTo(px1, oneY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Plot both measured curves vs playback progress u using d3-shape monotoneX(ctx)
  const plotSeries = (arr, stroke) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = compact ? 1.4 : 1.8;
    ctx.beginPath();
    const curve = monotoneX(ctx);
    curve.lineStart();
    for (let s = 0; s <= 40; s++) {
      const pu = s / 40;
      const fp = squashFramePos(pu);
      const i0 = Math.floor(fp), i1 = Math.min(59, i0 + 1);
      const val = lerp(arr[i0], arr[i1], fp - i0);
      curve.point(lerp(px0, px1, pu), ratioToY(val));
    }
    curve.lineEnd();
    ctx.stroke();
  };
  plotSeries(DROP_W, '#e27850');
  plotSeries(DROP_H, '#6cc4a8');

  // Playhead & dual dots
  const curX = lerp(px0, px1, u);
  ctx.strokeStyle = 'rgba(245, 240, 228, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(curX, plotY + 2); ctx.lineTo(curX, plotY + plotH - 2);
  ctx.stroke();
  disc(ctx, curX, ratioToY(wR), compact ? 2.4 : 3.2, '#e27850');
  disc(ctx, curX, ratioToY(hR), compact ? 2.4 : 3.2, '#6cc4a8');

  if (!compact) {
    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e27850';
    ctx.fillText('— 横向宽 W', px0 + 2, plotY + 3);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6cc4a8';
    ctx.fillText('— 纵向高 H', px1 - 2, plotY + 3);
  }

  // 4. Bottom status strip
  const barY = h - barH;
  ctx.fillStyle = '#101215';
  ctx.fillRect(0, barY, w, barH);
  const labelW = compact ? 92 : 168;
  const trackX = pad, trackW = Math.max(24, w - pad * 2 - labelW);
  const trackY = barY + barH / 2;
  ctx.fillStyle = '#2d323a';
  ctx.fillRect(trackX, trackY - 2, trackW, 4);
  ctx.fillStyle = accent;
  ctx.fillRect(trackX, trackY - 2, trackW * u, 4);
  disc(ctx, trackX + trackW * u, trackY, compact ? 3 : 3.6, '#f6efe0');

  const tag = idx < 8 ? '下落' : isSquash ? '压扁' : isStretch ? '拉长' : '复圆';
  const txt = compact
    ? `W${wR.toFixed(2)} H${hR.toFixed(2)}`
    : `宽 ${wR.toFixed(2)}× · 高 ${hR.toFixed(2)}× · ${tag}`;
  ctx.font = compact ? '600 9px ui-monospace, monospace' : '600 10.5px ui-monospace, monospace';
  ctx.fillStyle = accent;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, w - pad, trackY + 0.5);
  ctx.restore();
}

// Cézanne, Three Pears: foreground and right fruit, in the 840 × 640 source.
const pearContour = interpolateRings([
  [221,533],[231,504],[253,469],[280,429],[315,397],[350,367],
  [387,347],[427,345],[462,364],[489,401],[503,442],[495,484],
  [477,518],[450,547],[410,558],[369,555],[326,564],[282,585],[241,571],
], [
  [579,96],[617,99],[652,123],[676,162],[686,204],[694,246],
  [704,291],[705,335],[693,375],[673,407],[640,434],[597,439],
  [558,419],[523,388],[490,356],[474,312],[481,266],[508,219],[536,162],
]);

function drawMorphing(ctx, w, h, t, state) {
  if (!state.img) return;
  const u = state.pointer.inside ? state.pointer.x : .5 - .5*Math.cos(t * 2*Math.PI/5);
  const ring = pearContour(u);
  const scale = Math.min(w/840, h/524);
  ctx.save();
  ctx.fillStyle = '#28241c'; ctx.fillRect(0,0,w,h);
  ctx.translate(w/2 - 420*scale, h/2 - 340*scale);
  ctx.scale(scale, scale);
  ctx.drawImage(state.img, 0, 0, 840, 640);
  // The artwork stays still. Only the aperture changes shape.
  ctx.beginPath();
  const [a,b] = ring.at(-1);
  ctx.moveTo((a+ring[0][0])/2, (b+ring[0][1])/2);
  for (const [i,[x,y]] of ring.entries()) {
    const [nx,ny] = ring[(i+1)%ring.length];
    ctx.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
  }
  ctx.closePath(); ctx.lineWidth = 1.6/scale; ctx.strokeStyle = '#fff0c5'; ctx.stroke();
  ctx.rect(0,0,840,640);
  ctx.fillStyle = 'rgba(24,20,12,.58)'; ctx.fill('evenodd');
  ctx.restore();
}

// The 120 samples include both endpoints of the 32–52 s bloom.
function drawSpeedRamp(ctx, w, h, t, state) {
  const { img } = state;
  if (!img) return;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (iw !== 3600 || ih !== 1880) return drawImageFit(ctx, img, 0, 0, w, h);

  const period = 4, linear = .25;
  const u = progress(state, t, period, .5);
  const eased = u < .5 ? sinOut(2*u)/2 : (1 + sinIn(2*u - 1))/2;
  const frame = Math.round(119 * lerp(eased, u, linear));
  ctx.save();
  // Keep interpolation taps inside the chosen cell when scaling up.
  const inset = .005;
  drawImageFit(ctx, img, 0, 0, w, h, {
    sx: (frame % 12 + inset)/12, sy: (Math.floor(frame/12) + inset)/10,
    sw: (1 - 2*inset)/12, sh: (1 - 2*inset)/10,
  });

  // Both halves have slope π/2 · |cos(πu)| before the linear blend.
  const speed = p => 20/period * lerp(Math.PI/2 * Math.abs(Math.cos(Math.PI*p)), 1, linear);
  const band = Math.min(34, h*.18), peak = speed(0);
  const x = p => w*.04 + (w*.92 - 42)*p;
  const y = p => h - band*(.18 + .62*speed(p)/peak);
  ctx.fillStyle = 'rgba(8,15,20,.68)'; ctx.fillRect(0, h-band, w, band);
  ctx.strokeStyle = '#c0e7d9'; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i <= 96; i++) ctx.lineTo(x(i/96), y(i/96));
  ctx.stroke(); ctx.fillStyle = '#ffc486'; ctx.fillRect(x(u), h-band*.9, 1, band*.8);
  disc(ctx, x(u), y(u), 2.5, '#ffc486');
  ctx.font = FONT_MONO; ctx.fillStyle = '#fff1d9'; ctx.textAlign = 'right';
  ctx.textBaseline = 'middle'; ctx.fillText(speed(u).toFixed(2)+'×', w*.96, h-band/2);
  ctx.restore();
}

// Muybridge, Animal Locomotion, Plate 44 (1887): Man walking and taking off a hat (Public Domain).
// 12 ground-aligned lateral frames (6×2, 240×400 per cell). Locked camera framing.
// Primary action: steady double-stride walking cadence (measured ankle span across F01..F12).
// Secondary action: deliberate hat-tipping greeting arc (measured white boater hat coords F01..F12).
const PLATE44_STRIDE = [0.40, 0.21, 0.12, 0.44, 0.62, 0.64, 0.54, 0.36, 0.20, 0.16, 0.39, 0.62];
const PLATE44_FOOT_L = [0.17, 0.34, 0.42, 0.30, 0.18, 0.16, 0.14, 0.16, 0.27, 0.31, 0.26, 0.18];
const PLATE44_FOOT_R = [0.57, 0.55, 0.54, 0.74, 0.80, 0.80, 0.68, 0.52, 0.47, 0.47, 0.65, 0.80];
const PLATE44_HAT_X = [0.44, 0.45, 0.45, 0.46, 0.47, 0.52, 0.62, 0.68, 0.73, 0.72, 0.74, 0.76];
const PLATE44_HAT_Y = [0.08, 0.08, 0.08, 0.07, 0.06, 0.05, 0.04, 0.11, 0.16, 0.22, 0.25, 0.25];
const PLATE44_HAT_DISP = [0.00, 0.01, 0.01, 0.02, 0.04, 0.09, 0.18, 0.24, 0.30, 0.31, 0.34, 0.36];

const hatXBasis = interpolateBasis(PLATE44_HAT_X);
const hatYBasis = interpolateBasis(PLATE44_HAT_Y);
const footLBasis = interpolateBasis(PLATE44_FOOT_L);
const footRBasis = interpolateBasis(PLATE44_FOOT_R);

function secondaryFramePos(u) {
  u = clamp(u, 0, 1);
  // Subtle d3-ease sin pacing blended with steady linear walk cadence
  const eased = u < 0.5 ? sinOut(2 * u) / 2 : (1 + sinIn(2 * u - 1)) / 2;
  return 11 * lerp(eased, u, 0.72);
}

function drawSecondaryAction(ctx, w, h, t, state) {
  const { img } = state;
  ctx.fillStyle = '#1d1a16';
  ctx.fillRect(0, 0, w, h);
  if (!img?.naturalWidth) return;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (iw !== 1440 || ih !== 800) {
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'contain' });
    return;
  }

  const compact = w < 320;
  const u = progress(state, t, 2.4, 0.5);
  const fPos = secondaryFramePos(u);
  const idx = Math.max(0, Math.min(11, Math.round(fPos)));
  const hatActive = idx >= 4;
  const accent = hatActive ? '#e3854f' : '#7ebca0';

  const pad = compact ? 7 : 12;
  const gap = compact ? 7 : 12;
  const barH = compact ? 22 : 26;
  const topH = h - barH - pad * 2;
  const cellAspect = 240 / 400; // exact 0.60
  const stageH = topH;
  const stageW = Math.min(Math.round(stageH * cellAspect), Math.round(w * 0.36));
  const stageHFit = Math.round(stageW / cellAspect);
  const stageX = pad;
  const stageY = pad + Math.round((topH - stageHFit) / 2);

  const drawCell = (f, dx, dy, dw, dh) => {
    const col = f % 6, row = Math.floor(f / 6);
    const inset = 0.004;
    ctx.drawImage(
      img,
      (col + inset) * 240, (row + inset) * 400, (1 - 2 * inset) * 240, (1 - 2 * inset) * 400,
      dx, dy, dw, dh
    );
  };

  ctx.save();
  // 1. Locked-camera main stage showing the walking figure + hat-lift arc
  roundRect(ctx, stageX, stageY, stageW, stageHFit, 4);
  ctx.save();
  ctx.clip();
  drawCell(idx, stageX, stageY, stageW, stageHFit);

  // Subtle foot-stride span bar along the bottom rail (Primary Action: sage-teal)
  const fNorm = fPos / 11;
  const flX = stageX + footLBasis(fNorm) * stageW;
  const frX = stageX + footRBasis(fNorm) * stageW;
  const railY = stageY + 0.935 * stageHFit;
  ctx.strokeStyle = 'rgba(126, 188, 160, 0.9)';
  ctx.lineWidth = compact ? 1.6 : 2.2;
  ctx.beginPath();
  ctx.moveTo(flX, railY - 2); ctx.lineTo(flX, railY + 2);
  ctx.moveTo(flX, railY); ctx.lineTo(frX, railY);
  ctx.moveTo(frX, railY - 2); ctx.lineTo(frX, railY + 2);
  ctx.stroke();

  // Whisper-thin 2D B-spline hat trajectory arc (Secondary Action: warm amber)
  ctx.strokeStyle = 'rgba(227, 133, 79, 0.72)';
  ctx.lineWidth = compact ? 1.1 : 1.5;
  ctx.setLineDash([2.5, 2.5]);
  ctx.beginPath();
  for (let s = 0; s <= 36; s++) {
    const p = s / 36;
    const hx = stageX + hatXBasis(p) * stageW;
    const hy = stageY + hatYBasis(p) * stageHFit;
    if (s === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // Live dot tracking the hat along its secondary arc
  disc(ctx, stageX + hatXBasis(fNorm) * stageW, stageY + hatYBasis(fNorm) * stageHFit, compact ? 2.4 : 3.2, '#e3854f');
  ctx.restore();

  roundRect(ctx, stageX, stageY, stageW, stageHFit, 4);
  ctx.strokeStyle = accent;
  ctx.lineWidth = compact ? 1.2 : 1.6;
  ctx.stroke();

  // 2. Right study panel: 3 real key-moment anchors (top) + dual-layer monotoneX chart (bottom)
  const rightX = stageX + stageW + gap;
  const rightW = w - rightX - pad;
  const kGap = compact ? 4 : 7;
  const kWMax = Math.floor((rightW - kGap * 2) / 3);
  const kH = Math.min(Math.round(kWMax / cellAspect), Math.round(topH * 0.50));
  const kWFit = Math.round(kH * cellAspect);
  const kStartX = rightX + Math.round((rightW - (kWFit * 3 + kGap * 2)) / 2);
  const keyDefs = [
    { f: 1, label: '02 稳步', match: idx <= 3, color: '#7ebca0' },
    { f: 6, label: '07 掀帽', match: idx >= 4 && idx <= 8, color: '#e3854f' },
    { f: 10, label: '11 致意', match: idx >= 9, color: '#e3854f' },
  ];
  for (let k = 0; k < 3; k++) {
    const kd = keyDefs[k];
    const kx = kStartX + k * (kWFit + kGap);
    const ky = stageY;
    ctx.save();
    roundRect(ctx, kx, ky, kWFit, kH, 3);
    ctx.clip();
    drawCell(kd.f, kx, ky, kWFit, kH);
    if (!kd.match) {
      ctx.fillStyle = 'rgba(20, 17, 13, 0.44)';
      ctx.fillRect(kx, ky, kWFit, kH);
    }
    if (!compact) {
      ctx.fillStyle = 'rgba(20, 17, 13, 0.74)';
      ctx.fillRect(kx, ky + kH - 14, kWFit, 14);
      ctx.fillStyle = kd.match ? kd.color : '#cfc5b4';
      ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kd.label, kx + kWFit / 2, ky + kH - 7);
    }
    ctx.restore();
    roundRect(ctx, kx, ky, kWFit, kH, 3);
    ctx.strokeStyle = kd.match ? kd.color : 'rgba(240, 232, 214, 0.18)';
    ctx.lineWidth = kd.match ? 1.5 : 1;
    ctx.stroke();
  }

  // 3. Synchronized dual-layer curves (Primary: walking stride; Secondary: hat displacement) via d3-shape monotoneX
  const plotY = stageY + kH + (compact ? 6 : 10);
  const plotH = Math.max(30, stageY + stageHFit - plotY);
  roundRect(ctx, rightX, plotY, rightW, plotH, 4);
  ctx.fillStyle = '#25211c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 232, 214, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const px0 = rightX + (compact ? 6 : 10);
  const px1 = rightX + rightW - (compact ? 6 : 10);
  const pyTop = plotY + (compact ? 6 : 14);
  const pyBot = plotY + plotH - (compact ? 6 : 10);
  const strideY = (v) => lerp(pyBot, pyTop, clamp(v / 0.72, 0, 1));
  const hatY = (v) => lerp(pyBot, pyTop, clamp(v / 0.40, 0, 1));

  // Plot Primary (walking stride) and Secondary (hat lift) using d3-shape monotoneX(ctx)
  const plotArr = (arr, mapY, stroke, fillAlpha) => {
    const pts = [];
    for (let s = 0; s <= 36; s++) {
      const pu = s / 36;
      const fp = secondaryFramePos(pu);
      const i0 = Math.floor(fp), i1 = Math.min(11, i0 + 1);
      const val = lerp(arr[i0], arr[i1], fp - i0);
      pts.push([lerp(px0, px1, pu), mapY(val)]);
    }
    if (fillAlpha) {
      ctx.beginPath();
      ctx.moveTo(px0, pyBot);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(px1, pyBot);
      ctx.closePath();
      ctx.fillStyle = fillAlpha;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = compact ? 1.4 : 1.8;
    ctx.beginPath();
    const curve = monotoneX(ctx);
    curve.lineStart();
    for (const [x, y] of pts) curve.point(x, y);
    curve.lineEnd();
    ctx.stroke();
  };
  plotArr(PLATE44_STRIDE, strideY, '#7ebca0', null);
  plotArr(PLATE44_HAT_DISP, hatY, '#e3854f', 'rgba(227, 133, 79, 0.20)');

  // Playhead & dual dots
  const curX = lerp(px0, px1, u);
  const i0 = Math.floor(fPos), i1 = Math.min(11, i0 + 1), fr = fPos - i0;
  const curStride = lerp(PLATE44_STRIDE[i0], PLATE44_STRIDE[i1], fr);
  const curHat = lerp(PLATE44_HAT_DISP[i0], PLATE44_HAT_DISP[i1], fr);
  ctx.strokeStyle = 'rgba(247, 238, 215, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(curX, plotY + 2); ctx.lineTo(curX, plotY + plotH - 2);
  ctx.stroke();
  disc(ctx, curX, strideY(curStride), compact ? 2.4 : 3.2, '#7ebca0');
  disc(ctx, curX, hatY(curHat), compact ? 2.4 : 3.2, '#e3854f');

  if (!compact) {
    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7ebca0';
    ctx.fillText('— 主：步行步幅', px0 + 2, plotY + 3);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e3854f';
    ctx.fillText('— 次：脱帽行程', px1 - 2, plotY + 3);
  }

  // 4. Bottom 12-frame phase strip
  const barY = h - barH;
  ctx.fillStyle = '#15120f';
  ctx.fillRect(0, barY, w, barH);
  const labelW = compact ? 52 : 118;
  const trackX = pad, trackW = Math.max(24, w - pad * 2 - labelW);
  const segGap = compact ? 2 : 3;
  const segW = (trackW - segGap * 11) / 12;
  const segH = compact ? 6 : 8;
  const segY = barY + (barH - segH) / 2;
  for (let i = 0; i < 12; i++) {
    const sx = trackX + i * (segW + segGap);
    const isAct = i === idx;
    ctx.fillStyle = isAct ? '#fff3d4' : i < 4 ? '#4d7a66' : '#9c5933';
    ctx.fillRect(sx, isAct ? segY - 1.5 : segY, segW, isAct ? segH + 3 : segH);
  }
  const fStr = 'F' + String(idx + 1).padStart(2, '0') + '/12';
  const label = compact ? fStr : fStr + (hatActive ? ' 步+脱帽' : ' 稳步');
  ctx.font = compact ? '600 9.5px ui-monospace, monospace' : '600 10.5px ui-monospace, monospace';
  ctx.fillStyle = accent;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w - pad, barY + barH / 2 + 0.5);
  ctx.restore();
}

// ============================================================================
// 2. FOLLOW-THROUGH — Muybridge 1878 "The Horse in Motion" (11-frame gallop)
// ============================================================================
// Precisely measured 4x3 grid coordinates inside follow-through.webp (560x347)
// clearing all black outer & inner borders with zero jitter.
const MUY_COLS = 4;
const MUY_FRAMES = 11; // Frames 0..10 gallop; frame 11 is standing still

function getMuybridgeCrop(frameIdx) {
  const col = frameIdx % MUY_COLS;
  const row = Math.floor(frameIdx / MUY_COLS);
  return {
    sx: 0.020 + col * 0.244,
    sy: 0.032 + row * 0.258,
    sw: 0.226,
    sh: 0.232,
  };
}

function drawFollowThrough(ctx, w, h, t, state) {
  const compact = w < 280;
  const img = state.img;

  // Warm archival sepia/cream plate paper
  ctx.fillStyle = '#ede7da';
  ctx.fillRect(0, 0, w, h);

  // Subtle archival paper grain border
  ctx.strokeStyle = 'rgba(42, 35, 26, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(5.5, 5.5, w - 11, h - 11);

  // 11-frame gallop at ~11 fps (or scrubbed by pointer X)
  const fps = 11.5;
  const phase = state.pointer.inside
    ? clamp((state.pointer.x - 0.05) / 0.9, 0, 0.999) * MUY_FRAMES
    : (t * fps) % MUY_FRAMES;
  const frameIdx = Math.floor(phase) % MUY_FRAMES;
  const phaseAngle = (phase / MUY_FRAMES) * Math.PI * 2;

  // Layout: Main Hero Gallop Viewport (top ~64%) + Mini 11-Frame Contact Strip (bottom)
  const padX = compact ? 10 : 14;
  const topY = compact ? 9 : 12;
  const stripH = compact ? 26 : 34;
  const bottomReserve = compact ? 30 : 34;
  const heroH = Math.max(64, h - topY - stripH - bottomReserve - 10);
  const heroW = w - padX * 2;

  // --- HERO GALLOP FRAME ---
  ctx.save();
  roundRect(ctx, padX, topY, heroW, heroH, 6);
  ctx.fillStyle = '#dcd5c7';
  ctx.fill();
  ctx.clip();

  if (img && img.naturalWidth) {
    const crop = getMuybridgeCrop(frameIdx);
    // Subtle onion-skin ghost of previous frame (follow-through echo!)
    const prevCrop = getMuybridgeCrop((frameIdx + MUY_FRAMES - 1) % MUY_FRAMES);
    ctx.globalAlpha = 0.22;
    drawImageFit(ctx, img, padX, topY, heroW, heroH, { fit: 'contain', ...prevCrop });
    ctx.globalAlpha = 1.0;
    drawImageFit(ctx, img, padX, topY, heroW, heroH, { fit: 'contain', ...crop });
  } else {
    ctx.fillStyle = '#cfc7b8';
    ctx.fillRect(padX, topY, heroW, heroH);
  }

  // Subtle kinetic follow-through overlay:
  // Horse torso rises/falls at phaseAngle; rider lags +0.55 rad; tail lags +1.25 rad!
  const torsoY = topY + heroH * 0.44 - Math.sin(phaseAngle) * (heroH * 0.055);
  const riderY = topY + heroH * 0.28 - Math.sin(phaseAngle - 0.65) * (heroH * 0.055);
  const tailY = topY + heroH * 0.46 - Math.sin(phaseAngle - 1.35) * (heroH * 0.095);

  const cx = padX + heroW * 0.50;
  const tailX = cx - Math.min(heroW * 0.26, heroH * 0.44);
  const riderX = cx + Math.min(heroW * 0.02, heroH * 0.04);

  // Flowing tail inertia arc (terracotta)
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const back = i / 14;
    const px = tailX - back * (compact ? 22 : 34);
    const py = topY + heroH * 0.46 - Math.sin(phaseAngle - 1.35 - back * 1.1) * (heroH * 0.095);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = 'rgba(202, 74, 42, 0.82)';
  ctx.lineWidth = compact ? 1.8 : 2.2;
  ctx.setLineDash([3, 2.5]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Phase nodes: Torso (ink) -> Rider (+1f) -> Tail (+2f)
  const nodes = [
    { x: cx + (compact ? 10 : 14), y: torsoY, c: '#231f1a', lbl: 'TORSO 0f' },
    { x: riderX, y: riderY, c: '#256c8a', lbl: 'RIDER +1f' },
    { x: tailX, y: tailY, c: '#ca4a2a', lbl: 'TAIL +2f' },
  ];
  for (const n of nodes) {
    ctx.beginPath();
    ctx.arc(n.x, n.y, compact ? 3 : 3.8, 0, Math.PI * 2);
    ctx.fillStyle = n.c;
    ctx.fill();
    ctx.strokeStyle = '#f5f1e8';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Compact top-right phase lag legend inside hero
  if (!compact) {
    ctx.font = FONT_MONO;
    ctx.textBaseline = 'top';
    const lx = padX + heroW - 118;
    const ly = topY + 7;
    roundRect(ctx, lx - 6, ly - 3, 118, 17, 4);
    ctx.fillStyle = 'rgba(237, 231, 218, 0.86)';
    ctx.fill();
    ctx.fillStyle = '#ca4a2a';
    ctx.fillText('● TAIL LAG +2F', lx, ly + 1);
  }
  ctx.restore();

  ctx.restore();

  // Vintage plate border around hero
  roundRect(ctx, padX, topY, heroW, heroH, 6);
  ctx.strokeStyle = 'rgba(28, 24, 19, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // --- MINI 11-FRAME CONTACT STRIP ---
  const stripY = topY + heroH + 6;
  const cellGap = compact ? 1.5 : 2.5;
  const cellW = (heroW - cellGap * (MUY_FRAMES - 1)) / MUY_FRAMES;

  for (let i = 0; i < MUY_FRAMES; i++) {
    const cx0 = padX + i * (cellW + cellGap);
    const active = i === frameIdx;
    const isLag = i === (frameIdx + MUY_FRAMES - 2) % MUY_FRAMES;

    ctx.save();
    roundRect(ctx, cx0, stripY, cellW, stripH, 2.5);
    ctx.clip();
    if (img && img.naturalWidth) {
      drawImageFit(ctx, img, cx0, stripY, cellW, stripH, {
        fit: 'cover',
        ...getMuybridgeCrop(i),
      });
    } else {
      ctx.fillStyle = '#c8c0b0';
      ctx.fillRect(cx0, stripY, cellW, stripH);
    }
    if (!active) {
      ctx.fillStyle = isLag ? 'rgba(202, 74, 42, 0.22)' : 'rgba(237, 231, 218, 0.42)';
      ctx.fillRect(cx0, stripY, cellW, stripH);
    }
    ctx.restore();

    roundRect(ctx, cx0, stripY, cellW, stripH, 2.5);
    ctx.strokeStyle = active ? '#1c1915' : isLag ? 'rgba(202, 74, 42, 0.8)' : 'rgba(28, 24, 19, 0.22)';
    ctx.lineWidth = active ? 1.8 : 1;
    ctx.stroke();
  }

  const fStr = String(frameIdx + 1).padStart(2, '0');
  drawBadge(ctx, `FRAME ${fStr}/11 · MUYBRIDGE 1878`, w, h, false);
}



// ============================================================================
// 4. KINETIC BLUR — Real train station photo + multi-sample directional blur
// ============================================================================
function drawKineticBlur(ctx, w, h, t, state) {
  const compact = w < 280;
  const img = state.img;

  ctx.fillStyle = '#120f0b';
  ctx.fillRect(0, 0, w, h);

  // Smooth velocity/shutter cycle: 0 (Freeze) <-> 1 (Full 180° Cinema Motion Blur)
  const vel = state.pointer.inside
    ? clamp(state.pointer.x, 0, 1)
    : 0.5 - 0.5 * Math.cos((t / 3.8) * Math.PI * 2);
  const shutterDeg = Math.round(lerp(15, 270, vel));

  // Track angle in kinetic-blur.webp runs from lower-left (0.08, 0.89) to mid-right (1.0, 0.56)
  const angle = -0.325; // ~ -18.6 degrees
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  // 1) Base real photograph (crisp vaulted station roof + platform)
  if (img && img.naturalWidth) {
    // Subtle kinetic rush micro-zoom at peak velocity
    const rushZoom = 1 + vel * 0.022;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(rushZoom, rushZoom);
    ctx.translate(-w * 0.5, -h * 0.5);
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
    ctx.restore();

    // 2) Authentic multi-sample directional motion blur along the train corridor!
    if (vel > 0.04) {
      const samples = compact ? 7 : 10;
      const maxSpread = w * 0.095 * vel;

      ctx.save();
      // Diagonal polygon mask covering the train body & window light band
      ctx.beginPath();
      ctx.moveTo(0, h * 0.80);
      ctx.lineTo(w, h * 0.44);
      ctx.lineTo(w, h * 0.86);
      ctx.lineTo(0, h * 0.98);
      ctx.closePath();
      ctx.clip();

      for (let i = 0; i < samples; i++) {
        const k = (i / (samples - 1)) - 0.5; // -0.5 .. +0.5
        const ox = dirX * k * maxSpread;
        const oy = dirY * k * maxSpread;
        // Gaussian-like shutter exposure weight
        const weight = Math.exp(-k * k * 4.2);
        ctx.globalAlpha = (0.24 * vel * weight);
        drawImageFit(ctx, img, ox, oy, w, h, { fit: 'cover' });
      }
      ctx.restore();
    }
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a1c0c');
    bg.addColorStop(1, '#0e0a06');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  // 3) Additive directional light-trail streaks racing along the train rail perspective
  if (vel > 0.06) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const streakCount = compact ? 6 : 9;
    const speedScroll = (t * (1.2 + vel * 2.4)) % 1;

    for (let i = 0; i < streakCount; i++) {
      const lane = i / (streakCount - 1); // 0..1 across train height
      const prog = (speedScroll + hash01(i * 19.3)) % 1;
      const len = lerp(0.14, 0.44, vel) * (0.7 + 0.6 * hash01(i * 7.7));

      // Perspective line from vanishing point near (0.06, 0.88) to right edge (1.04, 0.50..0.78)
      const x0 = w * 0.05;
      const y0 = h * lerp(0.86, 0.91, lane);
      const x1 = w * 1.05;
      const y1 = h * lerp(0.50, 0.78, lane);

      const s0 = clamp(prog - len * 0.5, 0, 1);
      const s1 = clamp(prog + len * 0.5, 0, 1);
      const ax = lerp(x0, x1, s0);
      const ay = lerp(y0, y1, s0);
      const bx = lerp(x0, x1, s1);
      const by = lerp(y0, y1, s1);

      const g = ctx.createLinearGradient(ax, ay, bx, by);
      const alpha = vel * lerp(0.28, 0.58, hash01(i * 11.1));
      g.addColorStop(0, 'rgba(255, 190, 70, 0)');
      g.addColorStop(0.5, `rgba(255, 240, 175, ${alpha})`);
      g.addColorStop(1, 'rgba(255, 170, 45, 0)');

      ctx.strokeStyle = g;
      ctx.lineWidth = lerp(1.2, 4.5, vel) * (0.6 + 0.7 * (1 - Math.abs(lane - 0.45)));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4) Sleek Rotary Cinema Shutter Angle HUD (top-right)
  const hudR = compact ? 13 : 17;
  const hudX = w - hudR - (compact ? 10 : 14);
  const hudY = hudR + (compact ? 10 : 12);

  ctx.save();
  ctx.beginPath();
  ctx.arc(hudX, hudY, hudR + 3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(14, 12, 10, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 224, 140, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Open shutter sector (rotates continuously)
  const openRad = (shutterDeg / 360) * Math.PI * 2;
  const spin = t * (2.5 + vel * 6.5);
  ctx.beginPath();
  ctx.moveTo(hudX, hudY);
  ctx.arc(hudX, hudY, hudR - 2, spin, spin + openRad);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 206, 86, 0.85)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(hudX, hudY, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#14110e';
  ctx.fill();

  if (!compact) {
    ctx.font = FONT_MONO;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 244, 214, 0.88)';
    ctx.fillText(vel < 0.25 ? 'CRISP HOLD' : 'MOTION STREAK', hudX - hudR - 9, hudY);
  }
  ctx.restore();

  const blurPct = Math.round(vel * 100);
  drawBadge(ctx, `SHUTTER ${shutterDeg}° · BLUR ${blurPct}%`, w, h, true);
}



// ============================================================================
// EXPORT MAP
// ============================================================================
export const DEMOS = {
  'beat-sync': drawBeatSync,
  'follow-through': drawFollowThrough,
  'squash-and-stretch': drawSquashAndStretch,
  'kinetic-blur': drawKineticBlur,
  'morphing': drawMorphing,
  'speed-ramp': drawSpeedRamp,
  'secondary-action': drawSecondaryAction,
};
