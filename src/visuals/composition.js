// 60fps Canvas live visual demos for the `composition` category (10 terms).
// Every demo uses its real reference image (`state.img`) as the living base and
// aligns animated optical/editorial analysis graphics 1-to-1 with the photo's actual subject.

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

// Draw image with cover/contain and return exact normalized (0..1) -> canvas coordinate mapper.
function drawMappedImage(ctx, img, w, h, opts = {}) {
  const fit = opts.fit || 'cover';
  const alignX = opts.alignX ?? 0.5;
  const alignY = opts.alignY ?? 0.5;
  const zoom = opts.zoom ?? 1;
  const panX = opts.panX ?? 0;
  const panY = opts.panY ?? 0;

  if (!img || !img.naturalWidth || !img.naturalHeight) {
    return {
      rx: 0, ry: 0, rw: w, rh: h,
      mx: (nx) => nx * w,
      my: (ny) => ny * h,
      ms: (n) => n * Math.min(w, h),
    };
  }

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const srcRatio = iw / ih;
  const dstRatio = w / h;

  if (fit === 'contain') {
    let rw = w, rh = h, rx = 0, ry = 0;
    if (srcRatio > dstRatio) {
      rh = w / srcRatio;
      ry = (h - rh) / 2;
    } else {
      rw = h * srcRatio;
      rx = (w - rw) / 2;
    }
    const zw = rw * zoom;
    const zh = rh * zoom;
    const zx = rx - (zw - rw) / 2 + panX;
    const zy = ry - (zh - rh) / 2 + panY;
    ctx.drawImage(img, 0, 0, iw, ih, zx, zy, zw, zh);
    return {
      rx: zx, ry: zy, rw: zw, rh: zh,
      mx: (nx) => zx + nx * zw,
      my: (ny) => zy + ny * zh,
      ms: (n) => n * Math.min(zw, zh),
    };
  }

  // Cover mode
  let csx = 0, csy = 0, csw = iw, csh = ih;
  if (srcRatio > dstRatio) {
    csw = ih * dstRatio;
    csx = (iw - csw) * alignX;
  } else {
    csh = iw / dstRatio;
    csy = (ih - csh) * alignY;
  }

  // Apply zoom/pan around center
  const zcsw = csw / zoom;
  const zcsh = csh / zoom;
  const zcsx = clamp(csx + (csw - zcsw) / 2 - (panX / w) * zcsw, 0, Math.max(0, iw - zcsw));
  const zcsy = clamp(csy + (csh - zcsh) / 2 - (panY / h) * zcsh, 0, Math.max(0, ih - zcsh));

  ctx.drawImage(img, zcsx, zcsy, zcsw, zcsh, 0, 0, w, h);

  return {
    rx: 0, ry: 0, rw: w, rh: h,
    mx: (nx) => ((nx * iw - zcsx) / zcsw) * w,
    my: (ny) => ((ny * ih - zcsy) / zcsh) * h,
    ms: (n) => n * (w / (zcsw / iw)),
  };
}

// Draw crisp L-shaped corner brackets around a rectangle
function drawBrackets(ctx, x, y, bw, bh, len, color, lw = 1.5) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'square';
  ctx.beginPath();
  // TL
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  // TR
  ctx.moveTo(x + bw - len, y); ctx.lineTo(x + bw, y); ctx.lineTo(x + bw, y + len);
  // BL
  ctx.moveTo(x, y + bh - len); ctx.lineTo(x, y + bh); ctx.lineTo(x + len, y + bh);
  // BR
  ctx.moveTo(x + bw - len, y + bh); ctx.lineTo(x + bw, y + bh); ctx.lineTo(x + bw, y + bh - len);
  ctx.stroke();
  ctx.restore();
}

// Draw an animated 7-blade camera aperture iris
function drawApertureIris(ctx, cx, cy, r, openness, color = 'rgba(245,242,235,0.9)') {
  ctx.save();
  ctx.translate(cx, cy);
  const blades = 7;
  const innerR = lerp(r * 0.22, r * 0.72, clamp(openness));

  // Outer housing ring
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18, 17, 15, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Clip to inside ring and draw blades
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const rot = lerp(0.55, 0.08, clamp(openness));
  for (let i = 0; i < blades; i++) {
    const a1 = (i / blades) * Math.PI * 2 + rot;
    const a2 = ((i + 1) / blades) * Math.PI * 2 + rot;
    const x1 = Math.cos(a1) * innerR;
    const y1 = Math.sin(a1) * innerR;
    const tx = x1 + Math.cos(a1 + Math.PI * 0.48) * r * 1.4;
    const ty = y1 + Math.sin(a1 + Math.PI * 0.48) * r * 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    // Subtle blade polygon edge
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(Math.cos(a2) * innerR, Math.sin(a2) * innerR);
    ctx.strokeStyle = 'rgba(242, 193, 78, 0.85)';
    ctx.stroke();
    ctx.strokeStyle = color;
  }
  ctx.restore();
  ctx.restore();
}

