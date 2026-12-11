// 60fps Canvas live demos for Category: architecture (12 terms).
// Every demo is crafted 1-to-1 around its real reference image (`state.img`)
// with optical simulations, architectural drafting overlays, and pointer interactivity.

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

// Map normalized source image coords (u, v in 0..1) to canvas pixels for `fit: 'cover'`
function coverMapper(img, w, h, alignX = 0.5, alignY = 0.5) {
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    return {
      x: (u) => u * w,
      y: (v) => v * h,
      rx: (du) => du * w,
      ry: (dv) => dv * h,
    };
  }
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const srcRatio = iw / ih;
  const dstRatio = w / h;
  let csx = 0, csy = 0, csw = iw, csh = ih;
  if (srcRatio > dstRatio) {
    csw = ih * dstRatio;
    csx = (iw - csw) * alignX;
  } else {
    csh = iw / dstRatio;
    csy = (ih - csh) * alignY;
  }
  return {
    x: (u) => ((u * iw - csx) / csw) * w,
    y: (v) => ((v * ih - csy) / csh) * h,
    rx: (du) => (du * iw / csw) * w,
    ry: (dv) => (dv * ih / csh) * h,
  };
}

// Compute exact drawn rect for `fit: 'contain'` inside (dx, dy, dw, dh)
function containRect(img, dx, dy, dw, dh) {
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    return { x: dx, y: dy, w: dw, h: dh };
  }
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = dw / dh;
  let rw = dw, rh = dh, rx = dx, ry = dy;
  if (srcRatio > dstRatio) {
    rh = dw / srcRatio;
    ry = dy + (dh - rh) / 2;
  } else {
    rw = dh * srcRatio;
    rx = dx + (dw - rw) / 2;
  }
  return { x: rx, y: ry, w: rw, h: rh };
}

// Crisp architectural drafting pill label
function drawPill(ctx, x, y, text, opts = {}) {
  const dark = opts.dark ?? true;
  const accent = opts.accent || null;
  const fontSize = opts.fontSize || 9.5;
  ctx.save();
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const tw = ctx.measureText(text).width;
  const padX = opts.padX ?? 6;
  const bh = opts.h ?? (fontSize + 7);
  const bw = tw + padX * 2;
  const align = opts.align || 'left';
  let bx = x;
  if (align === 'center') bx = x - bw / 2;
  else if (align === 'right') bx = x - bw;
  const by = y - bh / 2;

  roundRect(ctx, bx, by, bw, bh, 4);
  ctx.fillStyle = dark ? 'rgba(16, 15, 13, 0.76)' : 'rgba(250, 248, 243, 0.90)';
  ctx.fill();
  ctx.strokeStyle = accent || (dark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(28, 26, 23, 0.16)');
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = opts.textColor || (dark ? 'rgba(246, 243, 236, 0.92)' : 'rgba(26, 24, 21, 0.86)');
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, bx + padX, y + 0.5);
  ctx.restore();
}

// Subtle vignette for cinema/architectural photos
function drawVignette(ctx, w, h, strength = 0.28) {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(10,9,8,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------------------
// 1. EXPOSED CONCRETE — Tadao Ando's Church of the Light
// Grazing sunlight sweep revealing formwork tie-holes & cruciform light shaft
// ---------------------------------------------------------------------------
function drawExposedConcrete(ctx, w, h, t, state) {
  ctx.fillStyle = '#141312';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
  const map = coverMapper(img, w, h);

  // Interactive or smooth sinusoidal grazing angle (0..1)
  const sweep = state.pointer.inside
    ? clamp(state.pointer.x)
    : 0.5 + 0.46 * Math.sin(t * 0.65);

  const crossX = map.x(0.485);
  const crossY = map.y(0.382);

  // 1) Volumetric cruciform daylight bloom pulsing gently
  const pulse = 0.78 + 0.22 * Math.sin(t * 1.15);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // Soft radial halo from the cross intersection
  const haloR = Math.max(w, h) * 0.42;
  const halo = ctx.createRadialGradient(crossX, crossY, 2, crossX, crossY, haloR);
  halo.addColorStop(0, `rgba(255, 250, 238, ${0.34 * pulse})`);
  halo.addColorStop(0.28, `rgba(220, 232, 245, ${0.14 * pulse})`);
  halo.addColorStop(1, 'rgba(200, 215, 230, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Diagonal grazing sunlight beam sweeping across the raw concrete walls
  const beamX = lerp(w * 0.08, w * 0.92, sweep);
  const beamW = w * 0.34;
  const gBeam = ctx.createLinearGradient(beamX - beamW, 0, beamX + beamW, h * 0.45);
  gBeam.addColorStop(0, 'rgba(255, 246, 224, 0)');
  gBeam.addColorStop(0.45, 'rgba(255, 248, 230, 0.16)');
  gBeam.addColorStop(0.55, 'rgba(255, 252, 240, 0.22)');
  gBeam.addColorStop(1, 'rgba(255, 246, 224, 0)');
  ctx.fillStyle = gBeam;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 2) Subtle opposite-side grazing shadow depth
  ctx.save();
  const shX = lerp(w * 0.95, w * 0.05, sweep);
  const shGrad = ctx.createLinearGradient(shX, 0, w - shX, 0);
  shGrad.addColorStop(0, 'rgba(10, 10, 12, 0.24)');
  shGrad.addColorStop(0.55, 'rgba(10, 10, 12, 0)');
  ctx.fillStyle = shGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 3) Architectural formwork panel seam & P-cone tie-hole grid reveal where grazing light hits
  const tieCols = [0.275, 0.34, 0.405, 0.565, 0.63, 0.695];
  const tieRows = [0.16, 0.27, 0.46, 0.57];
  ctx.save();
  for (const cu of tieCols) {
    for (const cv of tieRows) {
      const px = map.x(cu);
      const py = map.y(cv);
      const dist = Math.abs(px - beamX) / (w * 0.28);
      const vis = clamp(1 - dist);
      if (vis <= 0.05) continue;

      // Tiny crisp tie-hole ring highlight
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 245, 220, ${0.52 * vis})`;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px, py, 1.1, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 245, 220, ${0.7 * vis})`;
      ctx.fill();
    }
  }

  // Subtle formwork seam tick line on the concrete wall
  if (w > 280) {
    const seamY = map.y(0.378);
    const leftX = map.x(0.245);
    const midLeftX = map.x(0.45);
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.22)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(leftX, seamY - map.ry(0.14));
    ctx.lineTo(midLeftX, seamY - map.ry(0.14));
    ctx.stroke();
    ctx.setLineDash([]);

    // Minimal callout on left wall
    const tagVis = smoothstep(0.1, 0.55, 1 - Math.abs(sweep - 0.35));
    if (tagVis > 0.15) {
      ctx.globalAlpha = 0.55 + 0.45 * tagVis;
      const hx = map.x(0.34);
      const hy = map.y(0.27);
      ctx.strokeStyle = 'rgba(255, 245, 220, 0.65)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - 14, hy - 14);
      ctx.lineTo(hx - 24, hy - 14);
      ctx.stroke();
      drawPill(ctx, hx - 26, hy - 14, 'P-CONE TIE-HOLE', { align: 'right', fontSize: 8.5 });
    }
  }
  ctx.restore();

  drawVignette(ctx, w, h, 0.26);
  const deg = Math.round(lerp(12, 68, sweep));
  drawBadge(ctx, `BÉTON BRUT · GRAZING ${deg}°`, w, h, true);
}

