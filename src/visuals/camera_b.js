// Camera & Editing Visual Demos — Part B (7 high-craft 60fps Canvas demos)
// Slugs: j-cut-l-cut, whip-pan, jump-cut, establishing-shot, dutch-angle, split-screen, smash-cut

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeInCubic,
  springEval,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';
import { shouldShowHud } from './photo_fx.js';
import bezierEasing from './vendor/bezier-easing.js';
import interpolateBasis from './vendor/d3-basis.js';
import interpolateDiscrete from './vendor/d3-discrete.js';
import { sinOut } from './vendor/d3-ease-sin.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

// Deterministic pseudo-noise for realistic audio waveforms & film grain
function waveSample(i, seed = 0) {
  const s1 = Math.sin(i * 0.73 + seed * 1.9);
  const s2 = Math.sin(i * 1.87 + seed * 3.1) * 0.55;
  const s3 = Math.cos(i * 3.41 - seed * 2.3) * 0.3;
  return clamp(Math.abs(s1 + s2 + s3) / 1.85, 0.08, 1);
}

// Draw stylized cinema corner brackets
function drawViewfinderBrackets(ctx, x, y, w, h, len = 10, color = 'rgba(255,255,255,0.45)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  // TL
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  // TR
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  // BL
  ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
  // BR
  ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// 1. J-CUT & L-CUT
// Matches Final Cut Pro reference (Side Jacob MS 3 -> Master shot Debra 1 CU)
// ============================================================================
function drawJCutLCut(ctx, w, h, t, state) {
  const compact = w < 300;
  const img = state.img;

  // Background: FCP dark slate
  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, w, h);

  // Alternate between J-Cut (Audio B leads) and L-Cut (Audio A trails) every 4.5s, or click to toggle
  const cycleDur = 4.5;
  const autoMode = Math.floor(t / cycleDur) % 2; // 0 = J-Cut, 1 = L-Cut
  const isLCut = (autoMode + state.clickCount) % 2 === 1;

  // Playhead progress 0..1 (hover X scrubs directly)
  const prog = state.pointer.inside
    ? clamp((state.pointer.x - 0.06) / 0.88, 0, 1)
    : (t % cycleDur) / cycleDur;

  const pad = compact ? 8 : 12;
  const topH = Math.round(h * 0.42);
  const tlY = topH + (compact ? 6 : 10);
  const tlH = h - tlY - (compact ? 30 : 34);
  const tlX = pad;
  const tlW = w - pad * 2;

  // Cut positions (normalized 0..1 along timeline)
  const vCut = 0.5;
  const aCut = isLCut ? 0.68 : 0.32;
  const videoIsB = prog >= vCut;
  const audioIsB = prog >= aCut;
  const inOverlap = isLCut
    ? (prog >= vCut && prog < aCut)
    : (prog >= aCut && prog < vCut);

  // --- TOP: Monitor Preview + Audio Status Panel ---
  const monH = topH - pad;
  const monW = Math.min(Math.round(monH * 1.65), Math.round(w * 0.48));
  const monX = pad;
  const monY = pad;

  // Monitor frame
  ctx.save();
  roundRect(ctx, monX, monY, monW, monH, 5);
  ctx.clip();
  ctx.fillStyle = '#0c0d10';
  ctx.fillRect(monX, monY, monW, monH);

  // Crop real video thumbnails from FCP reference image
  // Clip A: Side Jacob MS 3 (sx: 0.155..0.465, sy: 0.145..0.39)
  // Clip B: Master shot Debra (sx: 0.485..0.815, sy: 0.145..0.39)
  if (img) {
    const cropA = { sx: 0.155, sy: 0.148, sw: 0.31, sh: 0.242, fit: 'cover' };
    const cropB = { sx: 0.485, sy: 0.148, sw: 0.33, sh: 0.242, fit: 'cover' };
    drawImageFit(ctx, img, monX, monY, monW, monH, videoIsB ? cropB : cropA);
  } else {
    ctx.fillStyle = videoIsB ? '#3a2c22' : '#4a3c20';
    ctx.fillRect(monX, monY, monW, monH);
  }

  // Subtle video clip tag inside monitor
  ctx.fillStyle = 'rgba(12, 14, 18, 0.72)';
  roundRect(ctx, monX + 5, monY + 5, compact ? 42 : 76, 15, 3);
  ctx.fill();
  ctx.font = `600 ${compact ? 8 : 9}px ${MONO}`;
  ctx.fillStyle = videoIsB ? '#f5c06f' : '#e6e1d6';
  ctx.textBaseline = 'middle';
  ctx.fillText(videoIsB ? (compact ? 'VID B' : 'VID B · DEBRA') : (compact ? 'VID A' : 'VID A · JACOB'), monX + 9, monY + 12.5);
  ctx.restore();

  // Monitor crisp border (pulses when video cuts)
  ctx.save();
  roundRect(ctx, monX, monY, monW, monH, 5);
  ctx.strokeStyle = videoIsB ? 'rgba(245, 192, 111, 0.55)' : 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // --- TOP RIGHT: Live Audio Monitor + Cut State Readout ---
  const infoX = monX + monW + (compact ? 8 : 12);
  const infoW = w - infoX - pad;
  const infoY = monY;
  const infoH = monH;

  ctx.save();
  roundRect(ctx, infoX, infoY, infoW, infoH, 5);
  ctx.fillStyle = '#1b1f27';
  ctx.fill();
  ctx.strokeStyle = inOverlap
    ? (isLCut ? 'rgba(245, 158, 11, 0.75)' : 'rgba(56, 189, 248, 0.75)')
    : 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = inOverlap ? 1.5 : 1;
  ctx.stroke();

  // Mode header
  ctx.font = `700 ${compact ? 9 : 11}px ${MONO}`;
  ctx.fillStyle = isLCut ? '#f59e0b' : '#38bdf8';
  ctx.textBaseline = 'top';
  ctx.fillText(isLCut ? 'L-CUT' : 'J-CUT', infoX + 8, infoY + 7);

  if (!compact) {
    ctx.font = `500 9px ${SANS}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.fillText(isLCut ? 'Audio A lingers after cut' : 'Audio B enters before cut', infoX + 8, infoY + 21);
  }

  // Live audio bars
  const barY = infoY + infoH - (compact ? 18 : 24);
  const barH = compact ? 12 : 16;
  const barX = infoX + 8;
  const barW = infoW - 16;
  const barCount = compact ? 14 : 22;
  const step = barW / barCount;

  for (let i = 0; i < barCount; i++) {
    const amp = waveSample(i * 1.3 + t * 9, audioIsB ? 5.2 : 1.1);
    const bh = Math.max(2, amp * barH);
    ctx.fillStyle = audioIsB ? '#38bdf8' : '#60a5fa';
    ctx.globalAlpha = inOverlap ? 0.95 : 0.72;
    ctx.fillRect(barX + i * step, barY + (barH - bh) * 0.5, Math.max(1.5, step - 1.5), bh);
  }
  ctx.globalAlpha = 1;

  // Audio source pill
  ctx.font = `600 ${compact ? 8 : 9}px ${MONO}`;
  ctx.fillStyle = inOverlap ? '#ffffff' : 'rgba(186, 230, 253, 0.85)';
  ctx.textAlign = 'right';
  ctx.fillText(audioIsB ? 'AUD B' : 'AUD A', infoX + infoW - 8, infoY + 7);
  ctx.textAlign = 'left';
  ctx.restore();

  // --- BOTTOM: NLE Timeline (V1 Video Track + A1/A2 Blue Audio Tracks) ---
  ctx.save();
  roundRect(ctx, tlX, tlY, tlW, tlH, 6);
  ctx.fillStyle = '#101317';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const trackPad = 6;
  const labelW = compact ? 18 : 24;
  const innerX = tlX + labelW;
  const innerW = tlW - labelW - trackPad;
  const vH = Math.round((tlH - trackPad * 3) * 0.48);
  const aH = tlH - trackPad * 3 - vH;
  const vY = tlY + trackPad;
  const aY = vY + vH + trackPad;

  // Track labels
  ctx.font = `700 ${compact ? 8 : 9}px ${MONO}`;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
  ctx.textBaseline = 'middle';
  ctx.fillText('V1', tlX + 5, vY + vH / 2);
  ctx.fillText('A1', tlX + 5, aY + aH / 2);

  const vCutX = innerX + innerW * vCut;
  const aCutX = innerX + innerW * aCut;

  // Overlap highlight band (the signature J or L offset zone!)
  const ovLeft = Math.min(vCutX, aCutX);
  const ovW = Math.abs(aCutX - vCutX);
  ctx.fillStyle = isLCut ? 'rgba(245, 158, 11, 0.13)' : 'rgba(56, 189, 248, 0.13)';
  ctx.fillRect(ovLeft, tlY + 2, ovW, tlH - 4);

  // Video Clip A (Side Jacob MS 3)
  ctx.save();
  roundRect(ctx, innerX, vY, vCutX - innerX - 1.5, vH, 4);
  ctx.clip();
  ctx.fillStyle = '#2d415e';
  ctx.fillRect(innerX, vY, vCutX - innerX - 1.5, vH);
  if (img) {
    ctx.globalAlpha = !videoIsB ? 0.92 : 0.45;
    drawImageFit(ctx, img, innerX, vY + (compact ? 0 : 10), vCutX - innerX - 1.5, vH - (compact ? 0 : 10), {
      sx: 0.155, sy: 0.148, sw: 0.31, sh: 0.242, fit: 'cover',
    });
    ctx.globalAlpha = 1;
  }
  if (!compact) {
    ctx.fillStyle = 'rgba(38, 60, 92, 0.92)';
    ctx.fillRect(innerX, vY, vCutX - innerX - 1.5, 11);
    ctx.font = `600 8px ${SANS}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textBaseline = 'middle';
    ctx.fillText('Side Jacob MS 3', innerX + 5, vY + 5.5);
  }
  ctx.restore();

  // Video Clip B (Master shot Debra)
  ctx.save();
  roundRect(ctx, vCutX + 1.5, vY, innerX + innerW - vCutX - 1.5, vH, 4);
  ctx.clip();
  ctx.fillStyle = '#2a3d58';
  ctx.fillRect(vCutX + 1.5, vY, innerX + innerW - vCutX - 1.5, vH);
  if (img) {
    ctx.globalAlpha = videoIsB ? 0.92 : 0.45;
    drawImageFit(ctx, img, vCutX + 1.5, vY + (compact ? 0 : 10), innerX + innerW - vCutX - 1.5, vH - (compact ? 0 : 10), {
      sx: 0.485, sy: 0.148, sw: 0.33, sh: 0.242, fit: 'cover',
    });
    ctx.globalAlpha = 1;
  }
  if (!compact) {
    ctx.fillStyle = 'rgba(38, 60, 92, 0.92)';
    ctx.fillRect(vCutX + 1.5, vY, innerX + innerW - vCutX - 1.5, 11);
    ctx.font = `600 8px ${SANS}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textBaseline = 'middle';
    ctx.fillText('Master shot Debra', vCutX + 6, vY + 5.5);
  }
  ctx.restore();

  // Audio Clips (FCP signature blue waveform blocks!)
  const drawAudioBlock = (x, bw, label, active, seed, highlight) => {
    if (bw < 4) return;
    ctx.save();
    roundRect(ctx, x, aY, bw, aH, 4);
    ctx.fillStyle = active ? '#284c7a' : '#1b314f';
    ctx.fill();
    ctx.strokeStyle = highlight ? '#facc15' : (active ? 'rgba(96, 165, 250, 0.85)' : 'rgba(96, 165, 250, 0.3)');
    ctx.lineWidth = highlight ? 1.5 : 1;
    ctx.stroke();

    // Waveform silhouette inside audio block
    ctx.save();
    roundRect(ctx, x + 1, aY + 1, bw - 2, aH - 2, 3);
    ctx.clip();
    ctx.fillStyle = active ? 'rgba(125, 195, 255, 0.72)' : 'rgba(96, 150, 215, 0.38)';
    const cols = Math.max(8, Math.floor(bw / 2.5));
    const cw = bw / cols;
    for (let i = 0; i < cols; i++) {
      const amp = waveSample(i * 0.65, seed);
      const wh = amp * (aH * 0.68);
      ctx.fillRect(x + i * cw, aY + aH - wh, Math.max(1, cw - 0.5), wh);
    }
    // 0dB center line
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x, aY + aH * 0.45, bw, 0.8);
    if (!compact && bw > 56) {
      ctx.font = `600 8px ${SANS}`;
      ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
      ctx.textBaseline = 'top';
      ctx.fillText(label, x + 5, aY + 3);
    }
    ctx.restore();
    ctx.restore();
  };

  drawAudioBlock(innerX, aCutX - innerX - 1.5, 'Jacob Audio', !audioIsB, 1.3, isLCut && inOverlap);
  drawAudioBlock(aCutX + 1.5, innerX + innerW - aCutX - 1.5, 'Debra Audio', audioIsB, 4.7, !isLCut && inOverlap);

  // Dashed vertical cut guides (Video cut vs Audio cut)
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
  ctx.beginPath();
  ctx.moveTo(vCutX, tlY + 2);
  ctx.lineTo(vCutX, tlY + tlH - 2);
  ctx.stroke();

  ctx.strokeStyle = isLCut ? 'rgba(245, 158, 11, 0.85)' : 'rgba(56, 189, 248, 0.85)';
  ctx.beginPath();
  ctx.moveTo(aCutX, tlY + 2);
  ctx.lineTo(aCutX, tlY + tlH - 2);
  ctx.stroke();
  ctx.restore();

  // Playhead
  const phX = innerX + innerW * prog;
  ctx.save();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(phX, tlY - 2);
  ctx.lineTo(phX, tlY + tlH + 2);
  ctx.stroke();

  // Playhead cap triangle
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(phX - 4.5, tlY - 3);
  ctx.lineTo(phX + 4.5, tlY - 3);
  ctx.lineTo(phX, tlY + 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  const badgeText = isLCut
    ? (inOverlap ? 'L-CUT · AUDIO A LINGERING' : 'L-CUT · VIDEO CUTS FIRST')
    : (inOverlap ? 'J-CUT · AUDIO B LEADING' : 'J-CUT · AUDIO CUTS FIRST');
  drawBadge(ctx, badgeText, w, h, true);
}

// ============================================================================
// 2. WHIP PAN — Blender Institute "Caminandes 3: Llamigos" (2016, CC BY 4.0)
// Open-source 3D animated film 12-frame sequence (31.84s–32.51s, native 3D
// rendered horizontal motion blur; animated open movie, not live-action camera):
// penguin Oti on snowy railway tracks -> horizontal directional blur streaks ->
// rapid whip arrival & crisp lock onto giant oncoming steam locomotive.
// Metrics below are pixel-measured on the 12 extracted 1080p frames (mean |dI/dy| / |dI/dx|);
// no unverified angular velocity (°/s) is assumed or displayed.
// OSS Reuse: bezier-easing v2.1.0 (MIT), d3-interpolate v3.0.1 basis &
// discrete (ISC), d3-ease v3.0.1 sin (BSD-3-Clause).
// ============================================================================
const WHIP_PACE_FWD = bezierEasing(0.56, 0.02, 0.22, 1.0);
const WHIP_PACE_REV = bezierEasing(0.45, 0.0, 0.25, 1.0);
// Pixel-measured H/V directional gradient ratio & normalized streak index across F01..F12
const WHIP_TIMES_12 = [31.84, 31.96, 32.01, 32.05, 32.09, 32.13, 32.18, 32.22, 32.26, 32.30, 32.38, 32.51];
const WHIP_HV_12 = [2.16, 2.37, 4.57, 7.56, 7.56, 14.17, 5.01, 3.38, 2.41, 1.22, 1.21, 1.20];
const WHIP_STREAK_CURVE = interpolateBasis([0.073, 0.090, 0.259, 0.490, 0.490, 1.000, 0.293, 0.168, 0.093, 0.001, 0.001, 0.000]);
const WHIP_STEP_12 = interpolateDiscrete([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const WHIP_STEP_4 = interpolateDiscrete([0, 1, 2, 3]);
const WHIP_COVER_MAP = [0, 5, 7, 11];

function drawWhipPan(ctx, w, h, t, state) {
  const img = state.img;
  const showHud = shouldShowHud(state, w);
  const compact = !showHud || w < 300;
  ctx.fillStyle = '#0e1014';
  ctx.fillRect(0, 0, w, h);

  if (!img || !(img.naturalWidth > 0)) {
    ctx.fillStyle = 'rgba(246, 243, 236, 0.45)';
    ctx.font = `600 11px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WHIP PAN · LOADING FRAMES', w * 0.5, h * 0.5);
    return;
  }

  // Detect 4x3 12-frame sprite sheet (1600x675, ratio ~2.37) vs 2x2 cover fallback (1280x720, ratio ~1.78)
  const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const isSheet = ratio > 2.10;
  const cols = isSheet ? 4 : 2;
  const rows = isSheet ? 3 : 2;
  const total = cols * rows;

  // 3.6s loop calibrated so:
  //   t = 0.4s -> Shot A (sharp penguin Oti on tracks, F01/12)
  //   t = 1.5s -> Peak horizontal whip-pan blur streaks (F06/12)
  //   t = 2.8s -> Shot B (crisp locked steam locomotive, F12/12)
  const period = 3.6;
  const cyc = ((t % period) + period) % period / period;
  let seqU = 0; // 0 = Shot A (F01), 1 = Shot B (F12)
  let reverseWhip = false;

  if (state.pointer?.inside) {
    seqU = clamp(state.pointer.x, 0, 0.999);
  } else if (cyc < 0.28) {
    // Shot A crisp hold with subtle pre-whip anticipation into F02
    seqU = (cyc / 0.28) * 0.08;
  } else if (cyc < 0.62) {
    // Rapid horizontal whip pan A -> B across real blur frames (peaks right at t = 1.5s)
    const p = (cyc - 0.28) / 0.34;
    seqU = 0.08 + WHIP_PACE_FWD(p) * 0.84;
  } else if (cyc < 0.88) {
    // Crisp locked settle & hold on Shot B (giant locomotive)
    const p = (cyc - 0.62) / 0.26;
    seqU = 0.92 + sinOut(p) * 0.08;
  } else {
    // Fast return whip back to Shot A
    const p = (cyc - 0.88) / 0.12;
    seqU = 1.0 - WHIP_PACE_REV(p);
    reverseWhip = true;
  }

  const fIdx = isSheet ? WHIP_STEP_12(clamp(seqU, 0, 0.9999)) : WHIP_STEP_4(clamp(seqU, 0, 0.9999));
  const realIdx = isSheet ? fIdx : WHIP_COVER_MAP[fIdx];
  const streak = clamp(WHIP_STREAK_CURVE(clamp(seqU, 0, 1)), 0, 1);
  const hvVal = WHIP_HV_12[realIdx] ?? 1.2;
  const srcSec = WHIP_TIMES_12[realIdx] ?? 31.84;
  const inBlur = hvVal >= 3.0;

  const stripH = showHud ? 34 : 0;
  const stageH = h - stripH;

  // Draw the original animated-film frame + cinema vignette cleanly from the sprite sheet.
  // Cache each rendered discrete frame+vignette at exact physical pixel size on state.custom
  // to avoid redundant CPU Lanczos rescaling & radial-gradient rasterization in software mode.
  const c = fIdx % cols;
  const r = Math.floor(fIdx / cols);
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: 1, d: 1 };
  const scaleX = Math.max(1, Math.abs(m.a) || 1);
  const scaleY = Math.max(1, Math.abs(m.d) || 1);
  const physW = Math.max(1, Math.round(w * scaleX));
  const physH = Math.max(1, Math.round(stageH * scaleY));

  let blittedCached = false;
  if (state?.custom && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const cache = (state.custom._whipFrameCache ||= new Map());
    const key = `${fIdx}|${cols}x${rows}|${physW}x${physH}`;
    let off = cache.get(key);
    if (!off) {
      off = document.createElement('canvas');
      off.width = physW;
      off.height = physH;
      const octx = off.getContext('2d');
      if (octx) {
        octx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        drawImageFit(octx, img, 0, 0, w, stageH, {
          sx: c / cols,
          sy: r / rows,
          sw: 1 / cols,
          sh: 1 / rows,
          fit: 'cover',
        });
        const vig = octx.createRadialGradient(w * 0.5, stageH * 0.5, Math.min(w, stageH) * 0.32, w * 0.5, stageH * 0.5, Math.max(w, stageH) * 0.74);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(8,10,14,0.34)');
        octx.fillStyle = vig;
        octx.fillRect(0, 0, w, stageH);
        if (cache.size >= 12) cache.delete(cache.keys().next().value);
        cache.set(key, off);
      } else {
        off = null;
      }
    }
    if (off) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, stageH);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, physW, physH, 0, 0, w, stageH);
      blittedCached = true;
    }
  }

  if (!blittedCached) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, stageH);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawImageFit(ctx, img, 0, 0, w, stageH, {
      sx: c / cols,
      sy: r / rows,
      sw: 1 / cols,
      sh: 1 / rows,
      fit: 'cover',
    });

    // Subtle cinema vignette
    const vig = ctx.createRadialGradient(w * 0.5, stageH * 0.5, Math.min(w, stageH) * 0.32, w * 0.5, stageH * 0.5, Math.max(w, stageH) * 0.74);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8,10,14,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, stageH);
  }

  // Subtle viewfinder corner brackets that light cyan during high horizontal-blur frames
  if (showHud) {
    drawViewfinderBrackets(
      ctx,
      10,
      10,
      w - 20,
      stageH - 20,
      compact ? 8 : 11,
      inBlur ? 'rgba(56, 189, 248, 0.85)' : 'rgba(255, 255, 255, 0.38)'
    );
  }
  ctx.restore();

  if (!showHud) return;

  // Top-left stage + real film timestamp & measured H/V blur ratio pill (detail view only; no unverified °/s)
  const stageLabel = inBlur
    ? (reverseWhip ? `◀ WHIP RETURN · ${srcSec.toFixed(2)}s · H/V ${hvVal.toFixed(1)}×` : `⚡ WHIP BLUR · ${srcSec.toFixed(2)}s · H/V ${hvVal.toFixed(1)}×`)
    : (seqU < 0.5 ? `SHOT A · ${srcSec.toFixed(2)}s · TRACKS` : `SHOT B · ${srcSec.toFixed(2)}s · LOCOMOTIVE`);
  const pillColor = inBlur ? '#38bdf8' : (seqU < 0.5 ? '#e8a848' : '#4cd98a');

  ctx.save();
  ctx.font = `600 10px ${MONO}`;
  const tw = ctx.measureText(stageLabel).width;
  const px = 12, py = 10, ph = 20, pw = tw + 24;
  roundRect(ctx, px, py, pw, ph, 5);
  ctx.fillStyle = 'rgba(14, 16, 20, 0.78)';
  ctx.fill();
  ctx.strokeStyle = inBlur ? 'rgba(56, 189, 248, 0.55)' : 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px + 9, py + ph * 0.5, 3, 0, Math.PI * 2);
  ctx.fillStyle = pillColor;
  ctx.fill();
  ctx.fillStyle = 'rgba(246, 243, 236, 0.94)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(stageLabel, px + 17, py + ph * 0.5 + 0.5);

  // Top-right compact d3-basis measured H/V blur-ratio sparkline
  if (w >= 340) {
    const sw = 82, sh = 24;
    const sx = w - sw - 12, sy = 10;
    roundRect(ctx, sx, sy, sw, sh, 5);
    ctx.fillStyle = 'rgba(14, 16, 20, 0.76)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const vx = sx + 6 + u * (sw - 12);
      const vy = sy + sh - 4 - WHIP_STREAK_CURVE(u) * (sh - 9);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const curX = sx + 6 + clamp(seqU, 0, 1) * (sw - 12);
    const curY = sy + sh - 4 - streak * (sh - 9);
    ctx.beginPath();
    ctx.arc(curX, curY, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = pillColor;
    ctx.fill();
  }
  ctx.restore();

  // Bottom filmstrip timeline bar (leaves bottom-left free for drawBadge)
  ctx.fillStyle = '#0d0e11';
  ctx.fillRect(0, stageH, w, stripH);
  const padL = Math.min(w * 0.48, 166);
  const padR = 12;
  const barY = stageH + Math.round((stripH - 9) * 0.5);
  const barW = Math.max(44, w - padL - padR);
  const gap = 3;
  const cw = (barW - gap * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    const x = padL + i * (cw + gap);
    const ci = isSheet ? i : WHIP_COVER_MAP[i];
    const isBlurCell = (WHIP_HV_12[ci] ?? 1.2) >= 3.0;
    roundRect(ctx, x, barY, Math.max(2, cw), 9, 2);
    ctx.fillStyle = i === fIdx
      ? (isBlurCell ? '#38bdf8' : '#e8a848')
      : (isBlurCell ? 'rgba(56, 189, 248, 0.34)' : 'rgba(255, 255, 255, 0.14)');
    ctx.fill();
  }

  drawBadge(ctx, `WHIP PAN · 3D ANIM · F${String(fIdx + 1).padStart(2, '0')}/${total}`, w, h, true);
}

