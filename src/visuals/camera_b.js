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
// 2. WHIP PAN
// Real Tokyo night taxi panning photo with multi-sample horizontal motion blur
// ============================================================================
function drawWhipPan(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;
  ctx.fillStyle = '#0e1014';
  ctx.fillRect(0, 0, w, h);

  // 3.4s cycle: Hold A -> Explosive Whip R -> Snap Settle B -> Hold B -> Whip L -> Settle A
  const cycle = 3.4;
  const u = state.pointer.inside ? state.pointer.x : (t % cycle) / cycle;

  // Compute pan position (0 = Shot A left crop, 1 = Shot B right crop) & velocity (0..1)
  let panPos = 0;
  let vel = 0;
  let settleOffset = 0;
  let dir = 1;

  if (u < 0.28) {
    panPos = 0;
    // Gentle handheld float
    settleOffset = Math.sin(t * 2.1) * 0.004;
  } else if (u < 0.44) {
    // Whip forward: quintic S-curve for explosive peak velocity
    const p = (u - 0.28) / 0.16;
    panPos = p < 0.5 ? 16 * Math.pow(p, 5) : 1 - Math.pow(-2 * p + 2, 5) / 2;
    vel = Math.sin(p * Math.PI);
    vel = Math.pow(vel, 0.75);
    dir = 1;
  } else if (u < 0.76) {
    // Snap-stop spring settle on Shot B
    const p = (u - 0.44) / 0.32;
    const sp = springEval(p * 1.1, 260, 14);
    panPos = 1;
    settleOffset = (1 - sp) * 0.045;
  } else if (u < 0.92) {
    // Whip back
    const p = (u - 0.76) / 0.16;
    const eased = p < 0.5 ? 16 * Math.pow(p, 5) : 1 - Math.pow(-2 * p + 2, 5) / 2;
    panPos = 1 - eased;
    vel = Math.pow(Math.sin(p * Math.PI), 0.75);
    dir = -1;
  } else {
    const p = (u - 0.92) / 0.08;
    const sp = springEval(p * 1.2, 260, 14);
    panPos = 0;
    settleOffset = -(1 - sp) * 0.035;
  }

  // Two distinct framed compositions within the taxi scene
  const cropW = 0.74;
  const cropX = clamp(lerp(0.02, 0.24, panPos) + settleOffset, 0, 1 - cropW);
  const cropY = lerp(0.06, 0.10, panPos);
  const cropH = 0.86;

  if (img) {
    if (vel > 0.04) {
      // Multi-sample horizontal directional motion blur (11 samples)
      const samples = 11;
      const spread = vel * 0.17 * dir;
      ctx.save();
      for (let i = 0; i < samples; i++) {
        const frac = (i / (samples - 1)) - 0.5;
        const sx = clamp(cropX + frac * spread, 0, 1 - cropW);
        const weight = 1 - Math.abs(frac) * 1.15;
        ctx.globalAlpha = (weight / samples) * 2.1;
        drawImageFit(ctx, img, 0, 0, w, h, { sx, sy: cropY, sw: cropW, sh: cropH, fit: 'cover' });
      }
      ctx.restore();

      // Additive neon urban light streaks matching the Tokyo taxi scene (cyan TSUTAYA, warm headlights, red tail)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const streakAlpha = vel * 0.58;
      const streaks = [
        { y: 0.24, h: 12, color: `rgba(255, 195, 110, ${streakAlpha * 0.85})` },
        { y: 0.49, h: 16, color: `rgba(110, 215, 255, ${streakAlpha})` },
        { y: 0.61, h: 8, color: `rgba(255, 72, 66, ${streakAlpha * 0.9})` },
        { y: 0.72, h: 14, color: `rgba(255, 224, 140, ${streakAlpha * 0.85})` },
      ];
      for (const s of streaks) {
        const gy = h * s.y;
        const grad = ctx.createLinearGradient(0, gy, w, gy);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.25, s.color);
        grad.addColorStop(0.75, s.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, gy - s.h * 0.5, w, s.h);
      }
      ctx.restore();
    } else {
      // Crisp locked shot
      drawImageFit(ctx, img, 0, 0, w, h, { sx: cropX, sy: cropY, sw: cropW, sh: cropH, fit: 'cover' });
    }
  }

  // Subtle anamorphic edge vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(8,10,14,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Subtle viewfinder brackets
  drawViewfinderBrackets(ctx, 10, 10, w - 20, h - 20, compact ? 8 : 11, vel > 0.25 ? 'rgba(56, 189, 248, 0.75)' : 'rgba(255, 255, 255, 0.35)');

  // Top-left live Pan Velocity Meter
  const meterX = 16;
  const meterY = 16;
  const meterW = compact ? 74 : 108;
  ctx.save();
  roundRect(ctx, meterX, meterY, meterW, 20, 4);
  ctx.fillStyle = 'rgba(14, 16, 20, 0.72)';
  ctx.fill();
  ctx.font = `600 9px ${MONO}`;
  ctx.fillStyle = vel > 0.2 ? '#38bdf8' : 'rgba(241, 245, 249, 0.78)';
  ctx.textBaseline = 'middle';
  ctx.fillText(vel > 0.2 ? 'WHIP >>' : 'LOCKED', meterX + 6, meterY + 10.5);

  const barX = meterX + (compact ? 44 : 52);
  const barW = meterW - (compact ? 50 : 58);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, barX, meterY + 7, barW, 6, 3);
  ctx.fill();
  ctx.fillStyle = vel > 0.2 ? '#38bdf8' : '#22c55e';
  roundRect(ctx, barX, meterY + 7, Math.max(4, barW * (0.12 + vel * 0.88)), 6, 3);
  ctx.fill();
  ctx.restore();

  const label = vel > 0.25
    ? 'WHIP PAN · 180° BLUR'
    : (panPos > 0.5 ? 'SHOT B · SNAP STOP' : 'SHOT A · HOLD');
  drawBadge(ctx, label, w, h, true);
}

