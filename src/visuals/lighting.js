// 60fps HTML5 Canvas live visual demos for the `lighting` category (13 terms).
// Built on real reference photography/paintings (`state.img`) enhanced with optical
// lighting overlays, interactive pointer light-steering, multi-pass crops, and studio HUDs.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';

// ── Shared Editorial & Optical Helpers ───────────────────────────────────────

function drawDarkBackdrop(ctx, w, h, tint = '#141311') {
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
}

function drawVignette(ctx, w, h, strength = 0.42) {
  const g = ctx.createRadialGradient(
    w * 0.5,
    h * 0.48,
    Math.min(w, h) * 0.25,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.72
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(8,7,6,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// Compute the exact drawn destination rect of an image fitted with `cover` so
// anatomical/architectural anchor points in normalized image coords (ix, iy)
// map accurately onto the canvas regardless of card vs drawer aspect ratio.
function coverCoord(img, w, h, ix, iy, alignX = 0.5, alignY = 0.5) {
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    return { x: ix * w, y: iy * h };
  }
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = w / h;
  if (srcRatio > dstRatio) {
    const visibleW = dstRatio / srcRatio;
    const startX = (1 - visibleW) * alignX;
    return {
      x: ((ix - startX) / visibleW) * w,
      y: iy * h,
    };
  }
  const visibleH = srcRatio / dstRatio;
  const startY = (1 - visibleH) * alignY;
  return {
    x: ix * w,
    y: ((iy - startY) / visibleH) * h,
  };
}

function drawPillTag(ctx, x, y, text, opts = {}) {
  const {
    dark = true,
    accent = null,
    align = 'left',
    fontSize = 9,
  } = opts;
  ctx.save();
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const tw = ctx.measureText(text).width;
  const padX = 6;
  const ph = fontSize + 8;
  const pw = tw + padX * 2 + (accent ? 9 : 0);
  let bx = x;
  if (align === 'center') bx = x - pw / 2;
  else if (align === 'right') bx = x - pw;

  roundRect(ctx, bx, y, pw, ph, 5);
  ctx.fillStyle = dark ? 'rgba(16, 15, 13, 0.76)' : 'rgba(246, 243, 236, 0.88)';
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(28, 26, 23, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let tx = bx + padX;
  if (accent) {
    ctx.beginPath();
    ctx.arc(bx + padX + 3, y + ph / 2, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    tx += 9;
  }
  ctx.fillStyle = dark ? 'rgba(245, 242, 235, 0.92)' : 'rgba(28, 26, 23, 0.85)';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, tx, y + ph / 2 + 0.5);
  ctx.restore();
}

function drawLampNode(ctx, x, y, targetX, targetY, color, intensity, r = 6) {
  ctx.save();
  const angle = Math.atan2(targetY - y, targetX - x);
  if (intensity > 0.03) {
    const beamLen = Math.hypot(targetX - x, targetY - y) * 0.92;
    const spread = 0.34;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, beamLen);
    grad.addColorStop(0, color.replace('ALPHA', (0.48 * intensity).toFixed(3)));
    grad.addColorStop(0.55, color.replace('ALPHA', (0.16 * intensity).toFixed(3)));
    grad.addColorStop(1, color.replace('ALPHA', '0'));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, beamLen, angle - spread, angle + spread);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Lamp housing
  roundRect(ctx, -r, -r * 0.72, r * 1.6, r * 1.44, 2.5);
  ctx.fillStyle = intensity > 0.15 ? '#f7f3ea' : 'rgba(247, 243, 234, 0.22)';
  ctx.fill();
  ctx.strokeStyle = intensity > 0.15 ? color.replace('ALPHA', '0.95') : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Barn doors
  ctx.beginPath();
  ctx.moveTo(r * 0.6, -r * 0.72);
  ctx.lineTo(r * 1.15, -r * 1.15);
  ctx.moveTo(r * 0.6, r * 0.72);
  ctx.lineTo(r * 1.15, r * 1.15);
  ctx.stroke();
  ctx.restore();
}

// ── 13 Lighting Visual Demos ─────────────────────────────────────────────────

export const DEMOS = {
  // 1. Rembrandt Lighting — Rembrandt 1659 Self-Portrait + Cheek Triangle & 45° Key Sweep
  'rembrandt-lighting': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#14100b');
    const img = state.img;

    // Interactive or smooth key-light angle (28° .. 62°, sweet spot at 45°)
    const rawPhase = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.44 * Math.sin(t * 0.85);
    const keyDeg = Math.round(lerp(28, 62, rawPhase));
    const sweetSpot = 1 - clamp(Math.abs(keyDeg - 45) / 17, 0, 1);
    const triAlpha = smoothstep(0.25, 0.95, sweetSpot);

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.52, alignY: 0.44 });
    }

    // Exact anchor points on Rembrandt's 1659 portrait (640x400)
    // Viewer-right cheek is brightly lit; viewer-left eye/cheek holds the Rembrandt triangle.
    const triTop = coverCoord(img, w, h, 0.468, 0.445, 0.52, 0.44);
    const triLeft = coverCoord(img, w, h, 0.446, 0.528, 0.52, 0.44);
    const triRight = coverCoord(img, w, h, 0.494, 0.515, 0.52, 0.44);
    const noseBridge = coverCoord(img, w, h, 0.518, 0.465, 0.52, 0.44);

    // Directional key light position from upper-right
    const lampX = w * lerp(0.96, 0.78, rawPhase);
    const lampY = h * lerp(0.10, 0.26, rawPhase);

    // Sculpt shadow side & illuminate key side dynamically
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const shadowGrad = ctx.createLinearGradient(w * 0.72, h * 0.2, w * 0.12, h * 0.75);
    shadowGrad.addColorStop(0, 'rgba(255,255,255,1)');
    shadowGrad.addColorStop(0.58, `rgba(185,165,140,${lerp(0.92, 0.72, sweetSpot)})`);
    shadowGrad.addColorStop(1, `rgba(60,45,32,${lerp(0.82, 0.62, sweetSpot)})`);
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Warm key-light beam from upper-right
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const keyGlow = ctx.createRadialGradient(lampX, lampY, 4, lampX, lampY, Math.max(w, h) * 0.85);
    keyGlow.addColorStop(0, `rgba(255, 224, 165, ${lerp(0.24, 0.42, sweetSpot)})`);
    keyGlow.addColorStop(0.45, `rgba(240, 178, 92, ${lerp(0.08, 0.17, sweetSpot)})`);
    keyGlow.addColorStop(1, 'rgba(240, 178, 92, 0)');
    ctx.fillStyle = keyGlow;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm boost right inside the Rembrandt cheek triangle
    const triCx = (triTop.x + triLeft.x + triRight.x) / 3;
    const triCy = (triTop.y + triLeft.y + triRight.y) / 3;
    const triGlow = ctx.createRadialGradient(triCx, triCy, 1, triCx, triCy, Math.min(w, h) * 0.11);
    triGlow.addColorStop(0, `rgba(255, 220, 148, ${(0.34 * triAlpha).toFixed(3)})`);
    triGlow.addColorStop(1, 'rgba(255, 220, 148, 0)');
    ctx.fillStyle = triGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Delicate editorial ray & Rembrandt triangle callout
    ctx.save();
    // Dotted ray from upper-right key light grazing nose bridge to cheek triangle
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = `rgba(255, 214, 138, ${(0.28 + 0.34 * triAlpha).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lampX, lampY);
    ctx.lineTo(noseBridge.x, noseBridge.y);
    ctx.lineTo(triCx, triCy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cheek triangle outline
    const pulse = 0.85 + 0.15 * Math.sin(t * 3.2);
    ctx.beginPath();
    ctx.moveTo(triTop.x, triTop.y);
    ctx.lineTo(triLeft.x, triLeft.y);
    ctx.lineTo(triRight.x, triRight.y);
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 214, 128, ${(0.14 * triAlpha * pulse).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 222, 152, ${(0.45 + 0.5 * triAlpha * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Vertices
    for (const pt of [triTop, triLeft, triRight]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 238, 195, ${(0.5 + 0.5 * triAlpha).toFixed(3)})`;
      ctx.fill();
    }

    // Small lamp node in upper-right
    drawLampNode(ctx, lampX, lampY, noseBridge.x, noseBridge.y, 'rgba(255,212,132,ALPHA)', 0.85, 5);
    ctx.restore();

    if (w >= 260) {
      drawPillTag(ctx, 10, 10, `CHEEK TRIANGLE ${triAlpha > 0.7 ? 'LOCKED' : 'SWEEP'}`, {
        accent: triAlpha > 0.7 ? '#f7c56b' : 'rgba(247,197,107,0.45)',
      });
    }

    drawVignette(ctx, w, h, 0.32);
    drawBadge(ctx, `KEY ${keyDeg}° · REMBRANDT`, w, h, true);
  },

  // 2. Rim Light — Backlit Two Girls Oil Painting + Golden Hair-Edge Halo & Dust Motes
  'rim-light': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#1b1610');
    const img = state.img;

    const power = state.pointer.inside
      ? clamp(state.pointer.x, 0.08, 1)
      : 0.55 + 0.45 * Math.sin(t * 1.15 - 0.6);

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.5 });
    }

    // Keep faces softly shadowed while rim brightens
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const faceShadow = ctx.createRadialGradient(w * 0.5, h * 0.55, w * 0.1, w * 0.5, h * 0.55, w * 0.7);
    faceShadow.addColorStop(0, `rgba(218, 206, 194, ${lerp(0.82, 0.94, power)})`);
    faceShadow.addColorStop(1, `rgba(145, 132, 118, ${lerp(0.75, 0.88, power)})`);
    ctx.fillStyle = faceShadow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Anchor coordinates for the two girls' backlit hair crowns (640x400)
    const g1 = coverCoord(img, w, h, 0.295, 0.36, 0.5, 0.5);
    const g2 = coverCoord(img, w, h, 0.765, 0.38, 0.5, 0.5);
    const r1 = Math.min(w, h) * 0.25;
    const r2 = Math.min(w, h) * 0.24;

    // Golden backlight flare behind their silhouettes
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const [cx, cy, rad, phase] of [
      [g1.x + r1 * 0.18, g1.y - r1 * 0.55, r1 * 1.45, 0],
      [g2.x, g2.y - r2 * 0.58, r2 * 1.45, 1.3],
    ]) {
      const shimmer = 0.85 + 0.15 * Math.sin(t * 2.4 + phase);
      const glow = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
      glow.addColorStop(0, `rgba(255, 232, 148, ${(0.52 * power * shimmer).toFixed(3)})`);
      glow.addColorStop(0.45, `rgba(255, 198, 86, ${(0.24 * power * shimmer).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 180, 60, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    // Luminous rim-arc highlight tracing both girls' golden hair outlines
    const drawRimArc = (cx, cy, rx, ry, startA, endA, phase) => {
      const sweep = (t * 0.55 + phase) % 1;
      const midA = lerp(startA, endA, sweep);
      ctx.save();
      ctx.lineCap = 'round';
      // Base soft golden rim
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, startA, endA);
      ctx.strokeStyle = `rgba(255, 224, 118, ${(0.38 * power).toFixed(3)})`;
      ctx.lineWidth = Math.max(2.5, w * 0.008);
      ctx.stroke();

      // Traveling specular rim pulse
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, Math.max(startA, midA - 0.55), Math.min(endA, midA + 0.55));
      ctx.strokeStyle = `rgba(255, 248, 205, ${(0.78 * power).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, w * 0.0045);
      ctx.stroke();
      ctx.restore();
    };

    drawRimArc(g1.x + r1 * 0.02, g1.y + r1 * 0.08, r1 * 0.66, r1 * 0.72, -Math.PI * 0.82, -Math.PI * 0.02, 0);
    drawRimArc(g2.x, g2.y + r2 * 0.06, r2 * 0.62, r2 * 0.68, -Math.PI * 0.92, -Math.PI * 0.08, 0.45);

    // Sunlit backlit dust motes drifting across the warm air
    for (let i = 0; i < 18; i++) {
      const seed = i * 37.3;
      const mx = ((seed * 19.1 + t * (8 + (i % 5) * 3)) % (w + 20)) - 10;
      const my = ((seed * 11.7 + Math.sin(t * 0.9 + i) * 14) % (h * 0.78)) + h * 0.04;
      const alpha = (0.18 + 0.35 * Math.abs(Math.sin(t * 1.8 + i))) * power;
      ctx.beginPath();
      ctx.arc(mx, my, 1 + (i % 3) * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 236, 170, ${alpha.toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();

    const ev = (0.4 + power * 2.4).toFixed(1);
    drawVignette(ctx, w, h, 0.25);
    drawBadge(ctx, `RIM BACKLIGHT · +${ev} EV`, w, h, true);
  },

  // 3. Three-Point Lighting — Exact 3-Frame ARRI Studio Crop + Synchronized Top-Down Studio Schematic
  'three-point-lighting': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#141312');
    const img = state.img;

    // 3 exact cropped frames from the ARRI 3-panel strip (640x400)
    const frames = [
      { sx: 0.002, sy: 0.095, sw: 0.326, sh: 0.745, label: '01 KEY', zh: '主光' },
      { sx: 0.336, sy: 0.095, sw: 0.328, sh: 0.745, label: '02 +FILL', zh: '主光 + 补光' },
      { sx: 0.672, sy: 0.095, sw: 0.326, sh: 0.745, label: '03 +RIM', zh: '三点全开' },
    ];

    // Stage progression: 0 -> 1 -> 2 (interactive scrub on hover, smooth stepped cycle on autoplay)
    let stageVal;
    if (state.pointer.inside) {
      stageVal = clamp(state.pointer.x * 2.15 - 0.075, 0, 2);
    } else {
      const cycle = (t % 7.5) / 7.5; // 7.5s loop
      if (cycle < 0.24) stageVal = 0;
      else if (cycle < 0.34) stageVal = easeInOutCubic((cycle - 0.24) / 0.10);
      else if (cycle < 0.58) stageVal = 1;
      else if (cycle < 0.68) stageVal = 1 + easeInOutCubic((cycle - 0.58) / 0.10);
      else if (cycle < 0.92) stageVal = 2;
      else stageVal = 2 * (1 - easeInOutCubic((cycle - 0.92) / 0.08));
    }

    const keyOn = 1;
    const fillOn = clamp(stageVal, 0, 1);
    const rimOn = clamp(stageVal - 1, 0, 1);

    const pad = Math.max(8, Math.round(w * 0.025));
    const leftW = Math.round((w - pad * 3) * 0.54);
    const rightX = pad * 2 + leftW;
    const rightW = w - rightX - pad;
    const boxH = h - pad * 2;

    // Left Pane: Real ARRI Studio Portrait smoothly crossfading between the 3 exact shots
    ctx.save();
    roundRect(ctx, pad, pad, leftW, boxH, 8);
    ctx.clip();
    ctx.fillStyle = '#0e0d0c';
    ctx.fillRect(pad, pad, leftW, boxH);

    if (img) {
      // Base: Key Light (Frame 0)
      drawImageFit(ctx, img, pad, pad, leftW, boxH, {
        ...frames[0],
        fit: 'cover',
        alignX: 0.5,
        alignY: 0.35,
      });
      // Crossfade Fill (Frame 1)
      if (fillOn > 0.005) {
        ctx.globalAlpha = fillOn;
        drawImageFit(ctx, img, pad, pad, leftW, boxH, {
          ...frames[1],
          fit: 'cover',
          alignX: 0.5,
          alignY: 0.35,
        });
      }
      // Crossfade Hair/Rim (Frame 2)
      if (rimOn > 0.005) {
        ctx.globalAlpha = rimOn;
        drawImageFit(ctx, img, pad, pad, leftW, boxH, {
          ...frames[2],
          fit: 'cover',
          alignX: 0.5,
          alignY: 0.35,
        });
      }
      ctx.globalAlpha = 1;
    }

    // Subtle crisp frame border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    roundRect(ctx, pad + 0.5, pad + 0.5, leftW - 1, boxH - 1, 8);
    ctx.stroke();
    ctx.restore();

    // Right Pane: Top-Down Studio Floor Schematic (Key / Fill / Rim)
    ctx.save();
    roundRect(ctx, rightX, pad, rightW, boxH, 8);
    ctx.fillStyle = '#191816';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle studio floor grid
    ctx.save();
    roundRect(ctx, rightX, pad, rightW, boxH, 8);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    const step = Math.max(14, Math.round(rightW / 8));
    for (let gx = rightX + step; gx < rightX + rightW; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, pad + boxH);
      ctx.stroke();
    }
    for (let gy = pad + step; gy < pad + boxH; gy += step) {
      ctx.beginPath();
      ctx.moveTo(rightX, gy);
      ctx.lineTo(rightX + rightW, gy);
      ctx.stroke();
    }

    const cx = rightX + rightW * 0.5;
    const cy = pad + boxH * 0.44;
    const orbit = Math.min(rightW, boxH) * 0.34;

    // Dashed studio radius circle
    ctx.beginPath();
    ctx.arc(cx, cy, orbit, 0, Math.PI * 2);
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();
    ctx.setLineDash([]);

    // Positions (top-down: camera at bottom, subject center)
    // In ARRI photo: Key is front-right (illuminates viewer-right side of face), Fill front-left, Rim back-left
    const keyPos = { x: cx + orbit * 0.78, y: cy + orbit * 0.64 };
    const fillPos = { x: cx - orbit * 0.78, y: cy + orbit * 0.64 };
    const rimPos = { x: cx - orbit * 0.62, y: cy - orbit * 0.76 };
    const camPos = { x: cx, y: cy + orbit * 1.02 };

    // Draw lamps & volumetric studio cones
    const lampR = Math.max(4, Math.min(6, rightW * 0.036));
    drawLampNode(ctx, keyPos.x, keyPos.y, cx, cy, 'rgba(255, 206, 118, ALPHA)', keyOn, lampR);
    drawLampNode(ctx, fillPos.x, fillPos.y, cx, cy, 'rgba(136, 198, 255, ALPHA)', fillOn * 0.85, lampR);
    drawLampNode(ctx, rimPos.x, rimPos.y, cx, cy, 'rgba(255, 236, 175, ALPHA)', rimOn, lampR);

    // Subject head circle (top-down)
    const subjR = Math.max(7, Math.min(11, rightW * 0.065));
    ctx.beginPath();
    ctx.arc(cx, cy, subjR, 0, Math.PI * 2);
    ctx.fillStyle = '#2d2a26';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Nose indicator facing camera (down)
    ctx.beginPath();
    ctx.moveTo(cx - 2.5, cy + subjR - 1);
    ctx.lineTo(cx, cy + subjR + 3.5);
    ctx.lineTo(cx + 2.5, cy + subjR - 1);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fill();

    // Rim highlight arc on back-left of subject head when rimOn > 0
    if (rimOn > 0.05) {
      ctx.beginPath();
      ctx.arc(cx, cy, subjR + 1.2, -Math.PI * 0.95, -Math.PI * 0.3);
      ctx.strokeStyle = `rgba(255, 236, 168, ${rimOn.toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Camera icon at bottom center
    ctx.fillStyle = 'rgba(240, 236, 228, 0.55)';
    roundRect(ctx, camPos.x - 6, camPos.y - 4, 12, 8, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(camPos.x - 3, camPos.y - 4);
    ctx.lineTo(camPos.x - 5, camPos.y - 8);
    ctx.lineTo(camPos.x + 5, camPos.y - 8);
    ctx.lineTo(camPos.x + 3, camPos.y - 4);
    ctx.closePath();
    ctx.fill();

    // Compact stage indicator strip at top of right pane (avoids bottom-right .visual-tabs!)
    const labels = [
      { txt: 'KEY', on: keyOn, col: '#ffce76' },
      { txt: 'FILL', on: fillOn, col: '#88c6ff' },
      { txt: 'RIM', on: rimOn, col: '#ffeca8' },
    ];
    if (rightW >= 100) {
      const pillW = (rightW - 18) / 3;
      labels.forEach((lb, idx) => {
        const px = rightX + 6 + idx * (pillW + 3);
        const py = pad + 6;
        roundRect(ctx, px, py, pillW, 16, 4);
        ctx.fillStyle = lb.on > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.03)';
        ctx.fill();
        ctx.strokeStyle = lb.on > 0.5 ? lb.col : 'rgba(255,255,255,0.10)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = lb.on > 0.5 ? lb.col : 'rgba(255,255,255,0.35)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lb.txt, px + pillW / 2, py + 8.5);
      });
      ctx.textAlign = 'left';
    }
    ctx.restore();
    ctx.restore();

    const activeIdx = stageVal < 0.5 ? 0 : stageVal < 1.5 ? 1 : 2;
    drawBadge(ctx, `${frames[activeIdx].label} · ${frames[activeIdx].zh}`, w, h, true);
  },

  // 4. Butterfly Lighting — Marlene Dietrich Glamour Portrait + Overhead Key & Nose Butterfly Shadow
  'butterfly-lighting': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#141414');
    const img = state.img;

    const elevNorm = state.pointer.inside
      ? clamp(1 - state.pointer.y, 0.05, 1)
      : 0.58 + 0.38 * Math.sin(t * 0.95);
    const elevDeg = Math.round(lerp(18, 58, elevNorm));
    const sweet = 1 - clamp(Math.abs(elevDeg - 45) / 20, 0, 1);

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.48 });
    }

    // Exact nose bridge & under-nose butterfly shadow coordinates (640x400)
    const forehead = coverCoord(img, w, h, 0.445, 0.32, 0.5, 0.48);
    const noseTip = coverCoord(img, w, h, 0.434, 0.625, 0.5, 0.48);
    const butterflyPt = coverCoord(img, w, h, 0.435, 0.665, 0.5, 0.48);

    // Overhead glamour key-light cone along center axis
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const topX = forehead.x;
    const topY = h * lerp(0.18, 0.03, elevNorm);
    const spot = ctx.createRadialGradient(
      forehead.x,
      lerp(forehead.y, noseTip.y, 0.45),
      4,
      forehead.x,
      forehead.y + h * 0.14,
      Math.max(w, h) * 0.55
    );
    spot.addColorStop(0, `rgba(255, 255, 255, ${(0.18 + 0.18 * elevNorm).toFixed(3)})`);
    spot.addColorStop(0.5, `rgba(235, 235, 240, ${(0.06 + 0.08 * elevNorm).toFixed(3)})`);
    spot.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Subtle cheekbone & under-chin sculptural falloff
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const vig = ctx.createRadialGradient(forehead.x, noseTip.y * 0.82, w * 0.14, forehead.x, h * 0.5, w * 0.68);
    vig.addColorStop(0, 'rgba(255,255,255,1)');
    vig.addColorStop(1, `rgba(120,120,125,${lerp(0.85, 0.68, elevNorm)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Editorial symmetry axis + butterfly shadow bracket callout
    ctx.save();
    // Vertical overhead light axis
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(topX, topY + 8);
    ctx.lineTo(noseTip.x, noseTip.y - 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Overhead lamp icon
    drawLampNode(ctx, topX, topY + 6, noseTip.x, noseTip.y, 'rgba(245,245,250,ALPHA)', 0.9, 5);

    // Delicate butterfly shadow callout bracket under the nose
    const bw = Math.max(18, w * 0.062);
    const bh = Math.max(9, h * 0.048);
    const pulse = 0.75 + 0.25 * Math.sin(t * 3.0);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.42 + 0.5 * sweet * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    roundRect(ctx, butterflyPt.x - bw / 2, butterflyPt.y - bh / 2, bw, bh, 4);
    ctx.stroke();

    // Small butterfly wing symmetry ticks
    ctx.beginPath();
    ctx.moveTo(butterflyPt.x - bw * 0.34, butterflyPt.y);
    ctx.quadraticCurveTo(butterflyPt.x, butterflyPt.y + bh * 0.35, butterflyPt.x + bw * 0.34, butterflyPt.y);
    ctx.strokeStyle = `rgba(255, 232, 180, ${(0.35 + 0.55 * sweet).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    if (w >= 260) {
      drawPillTag(ctx, 10, 10, 'PARAMOUNT · NOSE SHADOW', {
        accent: sweet > 0.65 ? '#f5f2eb' : 'rgba(245,242,235,0.45)',
      });
    }

    drawBadge(ctx, `OVERHEAD KEY · ELEV ${elevDeg}°`, w, h, true);
  },

  // 5. Golden Hour — Arched Bridge Sunset + 5600K → 3100K Color-Temp Sweep & Sun Flare
  'golden-hour': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#1a120a');
    const img = state.img;

    // 0 = neutral daylight (5600K), 1 = peak golden hour (3000K)
    const warmth = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.5 * Math.sin(t * 0.72 - 0.5);
    const kelvin = Math.round(lerp(5600, 3000, warmth));
    const sunAlt = Math.round(lerp(28, 7, warmth));

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.52, alignY: 0.5 });
    }

    // Shift color temperature from cooler daylight (left) to deep amber golden hour (right)
    ctx.save();
    if (warmth < 0.55) {
      const coolAmt = (0.55 - warmth) / 0.55;
      ctx.globalCompositeOperation = 'color';
      ctx.fillStyle = `rgba(130, 168, 215, ${(0.42 * coolAmt).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'screen';
    const sunPt = coverCoord(img, w, h, 0.77, lerp(0.28, 0.47, warmth), 0.52, 0.5);
    const sunGlow = ctx.createRadialGradient(
      sunPt.x,
      sunPt.y,
      2,
      sunPt.x,
      sunPt.y,
      Math.max(w, h) * lerp(0.35, 0.78, warmth)
    );
    sunGlow.addColorStop(0, `rgba(255, 240, 195, ${(0.18 + 0.45 * warmth).toFixed(3)})`);
    sunGlow.addColorStop(0.28, `rgba(255, 174, 68, ${(0.10 + 0.34 * warmth).toFixed(3)})`);
    sunGlow.addColorStop(0.65, `rgba(230, 110, 32, ${(0.04 + 0.16 * warmth).toFixed(3)})`);
    sunGlow.addColorStop(1, 'rgba(230, 110, 32, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm anamorphic horizontal flare streak through the bridge arch
    if (warmth > 0.25) {
      const flareAlpha = smoothstep(0.25, 1, warmth) * 0.34;
      const streak = ctx.createLinearGradient(sunPt.x - w * 0.45, sunPt.y, sunPt.x + w * 0.25, sunPt.y);
      streak.addColorStop(0, 'rgba(255,190,95,0)');
      streak.addColorStop(0.65, `rgba(255,215,130,${flareAlpha.toFixed(3)})`);
      streak.addColorStop(1, 'rgba(255,190,95,0)');
      ctx.fillStyle = streak;
      ctx.fillRect(0, sunPt.y - 3, w, 6);
    }

    // Diagonal golden grazing shimmer echoing the railing shadows onto the lower-left deck
    const rayAlpha = 0.14 * warmth;
    const rayGrad = ctx.createLinearGradient(sunPt.x, sunPt.y, w * 0.08, h * 0.96);
    rayGrad.addColorStop(0, `rgba(255, 200, 108, ${rayAlpha.toFixed(3)})`);
    rayGrad.addColorStop(1, 'rgba(255, 160, 64, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(sunPt.x - w * 0.08, sunPt.y);
    ctx.lineTo(sunPt.x + w * 0.10, sunPt.y + h * 0.12);
    ctx.lineTo(w * 0.28, h);
    ctx.lineTo(0, h * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Compact Kelvin color-temperature bar at top-left
    if (w >= 240) {
      const bx = 10, by = 10, bw = Math.min(132, w * 0.34), bh = 16;
      roundRect(ctx, bx, by, bw, bh, 5);
      ctx.fillStyle = 'rgba(16, 14, 12, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const barX = bx + 8, barW = bw - 16, barY = by + bh / 2;
      const kg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      kg.addColorStop(0, '#9cc4f5');
      kg.addColorStop(0.5, '#f6e4bc');
      kg.addColorStop(1, '#ff9c38');
      ctx.fillStyle = kg;
      roundRect(ctx, barX, barY - 2, barW, 4, 2);
      ctx.fill();

      const knobX = barX + barW * warmth;
      ctx.beginPath();
      ctx.arc(knobX, barY, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fff9ee';
      ctx.fill();
      ctx.strokeStyle = '#181410';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    drawVignette(ctx, w, h, 0.24);
    drawBadge(ctx, `${kelvin}K · SUN ALT ${sunAlt}°`, w, h, true);
  },

  // 6. Volumetric Light (God Rays) — Misty Forest & Castle Spire + Animated Tyndall Beams & Mist
  'volumetric-light': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#1a1916');
    const img = state.img;

    const scatter = state.pointer.inside
      ? clamp(state.pointer.x, 0.15, 1)
      : 0.62 + 0.34 * Math.sin(t * 0.8);
    const angleShift = state.pointer.inside ? (state.pointer.x - 0.5) * 0.14 : Math.sin(t * 0.45) * 0.05;

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.5 });
    }

    // Align volumetric shafts with the real sunbeams slicing past the ridge & castle spire (640x400)
    const spire = coverCoord(img, w, h, 0.475, 0.40, 0.5, 0.5);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // 5 layered diagonal Tyndall god-ray shafts
    const shafts = [
      { ox: 0.24, width: 0.055, phase: 0.0, weight: 0.72 },
      { ox: 0.33, width: 0.068, phase: 1.1, weight: 0.95 },
      { ox: 0.42, width: 0.052, phase: 2.2, weight: 0.85 },
      { ox: 0.54, width: 0.095, phase: 0.7, weight: 1.0 },
      { ox: 0.67, width: 0.115, phase: 1.9, weight: 0.68 },
    ];

    for (const s of shafts) {
      const breathe = 0.72 + 0.28 * Math.sin(t * 1.15 + s.phase);
      const topX = w * (s.ox + angleShift * 0.4);
      const topY = -h * 0.05;
      const botX = topX + h * (0.34 + angleShift);
      const botY = h * 1.08;
      const hwTop = w * s.width * 0.42;
      const hwBot = w * s.width * 1.12;

      const grad = ctx.createLinearGradient(topX, topY, botX, botY);
      const alpha = 0.24 * scatter * breathe * s.weight;
      grad.addColorStop(0, `rgba(255, 246, 214, ${(alpha * 1.2).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(255, 232, 182, ${(alpha * 0.68).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 224, 165, 0)');

      ctx.beginPath();
      ctx.moveTo(topX - hwTop, topY);
      ctx.lineTo(topX + hwTop, topY);
      ctx.lineTo(botX + hwBot, botY);
      ctx.lineTo(botX - hwBot, botY);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Slow drifting valley mist banks crossing the spire
    for (let i = 0; i < 3; i++) {
      const mx = ((t * (12 + i * 5) + i * w * 0.38) % (w * 1.5)) - w * 0.25;
      const my = spire.y + h * (0.14 + i * 0.14);
      const mr = w * (0.28 + i * 0.07);
      const mist = ctx.createRadialGradient(mx, my, mr * 0.1, mx, my, mr);
      mist.addColorStop(0, `rgba(255, 244, 220, ${(0.12 * scatter).toFixed(3)})`);
      mist.addColorStop(1, 'rgba(255, 244, 220, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, w, h);
    }

    // Sunlit suspended mist motes catching the beams
    for (let i = 0; i < 24; i++) {
      const mx = ((i * 53.7 + t * (6 + (i % 4) * 2.5)) % (w * 0.9)) + w * 0.08;
      const my = ((i * 29.3 + t * (4 + (i % 3) * 1.8)) % (h * 0.85)) + h * 0.05;
      const twinkle = 0.2 + 0.8 * Math.abs(Math.sin(t * 2.1 + i * 1.7));
      ctx.beginPath();
      ctx.arc(mx, my, 0.9 + (i % 3) * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 248, 224, ${(0.42 * scatter * twinkle).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();

    const pct = Math.round(35 + scatter * 55);
    drawVignette(ctx, w, h, 0.22);
    drawBadge(ctx, `TYNDALL SCATTER · MIST ${pct}%`, w, h, true);
  },

  // 7. Low-Key Lighting — Georges de La Tour Oil Lamp + Organic Candle Flicker & Shadow Ratio
  'low-key-lighting': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#0c0907');
    const img = state.img;

    // Interactive darkness ratio (left = extreme low-key 14:1, right = lifted fill 3:1)
    const darkness = state.pointer.inside
      ? clamp(1 - state.pointer.x * 0.75, 0.25, 1)
      : 0.78 + 0.18 * Math.sin(t * 0.75);

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.5 });
    }

    // Exact oil-lamp flame center on La Tour's painting (640x400)
    const flame = coverCoord(img, w, h, 0.658, 0.53, 0.5, 0.5);
    const flicker =
      0.92 +
      0.045 * Math.sin(t * 7.3) +
      0.03 * Math.sin(t * 13.7 + 1.2) +
      0.02 * Math.cos(t * 21.1);

    // Crushing velvety low-key shadow vignette centered on the lamp + face
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const focusX = lerp(flame.x, w * 0.45, 0.36);
    const focusY = flame.y;
    const shadow = ctx.createRadialGradient(
      focusX,
      focusY,
      Math.min(w, h) * 0.16,
      focusX,
      focusY,
      Math.max(w, h) * 0.72
    );
    shadow.addColorStop(0, 'rgba(255, 252, 245, 1)');
    shadow.addColorStop(0.55, `rgba(165, 130, 102, ${lerp(0.95, 0.62, darkness)})`);
    shadow.addColorStop(1, `rgba(18, 12, 9, ${lerp(0.55, 0.94, darkness)})`);
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Warm candlelight radial bloom & delicate rising smoke wisp
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const r = Math.min(w, h) * 0.52 * flicker;
    const glow = ctx.createRadialGradient(flame.x, flame.y, 2, flame.x, flame.y, r);
    glow.addColorStop(0, `rgba(255, 240, 190, ${(0.55 * flicker).toFixed(3)})`);
    glow.addColorStop(0.22, `rgba(255, 168, 66, ${(0.28 * flicker).toFixed(3)})`);
    glow.addColorStop(0.6, `rgba(215, 96, 28, ${(0.10 * flicker).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(215, 96, 28, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle curled smoke filament rising from the flame tip
    ctx.beginPath();
    const tipY = flame.y - h * 0.08;
    ctx.moveTo(flame.x, tipY);
    for (let i = 1; i <= 14; i++) {
      const p = i / 14;
      const sx = flame.x + Math.sin(t * 2.2 - p * 4.5) * (3 + p * 8);
      const sy = tipY - p * h * 0.34;
      ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = 'rgba(230, 210, 185, 0.14)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    const ratio = Math.round(lerp(3, 14, darkness));
    const shadowPct = Math.round(lerp(48, 82, darkness));
    drawBadge(ctx, `LOW-KEY · ${ratio}:1 · ${shadowPct}% SHADOW`, w, h, true);
  },

  // 8. Chiaroscuro — Caravaggio's Calling of Saint Matthew + Diagonal Tenebrist Light Wedge
  'chiaroscuro': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#0b0907');
    const img = state.img;

    const drama = state.pointer.inside
      ? clamp(state.pointer.x, 0.15, 1)
      : 0.62 + 0.34 * Math.sin(t * 0.85);

    if (img) {
      // Frame both the upper window, the diagonal light wall, and the illuminated faces
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.48 });
    }

    // Caravaggio's iconic diagonal light shaft from upper-right across the wall to Matthew's table
    const pStart = { x: w * 1.02, y: h * 0.18 };
    const pEndTop = { x: w * 0.08, y: h * 0.44 };
    const pEndBot = { x: w * 0.14, y: h * 0.84 };
    const pStartBot = { x: w * 1.02, y: h * 0.50 };

    // Deepen surrounding tenebrist darkness outside the wedge
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const darkGrad = ctx.createLinearGradient(w * 0.85, h * 0.3, w * 0.2, h * 0.9);
    darkGrad.addColorStop(0, `rgba(255, 245, 228, ${lerp(0.95, 0.88, drama)})`);
    darkGrad.addColorStop(0.55, `rgba(170, 142, 112, ${lerp(0.92, 0.68, drama)})`);
    darkGrad.addColorStop(1, `rgba(42, 30, 20, ${lerp(0.72, 0.94, drama)})`);
    ctx.fillStyle = darkGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Sculpt the golden diagonal chiaroscuro wedge
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const beam = ctx.createLinearGradient(pStart.x, pStart.y, pEndTop.x, pEndBot.y);
    beam.addColorStop(0, `rgba(255, 224, 152, ${(0.34 * drama).toFixed(3)})`);
    beam.addColorStop(0.55, `rgba(240, 186, 98, ${(0.18 * drama).toFixed(3)})`);
    beam.addColorStop(1, 'rgba(220, 150, 68, 0)');
    ctx.beginPath();
    ctx.moveTo(pStart.x, pStart.y);
    ctx.lineTo(pEndTop.x, pEndTop.y);
    ctx.lineTo(pEndBot.x, pEndBot.y);
    ctx.lineTo(pStartBot.x, pStartBot.y);
    ctx.closePath();
    ctx.fillStyle = beam;
    ctx.fill();
    ctx.restore();

    // Crisp editorial diagonal light-boundary indicator
    ctx.save();
    const guideAlpha = 0.25 + 0.35 * drama;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = `rgba(255, 222, 155, ${guideAlpha.toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(w * 0.96, h * 0.21);
    ctx.lineTo(w * 0.16, h * 0.45);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small directional arrowhead along shaft
    const ax = w * 0.72, ay = h * 0.282;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + 7, ay - 5);
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + 9, ay + 1.5);
    ctx.strokeStyle = `rgba(255, 228, 170, ${(guideAlpha + 0.2).toFixed(3)})`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    const ratio = Math.round(lerp(6, 18, drama));
    drawVignette(ctx, w, h, 0.34);
    drawBadge(ctx, `CHIAROSCURO · ${ratio}:1 SHAFT`, w, h, true);
  },

  // 9. Practical Lighting — Edward Hopper's Nighthawks + Fluorescent Diner Source & 1/d² Spill
  'practical-lighting': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#0e1414');
    const img = state.img;

    // Practical light dimmer: interactive with pointer.x, or smooth breathing hum
    const hum = 0.97 + 0.03 * Math.sin(t * 28) * Math.sin(t * 3.1);
    const power = state.pointer.inside
      ? clamp(state.pointer.x, 0.12, 1) * hum
      : (0.72 + 0.26 * Math.sin(t * 0.9)) * hum;

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.56, alignY: 0.5 });
    }

    // Center of the glowing fluorescent diner interior in Nighthawks (560x306)
    const diner = coverCoord(img, w, h, 0.72, 0.44, 0.56, 0.5);

    // Dim the night street proportionally when practical diner light dims
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const nightAmt = 1 - power;
    if (nightAmt > 0.02) {
      ctx.fillStyle = `rgba(18, 28, 32, ${(nightAmt * 0.82).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    // Practical fluorescent glow inside the diner + turquoise-yellow spill onto sidewalk
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const halo = ctx.createRadialGradient(
      diner.x,
      diner.y,
      6,
      diner.x,
      diner.y,
      Math.max(w, h) * 0.75
    );
    halo.addColorStop(0, `rgba(248, 255, 198, ${(0.36 * power).toFixed(3)})`);
    halo.addColorStop(0.32, `rgba(190, 236, 178, ${(0.18 * power).toFixed(3)})`);
    halo.addColorStop(0.68, `rgba(92, 178, 162, ${(0.08 * power).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(40, 90, 90, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Animated inverse-square (1/d²) spill falloff rings radiating out from the diner window
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const p = ((t * 0.36 + i / 3) % 1);
      const rad = lerp(w * 0.08, w * 0.62, easeOutCubic(p));
      const a = (1 - p) * 0.28 * power;
      ctx.beginPath();
      ctx.arc(diner.x, diner.y, rad, Math.PI * 0.58, Math.PI * 1.18);
      ctx.strokeStyle = `rgba(225, 252, 185, ${a.toFixed(3)})`;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }

    // Small practical-source anchor ring inside diner ceiling
    ctx.beginPath();
    ctx.arc(diner.x, diner.y - h * 0.14, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 210, ${(0.6 + 0.4 * power).toFixed(3)})`;
    ctx.fill();
    ctx.restore();

    const pct = Math.round(power * 100);
    drawVignette(ctx, w, h, 0.25);
    drawBadge(ctx, `PRACTICAL · DINER ${pct}% · 1/d²`, w, h, true);
  },

  // 10. Ambient Occlusion — Exact 3-Pass Compositing Wipe (Direct | AO Pass | Multiplied Final)
  'ambient-occlusion': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#191a1c');
    const img = state.img;

    // Exact 3 vertical bands of ambient-occlusion.webp (560x1260):
    // Top = Standard/Direct lighting, Middle = Pure AO Pass, Bottom = Multiplied Final
    const bandDirect = { sx: 0, sy: 0.005, sw: 1, sh: 0.324, fit: 'cover', alignX: 0.5, alignY: 0.58 };
    const bandAO = { sx: 0, sy: 0.338, sw: 1, sh: 0.324, fit: 'cover', alignX: 0.5, alignY: 0.58 };
    const bandFinal = { sx: 0, sy: 0.671, sw: 1, sh: 0.324, fit: 'cover', alignX: 0.5, alignY: 0.58 };

    // Animated dual-curtain wipe (or interactive pointer wipe between Direct -> AO -> Final)
    let split1, split2;
    if (state.pointer.inside) {
      const px = clamp(state.pointer.x, 0.08, 0.92);
      split1 = clamp(px - 0.18, 0.04, 0.86);
      split2 = clamp(px + 0.18, 0.14, 0.96);
    } else {
      const sweep = 0.5 + 0.36 * Math.sin(t * 0.78);
      split1 = clamp(sweep - 0.22, 0.08, 0.74);
      split2 = clamp(sweep + 0.22, 0.26, 0.92);
    }

    const x1 = Math.round(w * split1);
    const x2 = Math.round(w * split2);

    if (img) {
      // Zone 1: Left — Direct Shading (no AO)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, x1, h);
      ctx.clip();
      drawImageFit(ctx, img, 0, 0, w, h, bandDirect);
      ctx.restore();

      // Zone 2: Middle — Pure Ambient Occlusion Pass
      ctx.save();
      ctx.beginPath();
      ctx.rect(x1, 0, x2 - x1, h);
      ctx.clip();
      drawImageFit(ctx, img, 0, 0, w, h, bandAO);
      ctx.restore();

      // Zone 3: Right — Multiplied Final (Direct × AO)
      ctx.save();
      ctx.beginPath();
      ctx.rect(x2, 0, w - x2, h);
      ctx.clip();
      drawImageFit(ctx, img, 0, 0, w, h, bandFinal);
      ctx.restore();
    }

    // Crisp wipe dividers & handle dots
    ctx.save();
    for (const sx of [x1, x2]) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx + 0.5, 0);
      ctx.lineTo(sx + 0.5, h);
      ctx.stroke();

      // Subtle shadow beside divider
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx + 2, 0);
      ctx.lineTo(sx + 2, h);
      ctx.stroke();

      // Center grip knob
      ctx.beginPath();
      ctx.arc(sx + 0.5, h * 0.5, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fbf9f5';
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 20, 22, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Top zone micro-labels (only show when each zone is wide enough)
    if (x1 > 56) drawPillTag(ctx, Math.min(10, x1 - 54), 10, 'DIRECT', { dark: true });
    if (x2 - x1 > 62) drawPillTag(ctx, (x1 + x2) / 2, 10, 'AO PASS', { dark: false, align: 'center' });
    if (w - x2 > 68) drawPillTag(ctx, w - 10, 10, 'FINAL × AO', { dark: true, align: 'right' });
    ctx.restore();

    drawBadge(ctx, 'DIRECT × AO · CONTACT SHADOW', w, h, true);
  },

  // 11. Subsurface Scattering — Backlit Hand/Fingers + Interactive Ruby Translucent Scatter Glow
  'subsurface-scattering': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#1a0b09');
    const img = state.img;

    const lx = state.pointer.inside
      ? clamp(state.pointer.x, 0.18, 0.88)
      : 0.54 + 0.24 * Math.sin(t * 0.95);
    const ly = state.pointer.inside
      ? clamp(state.pointer.y, 0.12, 0.72)
      : 0.36 + 0.12 * Math.cos(t * 0.7);

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.48 });
    }

    const sx = lx * w;
    const sy = ly * h;

    // Multi-layered ruby-crimson / coral internal scatter bloom following the backlight
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const outer = ctx.createRadialGradient(sx, sy, 4, sx, sy, Math.max(w, h) * 0.46);
    outer.addColorStop(0, 'rgba(255, 226, 195, 0.42)');
    outer.addColorStop(0.22, 'rgba(255, 74, 42, 0.36)');
    outer.addColorStop(0.55, 'rgba(215, 26, 18, 0.18)');
    outer.addColorStop(1, 'rgba(180, 12, 10, 0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, w, h);

    // Secondary warm edge-scatter pulse along the backlit finger gaps
    const pulse = 0.65 + 0.35 * Math.sin(t * 2.2);
    const gap1 = coverCoord(img, w, h, 0.51, 0.44, 0.5, 0.48);
    const gap2 = coverCoord(img, w, h, 0.64, 0.48, 0.5, 0.48);
    for (const gp of [gap1, gap2]) {
      const g = ctx.createRadialGradient(gp.x, gp.y, 1, gp.x, gp.y, Math.min(w, h) * 0.16);
      g.addColorStop(0, `rgba(255, 118, 72, ${(0.34 * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 60, 32, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    // Compact optical ray-bounce schematic in top-left (drawer size)
    if (w >= 270) {
      const bx = 10, by = 10, bw = 112, bh = 38;
      ctx.save();
      roundRect(ctx, bx, by, bw, bh, 6);
      ctx.fillStyle = 'rgba(18, 12, 11, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 120, 90, 0.26)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tissue layer band
      ctx.fillStyle = 'rgba(255, 68, 48, 0.22)';
      ctx.fillRect(bx + 28, by + 6, 56, bh - 12);
      ctx.strokeStyle = 'rgba(255, 130, 105, 0.45)';
      ctx.beginPath();
      ctx.moveTo(bx + 28, by + 6);
      ctx.lineTo(bx + 28, by + bh - 6);
      ctx.moveTo(bx + 84, by + 6);
      ctx.lineTo(bx + 84, by + bh - 6);
      ctx.stroke();

      // White incident ray -> internal red multi-bounce -> translucent coral exit
      ctx.beginPath();
      ctx.moveTo(bx + 8, by + 19);
      ctx.lineTo(bx + 28, by + 19);
      ctx.strokeStyle = '#fff5e8';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx + 28, by + 19);
      ctx.lineTo(bx + 44, by + 12);
      ctx.lineTo(bx + 59, by + 26);
      ctx.lineTo(bx + 73, by + 15);
      ctx.lineTo(bx + 84, by + 21);
      ctx.strokeStyle = '#ff5438';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx + 84, by + 21);
      ctx.lineTo(bx + 104, by + 21);
      ctx.strokeStyle = '#ff9878';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Animated photon dot traveling along scatter path
      const p = (t * 0.65) % 1;
      const pts = [
        [bx + 8, by + 19],
        [bx + 28, by + 19],
        [bx + 44, by + 12],
        [bx + 59, by + 26],
        [bx + 73, by + 15],
        [bx + 84, by + 21],
        [bx + 104, by + 21],
      ];
      const seg = Math.min(pts.length - 2, Math.floor(p * (pts.length - 1)));
      const local = p * (pts.length - 1) - seg;
      const px = lerp(pts[seg][0], pts[seg + 1][0], local);
      const py = lerp(pts[seg][1], pts[seg + 1][1], local);
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = seg === 0 ? '#ffffff' : '#ff8a6b';
      ctx.fill();
      ctx.restore();
    }

    drawVignette(ctx, w, h, 0.25);
    drawBadge(ctx, 'SSS · INTERNAL SCATTER 4.2mm', w, h, true);
  },

  // 12. Neon Noir — Rainy Tokyo Street + Dual Cyan/Magenta Neon Pulses, Rain Streaks & Wet Reflections
  'neon-noir': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#090b12');
    const img = state.img;

    const balance = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1)
      : 0.5 + 0.45 * Math.sin(t * 0.9);

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.52 });
    }

    // Deepen noir shadows slightly to heighten neon separation
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(185, 195, 220, 0.86)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Real billboard & umbrella neon blooms (560x349)
    const cyanSign = coverCoord(img, w, h, 0.08, 0.22, 0.5, 0.52);
    const tealUmbrella = coverCoord(img, w, h, 0.34, 0.54, 0.5, 0.52);
    const magentaCluster = coverCoord(img, w, h, 0.72, 0.32, 0.5, 0.52);

    const cyanFlicker = 0.82 + 0.18 * Math.sin(t * 4.7) * Math.cos(t * 1.9);
    const magFlicker = 0.8 + 0.2 * Math.sin(t * 3.8 + 1.5);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Cyan neon pulse (left billboard + translucent umbrella)
    const cPower = lerp(0.55, 0.22, balance) * cyanFlicker;
    for (const [pt, rad] of [
      [cyanSign, w * 0.34],
      [tealUmbrella, w * 0.26],
    ]) {
      const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, rad);
      g.addColorStop(0, `rgba(0, 240, 255, ${(cPower * 0.85).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(0, 175, 235, ${(cPower * 0.32).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0, 150, 220, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Magenta / warm-neon pulse (right signs & crowd rim)
    const mPower = lerp(0.24, 0.58, balance) * magFlicker;
    const mg = ctx.createRadialGradient(
      magentaCluster.x,
      magentaCluster.y,
      2,
      magentaCluster.x,
      magentaCluster.y,
      w * 0.42
    );
    mg.addColorStop(0, `rgba(255, 48, 138, ${(mPower * 0.75).toFixed(3)})`);
    mg.addColorStop(0.45, `rgba(255, 92, 168, ${(mPower * 0.26).toFixed(3)})`);
    mg.addColorStop(1, 'rgba(255, 42, 133, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, 0, w, h);

    // Wet asphalt neon reflection shimmer along bottom edge
    for (let i = 0; i < 6; i++) {
      const rx = w * (0.1 + i * 0.16);
      const ry = h * (0.86 + (i % 2) * 0.06);
      const wave = 0.5 + 0.5 * Math.sin(t * 3.5 + i * 1.4);
      const isCyan = i < 3;
      ctx.fillStyle = isCyan
        ? `rgba(0, 238, 255, ${(0.18 * wave).toFixed(3)})`
        : `rgba(255, 64, 150, ${(0.16 * wave).toFixed(3)})`;
      roundRect(ctx, rx - 14, ry, 28 + wave * 12, 2.2, 1.1);
      ctx.fill();
    }

    // Slanted neon-lit rain streaks
    ctx.lineWidth = 1;
    for (let i = 0; i < 32; i++) {
      const seed = i * 47.9;
      const speed = 155 + (i % 5) * 32;
      const ry = ((seed * 13 + t * speed) % (h + 40)) - 20;
      const rx = ((seed * 29 - ry * 0.18 + w * 2) % w);
      const len = 10 + (i % 4) * 5;
      ctx.strokeStyle =
        rx < w * 0.52
          ? 'rgba(130, 245, 255, 0.28)'
          : 'rgba(255, 145, 200, 0.26)';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - len * 0.18, ry + len);
      ctx.stroke();
    }
    ctx.restore();

    drawVignette(ctx, w, h, 0.34);
    drawBadge(ctx, 'NEON NOIR · CYAN / MAGENTA', w, h, true);
  },

  // 13. Specular Highlight — Glossy Red McLaren + Moving Softbox Reflection Sweep & BRDF Lobe HUD
  'specular-highlight': (ctx, w, h, t, state) => {
    drawDarkBackdrop(ctx, w, h, '#141315');
    const img = state.img;

    const sweep = state.pointer.inside
      ? clamp(state.pointer.x, 0.04, 0.96)
      : 0.5 + 0.44 * Math.sin(t * 0.92);

    if (img) {
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', alignX: 0.5, alignY: 0.55 });
    }

    // Traveling glossy clearcoat specular reflection ribbon across hood & windshield
    const bandX = lerp(w * 0.06, w * 0.92, sweep);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Tight high-energy specular sweep clipped to the car's glossy upper bodywork silhouette
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w * 0.48, h * 0.56, w * 0.44, h * 0.28, -0.06, 0, Math.PI * 2);
    ctx.clip();

    const specGrad = ctx.createLinearGradient(bandX - w * 0.11, h * 0.25, bandX + w * 0.11, h * 0.78);
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    specGrad.addColorStop(0.42, 'rgba(255, 248, 242, 0.12)');
    specGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.46)');
    specGrad.addColorStop(0.58, 'rgba(255, 248, 242, 0.12)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 4-point star-glints flashing as the specular band crosses the curved red hood & fender ridge
    const glints = [
      { pt: coverCoord(img, w, h, 0.265, 0.52, 0.5, 0.55), trigger: 0.27 },
      { pt: coverCoord(img, w, h, 0.485, 0.46, 0.5, 0.55), trigger: 0.50 },
      { pt: coverCoord(img, w, h, 0.68, 0.29, 0.5, 0.55), trigger: 0.70 },
    ];
    for (const gl of glints) {
      const dist = Math.abs(sweep - gl.trigger);
      const strength = clamp(1 - dist / 0.16, 0, 1);
      if (strength > 0.05) {
        const s = strength * strength;
        const arm = (8 + 14 * s) * (w / 400);
        ctx.save();
        ctx.translate(gl.pt.x, gl.pt.y);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.88 * s).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-arm, 0);
        ctx.lineTo(arm, 0);
        ctx.moveTo(0, -arm);
        ctx.lineTo(0, arm);
        ctx.stroke();

        const core = ctx.createRadialGradient(0, 0, 0.5, 0, 0, arm * 0.75);
        core.addColorStop(0, `rgba(255, 255, 255, ${(0.9 * s).toFixed(3)})`);
        core.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, arm * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    // Crisp BRDF Specular Reflection Lobe micro-HUD in top-left (drawer size)
    if (w >= 260) {
      const bx = 10, by = 10, bw = 96, bh = 46;
      ctx.save();
      roundRect(ctx, bx, by, bw, bh, 6);
      ctx.fillStyle = 'rgba(16, 15, 18, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const surfY = by + bh - 9;
      const cx = bx + bw * 0.5;
      // Glossy surface line
      ctx.strokeStyle = 'rgba(255, 95, 85, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx + 10, surfY);
      ctx.lineTo(bx + bw - 10, surfY);
      ctx.stroke();

      // Surface normal
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, surfY);
      ctx.lineTo(cx, by + 7);
      ctx.stroke();
      ctx.setLineDash([]);

      // Incident & reflected angle tracking sweep
      const incAng = lerp(-Math.PI * 0.82, -Math.PI * 0.58, sweep);
      const refAng = -Math.PI - incAng;
      const rayL = 26;

      // Incident ray
      ctx.strokeStyle = 'rgba(255, 224, 150, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(incAng) * rayL, surfY + Math.sin(incAng) * rayL);
      ctx.lineTo(cx, surfY);
      ctx.stroke();

      // Sharp specular reflection lobe
      ctx.save();
      ctx.translate(cx, surfY);
      ctx.rotate(refAng);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(14, -4.5, 28, 0);
      ctx.quadraticCurveTo(14, 4.5, 0, 0);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    drawVignette(ctx, w, h, 0.24);
    drawBadge(ctx, 'SPECULAR · ROUGHNESS 0.06', w, h, true);
  },
};