// ---------------------------------------------------------------------------
// 2. BRUTALISM — Habitat 67 (Moshe Safdie)
// Dramatic sun-angle shadow sweep + monolithic cantilever geometry study
// ---------------------------------------------------------------------------
function drawBrutalism(ctx, w, h, t, state) {
  ctx.fillStyle = '#151618';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
  const map = coverMapper(img, w, h);

  // Sun progression 0 (morning east) -> 1 (late afternoon west)
  const sunP = state.pointer.inside
    ? clamp(state.pointer.x)
    : 0.5 + 0.48 * Math.sin(t * 0.55);
  const sunElev = Math.sin(lerp(0.28, Math.PI - 0.28, sunP));
  const azDeg = Math.round(lerp(75, 285, sunP));

  // Directional monolithic contrast lighting overlay
  ctx.save();
  // Warm/cool sun directional wash
  const lightX = lerp(w * 0.05, w * 0.95, sunP);
  const lightY = lerp(h * 0.26, h * 0.06, sunElev);

  ctx.globalCompositeOperation = 'multiply';
  const shadowGrad = ctx.createLinearGradient(lightX, lightY, w - lightX, h);
  shadowGrad.addColorStop(0, 'rgba(255, 250, 242, 0.98)');
  shadowGrad.addColorStop(0.55, 'rgba(218, 220, 226, 0.90)');
  shadowGrad.addColorStop(1, 'rgba(130, 136, 148, 0.78)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(0, 0, w, h);

  // Crisp warm grazing highlight on sun-facing concrete planes
  ctx.globalCompositeOperation = 'screen';
  const sunGlow = ctx.createRadialGradient(lightX, lightY, 4, lightX, lightY, Math.max(w, h) * 0.72);
  sunGlow.addColorStop(0, `rgba(255, 244, 214, ${0.22 + 0.1 * (1 - sunElev)})`);
  sunGlow.addColorStop(0.45, 'rgba(255, 236, 200, 0.07)');
  sunGlow.addColorStop(1, 'rgba(255, 236, 200, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Animated monolithic cantilever edge wireframe highlights on Habitat 67 blocks
  const blocks = [
    // Upper-left cantilevered concrete module
    { pts: [[0.24, 0.34], [0.275, 0.31], [0.41, 0.35], [0.41, 0.44], [0.275, 0.40], [0.24, 0.42]], label: 'CANTILEVER' },
    // Upper-right cantilevered concrete module
    { pts: [[0.59, 0.30], [0.64, 0.27], [0.735, 0.33], [0.735, 0.41], [0.64, 0.38], [0.59, 0.40]], label: 'MODULAR MASS' },
    // Center lower bridge cantilever
    { pts: [[0.47, 0.56], [0.53, 0.53], [0.60, 0.56], [0.60, 0.63], [0.53, 0.64], [0.47, 0.63]], label: 'SHADOW VOID' },
  ];

  const activeIdx = Math.floor((t * 0.45) % blocks.length);
  ctx.save();
  blocks.forEach((b, idx) => {
    const isAct = idx === activeIdx;
    const alpha = isAct ? 0.72 : 0.18;
    ctx.beginPath();
    b.pts.forEach(([u, v], i) => {
      const px = map.x(u);
      const py = map.y(v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = isAct ? `rgba(255, 224, 150, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = isAct ? 1.5 : 0.9;
    ctx.stroke();

    if (isAct && w > 280) {
      const cx = map.x(b.pts[1][0]);
      const cy = map.y(b.pts[1][1]);
      drawPill(ctx, cx, cy - 12, b.label, {
        align: 'center',
        fontSize: 8.5,
        accent: 'rgba(255, 224, 150, 0.55)',
      });
    }
  });
  ctx.restore();

  // Top-left minimal solar elevation arc HUD
  if (w > 260) {
    const ax = 42, ay = 34, ar = 22;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.setLineDash([2, 2]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ax, ay, ar, Math.PI, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    const ang = lerp(Math.PI * 0.92, Math.PI * 0.08, sunP);
    const sx = ax + Math.cos(ang) * ar;
    const sy = ay - Math.sin(ang) * ar;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe18c';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ax - ar - 4, ay);
    ctx.lineTo(ax + ar + 4, ay);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.stroke();
    ctx.restore();
  }

  drawVignette(ctx, w, h, 0.22);
  drawBadge(ctx, `BRUTALISM · AZ ${azDeg}° · RAW MASS`, w, h, true);
}

// ---------------------------------------------------------------------------
// 3. BRISE-SOLEIL — Louvre Abu Dhabi (Jean Nouvel)
// Animated sun-azimuth arc (09:00 -> 16:00) casting dynamic louver light bands
// ---------------------------------------------------------------------------
function drawBriseSoleil(ctx, w, h, t, state) {
  ctx.fillStyle = '#18242e';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
  const map = coverMapper(img, w, h);

  // Time progression 09:00 -> 16:00 (0..1)
  const prog = state.pointer.inside
    ? clamp(state.pointer.x)
    : 0.5 + 0.48 * Math.sin(t * 0.48);

  const totalMins = Math.round(lerp(9 * 60, 16 * 60, prog));
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  const az = Math.round(lerp(102, 248, prog));

  // 1) Celestial sun-azimuth arc over the dome sky
  const arcCx = map.x(0.49);
  const arcCy = map.y(0.46);
  const arcRx = map.rx(0.42);
  const arcRy = map.ry(0.36);
  const sunTheta = lerp(Math.PI * 0.88, Math.PI * 0.12, prog);
  const sunX = arcCx + Math.cos(sunTheta) * arcRx;
  const sunY = arcCy - Math.sin(sunTheta) * arcRy;

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.42)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(arcCx, arcCy, arcRx, arcRy, 0, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.setLineDash([]);

  // Glowing solar disc
  const sg = ctx.createRadialGradient(sunX, sunY, 1, sunX, sunY, 22);
  sg.addColorStop(0, 'rgba(255, 252, 232, 0.96)');
  sg.addColorStop(0.28, 'rgba(255, 234, 168, 0.55)');
  sg.addColorStop(1, 'rgba(255, 234, 168, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(sunX, sunY, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#fff9df';
  ctx.fill();

  // 2) "Rain of Light" — perforated dome light shafts filtering down into the pavilion & water
  ctx.globalCompositeOperation = 'screen';
  const rayCount = 9;
  const tilt = lerp(0.18, -0.18, prog);
  for (let i = 0; i < rayCount; i++) {
    const f = i / (rayCount - 1);
    const topX = map.x(lerp(0.16, 0.72, f));
    const topY = map.y(0.44 - Math.sin(f * Math.PI) * 0.06);
    const botX = topX + tilt * w * 0.45;
    const botY = map.y(0.76);
    const rayW = w * 0.018;
    const shimmer = 0.55 + 0.45 * Math.sin(t * 1.6 + i * 1.1);

    const rg = ctx.createLinearGradient(topX, topY, botX, botY);
    rg.addColorStop(0, `rgba(255, 248, 224, ${0.22 * shimmer})`);
    rg.addColorStop(0.65, `rgba(235, 248, 255, ${0.10 * shimmer})`);
    rg.addColorStop(1, 'rgba(235, 248, 255, 0)');

    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(topX - rayW * 0.5, topY);
    ctx.lineTo(topX + rayW * 0.5, topY);
    ctx.lineTo(botX + rayW * 1.8, botY);
    ctx.lineTo(botX - rayW * 1.8, botY);
    ctx.closePath();
    ctx.fill();
  }

  // 3) Dynamic geometric louver shadow-stripes drifting across the sunlit white right wall
  ctx.globalCompositeOperation = 'multiply';
  ctx.save();
  ctx.beginPath();
  ctx.rect(map.x(0.62), map.y(0.36), map.rx(0.38), map.ry(0.38));
  ctx.clip();
  const stripeOffset = lerp(-w * 0.14, w * 0.14, prog);
  const stripeGap = Math.max(8, w * 0.032);
  ctx.fillStyle = 'rgba(72, 92, 114, 0.16)';
  for (let x = map.x(0.55) + stripeOffset; x < w + 40; x += stripeGap) {
    ctx.beginPath();
    ctx.moveTo(x, map.y(0.36));
    ctx.lineTo(x + stripeGap * 0.44, map.y(0.36));
    ctx.lineTo(x + stripeGap * 0.44 + tilt * 36, map.y(0.75));
    ctx.lineTo(x + tilt * 36, map.y(0.75));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Subtle turquoise water specular shimmer
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 6; i++) {
    const wy = map.y(0.76 + i * 0.038);
    const wx = map.x(0.36 + 0.28 * Math.sin(t * 0.9 + i * 1.7) + (prog - 0.5) * 0.12);
    const rw = w * (0.04 + 0.02 * Math.sin(t * 1.3 + i));
    ctx.fillStyle = 'rgba(210, 250, 255, 0.14)';
    ctx.fillRect(wx - rw, wy, rw * 2, 1.4);
  }
  ctx.restore();

  drawBadge(ctx, `BRISE-SOLEIL · ${hh}:${mm} · AZ ${az}°`, w, h, true);
}

// ---------------------------------------------------------------------------
// 4. DOUBLE-HEIGHT — Sunlit Multi-Story Library Atrium
// Vertical section-cut elevation scale (1F 3.2m + 2F 6.8m VOID) & daylight shaft
// ---------------------------------------------------------------------------
function drawDoubleHeight(ctx, w, h, t, state) {
  // Architectural warm charcoal drafting backdrop
  ctx.fillStyle = '#151412';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  const padY = 8;
  const rect = containRect(img, 0, padY, w, h - padY * 2);

  // Subtle architectural grid lines in the dark side margins
  ctx.save();
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.06)';
  ctx.lineWidth = 1;
  const step = Math.max(18, Math.round(h / 10));
  for (let y = padY; y < h - padY; y += step) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(w - 10, y);
    ctx.stroke();
  }
  ctx.restore();

  // Draw the real portrait atrium photograph cleanly framed
  if (img) {
    ctx.save();
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
    ctx.clip();
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);

    // Animated drifting warm daylight shafts pouring from skylight truss
    const drift = state.pointer.inside
      ? (state.pointer.x - 0.5) * 0.35
      : Math.sin(t * 0.55) * 0.18;

    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i++) {
      const topX = rect.x + rect.w * (0.28 + i * 0.24 + drift * 0.3);
      const botX = rect.x + rect.w * (0.14 + i * 0.28 + drift);
      const beamW = rect.w * 0.18;
      const g = ctx.createLinearGradient(topX, rect.y, botX, rect.y + rect.h * 0.92);
      g.addColorStop(0, 'rgba(255, 246, 214, 0.24)');
      g.addColorStop(0.55, 'rgba(255, 238, 196, 0.10)');
      g.addColorStop(1, 'rgba(255, 238, 196, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(topX - beamW * 0.45, rect.y);
      ctx.lineTo(topX + beamW * 0.45, rect.y);
      ctx.lineTo(botX + beamW * 1.15, rect.y + rect.h);
      ctx.lineTo(botX - beamW * 0.85, rect.y + rect.h);
      ctx.closePath();
      ctx.fill();
    }

    // Gentle floating sunlit dust motes inside the atrium void
    for (let i = 0; i < 12; i++) {
      const mx = rect.x + rect.w * ((0.18 + i * 0.067 + Math.sin(t * 0.4 + i) * 0.03) % 0.9);
      const my = rect.y + rect.h * ((0.16 + ((t * 0.035 + i * 0.13) % 0.68)));
      const a = 0.25 + 0.35 * Math.sin(t * 1.8 + i * 2.1);
      ctx.fillStyle = `rgba(255, 248, 224, ${a})`;
      ctx.beginPath();
      ctx.arc(mx, my, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle horizontal level datum hairlines across the atrium
    ctx.globalCompositeOperation = 'source-over';
    const y1F = rect.y + rect.h * 0.56;
    const y2F = rect.y + rect.h * 0.15;
    ctx.strokeStyle = 'rgba(255, 232, 168, 0.42)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rect.x, y1F);
    ctx.lineTo(rect.x + rect.w, y1F);
    ctx.moveTo(rect.x, y2F);
    ctx.lineTo(rect.x + rect.w, y2F);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Crisp subtle frame around photo
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Animated vertical section-cut elevation dimension ruler in the left margin (or overlay if tight)
  const floorY = rect.y + rect.h * 0.92;
  const level1Y = rect.y + rect.h * 0.56;
  const voidTopY = rect.y + rect.h * 0.15;
  const animH = easeInOutCubic(0.5 + 0.5 * Math.sin(t * 0.85));
  const curTopY = lerp(level1Y, voidTopY, state.pointer.inside ? clamp(1 - state.pointer.y) : animH);

  const hasWideMargin = rect.x > 64;
  const dimX = hasWideMargin ? rect.x - 16 : rect.x + 14;

  ctx.save();
  // Full vertical axis line
  ctx.strokeStyle = 'rgba(255, 232, 168, 0.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(dimX, floorY);
  ctx.lineTo(dimX, curTopY);
  ctx.stroke();

  // Horizontal ticks at 0.0m, 1F 3.2m, and animated VOID top
  const tickW = 5;
  for (const ty of [floorY, level1Y, curTopY]) {
    ctx.beginPath();
    ctx.moveTo(dimX - tickW, ty);
    ctx.lineTo(dimX + tickW, ty);
    ctx.stroke();
  }

  // Arrowhead at top
  ctx.beginPath();
  ctx.moveTo(dimX - 3.5, curTopY + 5);
  ctx.lineTo(dimX, curTopY);
  ctx.lineTo(dimX + 3.5, curTopY + 5);
  ctx.stroke();

  // Elevation callout labels in left/right margins when drawer-sized
  if (hasWideMargin) {
    drawPill(ctx, dimX - 9, floorY, '0.0m', { align: 'right', fontSize: 8.5 });
    drawPill(ctx, dimX - 9, level1Y, '1F 3.2m', { align: 'right', fontSize: 8.5 });
    const meters = lerp(3.2, 6.8, clamp((level1Y - curTopY) / Math.max(1, level1Y - voidTopY)));
    drawPill(ctx, dimX - 9, curTopY, `VOID ${meters.toFixed(1)}m`, {
      align: 'right',
      fontSize: 8.5,
      accent: 'rgba(255, 224, 140, 0.55)',
    });

    // Right margin section-cut diagram miniature
    const rightSpace = w - (rect.x + rect.w);
    if (rightSpace > 68) {
      const sx = rect.x + rect.w + 16;
      const sw = Math.min(54, rightSpace - 26);
      const sh = rect.h * 0.52;
      const sy = rect.y + rect.h * 0.18;
      ctx.strokeStyle = 'rgba(246, 243, 236, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, sy, sw, sh);
      // 1F slab
      ctx.beginPath();
      ctx.moveTo(sx, sy + sh * 0.52);
      ctx.lineTo(sx + sw * 0.35, sy + sh * 0.52);
      ctx.moveTo(sx + sw * 0.65, sy + sh * 0.52);
      ctx.lineTo(sx + sw, sy + sh * 0.52);
      ctx.stroke();
      // Highlighted void opening
      ctx.fillStyle = 'rgba(255, 224, 140, 0.16)';
      ctx.fillRect(sx + sw * 0.35, sy + 2, sw * 0.30, sh - 4);
      ctx.fillStyle = 'rgba(255, 232, 168, 0.8)';
      ctx.font = '600 8px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('VOID', sx + sw * 0.5, sy + sh * 0.45);
      ctx.fillStyle = 'rgba(246, 243, 236, 0.55)';
      ctx.fillText('SECTION', sx + sw * 0.5, sy - 6);
    }
  }
  ctx.restore();

  drawBadge(ctx, 'DOUBLE-HEIGHT · 1F 3.2m + 2F 6.8m VOID', w, h, true);
}

// ---------------------------------------------------------------------------
// 5. EXPLODED AXONOMETRIC — Real Gear Pump Exploded Diagram + Live 3D Stack
// Animated 30° isometric projection rails along the real diagram + synced 3D explode widget
// ---------------------------------------------------------------------------
function drawExplodedAxonometric(ctx, w, h, t, state) {
  // Crisp warm drafting paper backdrop matching the white diagram seamlessly
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural blueprint dot-grid
  ctx.fillStyle = 'rgba(30, 50, 70, 0.055)';
  const gStep = 18;
  for (let x = 9; x < w; x += gStep) {
    for (let y = 9; y < h; y += gStep) {
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  }

  const img = state.img;
  const rect = containRect(img, 8, 6, w - 16, h - 18);
  if (img) {
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  }

  // Explode factor 0..1 (interactive via pointer.x or smooth cycle)
  const rawCycle = (t * 0.28) % 2;
  const autoExp = rawCycle < 1 ? easeInOutCubic(rawCycle) : easeInOutCubic(2 - rawCycle);
  const exp = state.pointer.inside ? clamp(state.pointer.x) : autoExp;

  // 1) Animated dashed 30° isometric assembly projection lines aligned with the real gear pump axes
  const axis1A = { x: rect.x + rect.w * 0.14, y: rect.y + rect.h * 0.62 };
  const axis1B = { x: rect.x + rect.w * 0.88, y: rect.y + rect.h * 0.10 };
  const axis2A = { x: rect.x + rect.w * 0.19, y: rect.y + rect.h * 0.78 };
  const axis2B = { x: rect.x + rect.w * 0.62, y: rect.y + rect.h * 0.48 };

  ctx.save();
  ctx.strokeStyle = 'rgba(20, 118, 210, 0.58)';
  ctx.lineWidth = 1.3;
  ctx.setLineDash([5, 4]);
  ctx.lineDashOffset = -t * 28;
  ctx.beginPath();
  ctx.moveTo(axis1A.x, axis1A.y);
  ctx.lineTo(axis1B.x, axis1B.y);
  ctx.moveTo(axis2A.x, axis2A.y);
  ctx.lineTo(axis2B.x, axis2B.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Animated assembly stage pulse beads traveling along the primary shaft axis
  const stages = [
    { u: 0.16, label: '01 COVER' },
    { u: 0.34, label: '02 SEAL' },
    { u: 0.48, label: '03 GEARS' },
    { u: 0.67, label: '04 CASE' },
    { u: 0.87, label: '05 SHAFT' },
  ];
  const activeStage = Math.floor((t * 0.8) % stages.length);
  stages.forEach((s, idx) => {
    const px = lerp(axis1A.x, axis1B.x, s.u);
    const py = lerp(axis1A.y, axis1B.y, s.u);
    const isAct = idx === activeStage;
    ctx.beginPath();
    ctx.arc(px, py, isAct ? 5.5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = isAct ? 'rgba(20, 118, 210, 0.22)' : 'rgba(20, 118, 210, 0.12)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, isAct ? 2.6 : 1.8, 0, Math.PI * 2);
    ctx.fillStyle = isAct ? '#1476d2' : 'rgba(20, 118, 210, 0.65)';
    ctx.fill();
  });

  // 2) Live miniature 3D Isometric Architectural Layer Stack (Roof -> Structure -> Floor -> Base)
  // Positioned cleanly in top-left corner without colliding with diagram labels
  if (w > 250) {
    const wx = 44;
    const baseY = 64;
    const rx = 20;
    const ry = 9;
    const gap = lerp(4, 13, exp);

    // Subtle frosted card behind the live 3D isometric stack
    roundRect(ctx, 10, 10, 68, 66, 6);
    ctx.fillStyle = 'rgba(250, 248, 243, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Vertical dashed alignment guides
    ctx.strokeStyle = 'rgba(20, 118, 210, 0.38)';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(wx - rx, baseY);
    ctx.lineTo(wx - rx, baseY - gap * 3);
    ctx.moveTo(wx + rx, baseY);
    ctx.lineTo(wx + rx, baseY - gap * 3);
    ctx.stroke();
    ctx.setLineDash([]);

    const layers = [
      { fill: '#d6d1c7', stroke: '#7b746a' }, // Base
      { fill: '#e8e2d5', stroke: '#8c8376' }, // Floorplate
      { fill: '#c9dff2', stroke: '#2c77b8' }, // Structure
      { fill: '#f3d38b', stroke: '#b57b1b' }, // Roof
    ];
    layers.forEach((ly, i) => {
      const cy = baseY - i * gap;
      ctx.beginPath();
      ctx.moveTo(wx, cy - ry);
      ctx.lineTo(wx + rx, cy);
      ctx.lineTo(wx, cy + ry);
      ctx.lineTo(wx - rx, cy);
      ctx.closePath();
      ctx.fillStyle = ly.fill;
      ctx.fill();
      ctx.strokeStyle = ly.stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }
  ctx.restore();

  const pct = Math.round(exp * 100);
  drawBadge(ctx, `AXONOMETRIC · 30° · EXPLODE ${pct}%`, w, h, false);
}

// ---------------------------------------------------------------------------
// 6. MASSING — Pure White Architectural Physical Massing Model
// Animated studio sun-study spotlight + modular volume wireframe callouts
// ---------------------------------------------------------------------------
function drawMassing(ctx, w, h, t, state) {
  ctx.fillStyle = '#090909';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
  const map = coverMapper(img, w, h);

  // Studio sun sweep 0..1
  const sweep = state.pointer.inside
    ? clamp(state.pointer.x)
    : 0.5 + 0.48 * Math.sin(t * 0.58);
  const az = Math.round(lerp(60, 210, sweep));

  // 1) Dynamic studio directional spotlight shifting across the white massing facets
  ctx.save();
  const lx = lerp(w * 0.14, w * 0.86, sweep);
  const ly = h * 0.12;
  ctx.globalCompositeOperation = 'screen';
  const spot = ctx.createRadialGradient(lx, ly, 4, lx, h * 0.45, Math.max(w, h) * 0.62);
  spot.addColorStop(0, 'rgba(255, 246, 226, 0.24)');
  spot.addColorStop(0.5, 'rgba(215, 232, 255, 0.08)');
  spot.addColorStop(1, 'rgba(215, 232, 255, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  // Cool directional shadow gradient on opposite side
  ctx.globalCompositeOperation = 'multiply';
  const sh = ctx.createLinearGradient(lx, 0, w - lx, h * 0.8);
  sh.addColorStop(0, 'rgba(255, 255, 255, 1)');
  sh.addColorStop(0.65, 'rgba(222, 228, 238, 0.92)');
  sh.addColorStop(1, 'rgba(150, 162, 182, 0.82)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 2) Architectural massing volume decomposition wireframe highlights
  const volumes = [
    {
      name: 'CORE TOWER',
      pts: [[0.18, 0.34], [0.25, 0.28], [0.25, 0.90], [0.18, 0.90]],
      tag: [0.20, 0.22],
    },
    {
      name: 'UPPER MASS',
      pts: [[0.26, 0.32], [0.415, 0.13], [0.64, 0.34], [0.64, 0.59], [0.415, 0.46], [0.26, 0.58]],
      tag: [0.43, 0.09],
    },
    {
      name: 'PODIUM BASE',
      pts: [[0.26, 0.58], [0.415, 0.46], [0.76, 0.65], [0.76, 0.84], [0.415, 0.84], [0.26, 0.84]],
      tag: [0.67, 0.56],
    },
  ];

  const activeVol = Math.floor((t * 0.42) % volumes.length);
  ctx.save();
  volumes.forEach((vol, idx) => {
    const isAct = idx === activeVol;
    ctx.beginPath();
    vol.pts.forEach(([u, v], i) => {
      const px = map.x(u);
      const py = map.y(v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = isAct ? 'rgba(130, 214, 255, 0.85)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = isAct ? 1.5 : 0.8;
    ctx.stroke();

    if (isAct) {
      ctx.fillStyle = 'rgba(130, 214, 255, 0.08)';
      ctx.fill();
      if (w > 260) {
        drawPill(ctx, map.x(vol.tag[0]), map.y(vol.tag[1]), vol.name, {
          align: 'center',
          fontSize: 8.5,
          accent: 'rgba(130, 214, 255, 0.6)',
        });
      }
    }
  });
  ctx.restore();

  drawBadge(ctx, `MASSING · SUN STUDY AZ ${az}°`, w, h, true);
}

// ---------------------------------------------------------------------------
// 7. ENGAWA — Traditional Japanese Veranda Threshold
// Gentle indoor-to-garden threshold light breeze & INNER ⇄ ENGAWA ⇄ GARDEN overlay
// ---------------------------------------------------------------------------
function drawEngawa(ctx, w, h, t, state) {
  ctx.fillStyle = '#1b1815';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
  const map = coverMapper(img, w, h);

  // Threshold focus 0 (Inner) <-> 1 (Garden)
  const focus = state.pointer.inside
    ? clamp(state.pointer.x)
    : 0.5 + 0.45 * Math.sin(t * 0.52);

  // 1) Gentle golden garden daylight breeze sweeping softly from right garden onto veranda floor
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const breezeShift = Math.sin(t * 0.7) * w * 0.05;
  const gLight = ctx.createLinearGradient(w + breezeShift, h * 0.25, w * 0.22 + breezeShift, h * 0.92);
  gLight.addColorStop(0, 'rgba(255, 240, 200, 0.24)');
  gLight.addColorStop(0.55, 'rgba(255, 232, 185, 0.10)');
  gLight.addColorStop(1, 'rgba(255, 232, 185, 0)');
  ctx.fillStyle = gLight;
  ctx.fillRect(0, 0, w, h);

  // Soft drifting breeze particles flowing horizontally across the engawa threshold
  for (let i = 0; i < 14; i++) {
    const px = w - ((t * (16 + (i % 4) * 5) + i * 47) % (w + 30)) + 15;
    const py = map.y(0.32 + (i % 5) * 0.11) + Math.sin(t * 1.1 + i * 1.3) * 6;
    const alpha = 0.22 + 0.28 * Math.sin(t * 1.4 + i);
    ctx.fillStyle = `rgba(255, 246, 220, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2) Spatial Threshold Zone Bracket Bar: INNER ⇄ ENGAWA ⇄ GARDEN
  const barY = 22;
  const z1 = w * 0.17;
  const z2 = w * 0.50;
  const z3 = w * 0.84;

  ctx.save();
  // Connecting threshold line
  ctx.strokeStyle = 'rgba(255, 246, 224, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(z1, barY);
  ctx.lineTo(z3, barY);
  ctx.stroke();

  // Sliding threshold marker dot
  const dotX = lerp(z1, z3, focus);
  ctx.beginPath();
  ctx.arc(dotX, barY, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 224, 150, 0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dotX, barY, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe5a3';
  ctx.fill();

  // Three spatial zone pills
  const compact = w < 290;
  drawPill(ctx, z1, barY, compact ? 'INNER' : 'INNER 室内', {
    align: 'center',
    fontSize: 8.5,
    accent: focus < 0.33 ? 'rgba(255, 224, 150, 0.7)' : undefined,
  });
  drawPill(ctx, z2, barY, compact ? 'ENGAWA' : '⇄ ENGAWA 縁側 ⇄', {
    align: 'center',
    fontSize: 8.5,
    accent: focus >= 0.33 && focus <= 0.67 ? 'rgba(255, 224, 150, 0.7)' : undefined,
  });
  drawPill(ctx, z3, barY, compact ? 'GARDEN' : 'GARDEN 庭院', {
    align: 'center',
    fontSize: 8.5,
    accent: focus > 0.67 ? 'rgba(255, 224, 150, 0.7)' : undefined,
  });

  // Subtle vertical dashed threshold guide on the veranda deck edge
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(dotX, barY + 11);
  ctx.lineTo(dotX, map.y(0.76));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  drawVignette(ctx, w, h, 0.24);
  drawBadge(ctx, 'ENGAWA · INNER ⇄ GREY SPACE ⇄ GARDEN', w, h, true);
}

// ---------------------------------------------------------------------------
// 8. ROUGHNESS MAP — Metallic Diamond Plate PBR Specular Comparator
// Interactive/animated split comparing Glossy (R=0.10) vs Matte (R=0.85)
// ---------------------------------------------------------------------------
function drawRoughnessMap(ctx, w, h, t, state) {
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });

  // Split position & animated light bar position
  const splitFrac = state.pointer.inside ? clamp(state.pointer.x, 0.16, 0.84) : 0.5;
  const splitX = w * splitFrac;
  const lightPos = 0.5 + 0.44 * Math.sin(t * 0.95);
  const lx = w * lightPos;

  // LEFT HALF: GLOSSY (R = 0.10) — sharp tight specular highlight + high micro-contrast
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();

  // Slightly deeper base contrast for glossy metal
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(205, 214, 226, 0.84)';
  ctx.fillRect(0, 0, splitX, h);

  // Tight, intense specular light bar sweeping across the glossy side
  ctx.globalCompositeOperation = 'screen';
  const specW = w * 0.11;
  const gGloss = ctx.createLinearGradient(lx - specW, 0, lx + specW, h * 0.35);
  gGloss.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gGloss.addColorStop(0.42, 'rgba(220, 238, 255, 0.35)');
  gGloss.addColorStop(0.5, 'rgba(255, 255, 255, 0.82)');
  gGloss.addColorStop(0.58, 'rgba(220, 238, 255, 0.35)');
  gGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gGloss;
  ctx.fillRect(0, 0, splitX, h);
  ctx.restore();

  // RIGHT HALF: MATTE (R = 0.85) — wide diffused lambertian scatter, zero sharp glare
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();

  // Soft powdery matte veil reducing crisp specular peaks
  ctx.fillStyle = 'rgba(135, 142, 150, 0.24)';
  ctx.fillRect(splitX, 0, w - splitX, h);

  // Broad, gentle scattered diffuse glow
  ctx.globalCompositeOperation = 'screen';
  const diffW = w * 0.55;
  const gMatte = ctx.createLinearGradient(lx - diffW, 0, lx + diffW, h * 0.25);
  gMatte.addColorStop(0, 'rgba(240, 244, 250, 0)');
  gMatte.addColorStop(0.5, 'rgba(240, 244, 250, 0.16)');
  gMatte.addColorStop(1, 'rgba(240, 244, 250, 0)');
  ctx.fillStyle = gMatte;
  ctx.fillRect(splitX, 0, w - splitX, h);
  ctx.restore();

  // Crisp vertical divider with specular-lobe handle
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, h);
  ctx.stroke();

  // Center knob
  const cy = h * 0.5;
  ctx.beginPath();
  ctx.arc(splitX, cy, 9, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18, 20, 24, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 9px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('↔', splitX, cy + 0.5);

  // Top comparison pills
  drawPill(ctx, clamp(splitX - 10, 82, w - 10), 20, 'R = 0.10 GLOSSY', {
    align: 'right',
    fontSize: 8.5,
    accent: 'rgba(160, 215, 255, 0.65)',
  });
  drawPill(ctx, clamp(splitX + 10, 10, w - 82), 20, 'R = 0.85 MATTE', {
    align: 'left',
    fontSize: 8.5,
  });
  ctx.restore();

  drawBadge(ctx, 'PBR ROUGHNESS · SPECULAR LOBE', w, h, true);
}

// ---------------------------------------------------------------------------
// 9. NORMAL MAP — Classic (a) UV Normal Map + (b) High / (c) Low / (d) Normal-Mapped
// Orbiting point light + live tangent-space XYZ->RGB normal vector inspector in top-right!
// ---------------------------------------------------------------------------
function drawNormalMap(ctx, w, h, t, state) {
  // Exact deep navy-to-burgundy studio gradient matching the reference image
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a315e');
  bg.addColorStop(0.42, '#0c2f57');
  bg.addColorStop(0.56, '#481b23');
  bg.addColorStop(1, '#4c1c23');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  const rect = containRect(img, 4, 4, w - 8, h - 10);
  if (img) {
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  }

  // Orbiting point light around head (d) (or steered by pointer)
  const angle = state.pointer.inside
    ? Math.atan2(state.pointer.y - 0.65, state.pointer.x - 0.5)
    : t * 1.15;
  const lxDir = Math.cos(angle);
  const lyDir = Math.sin(angle);

  // Position of head (b), (c), (d) centers in the reference image
  const headB = { x: rect.x + rect.w * 0.155, y: rect.y + rect.h * 0.66 };
  const headC = { x: rect.x + rect.w * 0.495, y: rect.y + rect.h * 0.66 };
  const headD = { x: rect.x + rect.w * 0.825, y: rect.y + rect.h * 0.66 };
  const headR = rect.w * 0.145;

  // 1) Cast shifting dynamic specular highlight across (b), (c), (d) from the orbiting light
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  [headB, headC, headD].forEach((hd, idx) => {
    const sx = hd.x + lxDir * headR * 0.42;
    const sy = hd.y + lyDir * headR * 0.35;
    const intensity = idx === 1 ? 0.16 : 0.28; // (c) flat faceted vs (b)/(d) crisp normal shading
    const rg = ctx.createRadialGradient(sx, sy, 1, sx, sy, headR * 0.88);
    rg.addColorStop(0, `rgba(255, 248, 224, ${intensity})`);
    rg.addColorStop(0.55, `rgba(180, 215, 255, ${intensity * 0.32})`);
    rg.addColorStop(1, 'rgba(180, 215, 255, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(hd.x, hd.y, headR * 1.05, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // 2) Orbiting Point Light icon around head (d)
  const orbitR = headR * 1.08;
  const lightX = headD.x + lxDir * orbitR;
  const lightY = headD.y + lyDir * orbitR * 0.72;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 232, 165, 0.28)';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(headD.x, headD.y, orbitR, orbitR * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const lg = ctx.createRadialGradient(lightX, lightY, 1, lightX, lightY, 12);
  lg.addColorStop(0, 'rgba(255, 252, 225, 0.96)');
  lg.addColorStop(0.45, 'rgba(255, 220, 120, 0.45)');
  lg.addColorStop(1, 'rgba(255, 220, 120, 0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(lightX, lightY, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(lightX, lightY, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#fff9d6';
  ctx.fill();

  // 3) Animated tangent-data flow curve from (a) UV Normal Map -> (d) Result
  const mapA = { x: rect.x + rect.w * 0.32, y: rect.y + rect.h * 0.25 };
  ctx.strokeStyle = 'rgba(128, 225, 255, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -t * 24;
  ctx.beginPath();
  ctx.moveTo(mapA.x, mapA.y);
  ctx.quadraticCurveTo(rect.x + rect.w * 0.62, rect.y + rect.h * 0.34, headD.x, headD.y - headR * 0.9);
  ctx.stroke();
  ctx.setLineDash([]);

  // 4) Live XYZ -> RGB Tangent-Space Normal Inspector in the open top-right navy area!
  const nx = Math.round(lerp(128, 255, (lxDir + 1) * 0.5));
  const ny = Math.round(lerp(128, 255, (lyDir + 1) * 0.5));
  const nz = Math.round(lerp(195, 255, 0.5 + 0.5 * Math.sin(t * 1.15)));
  if (w > 240) {
    const boxW = Math.min(114, rect.w * 0.44);
    const boxH = Math.min(54, rect.h * 0.26);
    const bx = rect.x + rect.w * 0.52;
    const by = rect.y + rect.h * 0.08;

    roundRect(ctx, bx, by, boxW, boxH, 6);
    ctx.fillStyle = 'rgba(8, 22, 44, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(128, 196, 255, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Mini RGB normal sphere preview
    const sr = Math.min(14, boxH * 0.32);
    const scx = bx + sr + 10;
    const scy = by + boxH * 0.5;
    const sg = ctx.createRadialGradient(
      scx + lxDir * sr * 0.35,
      scy + lyDir * sr * 0.35,
      1,
      scx,
      scy,
      sr
    );
    sg.addColorStop(0, `rgb(${nx}, ${ny}, ${nz})`);
    sg.addColorStop(0.6, 'rgb(128, 128, 255)');
    sg.addColorStop(1, 'rgb(68, 60, 165)');
    ctx.beginPath();
    ctx.arc(scx, scy, sr, 0, Math.PI * 2);
    ctx.fillStyle = sg;
    ctx.fill();

    // Tangent normal arrow
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.lineTo(scx + lxDir * sr * 0.85, scy + lyDir * sr * 0.85);
    ctx.stroke();

    // Readout text
    const tx = scx + sr + 8;
    ctx.fillStyle = 'rgba(180, 224, 255, 0.92)';
    ctx.font = '600 8px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('XYZ → RGB', tx, by + boxH * 0.33);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillText(`${nx},${ny},${nz}`, tx, by + boxH * 0.68);
  }
  ctx.restore();

  drawBadge(ctx, 'NORMAL MAP · (a)+(c) → (d)', w, h, true);
}

// ---------------------------------------------------------------------------
// 10. GLOBAL ILLUMINATION — Iconic Cornell Box
// Animated bounce-light ray paths: Direct -> Red/Green Wall -> Color Bleed onto boxes
// ---------------------------------------------------------------------------
function drawGlobalIllumination(ctx, w, h, t, state) {
  ctx.fillStyle = '#0e0d0b';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  const pad = 6;
  const rect = containRect(img, pad, pad, w - pad * 2, h - pad * 2);

  if (img) {
    ctx.save();
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
    ctx.clip();
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);

    const pt = (u, v) => ({ x: rect.x + u * rect.w, y: rect.y + v * rect.h });
    const emitter = pt(0.50, 0.14);

    // Ray 1: Direct -> Red Left Wall -> Tall White Box left face (Red Color Bleed)
    const redHit = pt(0.14, 0.44);
    const tallBoxHit = pt(0.28, 0.56);

    // Ray 2: Direct -> Green Right Wall -> Short White Box right face (Green Color Bleed)
    const greenHit = pt(0.86, 0.52);
    const shortBoxHit = pt(0.74, 0.72);

    // Cycle 0..1 (or interactive scrub via pointer.x)
    const cyc = state.pointer.inside ? clamp(state.pointer.x) : (t * 0.42) % 1;

    const drawBouncePath = (p0, p1, p2, bounceColor, glowRgba, phaseShift) => {
      const p = (cyc + phaseShift) % 1;
      const seg1 = clamp(p / 0.45);
      const seg2 = clamp((p - 0.45) / 0.45);

      // Subtle dashed full guide path
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Active direct ray (white)
      const c1x = lerp(p0.x, p1.x, seg1);
      const c1y = lerp(p0.y, p1.y, seg1);
      ctx.strokeStyle = 'rgba(255, 250, 234, 0.88)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(c1x, c1y);
      ctx.stroke();

      // Active indirect bounce ray (tinted by wall albedo!)
      if (seg2 > 0) {
        const c2x = lerp(p1.x, p2.x, seg2);
        const c2y = lerp(p1.y, p2.y, seg2);
        ctx.strokeStyle = bounceColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(c2x, c2y);
        ctx.stroke();

        // Moving colored photon bead
        ctx.beginPath();
        ctx.arc(c2x, c2y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = bounceColor;
        ctx.fill();
      } else {
        // Moving white direct photon bead
        ctx.beginPath();
        ctx.arc(c1x, c1y, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#fffbe6';
        ctx.fill();
      }

      // Soft color-bleed bloom on target box face when bounce arrives
      const bleedStrength = smoothstep(0.65, 0.96, p) * (1 - smoothstep(0.95, 1.0, p));
      if (bleedStrength > 0.02 || seg2 > 0.75) {
        const s = Math.max(bleedStrength, 0.35);
        ctx.globalCompositeOperation = 'screen';
        const g = ctx.createRadialGradient(p2.x, p2.y, 1, p2.x, p2.y, rect.w * 0.16);
        g.addColorStop(0, glowRgba(0.55 * s));
        g.addColorStop(1, glowRgba(0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, rect.w * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Wall bounce node ring
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = bounceColor;
      ctx.fill();
      ctx.restore();
    };

    drawBouncePath(
      emitter,
      redHit,
      tallBoxHit,
      'rgba(255, 112, 92, 0.92)',
      (a) => `rgba(255, 86, 64, ${a})`,
      0
    );
    drawBouncePath(
      emitter,
      greenHit,
      shortBoxHit,
      'rgba(124, 224, 128, 0.92)',
      (a) => `rgba(96, 214, 108, ${a})`,
      0.5
    );
    ctx.restore();

    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Side-margin GI legend when in wider drawer view
  if (rect.x > 66) {
    drawPill(ctx, rect.x - 10, rect.y + rect.h * 0.28, '1· DIRECT', { align: 'right', fontSize: 8.5 });
    drawPill(ctx, rect.x - 10, rect.y + rect.h * 0.46, '2· RED BOUNCE', {
      align: 'right',
      fontSize: 8.5,
      accent: 'rgba(255, 112, 92, 0.6)',
    });
    drawPill(ctx, rect.x - 10, rect.y + rect.h * 0.64, '3· COLOR BLEED', {
      align: 'right',
      fontSize: 8.5,
      accent: 'rgba(124, 224, 128, 0.6)',
    });
  }

  drawBadge(ctx, 'GI · CORNELL BOX COLOR BLEED', w, h, true);
}

// ---------------------------------------------------------------------------
// 11. TERRAZZO & MICROCEMENT — Geometric Terrazzo Entryway Floor
// Grazing sheen sweep revealing mineral aggregate chips vs seamless matte cement
// ---------------------------------------------------------------------------
function drawTerrazzoMicrocement(ctx, w, h, t, state) {
  ctx.fillStyle = '#1b1a18';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
  const map = coverMapper(img, w, h);

  const sweep = state.pointer.inside
    ? clamp(state.pointer.x)
    : 0.5 + 0.45 * Math.sin(t * 0.62);

  // 1) Smooth diagonal grazing sheen sweep gliding across the polished terrazzo wedges
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const sx = lerp(-w * 0.1, w * 1.1, sweep);
  const bandW = w * 0.24;
  const gSheen = ctx.createLinearGradient(sx - bandW, h * 0.25, sx + bandW, h * 0.95);
  gSheen.addColorStop(0, 'rgba(255, 248, 232, 0)');
  gSheen.addColorStop(0.45, 'rgba(255, 248, 232, 0.16)');
  gSheen.addColorStop(0.52, 'rgba(255, 252, 244, 0.28)');
  gSheen.addColorStop(0.60, 'rgba(255, 248, 232, 0.14)');
  gSheen.addColorStop(1, 'rgba(255, 248, 232, 0)');
  ctx.fillStyle = gSheen;
  ctx.fillRect(0, h * 0.22, w, h * 0.78);

  // Subtle mineral aggregate micro-glints sparkling as the sheen passes over the terrazzo wedges
  for (let i = 0; i < 22; i++) {
    const u = 0.16 + ((i * 0.173) % 0.72);
    const v = 0.42 + ((i * 0.219) % 0.48);
    const px = map.x(u);
    const py = map.y(v);
    const dist = Math.abs(px - sx) / (w * 0.15);
    const glint = clamp(1 - dist);
    if (glint <= 0.08) continue;

    ctx.fillStyle = `rgba(255, 250, 235, ${0.72 * glint})`;
    ctx.beginPath();
    ctx.arc(px, py, 1.3 + glint * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2) Architectural material inspection loupe comparing Terrazzo Aggregate vs Matte Slate Cement
  const loupeX = lerp(map.x(0.32), map.x(0.72), sweep);
  const loupeY = map.y(0.68);
  const loupeR = Math.min(24, Math.min(w, h) * 0.12);
  const isTerrazzo = Math.abs(sweep - 0.5) < 0.24 || sweep < 0.28;

  ctx.save();
  ctx.beginPath();
  ctx.arc(loupeX, loupeY, loupeR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Crosshair ticks inside loupe
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.45)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(loupeX - loupeR - 4, loupeY);
  ctx.lineTo(loupeX - loupeR + 4, loupeY);
  ctx.moveTo(loupeX + loupeR - 4, loupeY);
  ctx.lineTo(loupeX + loupeR + 4, loupeY);
  ctx.stroke();

  if (w > 250) {
    drawPill(
      ctx,
      loupeX,
      loupeY - loupeR - 11,
      isTerrazzo ? 'TERRAZZO · AGGREGATE' : 'MICROCEMENT · MATTE',
      {
        align: 'center',
        fontSize: 8.5,
        accent: 'rgba(255, 232, 180, 0.55)',
      }
    );
  }
  ctx.restore();

  drawVignette(ctx, w, h, 0.22);
  drawBadge(ctx, 'TERRAZZO & MICROCEMENT · SHEEN', w, h, true);
}

// ---------------------------------------------------------------------------
// 12. KARESANSUI — Ryoan-ji Zen Dry Stone Garden
// Serene meditative gravel ripple rings flowing around the real moss stone islands
// ---------------------------------------------------------------------------
function drawKaresansui(ctx, w, h, t, state) {
  ctx.fillStyle = '#1b1d1b';
  ctx.fillRect(0, 0, w, h);

  const img = state.img;
  if (img) drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover' });
  const map = coverMapper(img, w, h);

  // Real moss-ringed stone island coordinates in karesansui.webp
  const stones = [
    { u: 0.665, v: 0.815, ru: 0.165, rv: 0.085, rings: 3 }, // Large foreground stone island
    { u: 0.398, v: 0.635, ru: 0.058, rv: 0.028, rings: 2 }, // Midground left stone
    { u: 0.585, v: 0.638, ru: 0.056, rv: 0.024, rings: 2 }, // Midground right stone
  ];

  // Clip animated gravel ripples strictly to the raked white gravel sea (below the earthen wall)
  const gravelTop = map.y(0.545);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, gravelTop, w, h - gravelTop);
  ctx.clip();

  // 1) Gentle horizontal meditative raked-sand wave shimmer
  const waveCount = 7;
  for (let i = 0; i < waveCount; i++) {
    const f = i / (waveCount - 1);
    const wy = lerp(gravelTop + 10, h - 8, f);
    const phase = t * 0.55 + i * 0.9;
    const alpha = 0.08 + 0.07 * Math.sin(phase);

    ctx.strokeStyle = `rgba(255, 253, 248, ${alpha})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 14) {
      const yOff = Math.sin(x * 0.022 - t * 0.8 + i) * 1.6;
      if (x === 0) ctx.moveTo(x, wy + yOff);
      else ctx.lineTo(x, wy + yOff);
    }
    ctx.stroke();
  }

  // 2) Serene concentric meditative ripple rings expanding gently around each moss stone island
  stones.forEach((st, sIdx) => {
    const cx = map.x(st.u);
    const cy = map.y(st.v);
    const baseRx = map.rx(st.ru);
    const baseRy = map.ry(st.rv);

    for (let r = 0; r < st.rings; r++) {
      const p = (t * 0.18 + r / st.rings + sIdx * 0.27) % 1;
      const expand = 1 + p * 0.62;
      const fade = Math.sin(p * Math.PI);

      ctx.strokeStyle = `rgba(255, 254, 250, ${0.42 * fade})`;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(cx, cy, baseRx * expand, baseRy * expand, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  // 3) Interactive tranquil zen ripple when pointer hovers over the gravel sea
  if (state.pointer.inside) {
    const px = state.pointer.x * w;
    const py = clamp(state.pointer.y * h, gravelTop + 8, h - 8);
    const rp = (t * 0.55) % 1;
    const fade = 1 - easeOutCubic(rp);
    ctx.strokeStyle = `rgba(255, 253, 246, ${0.48 * fade})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(px, py, 8 + rp * 42, 3 + rp * 15, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle tranquil sunlight breath over the garden
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const breath = 0.5 + 0.5 * Math.sin(t * 0.45);
  const gSun = ctx.createLinearGradient(0, 0, w, h * 0.7);
  gSun.addColorStop(0, `rgba(255, 248, 228, ${0.06 + 0.05 * breath})`);
  gSun.addColorStop(1, 'rgba(255, 248, 228, 0)');
  ctx.fillStyle = gSun;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  drawBadge(ctx, 'KARESANSUI · MA (間) VOID', w, h, true);
}

export const DEMOS = {
  'exposed-concrete': drawExposedConcrete,
  'brutalism': drawBrutalism,
  'brise-soleil': drawBriseSoleil,
  'double-height': drawDoubleHeight,
  'exploded-axonometric': drawExplodedAxonometric,
  'massing': drawMassing,
  'engawa': drawEngawa,
  'roughness-map': drawRoughnessMap,
  'normal-map': drawNormalMap,
  'global-illumination': drawGlobalIllumination,
  'terrazzo-microcement': drawTerrazzoMicrocement,
  'karesansui': drawKaresansui,
};