// ============================================================================
// 3. JUMP CUT — Georges Méliès 1896 "Escamotage d'une dame" (8-frame locked-tripod splice sheet)
// Real historical stop-trick / jump-cut archive + stepped NLE excised timeline gaps
// ============================================================================
function drawJumpCut(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;
  ctx.fillStyle = '#111214';
  ctx.fillRect(0, 0, w, h);

  // Detect 4x2 frameSheet (1120x424, ratio ~2.64) vs 2x2 cover fallback (840x638, ratio ~1.32)
  const isSheet = Boolean(img && img.naturalWidth && img.naturalHeight && (img.naturalWidth / img.naturalHeight) > 2.0);
  const beats = isSheet
    ? [
        { tc: '00:25:00', col: 0, row: 0, cols: 4, rows: 2, delta: 'LOCKED CAM', cut: false },
        { tc: '00:29:00', col: 1, row: 0, cols: 4, rows: 2, delta: '+4s', cut: false },
        { tc: '00:34:00', col: 2, row: 0, cols: 4, rows: 2, delta: '+5s DRAPE', cut: false },
        { tc: '00:40:00', col: 3, row: 0, cols: 4, rows: 2, delta: 'JUMP · VANISH!', cut: true },
        { tc: '00:43:00', col: 0, row: 1, cols: 4, rows: 2, delta: '+3s EMPTY', cut: false },
        { tc: '00:46:00', col: 1, row: 1, cols: 4, rows: 2, delta: '+3s GESTURE', cut: false },
        { tc: '00:49:00', col: 2, row: 1, cols: 4, rows: 2, delta: 'JUMP · SKELETON!', cut: true },
        { tc: '00:52:00', col: 3, row: 1, cols: 4, rows: 2, delta: '+3s BOW', cut: false },
      ]
    : [
        { tc: '00:25:00', col: 0, row: 0, cols: 2, rows: 2, delta: 'LOCKED CAM', cut: false },
        { tc: '00:34:00', col: 1, row: 0, cols: 2, rows: 2, delta: '+9s CUT', cut: true },
        { tc: '00:43:00', col: 0, row: 1, cols: 2, rows: 2, delta: 'JUMP · VANISH!', cut: true },
        { tc: '00:52:00', col: 1, row: 1, cols: 2, rows: 2, delta: 'JUMP · SKELETON!', cut: true },
      ];

  const beatDur = isSheet ? 0.55 : 0.85;
  const totalDur = beatDur * beats.length;
  const u = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : (t % totalDur) / totalDur;
  const beatIdx = Math.min(beats.length - 1, Math.floor(u * beats.length));
  const beatLocal = (u * beats.length) % 1;
  const active = beats[beatIdx];

  const pad = compact ? 8 : 10;
  const tlH = compact ? 34 : 42;
  const frameX = pad;
  const frameY = pad;
  const frameW = w - pad * 2;
  const frameH = h - tlH - pad * 2 - 26;

  // --- MAIN LOCKED-CAMERA ARCHIVE FRAME ---
  ctx.save();
  roundRect(ctx, frameX, frameY, frameW, frameH, 5);
  ctx.clip();
  ctx.fillStyle = '#09090b';
  ctx.fillRect(frameX, frameY, frameW, frameH);

  if (img && img.naturalWidth) {
    const sx = active.col / active.cols;
    const sy = active.row / active.rows;
    const sw = 1 / active.cols;
    const sh = 1 / active.rows;
    drawImageFit(ctx, img, frameX, frameY, frameW, frameH, { sx, sy, sw, sh, fit: 'cover' });
  }

  // Crisp 2-frame splice flash right on hard stop-trick jump cuts
  if (active.cut && beatLocal < 0.14 && !state.pointer.inside) {
    const flash = (1 - beatLocal / 0.14) * 0.34;
    ctx.fillStyle = `rgba(255, 255, 255, ${flash.toFixed(3)})`;
    ctx.fillRect(frameX, frameY, frameW, frameH);
  }

  // Top-left live jumping timecode pill
  ctx.fillStyle = 'rgba(12, 13, 16, 0.82)';
  roundRect(ctx, frameX + 7, frameY + 7, compact ? 74 : 96, 18, 4);
  ctx.fill();
  ctx.font = `700 ${compact ? 9 : 10}px ${MONO}`;
  ctx.fillStyle = active.cut ? '#f97316' : '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.fillText(`TC ${active.tc}`, frameX + 12, frameY + 16.5);

  // Top-right jump splice badge
  const tagW = compact ? 70 : 96;
  ctx.fillStyle = active.cut ? 'rgba(220, 38, 38, 0.88)' : 'rgba(18, 20, 24, 0.78)';
  roundRect(ctx, frameX + frameW - tagW - 7, frameY + 7, tagW, 18, 4);
  ctx.fill();
  ctx.font = `700 ${compact ? 7.5 : 8.5}px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(active.delta, frameX + frameW - tagW / 2 - 7, frameY + 16.5);
  ctx.textAlign = 'left';
  ctx.restore();

  // Crisp frame border
  ctx.save();
  roundRect(ctx, frameX, frameY, frameW, frameH, 5);
  ctx.strokeStyle = active.cut ? 'rgba(249, 115, 22, 0.82)' : 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // --- LOWER NLE TIMELINE WITH EXCISED GAPS ---
  const tlX = pad;
  const tlY = frameY + frameH + 6;
  const tlW = w - pad * 2;

  ctx.save();
  roundRect(ctx, tlX, tlY, tlW, tlH, 5);
  ctx.fillStyle = '#181a1f';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const innerPad = 6;
  const trackX = tlX + innerPad;
  const trackY = tlY + innerPad;
  const trackW = tlW - innerPad * 2;
  const trackH = tlH - innerPad * 2;

  // Dynamic NLE clip blocks matching beats.length (8 archive frames or 4 cover frames) with excised red cut markers
  const count = beats.length;
  const gapW = compact ? (count > 4 ? 4 : 10) : (count > 4 ? 7 : 16);
  const clipW = (trackW - gapW * (count - 1)) / count;

  for (let i = 0; i < count; i++) {
    const cx = trackX + i * (clipW + gapW);
    const isCurrent = i === beatIdx;

    roundRect(ctx, cx, trackY, clipW, trackH, 3);
    ctx.fillStyle = isCurrent ? (beats[i].cut ? '#dc2626' : '#3b82f6') : '#273244';
    ctx.fill();
    ctx.strokeStyle = isCurrent ? '#ffffff' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = isCurrent ? 1.4 : 1;
    ctx.stroke();

    ctx.font = `600 ${compact ? 7.5 : 8.5}px ${MONO}`;
    ctx.fillStyle = isCurrent ? '#ffffff' : 'rgba(203,213,225,0.68)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(`F${i + 1}`, cx + clipW / 2, trackY + trackH / 2);

    if (i < count - 1) {
      const nextIsCut = beats[i + 1].cut;
      const gx = cx + clipW + 1;
      const gw = Math.max(2, gapW - 2);
      ctx.fillStyle = nextIsCut ? 'rgba(239, 68, 68, 0.34)' : 'rgba(148, 163, 184, 0.14)';
      ctx.fillRect(gx, trackY + 2, gw, trackH - 4);
      if (nextIsCut && gw >= 3) {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx + 1, trackY + 4);
        ctx.lineTo(gx + gw - 1, trackY + trackH - 4);
        ctx.moveTo(gx + gw - 1, trackY + 4);
        ctx.lineTo(gx + 1, trackY + trackH - 4);
        ctx.stroke();
      }
    }
  }
  ctx.textAlign = 'left';

  // Playhead physically jumps across excised gaps!
  const phX = trackX + beatIdx * (clipW + gapW) + beatLocal * clipW;
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(phX, tlY - 2);
  ctx.lineTo(phX, tlY + tlH + 2);
  ctx.stroke();
  ctx.restore();

  drawBadge(ctx, `JUMP CUT · F${beatIdx + 1}/${count} · ${active.delta}`, w, h, true);
}

// ============================================================================
// 4. ESTABLISHING SHOT
// Real blue-hour Tokyo skyline with anamorphic scope + spatial locator inset
// ============================================================================
function drawEstablishingShot(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, w, h);

  // Slow majestic establishing pull-out & horizontal drift (6s loop)
  const drift = Math.sin(t * 0.45) * 0.5 + 0.5;
  const barH = Math.round(h * (compact ? 0.08 : 0.1));
  const viewY = barH;
  const viewH = h - barH * 2;

  // Slightly wider -> slightly tighter establishing sweep
  const sw = lerp(0.98, 0.90, drift);
  const sh = lerp(0.96, 0.88, drift);
  const sx = lerp(0.01, 0.05, drift);
  const sy = lerp(0.02, 0.06, drift);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, viewY, w, viewH);
  ctx.clip();

  if (img) {
    drawImageFit(ctx, img, 0, viewY, w, viewH, { sx, sy, sw, sh, fit: 'cover' });
  }

  // Subtle twilight atmospheric glow along horizon
  const haze = ctx.createLinearGradient(0, viewY, 0, viewY + viewH);
  haze.addColorStop(0, 'rgba(6, 16, 36, 0.22)');
  haze.addColorStop(0.55, 'rgba(18, 42, 82, 0.05)');
  haze.addColorStop(1, 'rgba(6, 10, 18, 0.36)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, viewY, w, viewH);

  // Spatial locator target (central skyscraper lit windows, or pointer-controlled!)
  const locPhase = smoothstep(0.18, 0.38, (t % 5.5) / 5.5) * (1 - smoothstep(0.86, 0.98, (t % 5.5) / 5.5));
  const showLocator = state.pointer.inside ? 1 : locPhase;

  const targetNX = state.pointer.inside ? clamp(state.pointer.x, 0.14, 0.86) : 0.42;
  const targetNY = state.pointer.inside ? clamp((state.pointer.y * h - viewY) / viewH, 0.18, 0.82) : 0.56;
  const tx = targetNX * w;
  const ty = viewY + targetNY * viewH;

  if (showLocator > 0.02) {
    ctx.save();
    ctx.globalAlpha = showLocator;

    // Reticle box on the wide skyline
    const rw = compact ? 24 : 34;
    const rh = compact ? 18 : 24;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(tx - rw / 2, ty - rh / 2, rw, rh);

    // Center crosshair dot
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(tx, ty, 2, 0, Math.PI * 2);
    ctx.fill();

    // Inset Detail Preview box (top-right, safe from bottom-right tabs!)
    const insetW = compact ? 74 : 112;
    const insetH = compact ? 48 : 70;
    const insetX = w - insetW - 12;
    const insetY = viewY + 10;

    // Leader line from target reticle to inset box
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(tx + rw / 2, ty - rh / 2);
    ctx.lineTo(insetX, insetY + insetH * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inset magnified crop from real photo
    ctx.save();
    roundRect(ctx, insetX, insetY, insetW, insetH, 4);
    ctx.clip();
    ctx.fillStyle = '#0c1018';
    ctx.fillRect(insetX, insetY, insetW, insetH);
    if (img) {
      const zW = 0.24;
      const zH = 0.24;
      const zSX = clamp(sx + targetNX * sw - zW / 2, 0, 1 - zW);
      const zSY = clamp(sy + targetNY * sh - zH / 2, 0, 1 - zH);
      drawImageFit(ctx, img, insetX, insetY, insetW, insetH, {
        sx: zSX, sy: zSY, sw: zW, sh: zH, fit: 'cover',
      });
    }
    // Inset tag
    ctx.fillStyle = 'rgba(10, 12, 18, 0.76)';
    ctx.fillRect(insetX, insetY, insetW, 13);
    ctx.font = `600 8px ${MONO}`;
    ctx.fillStyle = '#fbbf24';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEXT CUT · INT.', insetX + 5, insetY + 6.5);
    ctx.restore();

    roundRect(ctx, insetX, insetY, insetW, insetH, 4);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Cinema anamorphic letterbox bars (top & bottom)
  ctx.fillStyle = '#08090c';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillRect(0, h - barH, w, barH);

  // Subtle top telemetry coordinates in top letterbox bar
  ctx.font = `600 ${compact ? 8 : 9}px ${MONO}`;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.62)';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXT. PIAZZA SAN MARCO, VENICE · DAY', 10, barH * 0.5);
  if (!compact) {
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.58)';
    ctx.fillText('2.39:1 ANAMORPHIC', w - 10, barH * 0.5);
    ctx.textAlign = 'left';
  }

  drawBadge(ctx, showLocator > 0.5 ? 'ESTABLISHING -> LOCATE SCENE' : 'ESTABLISHING · 24mm WIDE', w, h, true);
}

// ============================================================================
// 5. DUTCH ANGLE
// Real tilted Chicago bascule bridge photo + live digital horizon roll gauge
// ============================================================================
function drawDutchAngle(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;
  ctx.fillStyle = '#121110';
  ctx.fillRect(0, 0, w, h);

  // Marcin Wichary's raised Cermak Rd Bridge photo is natively rolled ~22 deg (horizon rises left->right,
  // vertical signal pole & brick facade lean ~22 deg counter-clockwise).
  // Rotating the canvas +22 deg clockwise restores 0° LEVEL verticals; 0 deg canvas rot reveals full +22° DUTCH TILT.
  let dutchDeg;
  if (state.pointer.inside) {
    dutchDeg = lerp(0, 22, state.pointer.x);
  } else {
    const cycle = 5.0;
    const u = (t % cycle) / cycle;
    if (u < 0.22) {
      dutchDeg = 0; // Hold calm level
    } else if (u < 0.52) {
      dutchDeg = lerp(0, 20, easeInOutCubic((u - 0.22) / 0.30));
    } else if (u < 0.78) {
      dutchDeg = 20 + Math.sin((u - 0.52) * Math.PI * 2) * 0.6; // Tense hold
    } else {
      dutchDeg = lerp(20, 0, easeInOutCubic((u - 0.78) / 0.22));
    }
  }

  const tension = clamp(dutchDeg / 22, 0, 1);
  const canvasRotRad = ((22 - dutchDeg) * Math.PI) / 180;

  // Dynamic trigonometric overscale guarantees zero corner exposure at any aspect ratio & angle
  const absC = Math.abs(Math.cos(canvasRotRad));
  const absS = Math.abs(Math.sin(canvasRotRad));
  const overscale = Math.max(absC + (h / w) * absS, absC + (w / h) * absS) * 1.04;
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(canvasRotRad);
  const dw = w * overscale;
  const dh = h * overscale;
  if (img && (img.naturalWidth || img.width)) {
    drawImageFit(ctx, img, -dw / 2, -dh / 2, dw, dh, { alignY: 0.48, fit: 'cover' });
  } else {
    // Clean architectural elevation fallback when no licensed image is mounted
    const sky = ctx.createLinearGradient(0, -dh / 2, 0, dh / 2);
    sky.addColorStop(0, '#1e2430');
    sky.addColorStop(0.6, '#151820');
    sky.addColorStop(1, '#0d0e12');
    ctx.fillStyle = sky;
    ctx.fillRect(-dw / 2, -dh / 2, dw, dh);
    ctx.strokeStyle = 'rgba(210, 218, 232, 0.16)';
    ctx.lineWidth = 1;
    const step = Math.max(22, Math.round(dw / 14));
    for (let x = -dw / 2; x <= dw / 2; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, -dh / 2);
      ctx.lineTo(x, dh / 2);
      ctx.stroke();
    }
    for (let y = -dh / 2; y <= dh / 2; y += step) {
      ctx.beginPath();
      ctx.moveTo(-dw / 2, y);
      ctx.lineTo(dw / 2, y);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Dynamic psychological tension vignette (deepens as roll increases)
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.22, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(10, 8, 8, ${lerp(0.24, 0.56, tension)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // --- DIGITAL HORIZON / ROLL-ANGLE HUD ---
  const cx = w * 0.5;
  const cy = h * 0.5;
  const arcR = Math.min(w, h) * (compact ? 0.32 : 0.34);
  const hudColor = tension > 0.45
    ? `rgba(249, 115, 22, ${lerp(0.6, 0.92, tension)})`
    : 'rgba(110, 231, 183, 0.85)';

  ctx.save();
  // Fixed true-level 0° reference ticks (left & right)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(cx - arcR - 14, cy);
  ctx.lineTo(cx - arcR + 10, cy);
  ctx.moveTo(cx + arcR - 10, cy);
  ctx.lineTo(cx + arcR + 14, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Protractor arcs (left & right)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, -0.45, 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, Math.PI - 0.45, Math.PI + 0.45);
  ctx.stroke();

  // Tilted artificial horizon bar aligned parallel to the bridge road's upward tilt
  const rollRad = (-dutchDeg * Math.PI) / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rollRad);
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-arcR + 4, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(arcR - 4, 0);
  ctx.stroke();

  // Center horizon pip
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Top-left live roll readout
  ctx.fillStyle = 'rgba(14, 14, 16, 0.72)';
  roundRect(ctx, 12, 12, compact ? 84 : 112, 20, 4);
  ctx.fill();
  ctx.font = `700 ${compact ? 9 : 10}px ${MONO}`;
  ctx.fillStyle = hudColor;
  ctx.textBaseline = 'middle';
  ctx.fillText(`ROLL +${dutchDeg.toFixed(1)}°`, 18, 22.5);
  ctx.restore();

  const status = dutchDeg < 2 ? '0° LEVEL · STABLE' : `DUTCH +${dutchDeg.toFixed(0)}° · TENSION`;
  drawBadge(ctx, status, w, h, true);
}

// ============================================================================
// 6. SPLIT SCREEN
// Classic silent-cinema dual-space frame (Fireman in station | Mother & child)
// ============================================================================
function drawSplitScreen(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;
  ctx.fillStyle = '#0d0d0e';
  ctx.fillRect(0, 0, w, h);

  // Smoothly sweep split ratio between 0.36..0.64, or track pointer X directly!
  let splitRatio;
  if (state.pointer.inside) {
    splitRatio = clamp(state.pointer.x, 0.24, 0.76);
  } else {
    const wave = Math.sin(t * 0.9) * 0.5 + 0.5;
    splitRatio = lerp(0.38, 0.62, easeInOutCubic(wave));
  }

  const gap = 3;
  const leftW = Math.round(w * splitRatio - gap * 0.5);
  const rightX = leftW + gap;
  const rightW = w - rightX;

  // Subtle synchronized breathing zoom on both panes
  const breathe = Math.sin(t * 1.1) * 0.015;

  // --- PANE A (LEFT): Fireman dreaming in station ---
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, leftW, h);
  ctx.clip();
  if (img) {
    drawImageFit(ctx, img, 0, 0, leftW, h, {
      sx: 0.03 + breathe,
      sy: 0.06 + breathe,
      sw: 0.44 - breathe * 2,
      sh: 0.86 - breathe * 2,
      fit: 'cover',
    });
  }
  // Warm tungsten archival tint on Pane A
  ctx.fillStyle = 'rgba(215, 165, 95, 0.11)';
  ctx.fillRect(0, 0, leftW, h);
  ctx.restore();

  // --- PANE B (RIGHT): Mother & child in bedroom ---
  ctx.save();
  ctx.beginPath();
  ctx.rect(rightX, 0, rightW, h);
  ctx.clip();
  if (img) {
    drawImageFit(ctx, img, rightX, 0, rightW, h, {
      sx: 0.47 + breathe,
      sy: 0.05 + breathe,
      sw: 0.48 - breathe * 2,
      sh: 0.86 - breathe * 2,
      fit: 'cover',
    });
  }
  // Cool silver moonlight tint on Pane B
  ctx.fillStyle = 'rgba(115, 175, 235, 0.12)';
  ctx.fillRect(rightX, 0, rightW, h);
  ctx.restore();

  // Crisp matte divider bar + handle pip
  ctx.fillStyle = '#09090b';
  ctx.fillRect(leftW, 0, gap, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(leftW + 1, 0, 1, h);

  // Center divider grip pill
  ctx.save();
  roundRect(ctx, leftW - 4, h * 0.5 - 12, gap + 8, 24, 5);
  ctx.fillStyle = 'rgba(16, 17, 20, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(leftW + 0.5, h * 0.5 - 5, 2, 10);
  ctx.restore();

  // Top pane tags: CAM A | CAM B
  const drawPaneTag = (x, text, accent) => {
    ctx.save();
    ctx.font = `700 ${compact ? 8 : 9}px ${MONO}`;
    const tw = ctx.measureText(text).width + 12;
    roundRect(ctx, x, 10, tw, 18, 4);
    ctx.fillStyle = 'rgba(12, 13, 16, 0.76)';
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 6, 19.5);
    ctx.restore();
  };

  drawPaneTag(10, compact ? 'A · STATION' : 'CAM A · STATION', '#fbbf24');
  if (rightW > 76) {
    drawPaneTag(rightX + 8, compact ? 'B · BEDROOM' : 'CAM B · BEDROOM', '#7dd3fc');
  }

  // Synchronized dual progress strip at top edge (both panes moving in exact lockstep)
  const syncProg = (t * 0.22) % 1;
  ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.fillRect(0, 0, leftW * syncProg, 2.5);
  ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
  ctx.fillRect(rightX, 0, rightW * syncProg, 2.5);

  const pctA = Math.round(splitRatio * 100);
  drawBadge(ctx, `SPLIT · A ${pctA}% | B ${100 - pctA}%`, w, h, true);
}

// ============================================================================
// 7. SMASH CUT
// 0-frame hard cut: dark quiet flatline -> instant backlit doorway slam + dB spike
// ============================================================================
function drawSmashCut(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;

  // 4.0s cycle: 0.00..0.44 Calm Stillness -> 0.44..0.92 Instant Radiant Smash -> 0.92..1.00 Hard Cut Back
  const cycle = 4.0;
  let u = ((t + 0.7) % cycle) / cycle;
  if (state.pointer.inside) {
    // Hovering right half slams into bright shot; left half holds dark silence
    u = state.pointer.x > 0.5 ? 0.44 + (state.pointer.x - 0.5) * 0.4 : state.pointer.x * 0.42;
  }

  const isImpact = u >= 0.44 && u < 0.92;
  const impactAge = isImpact ? (u - 0.44) * cycle : 0; // seconds since 0-frame slam

  if (!isImpact) {
    // --- PHASE A: CALM STILLNESS BEAT — Real Whistler "Nocturne" (left half of diptych, CMA 1941.89, CC0) ---
    ctx.fillStyle = '#0d1118';
    ctx.fillRect(0, 0, w, h);
    if (img && img.naturalWidth) {
      drawImageFit(ctx, img, 0, 0, w, h, { sx: 0.0, sy: 0.0, sw: 0.5, sh: 1.0, fit: 'cover' });
      ctx.fillStyle = 'rgba(10, 14, 22, 0.36)';
      ctx.fillRect(0, 0, w, h);
    }

    // Calm low-amplitude ambient waveform + cut-point countdown rail
    ctx.save();
    const midY = h * 0.74;
    ctx.strokeStyle = 'rgba(206, 226, 248, 0.78)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 24; x <= w - 24; x += 3) {
      const nx = (x - 24) / (w - 48);
      const env = Math.sin(nx * Math.PI);
      const y = midY + Math.sin(x * 0.09 + t * 3.5) * 3.5 * env;
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    const calmFrac = clamp(u / 0.44);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.fillRect(24, midY + 14, w - 48, 3);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(24, midY + 14, (w - 48) * calmFrac, 3);

    // Top-left Scene A quiet pill
    ctx.fillStyle = 'rgba(10, 14, 22, 0.76)';
    roundRect(ctx, 10, 10, compact ? 132 : 176, 19, 4);
    ctx.fill();
    ctx.font = `600 ${compact ? 8.5 : 10}px ${MONO}`;
    ctx.fillStyle = '#dbeafe';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCENE A · NOCTURNE (-48 dB)', 16, 19.5);
    ctx.restore();

    drawBadge(ctx, 'QUIET BEAT · -48 dB', w, h, true);
    return;
  }

  // --- PHASE B: 0-FRAME SMASH IMPACT — Real NASA Apollo 11 Saturn V Launch (right half of diptych, PD) ---
  const shakeDecay = Math.exp(-impactAge * 16);
  const shakeX = Math.sin(impactAge * 115) * 5.5 * shakeDecay;
  const shakeY = Math.cos(impactAge * 92) * 3.5 * shakeDecay;
  const push = clamp(impactAge / 1.8, 0, 1) * 0.06;

  ctx.save();
  ctx.translate(shakeX, shakeY);
  ctx.fillStyle = '#141210';
  ctx.fillRect(-10, -10, w + 20, h + 20);
  if (img && img.naturalWidth) {
    const z = 1 + push;
    const zw = w * z, zh = h * z;
    drawImageFit(ctx, img, (w - zw) / 2, (h - zh) / 2, zw, zh, { sx: 0.5, sy: 0.0, sw: 0.5, sh: 1.0, fit: 'cover' });
  }
  ctx.restore();

  // 2-frame white blast flash on 0-frame impact
  if (impactAge < 0.16 && !state.pointer.inside) {
    const fl = (1 - impactAge / 0.16) * 0.52;
    ctx.fillStyle = `rgba(255, 244, 210, ${fl.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Live audio spike meter (top-right, safe above bottom-right tabs)
  const meterH = compact ? 54 : 78;
  const meterW = compact ? 14 : 18;
  const meterX = w - meterW - 12;
  const meterY = 12;
  const peakLevel = clamp(0.96 * Math.exp(-impactAge * 1.4) + 0.35 + Math.sin(t * 28) * 0.08, 0.25, 1);

  ctx.save();
  roundRect(ctx, meterX, meterY, meterW, meterH, 4);
  ctx.fillStyle = 'rgba(14, 14, 16, 0.74)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const segs = 10;
  const segH = (meterH - 8) / segs;
  const activeSegs = Math.round(peakLevel * segs);
  for (let i = 0; i < segs; i++) {
    const sy = meterY + meterH - 4 - (i + 1) * segH;
    const lit = i < activeSegs;
    if (i >= 8) ctx.fillStyle = lit ? '#ef4444' : 'rgba(239,68,68,0.16)';
    else if (i >= 5) ctx.fillStyle = lit ? '#f59e0b' : 'rgba(245,158,11,0.16)';
    else ctx.fillStyle = lit ? '#22c55e' : 'rgba(34,197,94,0.16)';
    ctx.fillRect(meterX + 3, sy + 1, meterW - 6, segH - 2);
  }
  ctx.restore();

  // Top-left Scene B smash impact pill
  ctx.save();
  ctx.fillStyle = impactAge < 0.25 ? 'rgba(220, 38, 38, 0.90)' : 'rgba(14, 14, 16, 0.78)';
  roundRect(ctx, 10, 10, compact ? 132 : 178, 19, 4);
  ctx.fill();
  ctx.font = `700 ${compact ? 8.5 : 10}px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText('SCENE B · APOLLO 11 (0 dB!)', 16, 19.5);
  ctx.restore();

  drawBadge(ctx, 'SMASH CUT · 0f IMPACT · 0 dB', w, h, true);
}

export const DEMOS = {
  'j-cut-l-cut': drawJCutLCut,
  'whip-pan': drawWhipPan,
  'jump-cut': drawJumpCut,
  'establishing-shot': drawEstablishingShot,
  'dutch-angle': drawDutchAngle,
  'split-screen': drawSplitScreen,
  'smash-cut': drawSmashCut,
};
