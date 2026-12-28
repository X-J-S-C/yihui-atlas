// Pro-audio 60fps Canvas live demos for the `audio` category (12 terms).
// Aesthetics: FabFilter Pro-Q3 / Ableton Live / SSL console dark DSP overlays
// composited with each term's real reference studio/hardware/spectrogram imagery.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeInCubic,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';

const MONO = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const MONO_SM = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// Shared dark studio backdrop with dimmed reference image + subtle radial vignette
function drawStudioBackdrop(ctx, w, h, img, dimAlpha = 0.72, fitOpts = {}) {
  ctx.fillStyle = '#0e0e11';
  ctx.fillRect(0, 0, w, h);
  if (img && img.naturalWidth) {
    ctx.save();
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', ...fitOpts });
    ctx.fillStyle = `rgba(11, 11, 15, ${dimAlpha})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vg.addColorStop(1, 'rgba(6, 6, 9, 0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

// Glassy DSP panel frame
function drawDspPanel(ctx, x, y, pw, ph, r = 8) {
  ctx.save();
  roundRect(ctx, x, y, pw, ph, r);
  ctx.fillStyle = 'rgba(13, 15, 20, 0.80)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

// Deterministic pseudo-noise for smooth organic waveforms
function hashNoise(x) {
  const s = Math.sin(x * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function fbmWave(x, t) {
  return (
    Math.sin(x * 1.7 + t * 2.1) * 0.42 +
    Math.sin(x * 3.9 - t * 3.4) * 0.28 +
    Math.sin(x * 8.3 + t * 5.2) * 0.18 +
    Math.sin(x * 15.1 - t * 7.8) * 0.12
  );
}

export const DEMOS = {
  // 1. SIDECHAIN DUCKING: SSL console backdrop + Kick trigger -> Pad/BGM gain-reduction ducking
  'sidechain-ducking': (ctx, w, h, t, state) => {
    const compact = w < 300;
    drawStudioBackdrop(ctx, w, h, state.img, 0.76);

    const pad = compact ? 10 : 14;
    const grW = compact ? 22 : 30;
    const mainW = w - pad * 2 - grW - 8;
    const topH = (h - pad * 2 - 36) * 0.34;
    const botH = (h - pad * 2 - 36) * 0.66;
    const topY = pad;
    const botY = topY + topH + 8;

    // Interactive duck depth when pointer hovered
    const duckDepthDb = state.pointer.inside ? lerp(4, 18, state.pointer.y) : 12;
    const duckRatio = clamp(duckDepthDb / 18, 0.2, 0.92);

    const beatSec = 0.5; // 120 BPM
    const speed = 0.28; // screen widths per second

    // Helper: kick & duck envelope at a given audio time `at`
    const kickEnvAt = (at) => {
      const ph = ((at % beatSec) + beatSec) % beatSec;
      const norm = ph / beatSec;
      if (norm < 0.04) return norm / 0.04;
      return Math.exp(-(norm - 0.04) * 14);
    };
    const duckEnvAt = (at) => {
      const ph = ((at % beatSec) + beatSec) % beatSec;
      const norm = ph / beatSec;
      // Fast 10ms attack, smooth exponential release
      const attack = smoothstep(0, 0.035, norm);
      const release = Math.exp(-Math.max(0, norm - 0.035) * 4.2);
      return attack * release * duckRatio;
    };

    const nowKick = kickEnvAt(t);
    const nowDuck = duckEnvAt(t);
    const curDb = -(nowDuck / duckRatio) * duckDepthDb;

    // Top Lane: KICK / VOX TRIGGER
    drawDspPanel(ctx, pad, topY, mainW, topH, 7);
    ctx.save();
    roundRect(ctx, pad, topY, mainW, topH, 7);
    ctx.clip();

    const kMid = topY + topH * 0.56;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, kMid);
    ctx.lineTo(pad + mainW, kMid);
    ctx.stroke();

    // Draw scrolling kick waveform
    const playX = pad + mainW * 0.78;
    ctx.beginPath();
    for (let i = 0; i <= mainW; i += 2) {
      const at = t - (playX - (pad + i)) / (mainW * speed);
      const env = kickEnvAt(at);
      const ph = ((at % beatSec) + beatSec) % beatSec;
      const osc = Math.sin(ph * 180 * Math.exp(-ph * 8));
      const amp = env * topH * 0.38 * osc;
      if (i === 0) ctx.moveTo(pad + i, kMid + amp);
      else ctx.lineTo(pad + i, kMid + amp);
    }
    ctx.strokeStyle = '#ff6b4a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Label
    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255, 132, 102, 0.92)';
    ctx.fillText('KEY INPUT · KICK', pad + 8, topY + 12);
    ctx.restore();

    // Bottom Lane: PAD / BGM DUCKED
    drawDspPanel(ctx, pad, botY, mainW, botH, 7);
    ctx.save();
    roundRect(ctx, pad, botY, mainW, botH, 7);
    ctx.clip();

    const bMid = botY + botH * 0.55;
    const maxAmp = botH * 0.38;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let g = 1; g < 4; g++) {
      const gy = botY + (botH / 4) * g;
      ctx.beginPath();
      ctx.moveTo(pad, gy);
      ctx.lineTo(pad + mainW, gy);
      ctx.stroke();
    }

    // Ghost unducked pad envelope
    ctx.beginPath();
    for (let i = 0; i <= mainW; i += 3) {
      const at = t - (playX - (pad + i)) / (mainW * speed);
      const raw = (0.68 + 0.25 * Math.abs(fbmWave(at * 3.5, 0))) * maxAmp;
      if (i === 0) ctx.moveTo(pad + i, bMid - raw);
      else ctx.lineTo(pad + i, bMid - raw);
    }
    for (let i = mainW; i >= 0; i -= 3) {
      const at = t - (playX - (pad + i)) / (mainW * speed);
      const raw = (0.68 + 0.25 * Math.abs(fbmWave(at * 3.5, 0))) * maxAmp;
      ctx.lineTo(pad + i, bMid + raw);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(72, 198, 255, 0.10)';
    ctx.fill();

    // Ducked BGM waveform (filled cyan body)
    ctx.beginPath();
    for (let i = 0; i <= mainW; i += 2) {
      const at = t - (playX - (pad + i)) / (mainW * speed);
      const duck = duckEnvAt(at);
      const gain = 1 - duck;
      const raw = (0.68 + 0.26 * Math.abs(fbmWave(at * 5.2, 0.4))) * maxAmp * gain;
      if (i === 0) ctx.moveTo(pad + i, bMid - raw);
      else ctx.lineTo(pad + i, bMid - raw);
    }
    for (let i = mainW; i >= 0; i -= 2) {
      const at = t - (playX - (pad + i)) / (mainW * speed);
      const duck = duckEnvAt(at);
      const gain = 1 - duck;
      const raw = (0.68 + 0.26 * Math.abs(fbmWave(at * 5.2, 0.4))) * maxAmp * gain;
      ctx.lineTo(pad + i, bMid + raw);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, botY, 0, botY + botH);
    grad.addColorStop(0, 'rgba(56, 214, 255, 0.72)');
    grad.addColorStop(0.5, 'rgba(34, 156, 235, 0.42)');
    grad.addColorStop(1, 'rgba(56, 214, 255, 0.72)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Gain Reduction Envelope Curve (amber/coral top trace)
    ctx.beginPath();
    for (let i = 0; i <= mainW; i += 2) {
      const at = t - (playX - (pad + i)) / (mainW * speed);
      const duck = duckEnvAt(at);
      const gy = botY + 14 + duck * (botH * 0.56);
      if (i === 0) ctx.moveTo(pad + i, gy);
      else ctx.lineTo(pad + i, gy);
    }
    ctx.strokeStyle = '#ffbe3d';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Playhead line
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(playX, botY);
    ctx.lineTo(playX, botY + botH);
    ctx.stroke();

    // Glowing dot on GR envelope at playhead
    const dotY = botY + 14 + nowDuck * (botH * 0.56);
    ctx.beginPath();
    ctx.arc(playX, dotY, 4 + nowKick * 2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffbe3d';
    ctx.fill();

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(110, 224, 255, 0.92)';
    ctx.fillText('PAD / BGM · DUCKED', pad + 8, botY + 12);
    ctx.restore();

    // Vertical connector arrow from Kick playhead to Pad playhead
    ctx.save();
    ctx.strokeStyle = `rgba(255, 190, 61, ${0.35 + nowKick * 0.65})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(playX, topY + topH);
    ctx.lineTo(playX, botY);
    ctx.stroke();
    ctx.restore();

    // Right-side Gain Reduction (GR) Meter
    const grX = pad + mainW + 8;
    const grH = topH + botH + 8;
    drawDspPanel(ctx, grX, topY, grW, grH, 6);
    const barPad = 4;
    const barH = (grH - 22) * clamp(nowDuck / 0.95, 0, 1);
    const grGrad = ctx.createLinearGradient(0, topY + 16, 0, topY + grH);
    grGrad.addColorStop(0, '#ffbe3d');
    grGrad.addColorStop(1, '#ff5349');
    roundRect(ctx, grX + barPad, topY + 16, grW - barPad * 2, Math.max(2, barH), 3);
    ctx.fillStyle = grGrad;
    ctx.fill();

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255, 190, 61, 0.9)';
    ctx.textAlign = 'center';
    ctx.fillText('GR', grX + grW / 2, topY + 11);
    ctx.textAlign = 'left';

    drawBadge(ctx, `SIDECHAIN · ${curDb.toFixed(1)} dB DUCK`, w, h, true);
  },

  // 2. LOW-PASS FILTER: Graphic EQ hardware rack backdrop + FabFilter Pro-Q3 sweeping LPF curve
  'low-pass-filter': (ctx, w, h, t, state) => {
    const compact = w < 300;
    drawStudioBackdrop(ctx, w, h, state.img, 0.78);

    const pad = compact ? 10 : 14;
    const px = pad;
    const py = pad;
    const pw = w - pad * 2;
    const ph = h - pad * 2 - 26;
    drawDspPanel(ctx, px, py, pw, ph, 8);

    // Log frequency scale: 20Hz -> 20kHz
    const minLog = Math.log10(20);
    const maxLog = Math.log10(20000);
    const freqToX = (f) => px + ((Math.log10(f) - minLog) / (maxLog - minLog)) * pw;

    // Sweep cutoff smoothly 18kHz <-> 380Hz (or pointer.x)
    const sweepNorm = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0.04, 0.96)
      : 0.5 + 0.44 * Math.sin(t * 0.95);
    const cutoffHz = Math.pow(10, lerp(Math.log10(340), Math.log10(17500), sweepNorm));
    const cutoffX = freqToX(cutoffHz);

    // 24dB/oct resonant LPF magnitude response in dB (-36 .. +8)
    const lpfDb = (f) => {
      const r = f / cutoffHz;
      const r2 = r * r;
      const q = 2.1; // subtle musical resonance peak
      const denom = Math.sqrt((1 - r2) * (1 - r2) + (r / q) * (r / q));
      const mag = 1 / Math.max(denom, 0.05);
      // second-order cascaded feel (24dB/oct)
      const db = 20 * Math.log10(mag) - Math.max(0, 14 * Math.log2(Math.max(1, r)));
      return clamp(db, -36, 9);
    };

    const dbToY = (db) => py + ph * (0.28 - (db / 44) * 0.72);
    const zeroY = dbToY(0);

    ctx.save();
    roundRect(ctx, px, py, pw, ph, 8);
    ctx.clip();

    // Frequency grid lines
    const gridFreqs = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    for (const f of gridFreqs) {
      const gx = freqToX(f);
      ctx.beginPath();
      ctx.moveTo(gx, py);
      ctx.lineTo(gx, py + ph);
      ctx.stroke();
      if (!compact || f === 100 || f === 1000 || f === 10000) {
        const lbl = f >= 1000 ? `${f / 1000}k` : `${f}`;
        ctx.fillText(lbl, gx + 3, py + ph - 5);
      }
    }
    // 0dB line
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(px, zeroY);
    ctx.lineTo(px + pw, zeroY);
    ctx.stroke();

    // Live FFT spectrum bars (dimmed past cutoff, glowing warm/cyan below cutoff)
    const bars = compact ? 36 : 56;
    const bw = pw / bars;
    for (let i = 0; i < bars; i++) {
      const u = (i + 0.5) / bars;
      const f = Math.pow(10, lerp(minLog, maxLog, u));
      const rawEnergy =
        0.52 +
        0.22 * Math.sin(u * 14 + t * 5.4) +
        0.16 * Math.cos(u * 29 - t * 8.1) +
        0.10 * Math.sin(u * 47 + t * 11.3);
      const tilt = 1 - u * 0.25;
      const rawH = clamp(rawEnergy * tilt, 0.08, 0.95) * (ph * 0.68);
      const attenDb = lpfDb(f);
      const gain = Math.pow(10, attenDb / 24);
      const filtH = clamp(rawH * gain, 2, ph * 0.82);

      // Ghost original high-frequency energy
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(px + i * bw + 1, py + ph - rawH, bw - 2, rawH);

      // Filtered passing energy
      const isCut = f > cutoffHz * 1.12;
      ctx.fillStyle = isCut ? 'rgba(110, 130, 160, 0.22)' : 'rgba(255, 190, 61, 0.34)';
      ctx.fillRect(px + i * bw + 1, py + ph - filtH, bw - 2, filtH);
    }

    // Shaded attenuated region on right of cutoff
    ctx.beginPath();
    ctx.moveTo(px, py + ph);
    for (let i = 0; i <= pw; i += 2) {
      const f = Math.pow(10, lerp(minLog, maxLog, i / pw));
      ctx.lineTo(px + i, dbToY(lpfDb(f)));
    }
    ctx.lineTo(px + pw, py + ph);
    ctx.closePath();
    const fillGrad = ctx.createLinearGradient(px, py, px + pw, py);
    fillGrad.addColorStop(0, 'rgba(255, 190, 61, 0.14)');
    fillGrad.addColorStop(clamp((cutoffX - px) / pw, 0.05, 0.95), 'rgba(255, 190, 61, 0.24)');
    fillGrad.addColorStop(1, 'rgba(255, 80, 60, 0.03)');
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Glowing LPF transfer curve
    ctx.beginPath();
    for (let i = 0; i <= pw; i += 2) {
      const f = Math.pow(10, lerp(minLog, maxLog, i / pw));
      const cy = dbToY(lpfDb(f));
      if (i === 0) ctx.moveTo(px + i, cy);
      else ctx.lineTo(px + i, cy);
    }
    ctx.strokeStyle = '#ffbe3d';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255, 190, 61, 0.65)';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Vertical cutoff cursor & resonance handle
    const handleY = dbToY(lpfDb(cutoffHz));
    ctx.strokeStyle = 'rgba(255, 190, 61, 0.35)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cutoffX, py);
    ctx.lineTo(cutoffX, py + ph);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(cutoffX, handleY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffbe3d';
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Cutoff floating readout
    const hzTxt = cutoffHz >= 1000 ? `${(cutoffHz / 1000).toFixed(1)} kHz` : `${Math.round(cutoffHz)} Hz`;
    ctx.font = MONO;
    ctx.fillStyle = '#ffde8a';
    const lblX = cutoffX > px + pw * 0.72 ? cutoffX - 58 : cutoffX + 10;
    ctx.fillText(hzTxt, lblX, Math.max(py + 14, handleY - 8));

    ctx.restore();

    drawBadge(ctx, `LPF 24dB/OCT · ${hzTxt}`, w, h, true);
  },

  // 3. FOLEY SOUND: Real bowling-ball Foley pit photo + synced impact cue markers & live transient waveform
  'foley-sound': (ctx, w, h, t, state) => {
    const compact = w < 300;
    const cycle = 2.6;
    const ph = t % cycle;

    // 3 physical impact events: heavy drop, first bounce, settle
    const hits = [
      { time: 0.35, amp: 1.0, label: 'IMPACT' },
      { time: 1.08, amp: 0.56, label: 'BOUNCE' },
      { time: 1.68, amp: 0.28, label: 'SETTLE' },
    ];

    let activeShock = 0;
    let currentHit = null;
    for (const hit of hits) {
      const dt = ph - hit.time;
      if (dt >= 0 && dt < 0.55) {
        const decay = Math.exp(-dt * 7.5) * hit.amp;
        if (decay > activeShock) {
          activeShock = decay;
          currentHit = { ...hit, dt };
        }
      }
    }

    // Subtle micro camera shake on heavy bowling-ball impact
    const shakeX = activeShock * Math.sin(t * 75) * 3.2;
    const shakeY = activeShock * Math.cos(t * 62) * 2.6;

    ctx.save();
    ctx.fillStyle = '#111012';
    ctx.fillRect(0, 0, w, h);
    if (state.img && state.img.naturalWidth) {
      ctx.translate(shakeX, shakeY);
      drawImageFit(ctx, state.img, -4, -4, w + 8, h + 8, { fit: 'cover', alignY: 0.62 });
      // Subtle cinema grade vignette
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, 'rgba(12, 11, 14, 0.22)');
      grd.addColorStop(0.58, 'rgba(12, 11, 14, 0.14)');
      grd.addColorStop(1, 'rgba(10, 10, 14, 0.88)');
      ctx.fillStyle = grd;
      ctx.fillRect(-4, -4, w + 8, h + 8);
    }
    ctx.restore();

    // Acoustic pressure rings expanding from concrete pit & mic position
    const impactX = w * 0.46;
    const impactY = h * 0.54;
    for (const hit of hits) {
      const dt = ph - hit.time;
      if (dt >= 0 && dt < 0.7) {
        const p = dt / 0.7;
        const r = lerp(8, Math.min(w, h) * 0.44 * hit.amp, easeOutCubic(p));
        ctx.save();
        ctx.beginPath();
        ctx.arc(impactX, impactY, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 198, 92, ${(1 - p) * 0.85 * hit.amp})`;
        ctx.lineWidth = 2.2 * (1 - p) + 0.6;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Mic pickup reticle near condenser mic
    const micX = w * 0.59;
    const micY = h * 0.56;
    ctx.save();
    ctx.beginPath();
    ctx.arc(micX, micY, 5 + activeShock * 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(80, 232, 185, ${0.45 + activeShock * 0.55})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Bottom DAW Foley Cue & Waveform Strip
    const stripH = compact ? 42 : 54;
    const stripW = w - 20;
    const stripX = 10;
    const stripY = h - stripH - 36;
    drawDspPanel(ctx, stripX, stripY, stripW, stripH, 7);

    ctx.save();
    roundRect(ctx, stripX, stripY, stripW, stripH, 7);
    ctx.clip();

    const midY = stripY + stripH * 0.56;
    // Draw foley waveform bursts at the 3 hit timestamps
    ctx.beginPath();
    for (let i = 0; i <= stripW; i += 2) {
      const u = i / stripW;
      const ut = u * cycle;
      let env = 0.03;
      for (const hit of hits) {
        const dt = ut - hit.time;
        if (dt >= 0 && dt < 0.48) {
          env += Math.exp(-dt * 10.5) * hit.amp;
        }
      }
      const osc = Math.sin(ut * 165) * 0.6 + Math.sin(ut * 310) * 0.4;
      const y = midY + env * osc * (stripH * 0.38);
      if (i === 0) ctx.moveTo(stripX + i, y);
      else ctx.lineTo(stripX + i, y);
    }
    ctx.strokeStyle = '#56e8b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Cue markers
    ctx.font = MONO_SM;
    for (const hit of hits) {
      const hx = stripX + (hit.time / cycle) * stripW;
      const isLit = ph >= hit.time && ph < hit.time + 0.35;
      ctx.strokeStyle = isLit ? '#ffbe3d' : 'rgba(255, 190, 61, 0.45)';
      ctx.lineWidth = isLit ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(hx, stripY);
      ctx.lineTo(hx, stripY + stripH);
      ctx.stroke();
      if (!compact) {
        ctx.fillStyle = isLit ? '#ffdf8e' : 'rgba(255, 220, 140, 0.65)';
        ctx.fillText(hit.label, hx + 3, stripY + 10);
      }
    }

    // Playhead
    const px = stripX + (ph / cycle) * stripW;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, stripY);
    ctx.lineTo(px, stripY + stripH);
    ctx.stroke();
    ctx.restore();

    const tag = currentHit ? `FOLEY CUE · ${currentHit.label}` : 'FOLEY · SYNC CAPTURE';
    drawBadge(ctx, tag, w, h, true);
  },

  // 4. ROOM TONE: Real studio room photo + Dialogue cuts bridged seamlessly by -54dB Room Tone bed
  'room-tone': (ctx, w, h, t, state) => {
    const compact = w < 300;
    drawStudioBackdrop(ctx, w, h, state.img, 0.58);

    const cycle = 5.6;
    const ph = t % cycle;
    // Toggle between Room Tone ON (0..3.2s) and OFF/VACUUM (3.2..5.6s) — or click/hover to force ON
    const roomToneOn = state.pointer.inside ? state.pointer.x > 0.35 : ph < 3.4;

    const pad = compact ? 10 : 14;
    const panelH = compact ? 74 : 96;
    const panelY = h - panelH - 36;
    const panelW = w - pad * 2;
    drawDspPanel(ctx, pad, panelY, panelW, panelH, 8);

    // Two dialogue clips with a silent cut gap in the middle (0.37 .. 0.63)
    const gapStart = 0.37;
    const gapEnd = 0.63;
    const voxH = panelH * 0.48;
    const bedY = panelY + voxH + 6;
    const bedH = panelH - voxH - 12;

    ctx.save();
    roundRect(ctx, pad, panelY, panelW, panelH, 8);
    ctx.clip();

    // Dialogue Track Clips (Clip A & Clip B)
    const drawClip = (u0, u1, label) => {
      const cx = pad + u0 * panelW;
      const cw = (u1 - u0) * panelW;
      roundRect(ctx, cx, panelY + 6, cw, voxH - 6, 4);
      ctx.fillStyle = 'rgba(72, 165, 255, 0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 195, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const mid = panelY + 6 + (voxH - 6) * 0.55;
      ctx.beginPath();
      for (let i = 2; i < cw - 2; i += 2) {
        const nu = i / cw;
        const env = Math.sin(nu * Math.PI) * (0.45 + 0.55 * Math.abs(Math.sin(nu * 19 + u0 * 10)));
        const amp = env * (voxH * 0.30);
        ctx.moveTo(cx + i, mid - amp);
        ctx.lineTo(cx + i, mid + amp);
      }
      ctx.strokeStyle = '#7cd2ff';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = MONO_SM;
      ctx.fillStyle = 'rgba(200, 235, 255, 0.85)';
      ctx.fillText(label, cx + 5, panelY + 15);
    };

    drawClip(0.03, gapStart, 'DIALOGUE A');
    drawClip(gapEnd, 0.97, 'DIALOGUE B');

    // Highlight cut gap when Room Tone is OFF
    const gx0 = pad + gapStart * panelW;
    const gw = (gapEnd - gapStart) * panelW;
    if (!roomToneOn) {
      ctx.fillStyle = 'rgba(255, 78, 78, 0.16)';
      ctx.fillRect(gx0, panelY + 4, gw, panelH - 8);
      ctx.font = MONO_SM;
      ctx.fillStyle = '#ff7b7b';
      ctx.textAlign = 'center';
      ctx.fillText('DEAD AIR', gx0 + gw / 2, panelY + voxH * 0.58);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = 'rgba(86, 232, 184, 0.08)';
      ctx.fillRect(gx0, panelY + 4, gw, panelH - 8);
    }

    // Room Tone Bed Track (-54 dB continuous floor)
    roundRect(ctx, pad + 6, bedY, panelW - 12, bedH, 4);
    ctx.fillStyle = roomToneOn ? 'rgba(86, 232, 184, 0.14)' : 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
    ctx.strokeStyle = roomToneOn ? 'rgba(86, 232, 184, 0.45)' : 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const bedMid = bedY + bedH * 0.56;
    ctx.beginPath();
    for (let i = 8; i < panelW - 8; i += 2) {
      const u = i / panelW;
      const inGap = u > gapStart && u < gapEnd;
      const active = roomToneOn || !inGap;
      const n = active ? (hashNoise(i * 0.37 + Math.floor(t * 24) * 0.13) - 0.5) * 7.5 : 0;
      if (i === 8) ctx.moveTo(pad + i, bedMid + n);
      else ctx.lineTo(pad + i, bedMid + n);
    }
    ctx.strokeStyle = roomToneOn ? '#56e8b8' : 'rgba(255, 110, 110, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = MONO_SM;
    ctx.fillStyle = roomToneOn ? '#7ef3ca' : 'rgba(255, 140, 140, 0.78)';
    ctx.fillText(roomToneOn ? 'ROOM TONE BED · -54 dB (BRIDGED)' : 'ROOM TONE MUTED · -∞ dB GAP', pad + 12, bedY + 10);

    // Sweeping playhead
    const playU = (t * 0.36) % 1;
    const playX = pad + playU * panelW;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(playX, panelY);
    ctx.lineTo(playX, panelY + panelH);
    ctx.stroke();

    ctx.restore();

    // Subtle floating room-air dust motes in upper room area when room tone is ON
    if (roomToneOn) {
      ctx.save();
      for (let i = 0; i < 14; i++) {
        const mx = ((hashNoise(i * 3.1) + t * 0.015 * (0.5 + hashNoise(i))) % 1) * w;
        const my = (0.1 + hashNoise(i * 7.3) * 0.45) * h + Math.sin(t + i) * 3;
        ctx.fillStyle = 'rgba(130, 240, 200, 0.22)';
        ctx.beginPath();
        ctx.arc(mx, my, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawBadge(ctx, roomToneOn ? 'ROOM TONE · -54 dB CONTINUOUS' : 'NO ROOM TONE · VACUUM CUT', w, h, true);
  },

  // 5. RISER SFX: Vintage Moog synth backdrop + accelerating exponential pitch/filter sweep -> DROP flash
  'riser-sfx': (ctx, w, h, t, state) => {
    const compact = w < 300;
    drawStudioBackdrop(ctx, w, h, state.img, 0.72);

    const cycle = 3.2;
    const u = state.pointer.inside ? clamp(state.pointer.x, 0.02, 0.99) : (t % cycle) / cycle;
    const isDrop = u > 0.87;
    const buildU = clamp(u / 0.87, 0, 1);
    const dropP = isDrop ? (u - 0.87) / 0.13 : 0;
    const tension = easeInCubic(buildU);

    const pad = compact ? 10 : 14;
    const px = pad;
    const py = pad;
    const pw = w - pad * 2;
    const ph = h - pad * 2 - 26;
    drawDspPanel(ctx, px, py, pw, ph, 8);

    ctx.save();
    roundRect(ctx, px, py, pw, ph, 8);
    ctx.clip();

    // Rising tension spectrogram shimmer behind curve
    const cols = compact ? 34 : 52;
    const cw = pw / cols;
    const activeCol = Math.floor(buildU * cols);
    for (let i = 0; i <= activeCol && i < cols; i++) {
      const cu = i / cols;
      const ct = easeInCubic(cu);
      const barH = (0.14 + ct * 0.78) * ph;
      const hue = lerp(200, 36, ct);
      const alpha = isDrop ? (1 - dropP) * 0.35 : 0.12 + ct * 0.34;
      ctx.fillStyle = `hsla(${hue}, 95%, 60%, ${alpha})`;
      ctx.fillRect(px + i * cw + 1, py + ph - barH, cw - 2, barH);
    }

    // Accelerating harmonic pitch wave following the riser trajectory
    const curX = px + buildU * (pw * 0.92);
    ctx.beginPath();
    for (let i = 0; i <= pw * 0.92; i += 2) {
      const nu = i / (pw * 0.92);
      if (nu > buildU && !isDrop) break;
      const curveY = py + ph - 14 - easeInCubic(nu) * (ph - 30);
      const freq = 10 + nu * nu * 95;
      const amp = (2 + nu * 11) * (isDrop ? 1 - dropP : 1);
      const wy = curveY + Math.sin(nu * freq - t * 18) * amp;
      if (i === 0) ctx.moveTo(px + i, wy);
      else ctx.lineTo(px + i, wy);
    }
    ctx.strokeStyle = isDrop ? `rgba(255, 240, 200, ${1 - dropP})` : '#5ee7ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Main exponential pitch/filter sweep spine
    ctx.beginPath();
    for (let i = 0; i <= pw * 0.92; i += 2) {
      const nu = i / (pw * 0.92);
      const cy = py + ph - 14 - easeInCubic(nu) * (ph - 30);
      if (i === 0) ctx.moveTo(px + i, cy);
      else ctx.lineTo(px + i, cy);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    const limitX = isDrop ? pw * 0.92 : buildU * pw * 0.92;
    for (let i = 0; i <= limitX; i += 2) {
      const nu = i / (pw * 0.92);
      const cy = py + ph - 14 - easeInCubic(nu) * (ph - 30);
      if (i === 0) ctx.moveTo(px + i, cy);
      else ctx.lineTo(px + i, cy);
    }
    const lineGrad = ctx.createLinearGradient(px, py + ph, px + pw, py);
    lineGrad.addColorStop(0, '#38d6ff');
    lineGrad.addColorStop(0.65, '#ffbe3d');
    lineGrad.addColorStop(1, '#ff4d6d');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Apex DROP marker line
    const apexX = px + pw * 0.92;
    ctx.strokeStyle = isDrop ? '#ffffff' : 'rgba(255, 95, 115, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(apexX, py);
    ctx.lineTo(apexX, py + ph);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing head orb
    const headY = py + ph - 14 - tension * (ph - 30);
    if (!isDrop) {
      ctx.beginPath();
      ctx.arc(curX, headY, 5 + tension * 5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 210, 110, ${0.25 + tension * 0.4})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(curX, headY, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff5d6';
      ctx.fill();
    } else {
      // Explosive drop flash & shock ring!
      const flash = Math.pow(1 - dropP, 2);
      ctx.fillStyle = `rgba(255, 245, 220, ${flash * 0.55})`;
      ctx.fillRect(px, py, pw, ph);
      ctx.beginPath();
      ctx.arc(apexX, py + 16, lerp(6, pw * 0.55, easeOutCubic(dropP)), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 210, 120, ${flash})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('200 Hz', px + 8, py + ph - 6);
    ctx.fillStyle = isDrop ? '#fff' : '#ff9eb0';
    ctx.fillText('DROP', apexX - 28, py + 13);
    ctx.restore();

    const curHz = Math.round(lerp(200, 12400, tension));
    drawBadge(ctx, isDrop ? 'RISER · IMPACT DROP!' : `RISER · ${curHz} Hz ↑`, w, h, true);
  },

  // 6. SUB DROP: Bravox subwoofer cone pulsing + seismic 90Hz->38Hz downward pitch-drop sine & shockwaves
  'sub-drop': (ctx, w, h, t, state) => {
    const compact = w < 300;
    const cycle = 2.4;
    const ph = t % cycle;
    const hitEnv = Math.exp(-ph * 2.2);
    const curHz = lerp(38, 92, Math.exp(-ph * 4.5));
    const subOsc = Math.sin(ph * (38 + 26 * Math.exp(-ph * 3)) * 1.6);

    // Draw real Bravox subwoofer with physical cone excursion pulse
    ctx.fillStyle = '#0c0c10';
    ctx.fillRect(0, 0, w, h);
    if (state.img && state.img.naturalWidth) {
      const excursion = 1 + hitEnv * subOsc * 0.035;
      ctx.save();
      ctx.translate(w * 0.5, h * 0.42);
      ctx.scale(excursion, excursion);
      ctx.translate(-w * 0.5, -h * 0.42);
      drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover', alignY: 0.35 });
      ctx.restore();
      ctx.fillStyle = 'rgba(10, 11, 16, 0.56)';
      ctx.fillRect(0, 0, w, h);
    }

    // Sub-bass shockwave rings radiating from speaker cone center
    const coneX = w * 0.5;
    const coneY = h * 0.36;
    for (let k = 0; k < 3; k++) {
      const rp = clamp((ph - k * 0.14) / 1.1, 0, 1);
      if (rp > 0 && rp < 1) {
        const rad = lerp(18, Math.max(w, h) * 0.58, easeOutCubic(rp));
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(coneX, coneY, rad, rad * 0.62, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(92, 168, 255, ${(1 - rp) * 0.65})`;
        ctx.lineWidth = 2.6 * (1 - rp) + 0.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Bottom Sub-Bass Oscilloscope & Pitch-Drop Curve
    const pad = compact ? 10 : 14;
    const oscH = compact ? 52 : 66;
    const oscY = h - oscH - 36;
    const oscW = w - pad * 2;
    drawDspPanel(ctx, pad, oscY, oscW, oscH, 8);

    ctx.save();
    roundRect(ctx, pad, oscY, oscW, oscH, 8);
    ctx.clip();

    const midY = oscY + oscH * 0.52;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(pad, midY);
    ctx.lineTo(pad + oscW, midY);
    ctx.stroke();

    // Decelerating sub-bass sine wave (wavelength expands rightwards as pitch drops 92Hz -> 38Hz)
    ctx.beginPath();
    let phaseAcc = -t * 14;
    for (let i = 0; i <= oscW; i += 2) {
      const u = i / oscW;
      const localFreq = lerp(0.28, 0.08, easeOutCubic(u));
      phaseAcc += localFreq * 2;
      const env = Math.exp(-u * 1.9) * (0.35 + 0.65 * hitEnv);
      const y = midY + Math.sin(phaseAcc) * env * (oscH * 0.42);
      if (i === 0) ctx.moveTo(pad + i, y);
      else ctx.lineTo(pad + i, y);
    }
    ctx.strokeStyle = '#5eb6ff';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(94, 182, 255, 0.7)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Downward pitch trajectory dashed line
    ctx.beginPath();
    for (let i = 0; i <= oscW; i += 4) {
      const u = i / oscW;
      const py = oscY + 10 + easeOutCubic(u) * (oscH - 20);
      if (i === 0) ctx.moveTo(pad + i, py);
      else ctx.lineTo(pad + i, py);
    }
    ctx.strokeStyle = 'rgba(255, 190, 61, 0.55)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(140, 206, 255, 0.9)';
    ctx.fillText('90 Hz', pad + 7, oscY + 12);
    ctx.fillStyle = 'rgba(255, 190, 61, 0.9)';
    ctx.fillText('→ 38 Hz SUB', pad + oscW - 68, oscY + oscH - 6);
    ctx.restore();

    drawBadge(ctx, `SUB DROP · ${Math.round(curHz)} Hz`, w, h, true);
  },

  // 7. STEREO WIDTH: Live Goniometer / Lissajous vectorscope morphing MONO (0%) <-> WIDE STEREO (140%)
  'stereo-width': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#0d0f14';
    ctx.fillRect(0, 0, w, h);

    // Subtle acoustic stereo wavefront rings in background (echoing the L/R ear arrival reference)
    const widthNorm = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.5 * Math.sin(t * 0.85 - Math.PI / 2);
    const widthPct = Math.round(widthNorm * 140);
    const sideGain = widthNorm * 1.35;

    const pad = compact ? 10 : 14;
    const panelH = h - pad * 2 - 26;
    const panelW = w - pad * 2;
    drawDspPanel(ctx, pad, pad, panelW, panelH, 8);

    const cx = pad + panelW * 0.5;
    const cy = pad + panelH * 0.52;
    const radius = Math.min(panelW * 0.34, panelH * 0.42);

    ctx.save();
    roundRect(ctx, pad, pad, panelW, panelH, 8);
    ctx.clip();

    // Polar rings & +45° L / -45° R Goniometer axes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (const frac of [0.35, 0.68, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    // M (vertical) & S (horizontal) + L/R diagonals
    const diag = radius * 1.06;
    const axes = [
      [0, -diag, 0, diag, 'rgba(255,255,255,0.14)'],
      [-diag, 0, diag, 0, 'rgba(255,255,255,0.08)'],
      [-diag * 0.707, -diag * 0.707, diag * 0.707, diag * 0.707, 'rgba(86, 232, 184, 0.22)'],
      [diag * 0.707, -diag * 0.707, -diag * 0.707, diag * 0.707, 'rgba(94, 182, 255, 0.22)'],
    ];
    for (const [x1, y1, x2, y2, col] of axes) {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx + x1, cy + y1);
      ctx.lineTo(cx + x2, cy + y2);
      ctx.stroke();
    }

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.textAlign = 'center';
    ctx.fillText('M', cx, cy - radius - 4);
    ctx.fillStyle = '#56e8b8';
    ctx.fillText('L', cx - diag * 0.76, cy - diag * 0.72);
    ctx.fillStyle = '#5eb6ff';
    ctx.fillText('R', cx + diag * 0.76, cy - diag * 0.72);
    ctx.textAlign = 'left';

    // Glowing Lissajous stereo cloud
    const pts = 220;
    ctx.beginPath();
    for (let i = 0; i < pts; i++) {
      const k = i * 0.085;
      const mid =
        Math.sin(k * 2.1 + t * 5.2) * 0.52 +
        Math.sin(k * 5.3 - t * 3.1) * 0.30 +
        Math.cos(k * 8.7 + t * 7.4) * 0.18;
      const side =
        (Math.cos(k * 2.7 - t * 4.6) * 0.48 +
          Math.sin(k * 6.1 + t * 6.3) * 0.34 +
          Math.sin(k * 11.3 - t * 2.9) * 0.18) *
        sideGain;

      const px = cx + clamp(side, -1.15, 1.15) * radius * 0.84;
      const py = cy - clamp(mid, -1.0, 1.0) * radius * 0.88;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    const cloudGrad = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
    cloudGrad.addColorStop(0, '#56e8b8');
    cloudGrad.addColorStop(0.5, '#d8f6ff');
    cloudGrad.addColorStop(1, '#5eb6ff');
    ctx.strokeStyle = cloudGrad;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = 'rgba(94, 210, 255, 0.55)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Stereo width spread arc indicator on top
    const arcSpan = lerp(0.08, 1.38, widthNorm);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.96, -Math.PI / 2 - arcSpan, -Math.PI / 2 + arcSpan);
    ctx.strokeStyle = widthPct > 110 ? '#ffbe3d' : '#56e8b8';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Left / Right ear delay mini-telemetry on left edge (non-compact)
    if (!compact) {
      const corr = lerp(1.0, 0.32, widthNorm);
      ctx.font = MONO_SM;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText('CORR', pad + 10, pad + 16);
      ctx.fillStyle = '#56e8b8';
      ctx.fillText(`+${corr.toFixed(2)}`, pad + 10, pad + 28);

      // Mini width bar on right
      const bx = pad + panelW - 54;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText('WIDTH', bx, pad + 16);
      ctx.fillStyle = widthPct > 110 ? '#ffbe3d' : '#7cd2ff';
      ctx.fillText(`${widthPct}%`, bx, pad + 28);
    }

    ctx.restore();

    const mode = widthPct < 15 ? 'MONO' : widthPct > 110 ? 'WIDE STEREO' : 'STEREO';
    if (!state.isCleanThumb) drawBadge(ctx, `${mode} · ${widthPct}%`, w, h, true);
  },

  // 8. REVERB SPACE: Grand concert hall engraving + spatial reflection rays & RT60 exponential IR decay
  'reverb-space': (ctx, w, h, t, state) => {
    const compact = w < 300;
    drawStudioBackdrop(ctx, w, h, state.img, 0.56);

    const cycle = 3.0;
    const ph = t % cycle;
    const rt60 = state.pointer.inside ? lerp(0.6, 3.8, state.pointer.x) : 2.4;

    // Acoustic reflection rings & wall bounce rays across the concert hall stage & dome
    const stageX = w * 0.5;
    const stageY = h * 0.44;
    const wallPts = [
      [w * 0.14, h * 0.34],
      [w * 0.86, h * 0.34],
      [w * 0.24, h * 0.14],
      [w * 0.76, h * 0.14],
      [w * 0.50, h * 0.08],
    ];

    // Expanding acoustic wave from center stage
    for (let k = 0; k < 4; k++) {
      const wp = clamp((ph - k * 0.18) / (rt60 * 0.65), 0, 1);
      if (wp > 0 && wp < 1) {
        const r = lerp(6, Math.max(w, h) * 0.52, easeOutCubic(wp));
        ctx.save();
        ctx.beginPath();
        ctx.arc(stageX, stageY, r, Math.PI * 1.05, Math.PI * 1.95);
        ctx.strokeStyle = `rgba(255, 206, 120, ${(1 - wp) * 0.55})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Early reflection ray flashes hitting balconies & dome
    ctx.save();
    for (let i = 0; i < wallPts.length; i++) {
      const [wx, wy] = wallPts[i];
      const arrival = 0.12 + i * 0.07;
      const dt = ph - arrival;
      if (dt >= 0 && dt < 0.85) {
        const a = Math.exp(-dt * 3.8);
        ctx.strokeStyle = `rgba(120, 224, 255, ${a * 0.55})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(stageX, stageY);
        ctx.lineTo(wx, wy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wx, wy, 3.5 + (1 - a) * 4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 215, 130, ${a * 0.85})`;
        ctx.fill();
      }
    }
    ctx.restore();

    // Bottom Impulse Response (IR) Decay Panel
    const pad = compact ? 10 : 14;
    const irH = compact ? 52 : 66;
    const irY = h - irH - 36;
    const irW = w - pad * 2;
    drawDspPanel(ctx, pad, irY, irW, irH, 8);

    ctx.save();
    roundRect(ctx, pad, irY, irW, irH, 8);
    ctx.clip();

    const baseY = irY + irH - 8;
    const maxH = irH - 20;

    // Dry impulse spike at u = 0.06
    const dryX = pad + irW * 0.06;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(dryX, baseY);
    ctx.lineTo(dryX, baseY - maxH);
    ctx.stroke();

    // Early Reflections (discrete spikes at u = 0.13..0.28)
    const ers = [0.13, 0.17, 0.21, 0.25, 0.29];
    for (let i = 0; i < ers.length; i++) {
      const ex = pad + irW * ers[i];
      const eh = maxH * (0.72 - i * 0.10);
      ctx.strokeStyle = '#ffbe3d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ex, baseY);
      ctx.lineTo(ex, baseY - eh);
      ctx.stroke();
    }

    // Lush RT60 diffuse reverb tail
    const decayRate = lerp(6.5, 1.5, clamp((rt60 - 0.6) / 3.2, 0, 1));
    ctx.beginPath();
    ctx.moveTo(pad + irW * 0.22, baseY);
    for (let i = Math.floor(irW * 0.22); i <= irW - 6; i += 2) {
      const u = (i / irW - 0.22) / 0.78;
      const env = Math.exp(-u * decayRate);
      const jitter = 0.72 + 0.28 * hashNoise(i * 0.91);
      ctx.lineTo(pad + i, baseY - env * jitter * maxH * 0.78);
    }
    ctx.lineTo(pad + irW - 6, baseY);
    ctx.closePath();
    const tailGrad = ctx.createLinearGradient(pad + irW * 0.22, 0, pad + irW, 0);
    tailGrad.addColorStop(0, 'rgba(94, 198, 255, 0.62)');
    tailGrad.addColorStop(1, 'rgba(94, 198, 255, 0.05)');
    ctx.fillStyle = tailGrad;
    ctx.fill();

    // Sweeping playback cursor
    const playX = pad + irW * (0.06 + (ph / cycle) * 0.92);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(playX, irY);
    ctx.lineTo(playX, irY + irH);
    ctx.stroke();

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('DRY', dryX + 4, irY + 12);
    if (!compact) {
      ctx.fillStyle = '#ffcf6b';
      ctx.fillText('EARLY', pad + irW * 0.14, irY + 12);
      ctx.fillStyle = '#7cd2ff';
      ctx.fillText(`RT60 TAIL (${rt60.toFixed(1)}s)`, pad + irW * 0.44, irY + 12);
    }
    ctx.restore();

    drawBadge(ctx, `REVERB HALL · RT60 ${rt60.toFixed(1)}s`, w, h, true);
  },

  // 9. DYNAMIC COMPRESSION: Outboard compressor rack backdrop + Transfer Curve (-18dB 4:1) & live GR meter
  'dynamic-compression': (ctx, w, h, t, state) => {
    const compact = w < 300;
    // Crop the rich warm VU + Distressor middle section of the tall rack photo
    drawStudioBackdrop(ctx, w, h, null);

    const pad = compact ? 10 : 14;
    const panelH = h - pad * 2 - 26;
    const curveW = Math.min(panelH, (w - pad * 2) * (compact ? 0.48 : 0.42));
    const grW = compact ? 18 : 24;
    const waveX = pad + curveW + 8;
    const waveW = w - pad - waveX - grW - 8;

    // Interactive threshold (-30 .. -6 dB)
    const threshDb = state.pointer.inside ? lerp(-6, -30, state.pointer.y) : -18;
    const ratio = 4; // 4:1

    const compressDb = (inDb) => {
      if (inDb <= threshDb) return inDb;
      return threshDb + (inDb - threshDb) / ratio;
    };

    // Live input level (-36 .. -2 dB) with loud transient peaks
    const sampleInDb = (at) => {
      const base = -26 + 8 * Math.sin(at * 2.1);
      const peak1 = Math.exp(-Math.pow(((at % 1.4) - 0.35) * 9, 2)) * 22;
      const peak2 = Math.exp(-Math.pow(((at % 1.4) - 0.95) * 11, 2)) * 16;
      return clamp(base + peak1 + peak2, -40, -1);
    };

    const curIn = sampleInDb(t);
    const curOut = compressDb(curIn);
    const curGr = curOut - curIn; // <= 0 dB

    // LEFT PANEL: Input / Output Transfer Curve
    drawDspPanel(ctx, pad, pad, curveW, panelH, 8);
    ctx.save();
    roundRect(ctx, pad, pad, curveW, panelH, 8);
    ctx.clip();

    const mapX = (db) => pad + ((db + 40) / 40) * curveW;
    const mapY = (db) => pad + panelH - ((db + 40) / 40) * panelH;

    // 1:1 Unity reference diagonal
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mapX(-40), mapY(-40));
    ctx.lineTo(mapX(0), mapY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Threshold crosshair
    const tx = mapX(threshDb);
    const ty = mapY(threshDb);
    ctx.strokeStyle = 'rgba(255, 190, 61, 0.28)';
    ctx.beginPath();
    ctx.moveTo(tx, pad);
    ctx.lineTo(tx, pad + panelH);
    ctx.moveTo(pad, ty);
    ctx.lineTo(pad + curveW, ty);
    ctx.stroke();

    // Transfer curve with soft knee
    ctx.beginPath();
    for (let db = -40; db <= 0; db += 1) {
      const out = compressDb(db);
      const x = mapX(db);
      const y = mapY(out);
      if (db === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ffbe3d';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Live operating point ball
    const ox = mapX(curIn);
    const oy = mapY(curOut);
    ctx.beginPath();
    ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = curGr < -0.5 ? '#ff5e5b' : '#56e8b8';
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255, 210, 120, 0.85)';
    ctx.fillText(`T:${Math.round(threshDb)}dB 4:1`, pad + 6, pad + 12);
    ctx.restore();

    // MIDDLE PANEL: Scrolling Waveform (Ghost uncompressed peaks vs Compressed solid)
    drawDspPanel(ctx, waveX, pad, waveW, panelH, 8);
    ctx.save();
    roundRect(ctx, waveX, pad, waveW, panelH, 8);
    ctx.clip();

    const midY = pad + panelH * 0.54;
    const maxA = panelH * 0.42;
    const dbToAmp = (db) => clamp((db + 40) / 40, 0.04, 1) * maxA;

    // Threshold line on waveform
    const tAmp = dbToAmp(threshDb);
    ctx.strokeStyle = 'rgba(255, 190, 61, 0.35)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(waveX, midY - tAmp);
    ctx.lineTo(waveX + waveW, midY - tAmp);
    ctx.moveTo(waveX, midY + tAmp);
    ctx.lineTo(waveX + waveW, midY + tAmp);
    ctx.stroke();
    ctx.setLineDash([]);

    // Uncompressed ghost peaks + compressed body
    for (let i = 0; i < waveW; i += 3) {
      const at = t - ((waveW - i) / waveW) * 2.2;
      const inDb = sampleInDb(at);
      const outDb = compressDb(inDb);
      const aIn = dbToAmp(inDb);
      const aOut = dbToAmp(outDb);
      const x = waveX + i;

      if (inDb > threshDb) {
        ctx.fillStyle = 'rgba(255, 94, 91, 0.35)';
        ctx.fillRect(x, midY - aIn, 2, aIn * 2);
      }
      ctx.fillStyle = '#5eb6ff';
      ctx.fillRect(x, midY - aOut, 2, aOut * 2);
    }

    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(140, 210, 255, 0.9)';
    ctx.fillText('PEAK SQUASH', waveX + 6, pad + 12);
    ctx.restore();

    // RIGHT PANEL: Gain Reduction Meter
    const grX = waveX + waveW + 8;
    drawDspPanel(ctx, grX, pad, grW, panelH, 6);
    const grNorm = clamp(-curGr / 14, 0, 1);
    const grH = (panelH - 22) * grNorm;
    roundRect(ctx, grX + 4, pad + 16, grW - 8, Math.max(2, grH), 3);
    ctx.fillStyle = '#ff5e5b';
    ctx.fill();
    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(255, 140, 140, 0.9)';
    ctx.textAlign = 'center';
    ctx.fillText('GR', grX + grW / 2, pad + 11);
    ctx.textAlign = 'left';

    if (!state.isCleanThumb) drawBadge(ctx, `COMP ${ratio}:1 · GR ${curGr.toFixed(1)} dB`, w, h, true);
  },

  // 10. DE-ESSING: REAL vocal spectrogram + live sweeping playhead dynamically notching 5-8kHz "S" bursts
  'de-essing': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, w, h);

    // Draw the real spectrogram cleanly framed so axes & sibilance clouds are crystal clear
    const pad = compact ? 6 : 10;
    const specX = pad;
    const specY = pad;
    const specW = w - pad * 2;
    const specH = h - pad * 2 - 26;

    drawDspPanel(ctx, specX, specY, specW, specH, 8);
    ctx.save();
    roundRect(ctx, specX, specY, specW, specH, 8);
    ctx.clip();

    if (state.img && state.img.naturalWidth) {
      // Crop just the inner spectrogram heatmap + frequency scale cleanly
      drawImageFit(ctx, state.img, specX, specY, specW, specH, {
        fit: 'cover',
        sx: 0.04,
        sy: 0.04,
        sw: 0.86,
        sh: 0.90,
      });
    }

    // Playhead scanning across the 1.0s vocal phrase
    const u = state.pointer.inside ? clamp(state.pointer.x, 0.02, 0.98) : (t * 0.34) % 1;

    // Real sibilance ("S") bursts in the spectrogram sit around u = 0.44..0.58 and 0.70..0.80
    const sib1 = Math.exp(-Math.pow((u - 0.51) / 0.065, 2));
    const sib2 = Math.exp(-Math.pow((u - 0.75) / 0.055, 2));
    const sibEnergy = clamp(Math.max(sib1, sib2), 0, 1);
    const notchDb = -sibEnergy * 9.5;

    // 5kHz - 8.5kHz Sibilance Target Band (upper 15%..50% of spectrogram height)
    const bandY0 = specY + specH * 0.14;
    const bandY1 = specY + specH * 0.48;
    const bandH = bandY1 - bandY0;

    // Dynamic darkening/attenuation behind the playhead inside the 5-8kHz sibilance band
    const playX = specX + u * specW;
    ctx.fillStyle = `rgba(8, 12, 22, ${0.28 + sibEnergy * 0.45})`;
    ctx.fillRect(specX, bandY0, playX - specX, bandH);

    // Highlight active sibilance band frame
    ctx.strokeStyle = sibEnergy > 0.25 ? '#56e8b8' : 'rgba(94, 210, 255, 0.55)';
    ctx.lineWidth = sibEnergy > 0.25 ? 1.8 : 1.1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(specX + 1, bandY0, specW - 2, bandH);
    ctx.setLineDash([]);

    // Active dynamic notch pulse right at the playhead inside 5-8kHz
    if (sibEnergy > 0.12) {
      const grad = ctx.createRadialGradient(playX, bandY0 + bandH * 0.5, 4, playX, bandY0 + bandH * 0.5, bandH * 0.9);
      grad.addColorStop(0, `rgba(86, 232, 184, ${sibEnergy * 0.55})`);
      grad.addColorStop(1, 'rgba(86, 232, 184, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(playX - bandH, bandY0, bandH * 2, bandH);

      ctx.font = MONO;
      ctx.fillStyle = '#8ef8d5';
      const lblX = playX > specX + specW * 0.7 ? playX - 66 : playX + 8;
      ctx.fillText(`"S" ${notchDb.toFixed(1)}dB`, lblX, bandY0 + bandH * 0.55);
    }

    // Playhead cursor
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(playX, specY);
    ctx.lineTo(playX, specY + specH);
    ctx.stroke();

    // Band label pill top-left
    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.78)';
    roundRect(ctx, specX + 6, bandY0 + 4, compact ? 86 : 112, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#7ef3ca';
    ctx.fillText(compact ? '5-8kHz DE-ESS' : '5–8 kHz SIBILANCE', specX + 10, bandY0 + 15);

    ctx.restore();

    drawBadge(
      ctx,
      sibEnergy > 0.2 ? `DE-ESSING · ${notchDb.toFixed(1)} dB NOTCH` : 'DE-ESSER · MONITORING 5–8kHz',
      w,
      h,
      true
    );
  },

  // 11. AUDIO DROPOUT: Full-band multi-track mix abruptly muting into 0.60s vacuum silence -> explosive slam back
  'audio-dropout': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#0d0e13';
    ctx.fillRect(0, 0, w, h);

    const cycle = 3.6;
    const u = state.pointer.inside ? clamp(state.pointer.x, 0.02, 0.98) : (t % cycle) / cycle;

    // Dropout zone: 0.46 .. 0.64 (0.65s vacuum cut), Slam back at 0.64!
    const dropStart = 0.46;
    const dropEnd = 0.64;
    const inDrop = u >= dropStart && u < dropEnd;
    const slamDt = u >= dropEnd ? (u - dropEnd) * cycle : 99;
    const slamFlash = slamDt < 0.35 ? Math.exp(-slamDt * 9) : 0;

    const pad = compact ? 10 : 14;
    const px = pad;
    const py = pad;
    const pw = w - pad * 2;
    const ph = h - pad * 2 - 26;
    drawDspPanel(ctx, px, py, pw, ph, 8);

    ctx.save();
    roundRect(ctx, px, py, pw, ph, 8);
    ctx.clip();

    // 3 synchronized mix stems (DRUMS / BASS / SYNTH)
    const tracks = [
      { name: 'DRUMS', color: '#ff6b4a', freq: 24 },
      { name: 'BASS', color: '#ffbe3d', freq: 11 },
      { name: 'SYNTH', color: '#5eb6ff', freq: 18 },
    ];
    const rowH = ph / tracks.length;

    // Dropout vacuum zone shading
    const dx0 = px + dropStart * pw;
    const dx1 = px + dropEnd * pw;
    ctx.fillStyle = inDrop ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(dx0, py, dx1 - dx0, ph);

    ctx.strokeStyle = inDrop ? 'rgba(255, 110, 110, 0.75)' : 'rgba(255, 255, 255, 0.18)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dx0, py);
    ctx.lineTo(dx0, py + ph);
    ctx.moveTo(dx1, py);
    ctx.lineTo(dx1, py + ph);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw each track waveform (flatlining strictly to 0 in dropout zone)
    tracks.forEach((tr, idx) => {
      const ry = py + idx * rowH;
      const mid = ry + rowH * 0.54;
      if (idx > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath();
        ctx.moveTo(px, ry);
        ctx.lineTo(px + pw, ry);
        ctx.stroke();
      }

      ctx.beginPath();
      for (let i = 0; i <= pw; i += 2) {
        const nu = i / pw;
        const muted = nu >= dropStart && nu < dropEnd;
        let amp = 0;
        if (!muted) {
          const postBoost = nu >= dropEnd && nu < dropEnd + 0.08 ? 1.35 : 1.0;
          const wave = Math.sin(nu * tr.freq * Math.PI * 2 + idx) * (0.55 + 0.45 * Math.cos(nu * 31 + idx * 3));
          amp = wave * rowH * 0.34 * postBoost;
        }
        if (i === 0) ctx.moveTo(px + i, mid + amp);
        else ctx.lineTo(px + i, mid + amp);
      }
      ctx.strokeStyle = inDrop ? 'rgba(255,255,255,0.28)' : tr.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.font = MONO_SM;
      ctx.fillStyle = tr.color;
      ctx.fillText(tr.name, px + 7, ry + 12);
    });

    // Vacuum silence label inside dropout zone
    ctx.font = MONO_SM;
    ctx.fillStyle = inDrop ? '#ff7a7a' : 'rgba(255,255,255,0.45)';
    ctx.textAlign = 'center';
    ctx.fillText('0.6s', (dx0 + dx1) / 2, py + ph * 0.46);
    ctx.fillText('MUTE', (dx0 + dx1) / 2, py + ph * 0.58);
    ctx.textAlign = 'left';

    // Slam-back flash at dropEnd
    if (slamFlash > 0.02) {
      ctx.fillStyle = `rgba(255, 225, 150, ${slamFlash * 0.32})`;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = `rgba(255, 240, 190, ${slamFlash})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dx1, py);
      ctx.lineTo(dx1, py + ph);
      ctx.stroke();
    }

    // Playhead
    const playX = px + u * pw;
    ctx.strokeStyle = inDrop ? '#ff6b6b' : '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(playX, py);
    ctx.lineTo(playX, py + ph);
    ctx.stroke();

    ctx.restore();

    if (!state.isCleanThumb) drawBadge(
      ctx,
      inDrop ? 'DROPOUT · -∞ dB SILENCE' : slamFlash > 0.2 ? 'SLAM IN · IMPACT!' : 'FULL MIX · ACTIVE',
      w,
      h,
      true
    );
  },

  // 12. BPM GRID: Producer DAW studio backdrop + razor-sharp 128 BPM 4/4 quantized grid (1.1 - 1.4 & 1/16)
  'bpm-grid': (ctx, w, h, t, state) => {
    const compact = w < 300;
    drawStudioBackdrop(ctx, w, h, null, 0.78);

    const bpm = 128;
    const barSec = (60 / bpm) * 4; // 1.875s per 4/4 bar
    const barU = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : (t % barSec) / barSec;
    const step16 = Math.floor(barU * 16); // 0..15
    const beatIdx = Math.floor(barU * 4); // 0..3
    const beatFrac = (barU * 4) % 1;
    const beatPulse = Math.exp(-beatFrac * 8);
    const isDownbeat = beatIdx === 0;

    const pad = compact ? 10 : 14;
    const px = pad;
    const py = pad;
    const pw = w - pad * 2;
    const ph = h - pad * 2 - 26;
    drawDspPanel(ctx, px, py, pw, ph, 8);

    ctx.save();
    roundRect(ctx, px, py, pw, ph, 8);
    ctx.clip();

    const rulerH = 20;
    const gridY = py + rulerH;
    const gridH = ph - rulerH;

    // Top Beat Ruler
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(px, py, pw, rulerH);

    // 1/16 and 1/4 vertical grid lines
    for (let s = 0; s < 16; s++) {
      const gx = px + (s / 16) * pw;
      const isQuarter = s % 4 === 0;
      ctx.strokeStyle = isQuarter
        ? s === 0
          ? 'rgba(255, 190, 61, 0.55)'
          : 'rgba(255, 255, 255, 0.22)'
        : 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = isQuarter ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(gx, isQuarter ? py : gridY);
      ctx.lineTo(gx, py + ph);
      ctx.stroke();

      if (isQuarter) {
        const bNum = s / 4 + 1;
        const active = beatIdx === s / 4;
        ctx.font = MONO_SM;
        ctx.fillStyle = active ? (bNum === 1 ? '#ffbe3d' : '#56e8b8') : 'rgba(255, 255, 255, 0.52)';
        ctx.fillText(`1.${bNum}`, gx + 4, py + 13);
      }
    }

    // 3 Quantized Sequencer Lanes (KICK / SNARE / CUT CUE)
    const lanes = [
      { label: 'KICK', steps: [0, 4, 8, 12], color: '#ff6b4a' },
      { label: 'CLAP', steps: [4, 12], color: '#5eb6ff' },
      { label: 'HAT', steps: [0, 2, 4, 6, 8, 10, 12, 14], color: '#56e8b8' },
      { label: 'CUT', steps: [0, 8], color: '#ffbe3d' },
    ];
    const laneH = gridH / lanes.length;
    const stepW = pw / 16;

    lanes.forEach((lane, li) => {
      const ly = gridY + li * laneH;
      if (li > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath();
        ctx.moveTo(px, ly);
        ctx.lineTo(px + pw, ly);
        ctx.stroke();
      }
      for (const st of lane.steps) {
        const bx = px + st * stepW + 2;
        const bw = stepW - 4;
        const bh = laneH - 8;
        const isHit = st === step16;
        roundRect(ctx, bx, ly + 4, bw, bh, 3);
        ctx.fillStyle = isHit ? lane.color : `${lane.color}55`;
        ctx.fill();
        if (isHit) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      if (!compact) {
        ctx.font = MONO_SM;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fillText(lane.label, px + 5, ly + laneH * 0.5 + 3);
      }
    });

    // Subtle downbeat flash overlay on 1.1
    if (isDownbeat && beatPulse > 0.1) {
      ctx.fillStyle = `rgba(255, 190, 61, ${beatPulse * 0.14})`;
      ctx.fillRect(px, gridY, pw, gridH);
    }

    // Glowing playhead snapping across quantized grid
    const playX = px + barU * pw;
    ctx.strokeStyle = isDownbeat ? '#ffbe3d' : '#56e8b8';
    ctx.lineWidth = 2;
    ctx.shadowColor = isDownbeat ? 'rgba(255, 190, 61, 0.8)' : 'rgba(86, 232, 184, 0.8)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(playX, py);
    ctx.lineTo(playX, py + ph);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.restore();

    if (!state.isCleanThumb) drawBadge(ctx, `${bpm} BPM · BAR 1.${beatIdx + 1} · 1/16`, w, h, true);
  },
};
