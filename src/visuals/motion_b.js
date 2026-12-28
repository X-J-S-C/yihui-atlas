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

// Match the ground clearance on both sides; only the right ball deforms.
function drawSquashAndStretch(ctx, w, h, t, state) {
  const u = progress(state, t, 2.4, .5);
  const distance = Math.abs(2*u - 1);
  const air = clamp((distance - .12) / .88);
  const lift = air * (2-air);
  const sy = 1 - .4 * (1-smoothstep(0,.12,distance))
    + .32 * smoothstep(.12,.23,distance) * (1-smoothstep(.23,.65,distance));
  const r = h*.108, floor = h*.82;
  ctx.fillStyle = '#efe8da'; ctx.fillRect(0,0,w,h);
  ctx.fillStyle = '#dfd5c4'; ctx.fillRect(0,floor,w,h-floor);
  ctx.fillStyle = '#c6bbac'; ctx.fillRect(w*.5,h*.13,1,h*.59);
  for (const side of [0,1]) {
    const x = w*(.25 + .5*side), ry = side ? r*sy : r, rx = r*r/ry;
    const y = floor - h*.48*lift - ry;
    ctx.fillStyle = '#312a2433'; ctx.beginPath();
    ctx.ellipse(x, floor, rx*(1.15-.55*lift), h*.017, 0, 0, Math.PI*2); ctx.fill();
    ctx.save(); ctx.translate(x,y); ctx.scale(rx,ry);
    const grad = ctx.createRadialGradient(-.38,-.46,0,0,0,1);
    grad.addColorStop(0, side ? '#ffba77' : '#99bcb6');
    grad.addColorStop(.72, side ? '#db5332' : '#337472');
    grad.addColorStop(1, side ? '#862922' : '#1e4948');
    disc(ctx, 0, 0, 1, grad); ctx.restore();
  }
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

// The landing is the primary action. Concentric ripples only start after contact.
function drawSecondaryAction(ctx, w, h, t, state) {
  const u = progress(state, t, 3.2, .56);
  const cx = w*.5, cy = h*.60, hit = .36;
  const pool = ctx.createRadialGradient(cx,cy,0,cx,cy,w*.66);
  pool.addColorStop(0,'#528d8a'); pool.addColorStop(.65,'#224c56'); pool.addColorStop(1,'#142a33');
  ctx.fillStyle = pool; ctx.fillRect(0,0,w,h);
  for (let i = 0; i < 4; i++) {
    const age = (u-hit-i*.056)/.47;
    if (age <= 0 || age >= 1) continue;
    const r = w*.45*easeOutCubic(age);
    ctx.strokeStyle = 'rgba(206,241,215,' + (.68*(1-age)) + ')'; ctx.lineWidth = 1.6-.75*age;
    ctx.beginPath(); ctx.ellipse(cx,cy,r,r*.31,0,0,2*Math.PI); ctx.stroke();
  }
  const p = clamp(u/hit), r = h*.071*(1-smoothstep(.58,.98,u));
  const y = cy - r - h*.48*(1-p*p);
  disc(ctx, cx, y, r, '#f4aa65'); disc(ctx, cx-r*.3, y-r*.38, r*.24, '#ffedd0');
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
