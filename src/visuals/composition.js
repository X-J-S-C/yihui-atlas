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

    // Draw base sharp image first
    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'cover' });
    const fx = map.mx(0.232);
    const fy = map.my(0.435);
    const focusR = Math.min(w, h) * lerp(0.22, 0.52, sweep);

    // Optical peripheral blur layer when wide open (f/1.4..f/4)
    if (state.img && blurAmt > 0.35) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      // Punch out soft circular focal plane around the crisp flower center
      ctx.arc(fx, fy, focusR, 0, Math.PI * 2, true);
      ctx.clip('evenodd');
      ctx.filter = `blur(${blurAmt.toFixed(1)}px)`;
      drawMappedImage(ctx, state.img, w, h, { fit: 'cover' });
      ctx.filter = 'none';
      ctx.restore();

      // Feather transition edge around the focus circle
      const feather = ctx.createRadialGradient(fx, fy, focusR * 0.72, fx, fy, focusR * 1.28);
      feather.addColorStop(0, 'rgba(255, 226, 120, 0)');
      feather.addColorStop(0.55, `rgba(255, 214, 90, ${(0.08 * (1 - sweep)).toFixed(3)})`);
      feather.addColorStop(1, 'rgba(18, 14, 6, 0.22)');
      ctx.fillStyle = feather;
      ctx.fillRect(0, 0, w, h);
    }

    // Crisp cinema focus-plane reticle around the Black-eyed Susan flower heart
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    const retR = Math.min(w, h) * (compact ? 0.13 : 0.115);
    ctx.save();
    // Subtle outer DoF boundary dashed ring
    ctx.beginPath();
    ctx.arc(fx, fy, focusR, 0, Math.PI * 2);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = `rgba(255, 232, 160, ${(0.45 * (1 - sweep * 0.65)).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Active AF lock brackets on flower heart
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

    // Subtle focal distance tag near reticle
    if (!compact) {
      drawPill(ctx, fx + retR + 8, fy - 9, 'FOCUS 0.45m', { dark: true, accent: '#ffd658' });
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
    // Exact matching warm cream background from safe-area.webp
    ctx.fillStyle = '#f3efe7';
    ctx.fillRect(0, 0, w, h);

    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'contain' });

    // Measured normalized coordinates of the 9:16 phone frame inside safe-area.webp (640x400):
    // Phone frame x: 0.323..0.677 (width 0.354), y: 0..1
    const phoneL = map.mx(0.323);
    const phoneR = map.mx(0.677);
    const phoneW = phoneR - phoneL;
    const phoneT = map.my(0.0);
    const phoneB = map.my(1.0);
    const phoneH = phoneB - phoneT;

    // Exact proportions of 720x1280 template:
    // Left margin: 80/720, Right margin: 80/720, Top danger: 160/1280, Bottom danger: 440/1280
    // Right action stack danger: 120/720 inside right edge, height 720/1280 from bottom
    const safeL = phoneL + phoneW * (80 / 720);
    const safeRFull = phoneR - phoneW * (80 / 720);
    const safeRInset = safeRFull - phoneW * (120 / 720);
    const safeT = phoneT + phoneH * (160 / 1280);
    const safeB = phoneB - phoneH * (440 / 1280);
    const rightNotchY = phoneB - phoneH * (720 / 1280);

    const dangerPulse = 0.5 + 0.5 * Math.sin(t * 3.0);

    ctx.save();
    // Subtle pulsing crimson highlight on the danger zones (top, bottom, right action stack)
    ctx.fillStyle = `rgba(220, 48, 68, ${(0.10 + 0.14 * dangerPulse).toFixed(3)})`;
    // Top bar danger (160px)
    ctx.fillRect(safeL, phoneT, safeRFull - safeL, safeT - phoneT);
    // Bottom caption danger (440px)
    ctx.fillRect(safeL, safeB, safeRFull - safeL, phoneB - safeB);
    // Right action buttons danger (120px wide, 720px tall)
    ctx.fillRect(safeRInset, rightNotchY, safeRFull - safeRInset, safeB - rightNotchY);

    // Simulated translucent platform UI ghost overlays in the danger zones (shows WHY they're unsafe)
    const uiAlpha = 0.35 + 0.35 * dangerPulse;
    ctx.fillStyle = `rgba(255, 255, 255, ${uiAlpha.toFixed(3)})`;
    // Right-side like/comment/share circles
    const iconX = (safeRInset + safeRFull) / 2;
    const iconR = Math.max(2.5, phoneW * 0.042);
    for (let i = 0; i < 3; i++) {
      const iy = rightNotchY + (safeB - rightNotchY) * (0.24 + i * 0.28);
      ctx.beginPath();
      ctx.arc(iconX, iy, iconR, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bottom caption bars
    const capX = safeL + phoneW * 0.05;
    const capW = (safeRInset - safeL) * 0.85;
    roundRect(ctx, capX, safeB + phoneH * 0.14, capW * 0.55, Math.max(3, phoneH * 0.018), 2);
    ctx.fill();
    roundRect(ctx, capX, safeB + phoneH * 0.18, capW, Math.max(3, phoneH * 0.018), 2);
    ctx.fill();

    // Glowing emerald Safe Area polygon outline (L-shaped unobstructed center)
    ctx.beginPath();
    ctx.moveTo(safeL, safeT);
    ctx.lineTo(safeRFull, safeT);
    ctx.lineTo(safeRFull, rightNotchY);
    ctx.lineTo(safeRInset, rightNotchY);
    ctx.lineTo(safeRInset, safeB);
    ctx.lineTo(safeL, safeB);
    ctx.closePath();

    ctx.strokeStyle = '#18b87a';
    ctx.lineWidth = compact ? 1.5 : 2.0;
    ctx.setLineDash([5, 3]);
    ctx.lineDashOffset = -t * 16;
    ctx.stroke();
    ctx.setLineDash([]);

    // Animated sample subtitle pill testing Safe vs Clipped boundary
    const testCycle = (t % 4.6) / 4.6;
    // Stays cleanly inside safe zone most of the time, briefly dips into bottom red danger zone
    const dip = smoothstep(0.58, 0.72, testCycle) * (1 - smoothstep(0.82, 0.94, testCycle));
    const subY = state.pointer.inside
      ? clamp(state.pointer.y * h, phoneT + 14, phoneB - 14)
      : lerp(safeB - phoneH * 0.08, safeB + phoneH * 0.09, dip);
    const subX = (safeL + safeRInset) / 2;
    const isSafe = subY > safeT + 6 && subY < safeB - 6;

    const pillW = Math.max(48, (safeRInset - safeL) * 0.88);
    const pillH = compact ? 14 : 18;
    roundRect(ctx, subX - pillW / 2, subY - pillH / 2, pillW, pillH, 4);
    ctx.fillStyle = isSafe ? 'rgba(24, 184, 122, 0.92)' : 'rgba(225, 52, 68, 0.94)';
    ctx.fill();

    ctx.font = `700 ${compact ? 7.5 : 9}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isSafe ? '✓ SUBTITLE SAFE' : '✕ UI OCCLUDED', subX, subY + 0.5);
    ctx.textAlign = 'left';

    // Editorial side annotations on wide view
    if (!compact) {
      drawPill(ctx, phoneL - 12, safeT + 4, 'SAFE ZONE', {
        dark: false,
        accent: '#18b87a',
        align: 'right',
      });
      drawPill(ctx, phoneR + 12, rightNotchY + 6, 'UI DANGER', {
        dark: false,
        accent: '#e13444',
        align: 'left',
      });
    }
    ctx.restore();

    drawBadge(ctx, isSafe ? 'Safe Area · 9:16 ✓ Clear' : 'Safe Area · ✕ Occluded', w, h, false);
  },

  // 5. LEADING LINES — High-contrast B&W tunnel converging on walking figure at (0.655, 0.70)
  'leading-lines': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#0c0d0f';
    ctx.fillRect(0, 0, w, h);

    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'cover' });

    // Measured vanishing point right on the walking figure in leading-lines.webp
    const vpx = map.mx(0.652);
    const vpy = map.my(0.705);

    // Real geometric leading lines from the tunnel floor seams & wall bases
    const rays = [
      { sx: map.mx(0.42), sy: map.my(1.0), ex: map.mx(0.455), ey: map.my(0.72), weight: 1.0 },
      { sx: map.mx(0.48), sy: map.my(1.0), ex: vpx - 10, ey: vpy + 12, weight: 1.3 },
      { sx: map.mx(0.84), sy: map.my(1.0), ex: vpx + 4, ey: vpy + 14, weight: 1.4 },
      { sx: map.mx(1.0), sy: map.my(0.86), ex: map.mx(0.85), ey: map.my(0.73), weight: 1.0 },
      { sx: map.mx(0.36), sy: map.my(0.66), ex: vpx - 22, ey: vpy - 4, weight: 0.75 },
      { sx: map.mx(0.95), sy: map.my(0.62), ex: vpx + 22, ey: vpy - 4, weight: 0.75 },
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

    // Subtle tunnel arch convergence arc
    ctx.beginPath();
    ctx.ellipse(map.mx(0.645), map.my(0.62), map.mx(0.86) - map.mx(0.645), map.my(0.62) - map.my(0.295), 0, Math.PI, Math.PI * 2);
    ctx.strokeStyle = 'rgba(242, 193, 78, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -t * 14;
    ctx.stroke();
    ctx.setLineDash([]);

    // Concentric vanishing-point reticle around the walking figure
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

  // 6. BOKEH — Gold, cobalt-blue & teal night fairy-light bokeh + animated 7-blade aperture iris
  'bokeh': (ctx, w, h, t, state) => {
    const compact = w < 300;
    ctx.fillStyle = '#090a07';
    ctx.fillRect(0, 0, w, h);

    // Aperture sweep: 0 = f/1.2 (huge creamy circular bokeh), 1 = f/5.6 (tighter 7-blade heptagonal bokeh)
    const raw = state.pointer.inside
      ? clamp(state.pointer.x)
      : 0.5 - 0.5 * Math.cos(t * 0.85);
    const stopped = easeInOutCubic(raw);
    const fStop = lerp(1.2, 5.6, stopped);

    // Subtle slow optical breathing on the real photo
    const zoom = 1.02 + 0.025 * Math.sin(t * 0.6);
    drawMappedImage(ctx, state.img, w, h, { fit: 'cover', zoom });

    // Shimmering additive bokeh orbs harmonized with the photo's exact gold/blue/teal palette
    const orbs = [
      { x: 0.14, y: 0.56, r: 0.055, c: 'rgba(255, 236, 150, ALPHA)', sp: 0.9, ph: 0.0 },
      { x: 0.34, y: 0.24, r: 0.068, c: 'rgba(255, 224, 128, ALPHA)', sp: 0.7, ph: 1.1 },
      { x: 0.56, y: 0.55, r: 0.072, c: 'rgba(64, 96, 255, ALPHA)', sp: 1.1, ph: 2.3 },
      { x: 0.69, y: 0.34, r: 0.062, c: 'rgba(255, 230, 145, ALPHA)', sp: 0.8, ph: 3.5 },
      { x: 0.82, y: 0.62, r: 0.064, c: 'rgba(38, 198, 186, ALPHA)', sp: 1.0, ph: 4.4 },
      { x: 0.42, y: 0.74, r: 0.058, c: 'rgba(255, 234, 158, ALPHA)', sp: 0.85, ph: 5.2 },
      { x: 0.77, y: 0.22, r: 0.050, c: 'rgba(255, 220, 130, ALPHA)', sp: 1.2, ph: 0.6 },
      { x: 0.61, y: 0.28, r: 0.054, c: 'rgba(92, 118, 255, ALPHA)', sp: 0.95, ph: 1.8 },
    ];

    const baseScale = Math.min(w, h) * lerp(1.25, 0.52, stopped);
    const polyBlend = smoothstep(0.25, 0.95, stopped);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      const ox = o.x * w + Math.sin(t * o.sp + o.ph) * 6;
      const oy = o.y * h + Math.cos(t * o.sp * 0.8 + o.ph) * 5;
      const shimmer = 0.55 + 0.45 * Math.sin(t * 1.7 + o.ph);
      const rr = o.r * baseScale * (0.92 + 0.14 * shimmer);
      drawBokehDisc(ctx, ox, oy, rr, o.c, 0.52 + 0.28 * shimmer, polyBlend, t * 0.15 + i);
    }
    ctx.restore();

    // Technical Circle-of-Confusion callout on one prominent orb
    const heroOrb = orbs[3];
    const hx = heroOrb.x * w + Math.sin(t * heroOrb.sp + heroOrb.ph) * 6;
    const hy = heroOrb.y * h + Math.cos(t * heroOrb.sp * 0.8 + heroOrb.ph) * 5;
    const hr = heroOrb.r * baseScale;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, hr + 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Top-right animated 7-blade aperture iris indicator
    const irisR = compact ? 14 : 18;
    drawApertureIris(ctx, w - irisR - 12, irisR + 12, irisR, 1 - stopped);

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

    // Inner portal bounds matching the sunlit church & spire inside the natural tree archway
    const ix = map.mx(0.29);
    const iy = map.my(0.27);
    const iw = map.mx(0.71) - ix;
    const ih = map.my(0.92) - iy;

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

    const map = drawMappedImage(ctx, state.img, w, h, { fit: 'cover' });

    // Measured vertical architectural symmetry axis (weathervane -> clock -> center arch)
    const axisX = map.mx(0.482);
    const clockY = map.my(0.572);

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

    // Plane 2: Crisp amber iced glass subject box
    const gx1 = map.mx(0.155);
    const gy1 = map.my(0.24);
    const gx2 = map.mx(0.45);
    const gy2 = map.my(0.81);
    const gw = gx2 - gx1;
    const gh = gy2 - gy1;

    const glassAlpha = activePlane === 1 ? 0.95 : 0.42;
    drawBrackets(ctx, gx1, gy1, gw, gh, compact ? 8 : 11, `rgba(255, 198, 92, ${glassAlpha})`, activePlane === 1 ? 2.0 : 1.3);

    // Plane 3: Softly blurred neon background figure contour
    const bx1 = map.mx(0.49);
    const by1 = map.my(0.04);
    const bx2 = map.mx(0.92);
    const by2 = map.my(0.76);
    ctx.strokeStyle = `rgba(232, 92, 214, ${activePlane === 2 ? 0.85 : 0.32})`;
    ctx.lineWidth = activePlane === 2 ? 1.5 : 1.0;
    ctx.setLineDash([4, 4]);
    roundRect(ctx, bx1, by1, bx2 - bx1, by2 - by1, 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Plane 1: Foreground table/bar-rail framing band along bottom
    const railY = map.my(0.815);
    ctx.strokeStyle = `rgba(92, 214, 255, ${activePlane === 0 ? 0.9 : 0.38})`;
    ctx.lineWidth = activePlane === 0 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(0, railY);
    ctx.lineTo(w, railY);
    ctx.stroke();

    // Top-right 3-Layer Depth Stack HUD (FG / SUBJECT / BG)
    if (!compact) {
      const layers = [
        { label: '1 · FG FRAME', color: '#5cd6ff', idx: 0 },
        { label: '2 · SHARP GLASS', color: '#ffc65c', idx: 1 },
        { label: '3 · BG BOKEH', color: '#e85cd6', idx: 2 },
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