// Draw a soft polygon/circle bokeh disc (n = 7 for heptagonal aperture at stopped-down f-stops)
function drawBokehDisc(ctx, x, y, r, color, alpha, polyBlend = 0, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;

  const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  grad.addColorStop(0, color.replace('ALPHA', '0.55'));
  grad.addColorStop(0.74, color.replace('ALPHA', '0.32'));
  grad.addColorStop(0.92, color.replace('ALPHA', '0.68'));
  grad.addColorStop(1, color.replace('ALPHA', '0'));

  ctx.fillStyle = grad;
  ctx.beginPath();
  if (polyBlend < 0.05) {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
  } else {
    const sides = 7;
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const sector = Math.PI / sides;
      const local = ((a % (2 * sector)) + 2 * sector) % (2 * sector) - sector;
      const polyR = r * (Math.cos(sector) / Math.cos(local));
      const rr = lerp(r, polyR, polyBlend);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

// Minimal editorial pill tag (for top-left / top-right HUD callouts)
function drawPill(ctx, x, y, text, opts = {}) {
  const dark = opts.dark ?? true;
  const accent = opts.accent || null;
  const align = opts.align || 'left';
  ctx.save();
  ctx.font = opts.font || '600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const tw = ctx.measureText(text).width;
  const dotSpace = accent ? 10 : 0;
  const padX = 7;
  const ph = 18;
  const pw = tw + padX * 2 + dotSpace;
  const px = align === 'right' ? x - pw : align === 'center' ? x - pw / 2 : x;

  roundRect(ctx, px, y, pw, ph, 5);
  ctx.fillStyle = dark ? 'rgba(18, 17, 15, 0.74)' : 'rgba(246, 243, 236, 0.90)';
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(28, 26, 23, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (accent) {
    ctx.beginPath();
    ctx.arc(px + padX + 3, y + ph / 2, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  }

  ctx.fillStyle = dark ? 'rgba(246, 243, 236, 0.92)' : 'rgba(28, 26, 23, 0.84)';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + padX + dotSpace, y + ph / 2 + 0.5);
  ctx.restore();
}

export const DEMOS = {
  // 1. SHALLOW DEPTH OF FIELD — Black-eyed Susan flower (focus on flower heart 0.23, 0.43)
  'shallow-depth-of-field': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#14120e';
    ctx.fillRect(0, 0, w, h);

    // Aperture sweep: 0 = f/1.4 (ultra shallow), 1 = f/11 (deeper DoF)
    const rawPhase = state.pointer.inside
      ? clamp(state.pointer.x)
      : 0.5 - 0.5 * Math.cos(t * 0.95);
    const sweep = easeInOutCubic(rawPhase);
    const fStop = lerp(1.4, 11.0, sweep);
    const blurAmt = lerp(7.5, 0.0, smoothstep(0, 0.85, sweep));

    // Draw base sharp image first — calibrated to Austin Kirk's f/2 pencil tip macro (SD4)
    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'cover' });
    const fx = map.mx(0.245);
    const fy = map.my(0.625);
    const focusR = Math.min(w, h) * lerp(0.18, 0.48, sweep);

    // Subtle peripheral optical blur reinforcement when opening wider than native f/2 -> f/1.4
    if (state.img && blurAmt > 0.35) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.arc(fx, fy, focusR, 0, Math.PI * 2, true);
      ctx.clip('evenodd');
      ctx.filter = `blur(${(blurAmt * 0.55).toFixed(1)}px)`;
      drawMappedImage(ctx, state.img, w, h, { fit: 'cover' });
      ctx.filter = 'none';
      ctx.restore();

      // Soft optical transition ring around the sharp pencil tip focal plane
      const feather = ctx.createRadialGradient(fx, fy, focusR * 0.72, fx, fy, focusR * 1.28);
      feather.addColorStop(0, 'rgba(255, 226, 120, 0)');
      feather.addColorStop(0.55, `rgba(255, 214, 90, ${(0.07 * (1 - sweep)).toFixed(3)})`);
      feather.addColorStop(1, 'rgba(18, 14, 6, 0.20)');
      ctx.fillStyle = feather;
      ctx.fillRect(0, 0, w, h);
    }

    // Crisp cinema focus-plane reticle locked onto the sharp foreground pencil tip
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    const retR = Math.min(w, h) * (compact ? 0.12 : 0.105);
    ctx.save();
    // Subtle outer DoF boundary dashed ring
    ctx.beginPath();
    ctx.arc(fx, fy, focusR, 0, Math.PI * 2);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = `rgba(255, 232, 160, ${(0.45 * (1 - sweep * 0.65)).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Active AF lock brackets on pencil tip
    const bSize = retR * 2;
    drawBrackets(
      ctx,
      fx - retR,
      fy - retR,
      bSize,
      bSize,
      Math.max(7, retR * 0.36),
      `rgba(255, 214, 88, ${(0.75 + 0.25 * pulse).toFixed(2)})`,
      1.6
    );

    // Center focus crosshair dot
    ctx.beginPath();
    ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd658';
    ctx.fill();

    // Subtle focal distance tag above-right of reticle (never collides with bottom edge)
    if (!compact) {
      drawPill(ctx, fx + retR + 8, fy - retR - 4, 'FOCUS 0.25m', { dark: true, accent: '#ffd658' });
    }
    ctx.restore();

    // Top-left live aperture iris widget
    const irisR = compact ? 13 : 16;
    drawApertureIris(ctx, 12 + irisR, 12 + irisR, irisR, 1 - sweep);

    // Top-right optical DoF range gauge (Near -> Subject -> Far)
    if (!compact) {
      const gw = 122, gh = 28;
      const gx = w - gw - 10, gy = 10;
      roundRect(ctx, gx, gy, gw, gh, 6);
      ctx.fillStyle = 'rgba(18, 17, 15, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const barX = gx + 10, barY = gy + 16, barW = gw - 20;
      // Rail
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(barX, barY);
      ctx.lineTo(barX + barW, barY);
      ctx.stroke();

      // Active DoF zone width grows as f-stop stops down
      const subjX = barX + barW * 0.34;
      const dofHalf = lerp(barW * 0.06, barW * 0.34, sweep);
      const zLeft = Math.max(barX, subjX - dofHalf * 0.75);
      const zRight = Math.min(barX + barW, subjX + dofHalf * 1.4);
      ctx.fillStyle = 'rgba(255, 214, 88, 0.34)';
      ctx.fillRect(zLeft, barY - 4, zRight - zLeft, 8);
      ctx.strokeStyle = '#ffd658';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(zLeft, barY);
      ctx.lineTo(zRight, barY);
      ctx.stroke();

      // Subject pin
      ctx.beginPath();
      ctx.arc(subjX, barY, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();

      ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(245,242,235,0.72)';
      ctx.textBaseline = 'top';
      ctx.fillText('NEAR', barX, gy + 4);
      ctx.textAlign = 'right';
      ctx.fillText('∞ FAR', barX + barW, gy + 4);
      ctx.textAlign = 'left';
    }

    const modeLabel = fStop < 3.2 ? 'Shallow DoF' : fStop < 7.0 ? 'Mid DoF' : 'Deep DoF';
    drawBadge(ctx, `f/${fStop.toFixed(1)} · ${modeLabel}`, w, h, true);
  },

  // The portrait and the grid share a frame: never project thirds across the side margins.
  'rule-of-thirds': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#171919'; ctx.fillRect(0, 0, w, h);
    const m = drawMappedImage(ctx, state.img, w, h, { fit: 'contain' });
    const u = state.pointer.inside ? state.pointer.x : .5 - .5 * Math.cos(t * 1.45);
    ctx.save();
    ctx.globalAlpha = smoothstep(0, .55, u);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffe5a8';
    ctx.beginPath();
    for (const f of [1/3, 2/3]) {
      ctx.moveTo(m.mx(f), m.ry); ctx.lineTo(m.mx(f), m.my(1));
      ctx.moveTo(m.rx, m.my(f)); ctx.lineTo(m.mx(1), m.my(f));
    }
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(m.mx(1/3), m.my(1/3), m.ms(.09 * (1.2-u*.35)), 0, Math.PI*2); ctx.stroke();
    ctx.restore();
  },

  // Change the crop, not the artwork. The diagonal gap between the two birds is the subject.
  'negative-space': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#242421'; ctx.fillRect(0, 0, w, h);
    const img = state.img;
    if (!img?.naturalWidth) return;
    const u = state.pointer.inside ? state.pointer.x : .5 - .5 * Math.cos(t * 1.2);
    const crop = 1 - .43 * u;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const rw = Math.min(w, h * iw / ih / crop), rh = rw * ih / iw * crop;
    ctx.drawImage(img, 0, ih * (1-crop) * .49, iw, ih * crop, (w-rw)/2, (h-rh)/2, rw, rh);
  },

  // 4. SAFE AREA — Official 9:16 TikTok safe area template (720x1280) with live danger-zone pulse & subtitle test
  'safe-area': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#121316';
    ctx.fillRect(0, 0, w, h);

    // 1939 RCA 2F21 broadcast safe-area & overscan calibration test card (4:3, PD-US-no notice)
    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'contain' });
    const cardL = map.mx(0);
    const cardR = map.mx(1);
    const cardT = map.my(0);
    const cardB = map.my(1);
    const cardW = cardR - cardL;
    const cardH = cardB - cardT;

    // Broadcast SMPTE standard safe zones: Action Safe = 90% (5% inset), Title Safe = 80% (10% inset)
    const actL = cardL + cardW * 0.05;
    const actT = cardT + cardH * 0.05;
    const actW = cardW * 0.90;
    const actH = cardH * 0.90;

    const titL = cardL + cardW * 0.10;
    const titT = cardT + cardH * 0.10;
    const titW = cardW * 0.80;
    const titH = cardH * 0.80;

    const dangerPulse = 0.5 + 0.5 * Math.sin(t * 3.0);

    ctx.save();
    // Subtle pulsing crimson overscan danger border (outer 5% frame margin)
    ctx.fillStyle = `rgba(220, 48, 68, ${(0.18 + 0.16 * dangerPulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.rect(cardL, cardT, cardW, cardH);
    ctx.rect(actL, actT, actW, actH);
    ctx.fill('evenodd');

    // Amber 90% Action Safe frame
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.92)';
    ctx.lineWidth = compact ? 1.2 : 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(actL, actT, actW, actH);

    // Emerald 80% Title Safe frame
    ctx.strokeStyle = '#18b87a';
    ctx.lineWidth = compact ? 1.6 : 2.0;
    ctx.setLineDash([6, 3]);
    ctx.lineDashOffset = -t * 16;
    ctx.strokeRect(titL, titT, titW, titH);
    ctx.setLineDash([]);

    // Animated sample subtitle pill testing Title Safe (80%) vs Overscan Danger boundary
    const testCycle = (t % 4.6) / 4.6;
    const dip = smoothstep(0.58, 0.72, testCycle) * (1 - smoothstep(0.82, 0.94, testCycle));
    const subY = state.pointer.inside
      ? clamp(state.pointer.y * h, cardT + 14, cardT + cardH - 14)
      : lerp(titT + titH - cardH * 0.08, cardT + cardH - cardH * 0.04, dip);
    const subX = cardL + cardW * 0.5;
    const isSafe = subY > titT + 8 && subY < titT + titH - 8;

    const pillW = Math.max(82, titW * 0.56);
    const pillH = compact ? 15 : 19;
    roundRect(ctx, subX - pillW / 2, subY - pillH / 2, pillW, pillH, 4);
    ctx.fillStyle = isSafe ? 'rgba(24, 184, 122, 0.94)' : 'rgba(225, 52, 68, 0.95)';
    ctx.fill();

    ctx.font = `700 ${compact ? 7.5 : 9}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isSafe ? '✓ TITLE SAFE 80%' : '✕ OVERSCAN CLIP', subX, subY + 0.5);
    ctx.textAlign = 'left';

    if (!compact) {
      drawPill(ctx, titL + 6, titT + 12, 'TITLE 80%', { dark: true, accent: '#18b87a' });
      drawPill(ctx, actL + actW - 6, actT + 12, 'ACTION 90%', { dark: true, accent: '#f59e0b', align: 'right' });
    }
    ctx.restore();

    drawBadge(ctx, isSafe ? 'SAFE AREA · 80% / 90% ✓' : 'SAFE AREA · ✕ OVERSCAN', w, h, true);
  },

  // 5. LEADING LINES — High-contrast B&W tunnel converging on walking figure at (0.655, 0.70)
  'leading-lines': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#0c0d0f';
    ctx.fillRect(0, 0, w, h);

    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'cover' });

    // Calibrated vanishing point at the center of the Fontainebleau woodland path
    const vpx = map.mx(0.515);
    const vpy = map.my(0.525);

    // Leading lines following the real forest path edges & canopy tree trunks
    const rays = [
      { sx: map.mx(0.14), sy: map.my(1.0), ex: vpx - 18, ey: vpy + 12, weight: 1.3 },
      { sx: map.mx(0.32), sy: map.my(1.0), ex: vpx - 6, ey: vpy + 10, weight: 1.4 },
      { sx: map.mx(0.72), sy: map.my(1.0), ex: vpx + 6, ey: vpy + 10, weight: 1.4 },
      { sx: map.mx(0.90), sy: map.my(1.0), ex: vpx + 18, ey: vpy + 12, weight: 1.3 },
      { sx: map.mx(0.08), sy: map.my(0.30), ex: vpx - 22, ey: vpy - 4, weight: 0.75 },
      { sx: map.mx(0.92), sy: map.my(0.30), ex: vpx + 22, ey: vpy - 4, weight: 0.75 },
    ];

    const intensity = state.pointer.inside ? 1.0 : 0.85;

    ctx.save();
    // Glowing perspective rays
    for (let i = 0; i < rays.length; i++) {
      const r = rays[i];
      const grad = ctx.createLinearGradient(r.sx, r.sy, r.ex, r.ey);
      grad.addColorStop(0, 'rgba(242, 193, 78, 0.08)');
      grad.addColorStop(0.55, `rgba(242, 193, 78, ${(0.55 * intensity).toFixed(2)})`);
      grad.addColorStop(1, `rgba(255, 240, 180, ${(0.88 * intensity).toFixed(2)})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = (compact ? 1.1 : 1.45) * r.weight;
      ctx.beginPath();
      ctx.moveTo(r.sx, r.sy);
      ctx.lineTo(r.ex, r.ey);
      ctx.stroke();

      // Traveling luminous energy pulse flowing along each leading line into the subject
      const p = ((t * 0.65 + i * 0.14) % 1);
      const pEase = easeOutCubic(p);
      const tail = Math.max(0, pEase - 0.18);
      const xA = lerp(r.sx, r.ex, tail);
      const yA = lerp(r.sy, r.ey, tail);
      const xB = lerp(r.sx, r.ex, pEase);
      const yB = lerp(r.sy, r.ey, pEase);

      const pGrad = ctx.createLinearGradient(xA, yA, xB, yB);
      pGrad.addColorStop(0, 'rgba(255, 224, 120, 0)');
      pGrad.addColorStop(1, 'rgba(255, 245, 200, 0.95)');
      ctx.strokeStyle = pGrad;
      ctx.lineWidth = compact ? 2.0 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xA, yA);
      ctx.lineTo(xB, yB);
      ctx.stroke();
    }

    // Horizon-depth convergence ring around the distant woodland opening
    const ringPulse = (t * 0.85) % 1;
    const rOuter = lerp(10, compact ? 26 : 36, easeOutCubic(ringPulse));
    ctx.beginPath();
    ctx.arc(vpx, vpy, rOuter, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 214, 88, ${(0.75 * (1 - ringPulse)).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crisp target crosshair
    const cr = compact ? 9 : 13;
    ctx.strokeStyle = '#ffd658';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(vpx, vpy, cr, 0, Math.PI * 2);
    ctx.stroke();

    if (!compact) {
      drawPill(ctx, vpx + cr + 8, vpy - 9, 'VP · SUBJECT', { dark: true, accent: '#ffd658' });
    }
    ctx.restore();

    drawBadge(ctx, 'Leading Lines · Vanishing Point', w, h, true);
  },

  // 6. BOKEH — Real macro droplet & perforated mesh bokeh (cogdogblog, CC BY 2.0) + optical aperture blur & CoC reticle
  'bokeh': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#0c0d0f';
    ctx.fillRect(0, 0, w, h);

    // Aperture sweep: 0 = f/1.4 (creamy wide-open mesh bokeh), 1 = f/8.0 (stopped down, tighter polygonal CoC)
    const raw = state.pointer.inside
      ? clamp(state.pointer.x)
      : 0.5 - 0.5 * Math.cos(t * 0.85);
    const stopped = easeInOutCubic(raw);
    const fStop = lerp(1.4, 8.0, stopped);
    const wideOpen = 1 - stopped;

    // 1) Draw base photo cleanly; when wide-open, render blurred background + radial-feathered sharp droplet
    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'cover', alignX: 0.45, alignY: 0.5 });

    // Real focal subject: hanging water droplet on diagonal dark steel rim
    const dropX = map.mx(0.328);
    const dropY = map.my(0.352);
    const focusR = Math.min(w, h) * lerp(0.16, 0.28, stopped);

    // 2) Optical bokeh depth modulation with soft radial feathering (no hard cutout edge)
    if (state.img && wideOpen > 0.04) {
      const blurPx = (compact ? 2.8 : 4.2) * wideOpen;
      if (!state.custom._bokehBuf || state.custom._bokehBuf.width !== w || state.custom._bokehBuf.height !== h) {
        const buf = document.createElement('canvas');
        buf.width = w;
        buf.height = h;
        state.custom._bokehBuf = buf;
      }
      const bctx = state.custom._bokehBuf.getContext('2d');
      bctx.clearRect(0, 0, w, h);
      bctx.globalCompositeOperation = 'source-over';
      bctx.filter = `blur(${blurPx.toFixed(2)}px) brightness(${lerp(1.0, 1.05, wideOpen).toFixed(3)})`;
      drawMappedImage(bctx, state.img, w, h, { fit: 'cover', alignX: 0.45, alignY: 0.5 });
      bctx.filter = 'none';
      // Punch a smooth radially feathered hole over the sharp water droplet & bar rim
      bctx.globalCompositeOperation = 'destination-out';
      const feather = bctx.createRadialGradient(dropX, dropY, focusR * 0.42, dropX, dropY, focusR * 1.65);
      feather.addColorStop(0, 'rgba(0,0,0,1)');
      feather.addColorStop(0.55, 'rgba(0,0,0,0.85)');
      feather.addColorStop(1, 'rgba(0,0,0,0)');
      bctx.fillStyle = feather;
      bctx.fillRect(0, 0, w, h);
      bctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(state.custom._bokehBuf, 0, 0);
    }

    // 3) Subtle Circle-of-Confusion (CoC) optical callouts aligned to 3 REAL mesh bokeh discs in the photo
    const realDiscs = [
      { u: 0.192, v: 0.655, r: 0.033, hero: true },
      { u: 0.408, v: 0.722, r: 0.031, hero: false },
      { u: 0.240, v: 0.852, r: 0.035, hero: false },
    ];
    const polyBlend = smoothstep(0.28, 0.92, stopped);
    const cocScale = lerp(1.18, 0.62, stopped);
    ctx.save();
    for (const d of realDiscs) {
      const cx = map.mx(d.u);
      const cy = map.my(d.v);
      const rr = Math.min(w, h) * d.r * cocScale;
      ctx.beginPath();
      if (polyBlend < 0.15) {
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      } else {
        const sides = 7;
        for (let k = 0; k <= sides; k++) {
          const a = (k / sides) * Math.PI * 2 - Math.PI / 2;
          const px = cx + Math.cos(a) * rr;
          const py = cy + Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
      ctx.strokeStyle = d.hero
        ? `rgba(255, 244, 210, ${(0.58 + 0.25 * wideOpen).toFixed(3)})`
        : `rgba(210, 232, 255, ${(0.34 + 0.20 * wideOpen).toFixed(3)})`;
      ctx.lineWidth = d.hero ? 1.25 : 0.9;
      ctx.setLineDash(d.hero ? [3, 2.5] : [2, 3]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Sharp focus-lock brackets around the real foreground water droplet
    const bw = Math.max(24, Math.min(w, h) * 0.16);
    const bh = Math.max(24, Math.min(w, h) * 0.18);
    drawBrackets(ctx, dropX - bw / 2, dropY - bh / 2, bw, bh, compact ? 6 : 8, 'rgba(255, 226, 152, 0.85)', 1.3);
    if (!compact) {
      drawPill(ctx, dropX + bw / 2 + 8, dropY - bh / 2 + 2, 'SHARP FOCUS · DROPLET', {
        dark: true,
        accent: '#f5c76e',
      });
      const hero = realDiscs[0];
      drawPill(ctx, map.mx(hero.u) + 18, map.my(hero.v) - 9, polyBlend > 0.5 ? '7-BLADE CoC' : 'CIRCULAR CoC', {
        dark: true,
        accent: '#9bd2ff',
      });
    }
    ctx.restore();

    // Top-right animated 7-blade aperture iris indicator
    const irisR = compact ? 14 : 18;
    drawApertureIris(ctx, w - irisR - 12, irisR + 12, irisR, wideOpen);

    const shapeLabel = polyBlend > 0.5 ? '7-Blade Polygon' : 'Circular CoC';
    drawBadge(ctx, `Bokeh · f/${fStop.toFixed(1)} · ${shapeLabel}`, w, h, true);
  },

  // Isometric projection: equal unit lengths and three 120-degree axes.
  'isometric': (ctx, w, h, t, state) => {
    const unit = Math.min(w / 10, h / 7);
    const u = state.pointer.inside ? state.pointer.x : .5 - .5 * Math.cos(t * 1.35);
    const point = (x, y, z) => [w/2 + (x-y)*unit*Math.sqrt(3)/2, h*.35 + ((x+y)*.5-z)*unit];
    ctx.fillStyle = '#f3ecdc'; ctx.fillRect(0, 0, w, h);
    function face(points, color) {
      ctx.beginPath();
      for (const p of points) ctx.lineTo(...point(...p));
      ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    }
    function block(x, y, z, size, height, colors) {
      const X=x+size, Y=y+size, Z=z+height;
      face([[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]], colors[1]);
      face([[X,y,z],[X,Y,z],[X,Y,Z],[X,y,Z]], colors[2]);
      face([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]], colors[0]);
    }
    const red = ['#f39b69','#c64c33','#81352a'];
    const stone = ['#fff9e6','#c6bd9f','#8e8978'];
    const sea = ['#bdd2c4','#528783','#2b5557'];
    block(-.08,-.08,-.26,4.16,.26,sea);
    for (let x=0;x<4;x++) for (let y=0;y<4;y++) {
      const accent = x===y && (x===0 || x===3);
      const rise = accent ? .96 : .10 + (x===3 || y===3 ? .08 : .22) * (1+Math.sin(x*2+y+u*4));
      block(x+.02,y+.02,0,.96,rise,accent?red:stone);
    }
    ctx.strokeStyle = '#b45436'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const axis of [[1,0,0],[0,1,0],[0,0,1]]) {
      ctx.moveTo(...point(0,0,.96)); ctx.lineTo(...point(axis[0],axis[1],.96+axis[2]));
    }
    ctx.stroke();
  },

  // 8. FRAME WITHIN A FRAME — Portrait sunlit church framed by overarching tree canopy & trunks
  'frame-within-a-frame': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#121110';
    ctx.fillRect(0, 0, w, h);

    // Ambient blurred full-bleed backdrop for the vertical portrait photo
    if (state.img) {
      ctx.save();
      ctx.filter = 'blur(14px) brightness(0.38)';
      drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });
      ctx.filter = 'none';
      ctx.restore();
    }

    // Crisp centered portrait photo
    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'contain' });

    // Subtle gallery frame border around the portrait photo
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(map.rx + 0.5, map.ry + 0.5, map.rw - 1, map.rh - 1);

    // Inner portal bounds calibrated to CMA 1999.111 sunlit cottage framed inside the stone archway
    const ix = map.mx(0.365);
    const iy = map.my(0.395);
    const iw = map.mx(0.730) - ix;
    const ih = map.my(0.865) - iy;

    // Animated outer-frame darkening & inner-portal spotlight cycle
    const focusAmt = state.pointer.inside
      ? clamp(state.pointer.x * 1.15)
      : 0.5 + 0.5 * Math.sin(t * 1.2 - Math.PI / 2);
    const ease = smoothstep(0.05, 0.92, focusAmt);

    // Darken the outer tree frame (outside inner portal) inside the portrait rect
    ctx.save();
    ctx.beginPath();
    ctx.rect(map.rx, map.ry, map.rw, map.rh);
    roundRect(ctx, ix, iy, iw, ih, 8);
    ctx.clip('evenodd');
    ctx.fillStyle = `rgba(10, 12, 10, ${(0.52 * ease).toFixed(3)})`;
    ctx.fillRect(map.rx, map.ry, map.rw, map.rh);
    ctx.restore();

    // Subtle warm sunlit lift inside the church portal
    ctx.save();
    roundRect(ctx, ix, iy, iw, ih, 8);
    ctx.fillStyle = `rgba(255, 224, 150, ${(0.07 * ease).toFixed(3)})`;
    ctx.fill();
    ctx.restore();

    // Outer natural frame indicator (tree trunks & canopy perimeter)
    const pad = Math.max(4, map.rw * 0.04);
    ctx.strokeStyle = `rgba(162, 206, 150, ${(0.45 + 0.35 * ease).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(map.rx + pad, map.ry + pad, map.rw - pad * 2, map.rh - pad * 2);
    ctx.setLineDash([]);

    // Inner portal luminous gold frame + corner brackets
    roundRect(ctx, ix, iy, iw, ih, 6);
    ctx.strokeStyle = `rgba(255, 214, 96, ${(0.55 + 0.4 * ease).toFixed(2)})`;
    ctx.lineWidth = compact ? 1.4 : 1.8;
    ctx.stroke();
    drawBrackets(ctx, ix - 3, iy - 3, iw + 6, ih + 6, compact ? 7 : 10, '#ffd660', 2);

    // Editorial side callouts on wide drawer view
    if (!compact && map.rx > 46) {
      drawPill(ctx, map.rx - 10, map.my(0.22), 'OUTER FRAME', {
        dark: true,
        accent: '#a2ce96',
        align: 'right',
      });
      drawPill(ctx, map.rx + map.rw + 10, map.my(0.55), 'INNER PORTAL', {
        dark: true,
        accent: '#ffd660',
        align: 'left',
      });
    }
    ctx.restore();

    drawBadge(ctx, 'Frame Within a Frame · 2-Layer Depth', w, h, true);
  },

  // 9. SYMMETRICAL COMPOSITION — Classical courtyard arch & clock tower centered at ix=0.482
  'symmetrical-composition': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#111214';
    ctx.fillRect(0, 0, w, h);

    if (state.img) {
      ctx.save();
      ctx.filter = 'blur(12px) brightness(0.32)';
      drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });
      ctx.filter = 'none';
      ctx.restore();
    }

    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'contain' });

    // Calibrated vertical architectural symmetry axis down the cathedral arch center
    const axisX = map.mx(0.505);
    const clockY = map.my(0.48);

    // Symmetric balance caliper sweep (expands outward evenly from center axis)
    const rawSpan = state.pointer.inside
      ? Math.abs(state.pointer.x * w - axisX) / (w * 0.45)
      : 0.5 - 0.5 * Math.cos(t * 1.05);
    const span = clamp(easeInOutCubic(rawSpan), 0.08, 0.96);
    const halfDist = Math.min(axisX - 10, w - axisX - 10) * span;

    ctx.save();
    // Subtle mirror-shimmer bands expanding symmetrically left & right
    const bandW = compact ? 14 : 22;
    const lGrad = ctx.createLinearGradient(axisX - halfDist - bandW, 0, axisX - halfDist + bandW, 0);
    lGrad.addColorStop(0, 'rgba(130, 232, 255, 0)');
    lGrad.addColorStop(0.5, 'rgba(130, 232, 255, 0.16)');
    lGrad.addColorStop(1, 'rgba(130, 232, 255, 0)');
    ctx.fillStyle = lGrad;
    ctx.fillRect(axisX - halfDist - bandW, 0, bandW * 2, h);

    const rGrad = ctx.createLinearGradient(axisX + halfDist - bandW, 0, axisX + halfDist + bandW, 0);
    rGrad.addColorStop(0, 'rgba(130, 232, 255, 0)');
    rGrad.addColorStop(0.5, 'rgba(130, 232, 255, 0.16)');
    rGrad.addColorStop(1, 'rgba(130, 232, 255, 0)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(axisX + halfDist - bandW, 0, bandW * 2, h);

    // Razor-sharp vertical center mirror axis line
    ctx.strokeStyle = 'rgba(255, 218, 108, 0.92)';
    ctx.lineWidth = compact ? 1.3 : 1.6;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -t * 12;
    ctx.beginPath();
    ctx.moveTo(axisX, 0);
    ctx.lineTo(axisX, h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Twin mirrored caliper lines at -halfDist and +halfDist
    ctx.strokeStyle = 'rgba(130, 232, 255, 0.82)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(axisX - halfDist, map.my(0.18));
    ctx.lineTo(axisX - halfDist, map.my(0.88));
    ctx.moveTo(axisX + halfDist, map.my(0.18));
    ctx.lineTo(axisX + halfDist, map.my(0.88));
    ctx.stroke();

    // Horizontal balance bridge across clock-tower level
    const bridgeY = clockY;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(axisX - halfDist, bridgeY);
    ctx.lineTo(axisX + halfDist, bridgeY);
    ctx.stroke();

    // Symmetric anchor dots on left, center, right
    const dots = [
      { x: axisX - halfDist, c: '#82e8ff' },
      { x: axisX, c: '#ffda6c' },
      { x: axisX + halfDist, c: '#82e8ff' },
    ];
    for (const d of dots) {
      ctx.beginPath();
      ctx.arc(d.x, bridgeY, compact ? 3 : 4, 0, Math.PI * 2);
      ctx.fillStyle = d.c;
      ctx.fill();
      ctx.strokeStyle = '#121110';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Top axis badge
    drawPill(ctx, axisX, 10, 'AXIS · L ≡ R', {
      dark: true,
      accent: '#ffda6c',
      align: 'center',
    });
    ctx.restore();

    drawBadge(ctx, 'Symmetrical · Center Mirror Axis', w, h, true);
  },

  // 10. FOREGROUND FRAMING — Neon bar glass (sharp subject) + blurred background figure + FG parallax edge
  'foreground-framing': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#0a0810';
    ctx.fillRect(0, 0, w, h);

    // Gentle camera parallax motion (or steered by pointer X)
    const steer = state.pointer.inside
      ? (state.pointer.x - 0.5) * 2
      : Math.sin(t * 0.9);
    const maxPan = compact ? 7 : 12;

    // Plane 3 (Background + photo base) moves subtly at 0.5x parallax
    const map = drawMappedImage(ctx, state.img, w, h, {
      fit: 'cover',
      zoom: 1.08,
      panX: -steer * maxPan * 0.5,
      panY: Math.sin(t * 0.6) * 2,
    });

    // Plane 1 (Near-camera defocused foreground silhouette edges) moves faster at 1.6x parallax
    const fgShift = steer * maxPan * 1.6;
    ctx.save();
    // Soft defocused dark bar-edge / lens-side foreground framing vignette on far left & right
    const leftEdgeW = w * 0.14;
    const lGrad = ctx.createLinearGradient(0, 0, leftEdgeW + Math.max(0, fgShift), 0);
    lGrad.addColorStop(0, 'rgba(8, 6, 14, 0.78)');
    lGrad.addColorStop(0.65, 'rgba(14, 10, 24, 0.34)');
    lGrad.addColorStop(1, 'rgba(14, 10, 24, 0)');
    ctx.fillStyle = lGrad;
    ctx.fillRect(0, 0, leftEdgeW + Math.abs(fgShift) + 12, h);

    const rightEdgeW = w * 0.13;
    const rGrad = ctx.createLinearGradient(w, 0, w - rightEdgeW + Math.min(0, fgShift), 0);
    rGrad.addColorStop(0, 'rgba(8, 6, 14, 0.72)');
    rGrad.addColorStop(0.65, 'rgba(16, 10, 28, 0.28)');
    rGrad.addColorStop(1, 'rgba(16, 10, 28, 0)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(w - rightEdgeW - Math.abs(fgShift) - 12, 0, rightEdgeW + Math.abs(fgShift) + 12, h);

    // Active plane highlight cycle: 0 = FG, 1 = Midground Subject (Glass), 2 = BG (Neon Figure)
    const activePlane = Math.floor((t * 0.55) % 3);

    // Plane 2: Sunlit window portal looking out over Rome (CMA 1978.51)
    const gx1 = map.mx(0.24);
    const gy1 = map.my(0.47);
    const gx2 = map.mx(0.52);
    const gy2 = map.my(0.73);
    const gw = gx2 - gx1;
    const gh = gy2 - gy1;

    const glassAlpha = activePlane === 1 ? 0.95 : 0.42;
    drawBrackets(ctx, gx1, gy1, gw, gh, compact ? 8 : 11, `rgba(255, 198, 92, ${glassAlpha})`, activePlane === 1 ? 2.0 : 1.3);

    // Plane 3: Studio interior & artist beside bed
    const bx1 = map.mx(0.54);
    const by1 = map.my(0.48);
    const bx2 = map.mx(0.86);
    const by2 = map.my(0.84);
    ctx.strokeStyle = `rgba(232, 168, 112, ${activePlane === 2 ? 0.85 : 0.32})`;
    ctx.lineWidth = activePlane === 2 ? 1.5 : 1.0;
    ctx.setLineDash([4, 4]);
    roundRect(ctx, bx1, by1, bx2 - bx1, by2 - by1, 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Plane 1: Foreground framing table & studio wall band
    const railY = map.my(0.84);
    ctx.strokeStyle = `rgba(92, 214, 255, ${activePlane === 0 ? 0.9 : 0.38})`;
    ctx.lineWidth = activePlane === 0 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(0, railY);
    ctx.lineTo(w, railY);
    ctx.stroke();

    // Top-right 3-Layer Depth Stack HUD (FG / WINDOW / STUDIO)
    if (!compact) {
      const layers = [
        { label: '1 · FG WALL/DESK', color: '#5cd6ff', idx: 0 },
        { label: '2 · WINDOW VIEW', color: '#ffc65c', idx: 1 },
        { label: '3 · MID STUDIO', color: '#e8a870', idx: 2 },
      ];
      const sx = w - 10;
      for (let i = 0; i < layers.length; i++) {
        const L = layers[i];
        const isAct = activePlane === L.idx;
        ctx.save();
        ctx.globalAlpha = isAct ? 1.0 : 0.55;
        drawPill(ctx, sx, 10 + i * 22, L.label, {
          dark: true,
          accent: L.color,
          align: 'right',
        });
        ctx.restore();
      }
    }
    ctx.restore();

    const planeNames = ['FG Edge Frame', 'Midground Subject', 'BG Soft Blur'];
    drawBadge(ctx, `3-Plane Depth · ${planeNames[activePlane]}`, w, h, true);
  },
};
