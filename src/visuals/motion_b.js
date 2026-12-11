// High-craft 60fps Canvas live demos — Motion (Part B: 7 terms)
// Slugs: beat-sync, follow-through, squash-and-stretch, kinetic-blur,
//        morphing, speed-ramp, secondary-action

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';

const FONT_SANS = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_MONO = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// Deterministic pseudo-random helper for repeatable waveforms & spray particles
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 1. BEAT SYNC — Premiere Mobile timeline + live beat-cut video monitor
// ============================================================================
function drawBeatSync(ctx, w, h, t, state) {
  const compact = w < 280;
  const img = state.img;

  // Deep Premiere Mobile editor charcoal
  ctx.fillStyle = '#151517';
  ctx.fillRect(0, 0, w, h);

  // 16 beats across the timeline at 120 BPM (0.5s per beat -> 8s loop, or pointer scrub)
  const totalBeats = 16;
  const cycleSec = 8.0;
  const u = state.pointer.inside
    ? clamp((state.pointer.x - 0.04) / 0.92, 0, 0.999)
    : (t % cycleSec) / cycleSec;

  const beatFloat = u * totalBeats;
  const beatIdx = Math.floor(beatFloat); // 0..15
  const beatFrac = beatFloat - beatIdx;  // 0..1 since last beat
  const isMajor = beatIdx % 4 === 0;
  const barIdx = Math.floor(beatIdx / 4); // 0..3 (4 distinct cuts on major beats)

  // Fast exponential beat punch decay
  const hitDecay = Math.exp(-beatFrac * 8.5);
  const majorHitDecay = isMajor ? Math.exp(-beatFrac * 6.5) : 0;

  // Layout split: Top Monitor Preview (~46%) + Bottom Premiere Timeline (~54%)
  const padX = compact ? 8 : 12;
  const topY = compact ? 7 : 10;
  const monitorH = Math.round(h * 0.43);
  const monitorW = w - padX * 2;

  // --- TOP: LIVE VIDEO MONITOR PREVIEW (Cuts crisply on every major beat) ---
  ctx.save();
  roundRect(ctx, padX, topY, monitorW, monitorH, 8);
  ctx.clip();

  // Four visual cuts derived from the real Premiere reference clips (clouds & beach)
  const clipCrops = [
    { sx: 0.075, sy: 0.195, sw: 0.27, sh: 0.21, tint: 'rgba(56, 140, 210, 0.14)', label: 'CLIP 01 · CLOUDS WIDE' },
    { sx: 0.65, sy: 0.195, sw: 0.26, sh: 0.21, tint: 'rgba(235, 165, 65, 0.14)', label: 'CLIP 02 · SHORE STEP' },
    { sx: 0.34, sy: 0.195, sw: 0.27, sh: 0.21, tint: 'rgba(90, 120, 220, 0.16)', label: 'CLIP 03 · RIDGE DRIFT' },
    { sx: 0.72, sy: 0.195, sw: 0.20, sh: 0.21, tint: 'rgba(40, 190, 130, 0.14)', label: 'CLIP 04 · SURF CLOSE' },
  ];
  const curClip = clipCrops[barIdx % clipCrops.length];

  // Crisp scale punch on every beat (stronger on downbeat cut)
  const zoom = 1.0 + (isMajor ? 0.085 * majorHitDecay : 0.028 * hitDecay) + beatFrac * 0.015;
  const cx = padX + monitorW / 2;
  const cy = topY + monitorH / 2;

  if (img && img.naturalWidth) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    drawImageFit(ctx, img, padX, topY, monitorW, monitorH, {
      fit: 'cover',
      sx: curClip.sx,
      sy: curClip.sy,
      sw: curClip.sw,
      sh: curClip.sh,
    });
    ctx.restore();
  } else {
    const g = ctx.createLinearGradient(padX, topY, padX + monitorW, topY + monitorH);
    g.addColorStop(0, barIdx % 2 === 0 ? '#274c6b' : '#6c5a43');
    g.addColorStop(1, barIdx % 2 === 0 ? '#112233' : '#2d241b');
    ctx.fillStyle = g;
    ctx.fillRect(padX, topY, monitorW, monitorH);
  }

  // Subtle color grade + crisp beat-cut flash
  ctx.fillStyle = curClip.tint;
  ctx.fillRect(padX, topY, monitorW, monitorH);
  if (majorHitDecay > 0.02) {
    ctx.fillStyle = `rgba(255, 245, 190, ${0.32 * majorHitDecay})`;
    ctx.fillRect(padX, topY, monitorW, monitorH);
  }

  // Expanding beat pulse ring inside preview on major hit
  if (isMajor && beatFrac < 0.55) {
    const p = beatFrac / 0.55;
    const rad = lerp(8, Math.min(monitorW, monitorH) * 0.44, easeOutCubic(p));
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 224, 71, ${(1 - p) * 0.78})`;
    ctx.lineWidth = lerp(2.5, 0.8, p);
    ctx.stroke();
  }

  // Subtle top vignette & clip label
  const topGrad = ctx.createLinearGradient(0, topY, 0, topY + 26);
  topGrad.addColorStop(0, 'rgba(12, 12, 14, 0.65)');
  topGrad.addColorStop(1, 'rgba(12, 12, 14, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(padX, topY, monitorW, 26);

  if (!compact) {
    ctx.font = FONT_MONO;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.textBaseline = 'top';
    ctx.fillText(curClip.label, padX + 8, topY + 6);

    // Beat flash pill top-right
    const hitLabel = isMajor && beatFrac < 0.35 ? '● CUT HIT' : 'SYNC LOCK';
    const tw = ctx.measureText(hitLabel).width;
    ctx.fillStyle = isMajor && beatFrac < 0.35 ? '#ffd83d' : 'rgba(255,255,255,0.52)';
    ctx.fillText(hitLabel, padX + monitorW - tw - 8, topY + 6);
  }
  ctx.restore();

  // Monitor border (glows gold on cut hit)
  roundRect(ctx, padX, topY, monitorW, monitorH, 8);
  ctx.strokeStyle = majorHitDecay > 0.08
    ? `rgba(255, 218, 68, ${0.45 + 0.55 * majorHitDecay})`
    : 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = majorHitDecay > 0.08 ? 1.6 : 1;
  ctx.stroke();

  // --- BOTTOM: PREMIERE MOBILE TIMELINE ---
  const tlTop = topY + monitorH + (compact ? 6 : 9);
  const tlBottom = h - (compact ? 32 : 36);
  const tlH = Math.max(46, tlBottom - tlTop);
  const trackX = padX;
  const trackW = monitorW;

  const videoTrackH = Math.round(tlH * 0.44);
  const gapH = compact ? 4 : 5;
  const audioTrackY = tlTop + videoTrackH + gapH;
  const audioTrackH = tlH - videoTrackH - gapH;

  // 1) Video Clip Track (4 segments cut cleanly at beats 0, 4, 8, 12)
  const segW = trackW / 4;
  for (let i = 0; i < 4; i++) {
    const sx = trackX + i * segW + (i > 0 ? 1.5 : 0);
    const sw = segW - (i > 0 ? 1.5 : 0) - (i < 3 ? 1.5 : 0);
    const active = i === barIdx;

    ctx.save();
    roundRect(ctx, sx, tlTop, sw, videoTrackH, 4);
    ctx.clip();

    // Top 58%: real cropped video thumbnails; Bottom 42%: Premiere blue audio waveform
    const thumbH = Math.round(videoTrackH * 0.58);
    if (img && img.naturalWidth) {
      const c = clipCrops[i];
      drawImageFit(ctx, img, sx, tlTop, sw, thumbH, {
        fit: 'cover',
        sx: c.sx,
        sy: c.sy,
        sw: c.sw,
        sh: c.sh,
      });
    } else {
      ctx.fillStyle = i % 2 === 0 ? '#3c5a78' : '#73614c';
      ctx.fillRect(sx, tlTop, sw, thumbH);
    }

    // Blue embedded clip audio bar
    ctx.fillStyle = '#093e5b';
    ctx.fillRect(sx, tlTop + thumbH, sw, videoTrackH - thumbH);
    ctx.fillStyle = '#1b76a8';
    const bars = Math.max(6, Math.floor(sw / 3.5));
    for (let b = 0; b < bars; b++) {
      const bh = (0.28 + 0.65 * hash01(i * 37 + b * 3.1)) * (videoTrackH - thumbH - 2);
      ctx.fillRect(sx + b * (sw / bars), tlTop + videoTrackH - bh, Math.max(1.2, sw / bars - 1), bh);
    }

    if (active) {
      ctx.fillStyle = `rgba(255, 224, 71, ${0.14 + 0.16 * majorHitDecay})`;
      ctx.fillRect(sx, tlTop, sw, videoTrackH);
    }
    ctx.restore();

    roundRect(ctx, sx, tlTop, sw, videoTrackH, 4);
    ctx.strokeStyle = active ? 'rgba(255, 218, 68, 0.72)' : 'rgba(92, 168, 220, 0.32)';
    ctx.lineWidth = active ? 1.3 : 1;
    ctx.stroke();

    // Rounded pill cut handle at major cut points (matching Premiere ref)
    if (i > 0) {
      const cutX = trackX + i * segW;
      const isActiveCut = barIdx === i && beatFrac < 0.35;
      roundRect(ctx, cutX - 2.5, tlTop + videoTrackH * 0.18, 5, videoTrackH * 0.64, 2.5);
      ctx.fillStyle = isActiveCut ? 'rgba(255, 224, 71, 0.92)' : 'rgba(220, 228, 236, 0.55)';
      ctx.fill();
    }
  }

  // 2) Highlighted Orange-Bordered GREEN Music Track (matching Premiere ref)
  ctx.save();
  roundRect(ctx, trackX, audioTrackY, trackW, audioTrackH, 4);
  ctx.fillStyle = '#063a28';
  ctx.fillRect(trackX, audioTrackY, trackW, audioTrackH);
  ctx.clip();

  // Green music waveform fill + bright peak contour
  const wfSamples = Math.max(40, Math.floor(trackW / 2.8));
  const wfBaseY = audioTrackY + audioTrackH;
  ctx.beginPath();
  ctx.moveTo(trackX, wfBaseY);
  for (let s = 0; s <= wfSamples; s++) {
    const fx = s / wfSamples;
    const x = trackX + fx * trackW;
    // Boost waveform amplitude near every beat marker
    const nearBeat = Math.abs((fx * totalBeats) - Math.round(fx * totalBeats));
    const beatBoost = Math.exp(-nearBeat * nearBeat * 38);
    const isMajNear = Math.round(fx * totalBeats) % 4 === 0;
    const amp = (0.30 + 0.28 * hash01(s * 7.3) + (isMajNear ? 0.36 : 0.20) * beatBoost) * (audioTrackH * 0.78);
    ctx.lineTo(x, wfBaseY - amp);
  }
  ctx.lineTo(trackX + trackW, wfBaseY);
  ctx.closePath();
  ctx.fillStyle = '#0b6e44';
  ctx.fill();

  // Bright top waveform contour
  ctx.beginPath();
  for (let s = 0; s <= wfSamples; s++) {
    const fx = s / wfSamples;
    const x = trackX + fx * trackW;
    const nearBeat = Math.abs((fx * totalBeats) - Math.round(fx * totalBeats));
    const beatBoost = Math.exp(-nearBeat * nearBeat * 38);
    const isMajNear = Math.round(fx * totalBeats) % 4 === 0;
    const amp = (0.30 + 0.28 * hash01(s * 7.3) + (isMajNear ? 0.36 : 0.20) * beatBoost) * (audioTrackH * 0.78);
    if (s === 0) ctx.moveTo(x, wfBaseY - amp);
    else ctx.lineTo(x, wfBaseY - amp);
  }
  ctx.strokeStyle = '#38d386';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();

  // Signature Premiere orange highlight border around the green beat track
  roundRect(ctx, trackX, audioTrackY, trackW, audioTrackH, 4);
  ctx.strokeStyle = '#eb8f1e';
  ctx.lineWidth = compact ? 1.8 : 2.2;
  ctx.stroke();

  // 3) Bright YELLOW Beat Markers on the green track
  const markerY = audioTrackY + audioTrackH * 0.44;
  for (let b = 0; b < totalBeats; b++) {
    const mx = trackX + ((b + 0.02) / totalBeats) * trackW;
    const maj = b % 4 === 0;
    const dist = Math.abs(beatFloat - b);
    const activePulse = dist < 0.45 ? Math.exp(-dist * 7) : 0;

    // Pulse ring when playhead hits this marker
    if (activePulse > 0.05) {
      const pr = lerp(maj ? 5 : 3, maj ? 14 : 9, 1 - activePulse);
      ctx.beginPath();
      ctx.arc(mx, markerY, pr, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 232, 82, ${activePulse * 0.85})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Crisp yellow diamond on downbeats, yellow circle on upbeats
    const r = (maj ? (compact ? 3.5 : 4.4) : (compact ? 2.2 : 2.7)) * (1 + 0.35 * activePulse);
    ctx.save();
    ctx.translate(mx, markerY);
    if (maj) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = activePulse > 0.2 ? '#fff6a6' : '#ffe03b';
      ctx.fillRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = activePulse > 0.2 ? '#fff59d' : '#f5d436';
      ctx.fill();
    }
    ctx.restore();
  }

  // 4) Crisp White Vertical Playhead scanning across both tracks
  const phX = trackX + u * trackW;
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = compact ? 1.8 : 2.2;
  ctx.beginPath();
  ctx.moveTo(phX, tlTop - 4);
  ctx.lineTo(phX, audioTrackY + audioTrackH + 3);
  ctx.stroke();

  // Playhead cap triangle
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(phX - 4.5, tlTop - 6);
  ctx.lineTo(phX + 4.5, tlTop - 6);
  ctx.lineTo(phX, tlTop - 1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const beatStr = String(beatIdx + 1).padStart(2, '0');
  drawBadge(ctx, `120 BPM · BEAT ${beatStr}/16${isMajor ? ' · CUT' : ''}`, w, h, true);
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
// 3. SQUASH & STRETCH — Side-by-side A (Rigid) vs B (Squash & Stretch)
// ============================================================================
function drawGlossyBlueBall(ctx, cx, cy, r, sx, sy, angle, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(sx, sy);

  // 3D-lit cobalt blue sphere matching squash-and-stretch.webp
  const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.06, 0, 0, r * 1.05);
  grad.addColorStop(0.0, '#f0f4ff');
  grad.addColorStop(0.24, '#7d98ff');
  grad.addColorStop(0.62, '#1f36ff');
  grad.addColorStop(0.92, '#0c18b8');
  grad.addColorStop(1.0, '#070d75');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 16, 100, 0.72)';
  ctx.lineWidth = 1.1 / Math.sqrt(sx * sy);
  ctx.stroke();
  ctx.restore();
}

function evalBouncePose(phase, baseX, spanX, floorY, bounceH, r, isSquash) {
  // phase in [0, 1]: falls from left (0) -> impacts floor at (0.5) -> rises to right (1)
  const u = (phase - 0.5) * 2; // -1 .. +1
  const x = baseX + u * (spanX * 0.5);
  // Parabolic height: 0 at u=0, bounceH at u=±1
  const hNorm = u * u; // 0 at impact, 1 at ends
  // Vertical velocity derivative ~ 2u
  const vy = 2 * u;
  const vx = 1.0;

  let sx = 1;
  let sy = 1;
  let angle = 0;

  if (isSquash) {
    // Impact squash envelope right around u = 0
    const impact = Math.exp(-u * u * 52);
    // Velocity stretch envelope just before & after impact
    const speedMag = Math.abs(u) * (1 - impact);
    const stretchAmt = 0.34 * smoothstep(0.08, 0.55, speedMag) * (1 - smoothstep(0.72, 1.0, Math.abs(u)));

    if (impact > 0.22) {
      // Floor contact squash: wide horizontally, flat vertically, exact area = 1
      sx = 1 + 0.38 * impact;
      sy = 1 / sx;
      angle = 0;
    } else {
      // Elongate along velocity tangent vector (vx, vy in screen coords where +y is down)
      // Since y = floorY - r - hNorm * bounceH, dy/du = -2*u*bounceH
      const screenVx = spanX * 0.5;
      const screenVy = -2 * u * bounceH;
      angle = Math.atan2(screenVy, screenVx);
      // Elongate along local X (the velocity axis), compress local Y -> sx * sy = 1
      sx = 1 + stretchAmt;
      sy = 1 / sx;
    }
  }

  // Keep ball flush with floor at impact (no floor penetration!)
  const verticalRadius = Math.abs(angle) < 0.01 ? r * sy : r * Math.hypot(sx * Math.sin(angle), sy * Math.cos(angle));
  const y = floorY - verticalRadius - hNorm * bounceH;

  return { x, y, sx, sy, angle, hNorm, impact: Math.exp(-u * u * 52) };
}

function drawSquashAndStretch(ctx, w, h, t, state) {
  const compact = w < 280;

  // Clean off-white paper background matching squash-and-stretch.webp
  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(0, 0, w, h);

  // Ultra-subtle drafting grid
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.045)';
  ctx.lineWidth = 1;
  const step = compact ? 18 : 24;
  ctx.beginPath();
  for (let gx = step; gx < w; gx += step) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, h);
  }
  for (let gy = step; gy < h; gy += step) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(w, gy + 0.5);
  }
  ctx.stroke();

  // Synchronized bounce phase 0..1 (loops smoothly with brief hold, or scrubbed by pointer X)
  const period = 1.65;
  const rawPhase = state.pointer.inside
    ? clamp((state.pointer.x - 0.05) / 0.9, 0.02, 0.98)
    : ((t % period) / period);

  const floorY = Math.round(h * 0.67);
  const r = clamp(Math.min(w, h) * 0.072, 9, 17);
  const bounceH = Math.round(h * 0.36);
  const spanX = w * 0.34;
  const leftCX = w * 0.27;
  const rightCX = w * 0.73;

  // Horizontal crisp black floor line (matching reference)
  const floorPad = w * 0.07;
  ctx.strokeStyle = '#1b1a18';
  ctx.lineWidth = compact ? 1.6 : 2;
  ctx.beginPath();
  ctx.moveTo(floorPad, floorY);
  ctx.lineTo(w - floorPad, floorY);
  ctx.stroke();

  // Subtle center vertical divider
  ctx.save();
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.12);
  ctx.lineTo(w * 0.5, floorY + 28);
  ctx.stroke();
  ctx.restore();

  const sides = [
    { cx: leftCX, isSquash: false, label: 'A', sub: 'RIGID' },
    { cx: rightCX, isSquash: true, label: 'B', sub: 'SQUASH & STRETCH' },
  ];

  let bPose = null;

  for (const s of sides) {
    // 1) Dashed parabolic trajectory arc
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = s.isSquash ? 'rgba(31, 54, 255, 0.28)' : 'rgba(28, 26, 23, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const p = i / 28;
      const u = (p - 0.5) * 2;
      const px = s.cx + u * (spanX * 0.5);
      const py = floorY - r - u * u * bounceH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // 2) Faint onion-skin ghost echoes matching the textbook diagram
    const ghostPhases = [0.10, 0.28, 0.50, 0.72, 0.90];
    for (const gp of ghostPhases) {
      const gpose = evalBouncePose(gp, s.cx, spanX, floorY, bounceH, r, s.isSquash);
      drawGlossyBlueBall(ctx, gpose.x, gpose.y, r, gpose.sx, gpose.sy, gpose.angle, 0.13);
    }

    // 3) Live ball pose
    const pose = evalBouncePose(rawPhase, s.cx, spanX, floorY, bounceH, r, s.isSquash);
    if (s.isSquash) bPose = pose;

    // 4) Floor contact shadow (widens & darkens on impact)
    const shScale = lerp(1.15, 0.42, pose.hNorm) * (s.isSquash ? lerp(1, 1.28, pose.impact) : 1);
    const shAlpha = lerp(0.32, 0.06, pose.hNorm);
    ctx.save();
    ctx.fillStyle = `rgba(18, 22, 48, ${shAlpha})`;
    ctx.beginPath();
    ctx.ellipse(pose.x, floorY + 1.5, r * shScale, Math.max(2, r * 0.22 * shScale), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Impact micro-ticks on B floor hit
    if (s.isSquash && pose.impact > 0.25) {
      ctx.save();
      ctx.strokeStyle = `rgba(31, 54, 255, ${pose.impact * 0.65})`;
      ctx.lineWidth = 1.4;
      const spread = r * (1.25 + (1 - pose.impact) * 0.9);
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s.cx + dir * spread, floorY - 2);
        ctx.lineTo(s.cx + dir * (spread + 6), floorY - 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5) Draw live 3D-lit glossy blue sphere
    drawGlossyBlueBall(ctx, pose.x, pose.y, r, pose.sx, pose.sy, pose.angle, 1);

    // 6) Labels A & B underneath floor line (matching reference)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = compact ? '700 13px -apple-system, sans-serif' : '700 16px -apple-system, sans-serif';
    ctx.fillStyle = '#1b1a18';
    ctx.fillText(s.label, s.cx, floorY + (compact ? 7 : 10));

    if (!compact) {
      ctx.font = FONT_MONO;
      ctx.fillStyle = s.isSquash ? '#1f36ff' : 'rgba(28, 26, 23, 0.55)';
      ctx.fillText(s.sub, s.cx, floorY + 29);
    }
    ctx.restore();
  }

  const sxStr = bPose ? bPose.sx.toFixed(2) : '1.00';
  const syStr = bPose ? bPose.sy.toFixed(2) : '1.00';
  drawBadge(ctx, `B: ${sxStr}×${syStr} · AREA = 1.00`, w, h, false);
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
// 5. MORPHING — Cubic Bézier P0–P3 live morph + De Casteljau construction
// ============================================================================
const BEZIER_SHAPES = [
  {
    name: 'ARCH',
    // Matches morphing.webp 1-to-1!
    pts: [
      [0.14, 0.76], // P0
      [0.23, 0.17], // P1
      [0.83, 0.29], // P2
      [0.78, 0.76], // P3
    ],
  },
  {
    name: 'S-WAVE',
    pts: [
      [0.14, 0.68],
      [0.34, 0.14],
      [0.64, 0.84],
      [0.84, 0.26],
    ],
  },
  {
    name: 'LOOP',
    pts: [
      [0.18, 0.74],
      [0.88, 0.14],
      [0.12, 0.14],
      [0.82, 0.74],
    ],
  },
  {
    name: 'CREST',
    pts: [
      [0.14, 0.74],
      [0.58, 0.12],
      [0.36, 0.44],
      [0.84, 0.66],
    ],
  },
];

function evalCubic(p0, p1, p2, p3, u) {
  const m = 1 - u;
  const q0 = [lerp(p0[0], p1[0], u), lerp(p0[1], p1[1], u)];
  const q1 = [lerp(p1[0], p2[0], u), lerp(p1[1], p2[1], u)];
  const q2 = [lerp(p2[0], p3[0], u), lerp(p2[1], p3[1], u)];
  const r0 = [lerp(q0[0], q1[0], u), lerp(q0[1], q1[1], u)];
  const r1 = [lerp(q1[0], q2[0], u), lerp(q1[1], q2[1], u)];
  const b = [
    m * m * m * p0[0] + 3 * m * m * u * p1[0] + 3 * m * u * u * p2[0] + u * u * u * p3[0],
    m * m * m * p0[1] + 3 * m * m * u * p1[1] + 3 * m * u * u * p2[1] + u * u * u * p3[1],
  ];
  return { q0, q1, q2, r0, r1, b };
}

function drawCrossMarker(ctx, x, y, size, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - size, y - size);
  ctx.lineTo(x + size, y + size);
  ctx.moveTo(x + size, y - size);
  ctx.lineTo(x - size, y + size);
  ctx.stroke();
}

function drawMorphing(ctx, w, h, t, state) {
  const compact = w < 280;

  // Warm textbook paper matching morphing.webp
  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural dot grid
  ctx.fillStyle = 'rgba(28, 26, 23, 0.08)';
  const gStep = compact ? 18 : 22;
  for (let gx = gStep; gx < w; gx += gStep) {
    for (let gy = gStep; gy < h; gy += gStep) {
      ctx.fillRect(gx, gy, 1, 1);
    }
  }

  // Morph between 4 distinct silhouettes (3.0s per morph with brief crisp hold)
  const segDur = 3.0;
  const totalShapes = BEZIER_SHAPES.length;
  const morphClock = (t / segDur) % totalShapes;
  const idxA = Math.floor(morphClock);
  const idxB = (idxA + 1) % totalShapes;
  const segFrac = morphClock - idxA;
  // Hold 25%, morph 75%
  const morphU = easeInOutCubic(clamp((segFrac - 0.22) / 0.78, 0, 1));

  const shapeA = BEZIER_SHAPES[idxA];
  const shapeB = BEZIER_SHAPES[idxB];

  // Safe inner viewport (leaving bottom margin for badge/tabs)
  const padX = w * 0.04;
  const padTop = h * 0.04;
  const padBot = h * 0.14;
  const vw = w - padX * 2;
  const vh = h - padTop - padBot;

  const toScreen = (pt) => [padX + pt[0] * vw, padTop + pt[1] * vh];
  const P = [0, 1, 2, 3].map((i) => {
    const a = toScreen(shapeA.pts[i]);
    const b = toScreen(shapeB.pts[i]);
    return [lerp(a[0], b[0], morphU), lerp(a[1], b[1], morphU)];
  });

  // De Casteljau parameter u (0..1 ping-pong, or scrubbed by pointer X)
  const dcU = state.pointer.inside
    ? clamp((state.pointer.x - 0.06) / 0.88, 0.02, 0.98)
    : 0.5 - 0.5 * Math.cos(t * 1.45);
  const dc = evalCubic(P[0], P[1], P[2], P[3], dcU);

  // 1) Faint ghost of target silhouette when morphing
  if (morphU > 0.02 && morphU < 0.98) {
    const T = shapeB.pts.map(toScreen);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(T[0][0], T[0][1]);
    ctx.bezierCurveTo(T[1][0], T[1][1], T[2][0], T[2][1], T[3][0], T[3][1]);
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.11)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.restore();
  }

  // 2) Dashed P0-P1-P2-P3 control polygon (matching morphing.webp!)
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.52)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(P[0][0], P[0][1]);
  ctx.lineTo(P[1][0], P[1][1]);
  ctx.lineTo(P[2][0], P[2][1]);
  ctx.lineTo(P[3][0], P[3][1]);
  ctx.stroke();
  ctx.restore();

  // 3) De Casteljau Level 1 (teal) & Level 2 (amber) construction lines
  ctx.save();
  ctx.strokeStyle = 'rgba(38, 128, 162, 0.42)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(dc.q0[0], dc.q0[1]);
  ctx.lineTo(dc.q1[0], dc.q1[1]);
  ctx.lineTo(dc.q2[0], dc.q2[1]);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(dc.r0[0], dc.r0[1]);
  ctx.lineTo(dc.r1[0], dc.r1[1]);
  ctx.stroke();

  for (const q of [dc.q0, dc.q1, dc.q2]) {
    ctx.beginPath();
    ctx.arc(q[0], q[1], 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#2680a2';
    ctx.fill();
  }
  for (const rPt of [dc.r0, dc.r1]) {
    ctx.beginPath();
    ctx.arc(rPt[0], rPt[1], 2.7, 0, Math.PI * 2);
    ctx.fillStyle = '#d97706';
    ctx.fill();
  }
  ctx.restore();

  // 4) Full cubic Bézier curve (crisp ink) + traced 0..u segment (editorial vermilion)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(P[0][0], P[0][1]);
  ctx.bezierCurveTo(P[1][0], P[1][1], P[2][0], P[2][1], P[3][0], P[3][1]);
  ctx.strokeStyle = 'rgba(22, 21, 19, 0.88)';
  ctx.lineWidth = compact ? 1.8 : 2.2;
  ctx.stroke();

  // Highlighted traced portion 0..dcU
  ctx.beginPath();
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const su = (i / steps) * dcU;
    const pt = evalCubic(P[0], P[1], P[2], P[3], su).b;
    if (i === 0) ctx.moveTo(pt[0], pt[1]);
    else ctx.lineTo(pt[0], pt[1]);
  }
  ctx.strokeStyle = '#c93c28';
  ctx.lineWidth = compact ? 2.4 : 3.0;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Live tracing point B(t)
  ctx.beginPath();
  ctx.arc(dc.b[0], dc.b[1], compact ? 4 : 5, 0, Math.PI * 2);
  ctx.fillStyle = '#c93c28';
  ctx.fill();
  ctx.strokeStyle = '#f8f7f2';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // 5) Crisp × anchor markers + P0, P1, P2, P3 labels matching morphing.webp
  const subLabels = ['P₀', 'P₁', 'P₂', 'P₃'];
  const labelOffsets = [
    [-16, 12],
    [-16, -12],
    [14, -10],
    [14, 12],
  ];
  ctx.save();
  ctx.font = compact ? '600 11px -apple-system, sans-serif' : '600 13px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    drawCrossMarker(ctx, P[i][0], P[i][1], compact ? 3.8 : 4.6, '#1a1917');
    const lx = clamp(P[i][0] + labelOffsets[i][0], 14, w - 14);
    const ly = clamp(P[i][1] + labelOffsets[i][1], 14, h - 38);
    ctx.fillStyle = '#1a1917';
    ctx.fillText(subLabels[i], lx, ly);
  }
  ctx.restore();

  const phaseTxt = morphU > 0.08 && morphU < 0.92
    ? `${shapeA.name} → ${shapeB.name}`
    : shapeA.name;
  drawBadge(ctx, `t=${dcU.toFixed(2)} · ${phaseTxt}`, w, h, false);
}

// ============================================================================
// 6. SPEED RAMP — Breaching whale photo + real time-remapped curve & slow-mo
// ============================================================================
function evalSpeedMultiplier(u) {
  // 4.0x FAST entry -> smooth ramp down -> 0.30x SLOW-MO apex -> smooth ramp up -> 3.5x EXIT
  const drop = smoothstep(0.16, 0.36, u);
  const rise = smoothstep(0.64, 0.84, u);
  const entryVal = lerp(4.0, 0.30, drop);
  return lerp(entryVal, 3.5, rise);
}

// Integrate speed curve numerically so camera & spray genuinely slow to 0.3x at apex
function evalRemappedTime(u) {
  const N = 48;
  const steps = Math.max(1, Math.round(u * N));
  let sum = 0;
  const du = u / steps;
  for (let i = 0; i < steps; i++) {
    sum += evalSpeedMultiplier((i + 0.5) * du) * du;
  }
  // Normalize by total integral (~1.88)
  return clamp(sum / 1.88, 0, 1);
}

function drawSpeedRamp(ctx, w, h, t, state) {
  const compact = w < 280;
  const img = state.img;

  ctx.fillStyle = '#161b20';
  ctx.fillRect(0, 0, w, h);

  // Timeline progress u in [0, 1] (5.2s cycle, or scrubbed by pointer X)
  const u = state.pointer.inside
    ? clamp((state.pointer.x - 0.04) / 0.92, 0, 1)
    : (t % 5.2) / 5.2;

  const speed = evalSpeedMultiplier(u);
  const remapped = evalRemappedTime(u); // 0..1 remapped motion progress
  const isSlowMo = speed < 0.75;

  // 1) Time-remapped Whale Breach photo with smooth push-in & subtle heave
  if (img && img.naturalWidth) {
    // Camera glides quickly on fast ramp, floats gently in slow-mo, whips out on exit
    const zoom = lerp(1.02, 1.18, remapped);
    const panX = lerp(w * 0.04, -w * 0.04, remapped);
    const panY = -Math.sin(remapped * Math.PI) * (h * 0.03);

    ctx.save();
    ctx.translate(w * 0.5 + panX, h * 0.48 + panY);
    ctx.scale(zoom, zoom);
    ctx.translate(-w * 0.5, -h * 0.48);
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });

    // Directional speed-blur ghost during high-speed entry/exit (> 2.2x)
    if (speed > 2.0) {
      const blurAmt = clamp((speed - 2.0) / 2.0, 0, 1);
      ctx.globalAlpha = 0.22 * blurAmt;
      drawImageFit(ctx, img, -w * 0.025 * blurAmt, 0, w, h, { fit: 'cover' });
      ctx.globalAlpha = 0.14 * blurAmt;
      drawImageFit(ctx, img, w * 0.025 * blurAmt, 0, w, h, { fit: 'cover' });
    }
    ctx.restore();
  }

  // 2) Suspended/arcing sea-spray droplets around whale breach driven by remapped time!
  ctx.save();
  const dropCount = compact ? 18 : 28;
  for (let i = 0; i < dropCount; i++) {
    const seed = i * 13.7;
    const ox = w * lerp(0.22, 0.72, hash01(seed));
    const oy = h * lerp(0.50, 0.64, hash01(seed + 1.1));
    const vx = (hash01(seed + 2.2) - 0.5) * w * 0.16;
    const vy = -h * lerp(0.10, 0.28, hash01(seed + 3.3));
    const life = (remapped * 1.4 + hash01(seed + 4.4)) % 1;
    const px = ox + vx * life;
    const py = oy + vy * life + 0.5 * h * 0.32 * life * life;
    const alpha = Math.sin(life * Math.PI) * (isSlowMo ? 0.85 : 0.45);
    const rad = lerp(1.0, 2.3, hash01(seed + 5.5));

    ctx.fillStyle = `rgba(242, 248, 255, ${alpha})`;
    if (speed > 1.8) {
      // Elongated motion-streaked spray during fast ramp
      ctx.strokeStyle = `rgba(242, 248, 255, ${alpha * 0.8})`;
      ctx.lineWidth = rad * 0.9;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - vx * 0.06 * speed, py - (vy + h * 0.32 * life) * 0.04 * speed);
      ctx.stroke();
    } else {
      // Crisp frozen glistening droplets in slow-mo!
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Subtle dark gradient at bottom for crisp graph legibility
  const botGrad = ctx.createLinearGradient(0, h * 0.52, 0, h);
  botGrad.addColorStop(0, 'rgba(12, 16, 20, 0)');
  botGrad.addColorStop(0.55, 'rgba(12, 16, 20, 0.68)');
  botGrad.addColorStop(1, 'rgba(10, 14, 18, 0.92)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.52, w, h * 0.48);

  // 3) Speed-Ramp Velocity Curve HUD (docked neatly above bottom badge & tabs)
  const gx = compact ? 10 : 14;
  const gw = w - gx * 2;
  const gh = compact ? 36 : 46;
  const gy = h - gh - (compact ? 34 : 38);

  ctx.save();
  roundRect(ctx, gx, gy, gw, gh, 6);
  ctx.fillStyle = 'rgba(15, 20, 26, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const innerPadX = 8;
  const innerPadY = 6;
  const plotX = gx + innerPadX;
  const plotW = gw - innerPadX * 2;
  const plotTop = gy + innerPadY;
  const plotH = gh - innerPadY * 2;

  const speedToY = (sp) => plotTop + plotH * (1 - clamp(sp / 4.4, 0, 1));

  // 1.0x Normal Speed dashed reference line
  const y1x = speedToY(1.0);
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plotX, y1x);
  ctx.lineTo(plotX + plotW, y1x);
  ctx.stroke();
  ctx.setLineDash([]);

  // Filled area under speed curve
  const samples = 56;
  ctx.beginPath();
  ctx.moveTo(plotX, plotTop + plotH);
  for (let i = 0; i <= samples; i++) {
    const su = i / samples;
    ctx.lineTo(plotX + su * plotW, speedToY(evalSpeedMultiplier(su)));
  }
  ctx.lineTo(plotX + plotW, plotTop + plotH);
  ctx.closePath();
  const fillG = ctx.createLinearGradient(plotX, 0, plotX + plotW, 0);
  fillG.addColorStop(0.0, 'rgba(245, 166, 35, 0.34)');
  fillG.addColorStop(0.32, 'rgba(64, 196, 255, 0.28)');
  fillG.addColorStop(0.68, 'rgba(64, 196, 255, 0.28)');
  fillG.addColorStop(1.0, 'rgba(245, 166, 35, 0.34)');
  ctx.fillStyle = fillG;
  ctx.fill();

  // Glowing speed curve stroke
  ctx.beginPath();
  for (let i = 0; i <= samples; i++) {
    const su = i / samples;
    const sx = plotX + su * plotW;
    const sy = speedToY(evalSpeedMultiplier(su));
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  const strokeG = ctx.createLinearGradient(plotX, 0, plotX + plotW, 0);
  strokeG.addColorStop(0.0, '#f5b038');
  strokeG.addColorStop(0.34, '#4fd1ff');
  strokeG.addColorStop(0.66, '#4fd1ff');
  strokeG.addColorStop(1.0, '#f5b038');
  ctx.strokeStyle = strokeG;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Ramp keyframe diamonds
  for (const ku of [0.16, 0.36, 0.64, 0.84]) {
    const kx = plotX + ku * plotW;
    const ky = speedToY(evalSpeedMultiplier(ku));
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
    ctx.restore();
  }

  // Zone micro-labels inside graph (non-compact)
  if (!compact) {
    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255, 205, 110, 0.88)';
    ctx.fillText('4.0× FAST', plotX + 2, plotTop + 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(130, 224, 255, 0.94)';
    ctx.fillText('0.3× SLOW-MO', plotX + plotW * 0.5, plotTop + 3);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 205, 110, 0.88)';
    ctx.fillText('3.5× EXIT', plotX + plotW - 2, plotTop + 1);
    ctx.textAlign = 'left';
  }

  // Live playhead & glowing node riding the speed curve
  const phX = plotX + u * plotW;
  const phY = speedToY(speed);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(phX, gy + 2);
  ctx.lineTo(phX, gy + gh - 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(phX, phY, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = isSlowMo ? '#4fd1ff' : '#ffb838';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  const zoneTag = isSlowMo ? 'SLOW-MO APEX' : u < 0.5 ? 'FAST ENTRY' : 'FAST EXIT';
  drawBadge(ctx, `SPEED ${speed.toFixed(2)}× · ${zoneTag}`, w, h, true);
}

// ============================================================================
// 7. SECONDARY ACTION — Real water ripple photo + primary drop -> ripple cascade
// ============================================================================
function drawSecondaryAction(ctx, w, h, t, state) {
  const compact = w < 280;
  const img = state.img;

  ctx.fillStyle = '#0d151d';
  ctx.fillRect(0, 0, w, h);

  // Exact impact center matching secondary-action.webp's concentric rings
  const cx = w * 0.405;
  const cy = h * 0.545;
  const aspectY = 0.77; // Elliptical water perspective in the photo

  // 3.0s cycle (primary drop lands at t=0.22s; secondary ripples cascade after!)
  const cycle = 3.0;
  const lt = state.pointer.inside
    ? clamp(state.pointer.x, 0, 0.999) * cycle
    : t % cycle;
  const impactT = 0.24;

  // 1) Base real macro water photograph with subtle organic surface shimmer
  if (img && img.naturalWidth) {
    const breath = 1.0 + 0.012 * Math.sin(t * 2.1);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(breath, breath);
    ctx.translate(-cx, -cy);
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
    ctx.restore();
  } else {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(w, h) * 0.7);
    g.addColorStop(0, '#a6b8c4');
    g.addColorStop(1, '#1a2733');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // 2) SECONDARY ACTION: Cascading concentric refractive & specular ripple waves
  const waveDelays = [0.0, 0.24, 0.50, 0.80, 1.14];
  const waveDur = 1.95;
  const maxRad = Math.hypot(w, h) * 0.62;

  for (let i = 0; i < waveDelays.length; i++) {
    const age = lt - (impactT + waveDelays[i]);
    if (age <= 0 || age >= waveDur) continue;
    const p = age / waveDur;
    const eased = easeOutCubic(p);
    const rx = lerp(6, maxRad, eased);
    const ry = rx * aspectY;
    const fade = Math.sin(clamp(p * 1.15, 0, 1) * Math.PI) * (1 - p * 0.65) * (1 - i * 0.11);

    // Optical refractive band: draw slightly scaled real photo inside the ring!
    if (img && img.naturalWidth && fade > 0.08) {
      const bandW = lerp(11, 4, p);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx + bandW, (rx + bandW) * aspectY, 0, 0, Math.PI * 2);
      ctx.ellipse(cx, cy, Math.max(1, rx - bandW), Math.max(1, (rx - bandW) * aspectY), 0, 0, Math.PI * 2, true);
      ctx.clip('evenodd');
      ctx.globalAlpha = 0.38 * fade;
      const dispScale = 1.032;
      ctx.translate(cx, cy);
      ctx.scale(dispScale, dispScale);
      ctx.translate(-cx, -cy);
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
      ctx.restore();
    }

    // Shadow trough (outer) + bright silver-white specular crest (inner)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 2.5, (rx + 2.5) * aspectY, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(12, 24, 38, ${0.42 * fade})`;
    ctx.lineWidth = lerp(4.2, 1.4, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(235, 248, 255, ${0.78 * fade})`;
    ctx.lineWidth = lerp(2.4, 0.9, p);
    ctx.stroke();
    ctx.restore();
  }

  // 3) PRIMARY ACTION: Falling water drop + impact crown & rebound jet
  if (lt < impactT) {
    const dp = easeInCubic(lt / impactT);
    const dropY = lerp(-12, cy, dp);
    const dropR = compact ? 3.5 : 4.6;
    ctx.save();
    // Elongated falling teardrop
    const grad = ctx.createRadialGradient(cx - 1, dropY - 2, 0.5, cx, dropY, dropR * 1.6);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.6, '#b8ddf2');
    grad.addColorStop(1, 'rgba(140, 195, 230, 0.2)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, dropY, dropR * 0.72, dropR * (1.25 + dp * 0.55), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (lt < impactT + 0.42) {
    const ip = (lt - impactT) / 0.42;
    const crownFade = 1 - ip;
    // Bright primary impact flash at center
    ctx.save();
    const flashR = lerp(5, 22, easeOutCubic(ip));
    const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
    fg.addColorStop(0, `rgba(255, 255, 255, ${0.9 * crownFade})`);
    fg.addColorStop(0.5, `rgba(195, 235, 255, ${0.45 * crownFade})`);
    fg.addColorStop(1, 'rgba(195, 235, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, flashR, flashR * aspectY, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rebound micro-droplet popping up from center
    const jetY = cy - Math.sin(ip * Math.PI) * (compact ? 18 : 26);
    ctx.beginPath();
    ctx.arc(cx, jetY, (compact ? 2.2 : 3.0) * (1 - ip * 0.4), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${crownFade * 0.92})`;
    ctx.fill();
    ctx.restore();
  }

  // 4) Minimal Primary vs Secondary Timing Strip (top-left)
  const barX = compact ? 10 : 12;
  const barY = compact ? 10 : 12;
  const barW = compact ? 116 : 158;
  const barH = compact ? 28 : 34;

  ctx.save();
  roundRect(ctx, barX, barY, barW, barH, 6);
  ctx.fillStyle = 'rgba(12, 18, 26, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const innerX = barX + 8;
  const innerW = barW - 16;
  const progX = innerX + (lt / cycle) * innerW;

  // Row 1: Primary Impact pulse
  const r1y = barY + (compact ? 9 : 11);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(innerX, r1y, innerW, 3);
  ctx.fillStyle = '#ffcf5c';
  ctx.fillRect(innerX, r1y, innerW * (impactT / cycle) * 1.4, 3);

  // Row 2: Secondary Delayed Ripple Cascade
  const r2y = barY + (compact ? 18 : 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(innerX, r2y, innerW, 3);
  for (let i = 0; i < 4; i++) {
    const sx = innerX + ((impactT + waveDelays[i]) / cycle) * innerW;
    const sw = Math.min(innerX + innerW - sx, innerW * 0.32);
    if (sw > 1) {
      ctx.fillStyle = `rgba(110, 218, 255, ${0.75 - i * 0.14})`;
      ctx.fillRect(sx, r2y, sw, 3);
    }
  }

  // Playhead tick on timing strip
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(progX - 0.75, barY + 5, 1.5, barH - 10);
  ctx.restore();

  const activeStage = lt < impactT + 0.12 ? 'PRIMARY · DROP IMPACT' : 'SECONDARY · RIPPLE CASCADE';
  drawBadge(ctx, activeStage, w, h, true);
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
