// 3 Real Audio Signal Analysis Visual Demos (Resume Priority Scope)
// Slugs: low-pass-filter, room-tone, sub-drop
// Primary Sources: Freesound author-direct CC0 1.0 recordings -> real FFmpeg-measured spectrograms, RMS envelopes & ZCR pitch curve.
// OSS Reuse: d3-shape v3.2.0 monotone (ISC), d3-interpolate v3.0.1 basis (ISC), bezier-easing v2.1.0 (MIT).

import { clamp, lerp, roundRect, drawImageFit, drawBadge } from '../engine.js';
import { monotoneX } from '../vendor/d3-monotone.js';
import interpolateBasis from '../vendor/d3-basis.js';
import bezier from '../vendor/bezier-easing.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const AMBER = '#e8a848';
const CYAN = '#38bdf8';
const MINT = '#4cd98a';
const CRIMSON = '#e05a47';

const SWEEP_EASE = bezier(0.40, 0.0, 0.25, 1.0);

// Real measured 64-bin RMS envelopes from Freesound CC0 raw audio files
const ROOM_RMS = interpolateBasis([
  0.648,0.863,0.688,0.621,0.761,0.744,0.706,0.740,0.753,0.701,0.668,0.702,0.613,0.762,0.878,0.760,
  0.695,0.693,0.673,0.795,0.677,0.617,0.707,0.761,0.823,0.839,0.922,0.693,0.635,0.821,0.715,0.875,
  0.837,0.701,0.663,0.722,0.626,0.829,0.697,0.716,0.836,0.827,0.611,1.000,0.651,0.786,0.762,0.759,
  0.704,0.809,0.776,0.805,0.875,0.589,0.869,0.702,0.826,0.803,0.821,0.669,0.937,0.702,0.626,0.702,
]);

const SUB_RMS = interpolateBasis([
  0.448,1.000,0.978,0.916,0.903,0.863,0.783,0.783,0.701,0.679,0.649,0.579,0.551,0.527,0.489,0.448,
  0.412,0.378,0.346,0.314,0.283,0.259,0.240,0.213,0.179,0.165,0.146,0.119,0.112,0.088,0.084,0.068,
  0.067,0.062,0.061,0.068,0.071,0.074,0.079,0.085,0.090,0.095,0.098,0.101,0.104,0.107,0.108,0.105,
  0.096,0.091,0.088,0.082,0.073,0.065,0.060,0.056,0.049,0.041,0.034,0.029,0.023,0.017,0.010,0.005,
]);

// Real zero-crossing measured pitch drop (Hz) across 10 equal bins of fs-81149-sub-oceano.mp3 (2.91s)
const SUB_FREQ_HZ = interpolateBasis([93, 48, 45, 41, 40, 36, 33, 31, 31, 29]);