// ============================================================================
// 3. JUMP CUT
// Real vintage B&W film editor holding 35mm strip + stepped NLE excised gaps
// ============================================================================
function drawJumpCut(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;
  ctx.fillStyle = '#111214';
  ctx.fillRect(0, 0, w, h);

  // 4 discrete jump-cut beats (0-frame hard jump between states!)
  const beats = [
    { tc: '00:02:04', cutLabel: 'SHOT 1', sx: 0.04, sy: 0.08, sw: 0.92, sh: 0.56, delta: '+0s' },
    { tc: '00:09:18', cutLabel: 'JUMP +7s', sx: 0.14, sy: 0.12, sw: 0.76, sh: 0.46, delta: '-7s CUT' },
    { tc: '00:17:06', cutLabel: 'JUMP +8s', sx: 0.22, sy: 0.14, sw: 0.64, sh: 0.39, delta: '-8s CUT' },
    { tc: '00:24:21', cutLabel: 'JUMP +7s', sx: 0.09, sy: 0.10, sw: 0.82, sh: 0.50, delta: '-7s CUT' },
  ];

  const beatDur = 0.85;
  const totalDur = beatDur * beats.length;
  const u = state.pointer.inside ? state.pointer.x : (t % totalDur) / totalDur;
  const beatIdx = Math.min(beats.length - 1, Math.floor(u * beats.length));
  const beatLocal = (u * beats.length) % 1;
  const active = beats[beatIdx];

  const pad = compact ? 8 : 10;
  const tlH = compact ? 34 : 42;
  const frameX = pad;
  const frameY = pad;
  const frameW = w - pad * 2;
  const frameH = h - tlH - pad * 2 - 26;

  // --- MAIN FILM FRAME ---
  ctx.save();
  roundRect(ctx, frameX, frameY, frameW, frameH, 5);
  ctx.clip();
  ctx.fillStyle = '#09090b';
  ctx.fillRect(frameX, frameY, frameW, frameH);

  if (img) {
    // Hard stepped framing jump (no smooth interpolation — true jump cut!)
    drawImageFit(ctx, img, frameX, frameY, frameW, frameH, {
      sx: active.sx,
      sy: active.sy,
      sw: active.sw,
      sh: active.sh,
      fit: 'cover',
    });
  }

  // Subtle 2-frame splice flash right on the hard cut edge
  if (beatLocal < 0.08 && !state.pointer.inside) {
    const flash = (1 - beatLocal / 0.08) * 0.28;
    ctx.fillStyle = `rgba(255, 255, 255, ${flash})`;
    ctx.fillRect(frameX, frameY, frameW, frameH);
  }

  // Top-left live jumping timecode pill
  ctx.fillStyle = 'rgba(12, 13, 16, 0.78)';
  roundRect(ctx, frameX + 7, frameY + 7, compact ? 74 : 96, 18, 4);
  ctx.fill();
  ctx.font = `700 ${compact ? 9 : 10}px ${MONO}`;
  ctx.fillStyle = beatLocal < 0.14 ? '#f97316' : '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.fillText(`TC ${active.tc}`, frameX + 12, frameY + 16.5);

  // Top-right cut jump badge
  if (beatIdx > 0) {
    const tagW = compact ? 54 : 66;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
    roundRect(ctx, frameX + frameW - tagW - 7, frameY + 7, tagW, 18, 4);
    ctx.fill();
    ctx.font = `700 ${compact ? 8 : 9}px ${MONO}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(active.delta, frameX + frameW - tagW / 2 - 7, frameY + 16.5);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Crisp frame border
  ctx.save();
  roundRect(ctx, frameX, frameY, frameW, frameH, 5);
  ctx.strokeStyle = beatLocal < 0.1 ? 'rgba(249, 115, 22, 0.75)' : 'rgba(255, 255, 255, 0.14)';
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

  // 4 kept clips separated by 3 red-hatched excised gaps
  const gapW = compact ? 10 : 16;
  const clipW = (trackW - gapW * 3) / 4;

  for (let i = 0; i < 4; i++) {
    const cx = trackX + i * (clipW + gapW);
    const isCurrent = i === beatIdx;

    // Kept clip block
    roundRect(ctx, cx, trackY, clipW, trackH, 3);
    ctx.fillStyle = isCurrent ? '#3b82f6' : '#273244';
    ctx.fill();
    ctx.strokeStyle = isCurrent ? '#93c5fd' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = isCurrent ? 1.4 : 1;
    ctx.stroke();

    ctx.font = `600 ${compact ? 8 : 9}px ${MONO}`;
    ctx.fillStyle = isCurrent ? '#ffffff' : 'rgba(203,213,225,0.68)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(`C${i + 1}`, cx + clipW / 2, trackY + trackH / 2);

    // Excised gap marker between clips
    if (i < 3) {
      const gx = cx + clipW + 1.5;
      const gw = gapW - 3;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.fillRect(gx, trackY + 2, gw, trackH - 4);
      // Diagonal cut X
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx + 2, trackY + 5);
      ctx.lineTo(gx + gw - 2, trackY + trackH - 5);
      ctx.moveTo(gx + gw - 2, trackY + 5);
      ctx.lineTo(gx + 2, trackY + trackH - 5);
      ctx.stroke();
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

  drawBadge(ctx, `JUMP CUT · ${active.cutLabel}`, w, h, true);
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

  const targetNX = state.pointer.inside ? clamp(state.pointer.x, 0.14, 0.86) : 0.51;
  const targetNY = state.pointer.inside ? clamp((state.pointer.y * h - viewY) / viewH, 0.18, 0.82) : 0.44;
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
  ctx.fillText('EXT. TOKYO SKYLINE · BLUE HOUR', 10, barH * 0.5);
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
// Real tilted portrait against stone columns + live digital horizon roll gauge
// ============================================================================
function drawDutchAngle(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 300;
  ctx.fillStyle = '#121110';
  ctx.fillRect(0, 0, w, h);

  // The reference photo is natively tilted ~16 deg clockwise.
  // Rotating the photo by -16 deg restores 0° LEVEL vertical columns!
  // We smoothly animate from 0° LEVEL -> +18° DUTCH TILT (or pointer X controls 0°..22°).
  let dutchDeg;
  if (state.pointer.inside) {
    dutchDeg = lerp(0, 22, state.pointer.x);
  } else {
    const cycle = 5.0;
    const u = (t % cycle) / cycle;
    if (u < 0.22) {
      dutchDeg = 0; // Hold calm level
    } else if (u < 0.52) {
      dutchDeg = lerp(0, 18, easeInOutCubic((u - 0.22) / 0.30));
    } else if (u < 0.78) {
      dutchDeg = 18 + Math.sin((u - 0.52) * Math.PI * 2) * 0.6; // Tense hold
    } else {
      dutchDeg = lerp(18, 0, easeInOutCubic((u - 0.78) / 0.22));
    }
  }

  const tension = clamp(dutchDeg / 18, 0, 1);
  // Canvas rotation relative to photo's native ~16 deg tilt
  const canvasRotRad = ((dutchDeg - 16) * Math.PI) / 180;

  // Render rotated image overscaled so no black corners ever appear
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(canvasRotRad);
  const overscale = 1.42;
  const dw = w * overscale;
  const dh = h * overscale;
  if (img) {
    // Focus on upper/mid portrait + columns (alignY: 0.28)
    drawImageFit(ctx, img, -dw / 2, -dh / 2, dw, dh, { alignY: 0.28, fit: 'cover' });
  }
  ctx.restore();

  // Dynamic psychological tension vignette (deepens as roll increases)
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.22, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(10, 8, 8, ${lerp(0.28, 0.62, tension)})`);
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
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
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
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, -0.45, 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, Math.PI - 0.45, Math.PI + 0.45);
  ctx.stroke();

  // Tilted artificial horizon bar
  const rollRad = (dutchDeg * Math.PI) / 180;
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
    // --- PHASE A: CALM STILLNESS BEAT (atmospheric low-key room + quiet waveform, never dead blank) ---
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0d1320');
    bg.addColorStop(0.55, '#131c2e');
    bg.addColorStop(1, '#090c14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle cool moonlit window pane silhouette to anchor visual depth before the hard slam
    const winW = w * 0.24;
    const winH = h * 0.44;
    const winX = w * 0.14;
    const winY = h * 0.14;
    const breath = Math.sin(t * 2.2) * 0.5 + 0.5;
    const winGrad = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
    winGrad.addColorStop(0, `rgba(148, 197, 255, ${0.22 + breath * 0.06})`);
    winGrad.addColorStop(1, 'rgba(56, 84, 130, 0.06)');
    ctx.fillStyle = winGrad;
    roundRect(ctx, winX, winY, winW, winH, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Soft radial moonlit haze
    const rad = ctx.createRadialGradient(w * 0.5, h * 0.52, 4, w * 0.5, h * 0.52, w * 0.56);
    rad.addColorStop(0, `rgba(96, 138, 198, ${0.18 + breath * 0.07})`);
    rad.addColorStop(1, 'rgba(9, 10, 13, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Calm ambient waveform + cut-point countdown rail
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 214, 248, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const midY = h * 0.54;
    for (let x = 24; x <= w - 24; x += 3) {
      const nx = (x - 24) / (w - 48);
      const env = Math.sin(nx * Math.PI);
      const y = midY + Math.sin(x * 0.09 + t * 3.5) * 4.2 * env;
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Cut-marker progress line approaching 0f hard cut
    const calmFrac = clamp(u / 0.44);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(24, midY + 22, w - 48, 3);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(24, midY + 22, (w - 48) * calmFrac, 3);

    // Crisp calm label
    ctx.font = `600 ${compact ? 9 : 11}px ${MONO}`;
    ctx.fillStyle = 'rgba(219, 234, 254, 0.88)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCENE A · QUIET STILLNESS (-48 dB)', w * 0.5, midY - 22);
    ctx.textAlign = 'left';
    ctx.restore();

    drawBadge(ctx, 'QUIET BEAT · -48 dB', w, h, true);
    return;
  }

  // --- PHASE B: 0-FRAME SMASH IMPACT INTO RADIANT BACKLIT PHOTO ---
  // Damped camera micro-shake in first 0.25s
  const shakeDecay = Math.exp(-impactAge * 16);
  const shakeX = Math.sin(impactAge * 115) * 5.5 * shakeDecay;
  const shakeY = Math.cos(impactAge * 92) * 3.5 * shakeDecay;
  // Subtle slow dramatic push-in after impact
  const push = clamp(impactAge / 1.8, 0, 1) * 0.06;

  ctx.save();
  ctx.translate(shakeX, shakeY);
  ctx.fillStyle = '#141210';
  ctx.fillRect(-10, -10, w + 20, h + 20);

  if (img) {
    // Focus on radiant backlit mother & child upper silhouettes (alignY: 0.26)
    drawImageFit(ctx, img, -8, -8, w + 16, h + 16, {
      sx: push * 0.5,
      sy: 0.02 + push * 0.4,
      sw: 1 - push,
      sh: 0.72 - push * 0.6,
      fit: 'cover',
    });
  }
  ctx.restore();

  // 1-frame impact luminance flash (decays instantaneously)
  if (impactAge < 0.09) {
    const flash = Math.pow(1 - impactAge / 0.09, 2) * 0.55;
    ctx.fillStyle = `rgba(255, 250, 238, ${flash})`;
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

  // Top-left impact badge
  ctx.save();
  roundRect(ctx, 12, 12, compact ? 74 : 94, 20, 4);
  ctx.fillStyle = impactAge < 0.25 ? 'rgba(239, 68, 68, 0.92)' : 'rgba(14, 14, 16, 0.74)';
  ctx.fill();
  ctx.font = `700 ${compact ? 9 : 10}px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(impactAge < 0.25 ? '0f PEAK 0dB' : 'IMPACT -3dB', 18, 22.5);
  ctx.restore();

  drawBadge(ctx, 'SMASH CUT · 0f HARD SLAM', w, h, true);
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