function drawSlate(ctx, w, h, label) {
  ctx.fillStyle = '#0c0d10';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(246,243,236,0.4)';
  ctx.font = `600 11px ${MONO}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2);
}

function drawTopPill(ctx, x, y, text, dotColor, compact) {
  ctx.save();
  ctx.font = `600 ${compact ? 9 : 10}px ${MONO}`;
  const tw = ctx.measureText(text).width;
  const padX = 7, bh = 19, extra = 10;
  roundRect(ctx, x, y, tw + padX * 2 + extra, bh, 5);
  ctx.fillStyle = 'rgba(12, 13, 16, 0.8)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x + padX + 3, y + bh / 2, 3, 0, Math.PI * 2);
  ctx.fillStyle = dotColor; ctx.fill();
  ctx.fillStyle = 'rgba(246,243,236,0.92)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + extra, y + bh / 2 + 0.5);
  ctx.restore();
}

// ── 1. LOW-PASS FILTER (低通滤波) ───────────────────────────────────────────
// Ref: modularsamples "WFtriLpSweep-C1-6.aif" (Freesound 607361, CC0 1.0) real spectrogram.
function drawLowPassFilter(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'LOW-PASS FILTER');
  const compact = state.isCard || w < 280;
  const u = state.pointer.inside ? clamp(state.pointer.x, 0.04, 0.94) : clamp(0.06 + 0.86 * ((t / 5.4) % 1), 0.04, 0.94);

  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, w, h);
  drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });

  const specH = h * 0.70;
  const cutoffNormY = (xFrac) => clamp(lerp(0.32, 0.03, Math.min(1, xFrac / 0.58)), 0.03, 0.34);

  ctx.save();
  ctx.beginPath();
  const mono = monotoneX(ctx);
  mono.lineStart();
  for (let i = 0; i <= 24; i++) {
    const xf = (i / 24) * 0.94;
    mono.point(xf * w, cutoffNormY(xf) * specH);
  }
  mono.lineEnd();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const px = u * w;
  const cy = cutoffNormY(u) * specH;
  ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
  ctx.fillRect(0, 0, px, cy);

  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
  ctx.fillStyle = CYAN;
  ctx.beginPath(); ctx.arc(px, cy, compact ? 4.5 : 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();

  const fc = Math.round(280 * Math.pow(50, Math.min(1, u / 0.62)));
  const fcStr = fc >= 1000 ? `${(fc / 1000).toFixed(1)} kHz` : `${fc} Hz`;
  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `LPF CUTOFF · ${fcStr}`, CYAN, compact);
  drawBadge(ctx, `LOW-PASS FILTER · REAL SWEEP`, w, h, true);
}

// ── 2. ROOM TONE (环境底噪) ─────────────────────────────────────────────────
// Ref: Julien_Matthey "JM_AMB_Room Tone 01_MONO" (Freesound 837886, CC0 1.0) real noise-floor spectrogram.
function drawRoomTone(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'ROOM TONE');
  const compact = state.isCard || w < 280;
  const cycle = 5.6;
  const raw = ((t % cycle) + cycle) % cycle / cycle;
  const bridged = state.pointer.inside ? state.pointer.x > 0.5 : (raw >= 0.45);
  const fillAmt = state.pointer.inside
    ? clamp((state.pointer.x - 0.32) / 0.36)
    : SWEEP_EASE(clamp((raw - 0.38) / 0.18)) * (1 - SWEEP_EASE(clamp((raw - 0.88) / 0.10)));

  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, w, h);
  drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });

  const gx0 = w * 0.36, gw = w * 0.28;
  const holeAlpha = 1 - fillAmt;
  if (holeAlpha > 0.02) {
    ctx.save();
    ctx.fillStyle = `rgba(4, 5, 8, ${0.94 * holeAlpha})`;
    ctx.fillRect(gx0, 0, gw, h);
    ctx.strokeStyle = `rgba(224, 90, 71, ${0.85 * holeAlpha})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(gx0, 2, gw, h - 4);
    ctx.setLineDash([]);
    ctx.restore();
  } else {
    ctx.save();
    ctx.strokeStyle = 'rgba(76, 217, 138, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gx0, 2, gw, h - 4);
    ctx.restore();
  }

  const baseY = h * 0.85;
  ctx.save();
  ctx.beginPath();
  const mono = monotoneX(ctx);
  mono.lineStart();
  for (let i = 0; i <= 40; i++) {
    const p = i / 40;
    const inGap = p > 0.36 && p < 0.64;
    const amp = ROOM_RMS(p) * (inGap ? fillAmt : 1);
    mono.point(p * w, baseY - amp * h * 0.10);
  }
  mono.lineEnd();
  ctx.strokeStyle = bridged ? MINT : CRIMSON;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  const phX = (((t / 4.2) % 1) * w);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(phX, 0); ctx.lineTo(phX, h); ctx.stroke();

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, bridged ? 'ROOM TONE BRIDGED · -48dB' : 'DEAD-AIR HOLE · -∞ dB', bridged ? MINT : CRIMSON, compact);
  drawBadge(ctx, `ROOM TONE · REAL NOISE FLOOR`, w, h, true);
}

// ── 3. SUB DROP (低频重击) ──────────────────────────────────────────────────
// Ref: uzerx "SUB OCEANO G sharp.wav" (Freesound 81149, CC0 1.0) real sub-bass drop spectrogram + waveform.
// Maps real ZCR-measured 93Hz -> 29Hz pitch drop accurately onto the glowing sub-bass energy band of the log spectrogram.
function drawSubDrop(ctx, w, h, t, state) {
  const img = state.img;
  if (!img?.naturalWidth) return drawSlate(ctx, w, h, 'SUB DROP');
  const compact = state.isCard || w < 280;
  const u = state.pointer.inside ? clamp(state.pointer.x, 0.02, 0.98) : ((t / 4.4) % 1);

  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, w, h);
  drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });

  const specH = h * 0.70;
  // Map measured Hz (29..93Hz) logarithmically onto the actual white-hot sub-bass zone (y: 0.66..0.93 of specH)
  const hzToY = (hz) => {
    const norm = clamp((Math.log(Math.max(20, hz)) - Math.log(25)) / (Math.log(100) - Math.log(25)), 0, 1);
    return lerp(specH * 0.93, specH * 0.64, norm);
  };

  ctx.save();
  ctx.beginPath();
  const mono = monotoneX(ctx);
  mono.lineStart();
  for (let i = 0; i <= 36; i++) {
    const p = i / 36;
    mono.point(p * w, hzToY(SUB_FREQ_HZ(p)));
  }
  mono.lineEnd();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  const px = u * w;
  const env = SUB_RMS(u);
  const hz = Math.round(SUB_FREQ_HZ(u));
  const py = hzToY(hz);

  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();

  ctx.fillStyle = `rgba(56, 189, 248, ${0.26 * env})`;
  ctx.beginPath(); ctx.arc(px, py, 9 + env * 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.beginPath(); ctx.arc(px, py, 4.8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();

  drawTopPill(ctx, compact ? 8 : 12, compact ? 8 : 10, `SUB DROP · ${hz} Hz · AMP ${Math.round(env * 100)}%`, AMBER, compact);
  drawBadge(ctx, `SUB DROP · REAL 93→29Hz DROP`, w, h, true);
}

export const AUDIO_SIGNAL_DEMOS = {
  'low-pass-filter': drawLowPassFilter,
  'room-tone': drawRoomTone,
  'sub-drop': drawSubDrop,
};
