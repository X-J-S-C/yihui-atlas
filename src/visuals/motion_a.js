// Motion Visual Demos (Part A) — 8 high-craft 60fps Canvas demos for Yihui Atlas.
// Matches each official reference image 1-to-1 while elevating it with live curves,
// real physics, cropped reference photography, and subtle pointer interactivity.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  springEval,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';

// Exact 1D cubic-bezier solver for CSS timing functions (e.g., ease-in-out: 0.42, 0, 0.58, 1)
function sampleBezier(a, b, t) {
  const mt = 1 - t;
  return 3 * mt * mt * t * a + 3 * mt * t * t * b + t * t * t;
}

function sampleBezierDeriv(a, b, t) {
  const mt = 1 - t;
  return 3 * mt * mt * a + 6 * mt * t * (b - a) + 3 * t * t * (1 - b);
}

function evalCubicBezier(x1, y1, x2, y2, x) {
  x = clamp(x, 0, 1);
  if (x <= 0) return { y: 0, slope: 0 };
  if (x >= 1) return { y: 1, slope: 0 };
  let t = x;
  for (let i = 0; i < 6; i++) {
    const cx = sampleBezier(x1, x2, t) - x;
    const dx = sampleBezierDeriv(x1, x2, t);
    if (Math.abs(dx) < 1e-6) break;
    t = clamp(t - cx / dx, 0, 1);
  }
  const y = sampleBezier(y1, y2, t);
  const dx = Math.max(sampleBezierDeriv(x1, x2, t), 1e-4);
  const dy = sampleBezierDeriv(y1, y2, t);
  return { y, slope: dy / dx };
}

function lerpColor(c1, c2, t) {
  t = clamp(t);
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r},${g},${b})`;
}

// Crisp vector pointer cursor for micro-interaction demos
function drawCursor(ctx, x, y, scale = 1, pressed = false) {
  ctx.save();
  ctx.translate(x, y);
  const s = scale * (pressed ? 0.9 : 1);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 15);
  ctx.lineTo(3.6, 11.8);
  ctx.lineTo(6.6, 17.6);
  ctx.lineTo(9.2, 16.3);
  ctx.lineTo(6.2, 10.6);
  ctx.lineTo(11.2, 10.4);
  ctx.closePath();
  ctx.fillStyle = '#18181b';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

export const DEMOS = {
  // 1. EASE-IN-OUT — MDN S-curve + tangent slope + Linear vs Ease-In-Out race + velocity meter
  'ease-in-out': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Warm MDN editorial paper backdrop
    ctx.fillStyle = '#f3f0e6';
    ctx.fillRect(0, 0, w, h);

    // Cycle: 0 -> 1 over 2.4s, brief hold, or direct pointer scrub
    const cycle = 3.2;
    const raw = (t % cycle) / 2.2;
    const u = state.pointer.inside
      ? clamp((state.pointer.x - 0.14) / 0.48, 0, 1)
      : raw <= 1
        ? raw
        : raw < 1.32
          ? 1
          : 1 - smoothstep(1.32, 1.45, raw);

    const { y: eased, slope } = evalCubicBezier(0.42, 0, 0.58, 1, u);

    // Graph area (left ~62%)
    const gLeft = compact ? Math.round(w * 0.16) : Math.round(w * 0.14);
    const gTop = compact ? Math.round(h * 0.2) : Math.round(h * 0.18);
    const gBottom = compact ? h - 34 : h - 42;
    const gH = Math.max(60, gBottom - gTop);
    const gW = Math.min(Math.round(w * 0.48), gH * 1.12);
    const gRight = gLeft + gW;

    // Title matching MDN reference
    ctx.save();
    ctx.fillStyle = '#18181b';
    ctx.font = `600 ${compact ? 11 : 13}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ease-in-out', gLeft + gW / 2, gTop * 0.52);

    // Dashed upper & right reference bounds (exact MDN style)
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gLeft, gTop);
    ctx.lineTo(gRight, gTop);
    ctx.lineTo(gRight, gBottom);
    ctx.stroke();

    // Subtle linear diagonal reference (y = x)
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
    ctx.beginPath();
    ctx.moveTo(gLeft, gBottom);
    ctx.lineTo(gRight, gTop);
    ctx.stroke();
    ctx.setLineDash([]);

    // Axes (L-shape) + ticks
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gLeft, gTop);
    ctx.lineTo(gLeft, gBottom);
    ctx.lineTo(gRight, gBottom);
    // Ticks at 0.5 and 1
    ctx.moveTo(gLeft - 5, gTop);
    ctx.lineTo(gLeft, gTop);
    ctx.moveTo(gLeft - 5, gTop + gH * 0.5);
    ctx.lineTo(gLeft, gTop + gH * 0.5);
    ctx.moveTo(gLeft + gW * 0.5, gBottom);
    ctx.lineTo(gLeft + gW * 0.5, gBottom + 5);
    ctx.moveTo(gRight, gBottom);
    ctx.lineTo(gRight, gBottom + 5);
    ctx.stroke();

    // Axis tick labels
    ctx.fillStyle = '#27272a';
    ctx.font = `500 ${compact ? 9 : 10}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'right';
    ctx.fillText('1', gLeft - 8, gTop + 1);
    ctx.fillText('0.5', gLeft - 8, gTop + gH * 0.5 + 1);
    ctx.fillText('0', gLeft - 8, gBottom + 3);
    ctx.textAlign = 'center';
    ctx.fillText('0.5', gLeft + gW * 0.5, gBottom + 13);
    ctx.fillText('1', gRight, gBottom + 13);

    if (!compact) {
      ctx.fillStyle = '#3f3f46';
      ctx.font = '500 10px system-ui, -apple-system, sans-serif';
      ctx.fillText('Input progress', gLeft + gW / 2, gBottom + 26);
      ctx.save();
      ctx.translate(gLeft - 34, gTop + gH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('Output progress', 0, 0);
      ctx.restore();
    }

    // Full S-curve (ghost track)
    const steps = 60;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const px = i / steps;
      const py = evalCubicBezier(0.42, 0, 0.58, 1, px).y;
      const cx = gLeft + px * gW;
      const cy = gBottom - py * gH;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = 'rgba(20, 40, 216, 0.22)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Live traced S-curve up to `u`
    const activeSteps = Math.max(1, Math.round(u * steps));
    ctx.beginPath();
    for (let i = 0; i <= activeSteps; i++) {
      const px = (i / activeSteps) * u;
      const py = evalCubicBezier(0.42, 0, 0.58, 1, px).y;
      const cx = gLeft + px * gW;
      const cy = gBottom - py * gH;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = '#0e1fd9';
    ctx.lineWidth = compact ? 2.8 : 3.4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Endpoint blue circles (exact MDN look)
    const epR = compact ? 3.5 : 4.5;
    ctx.fillStyle = '#0e1fd9';
    ctx.beginPath();
    ctx.arc(gLeft, gBottom, epR, 0, Math.PI * 2);
    ctx.arc(gRight, gTop, epR, 0, Math.PI * 2);
    ctx.fill();

    // Current dot + tangent slope indicator + projection lines
    const dotX = gLeft + u * gW;
    const dotY = gBottom - eased * gH;

    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = 'rgba(14, 31, 217, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dotX, dotY);
    ctx.lineTo(dotX, gBottom);
    ctx.moveTo(dotX, dotY);
    ctx.lineTo(gLeft, dotY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tangent slope bar at dot
    const tanLen = compact ? 14 : 20;
    const vx = gW;
    const vy = -slope * gH;
    const vNorm = Math.hypot(vx, vy) || 1;
    const tx = (vx / vNorm) * tanLen;
    const ty = (vy / vNorm) * tanLen;
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(dotX - tx, dotY - ty);
    ctx.lineTo(dotX + tx, dotY + ty);
    ctx.stroke();

    // Active dot halo + core
    ctx.fillStyle = 'rgba(14, 31, 217, 0.18)';
    ctx.beginPath();
    ctx.arc(dotX, dotY, compact ? 7 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0e1fd9';
    ctx.beginPath();
    ctx.arc(dotX, dotY, compact ? 4 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(dotX, dotY, compact ? 1.5 : 2, 0, Math.PI * 2);
    ctx.fill();

    // Right panel: Synced Linear vs Ease-In-Out race + Velocity bar
    const panelX = gRight + (compact ? 14 : 22);
    const panelW = w - panelX - (compact ? 10 : 16);
    if (panelW > 46) {
      const cardY = gTop;
      const cardH = gH;
      roundRect(ctx, panelX, cardY, panelW, cardH, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const trackTop = cardY + (compact ? 18 : 24);
      const trackBot = cardY + cardH - (compact ? 26 : 36);
      const trackH = Math.max(24, trackBot - trackTop);

      const lane1X = panelX + panelW * 0.3;
      const lane2X = panelX + panelW * 0.7;

      // Lane headers
      ctx.fillStyle = '#64748b';
      ctx.font = `600 ${compact ? 8 : 9}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('Linear', lane1X, cardY + (compact ? 10 : 13));
      ctx.fillStyle = '#0e1fd9';
      ctx.fillText('Ease', lane2X, cardY + (compact ? 10 : 13));

      // Vertical rails
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lane1X, trackTop);
      ctx.lineTo(lane1X, trackBot);
      ctx.moveTo(lane2X, trackTop);
      ctx.lineTo(lane2X, trackBot);
      ctx.stroke();

      // Linear puck
      const linY = trackBot - u * trackH;
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(lane1X, linY, compact ? 4.5 : 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Ease-in-out puck with velocity-stretched motion trail
      const easeY = trackBot - eased * trackH;
      const trailH = clamp(slope * (compact ? 7 : 10), 0, 22);
      if (trailH > 1) {
        const grad = ctx.createLinearGradient(0, easeY, 0, easeY + trailH);
        grad.addColorStop(0, 'rgba(14, 31, 217, 0.42)');
        grad.addColorStop(1, 'rgba(14, 31, 217, 0)');
        ctx.fillStyle = grad;
        roundRect(ctx, lane2X - (compact ? 4 : 5), easeY, compact ? 8 : 10, trailH + 4, 5);
        ctx.fill();
      }
      ctx.fillStyle = '#0e1fd9';
      ctx.beginPath();
      ctx.arc(lane2X, easeY, compact ? 5 : 6.2, 0, Math.PI * 2);
      ctx.fill();

      // Bottom velocity bar inside right panel
      const barX = panelX + 8;
      const barW = panelW - 16;
      const barY = cardY + cardH - (compact ? 12 : 16);
      const barH = 5;
      roundRect(ctx, barX, barY, barW, barH, 3);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.1)';
      ctx.fill();
      const speedNorm = clamp(slope / 1.55, 0, 1);
      roundRect(ctx, barX, barY, Math.max(3, barW * speedNorm), barH, 3);
      ctx.fillStyle = '#ea580c';
      ctx.fill();

      if (!compact) {
        ctx.fillStyle = '#52525b';
        ctx.font = '600 8.5px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('VEL', barX, barY - 6);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ea580c';
        ctx.fillText(`${slope.toFixed(2)}x`, barX + barW, barY - 6);
      }
    }
    ctx.restore();

    drawBadge(ctx, `ease-in-out · v=${slope.toFixed(2)}x`, w, h, false);
  },

  // 2. OVERSHOOT / SPRING — Apple WWDC damped harmonic spring curve + synced iOS pill
  'overshoot-spring': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Clean Apple Keynote paper-grey background (exact reference tone #eef0ed)
    ctx.fillStyle = '#eef0ed';
    ctx.fillRect(0, 0, w, h);

    // Damped spring parameters matching bounce = 50% (zeta ≈ 0.36, peak overshoot ~1.29 or tuned ~1.18)
    const stiffness = 135;
    const damping = 8.4; // zeta ≈ 0.36 -> crisp visible overshoot + subtle undershoot + settle

    const cycle = 3.2;
    const simDur = 1.65; // seconds of spring simulation
    const u = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.62, 0, 1) * simDur
      : (t % cycle) < 2.5
        ? clamp(((t % cycle) / 2.2) * simDur, 0, simDur)
        : simDur;

    const val = springEval(u, stiffness, damping);

    // Graph area (left ~68%)
    const gLeft = compact ? 16 : 26;
    const gRight = Math.round(w * (compact ? 0.69 : 0.68));
    const gW = gRight - gLeft;
    const baseY = Math.round(h * 0.72);
    const targetY = Math.round(h * 0.36);
    const spanY = baseY - targetY;

    ctx.save();

    // Highlight subtle overshoot zone above target line
    ctx.fillStyle = 'rgba(0, 113, 227, 0.055)';
    ctx.fillRect(gLeft, targetY - spanY * 0.38, gW, spanY * 0.38);

    // Baseline (0) and Target Line (1.0) matching Apple WWDC slide
    ctx.strokeStyle = 'rgba(28, 28, 30, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gLeft, baseY);
    ctx.lineTo(gRight, baseY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(28, 28, 30, 0.38)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(gLeft, targetY);
    ctx.lineTo(gRight, targetY);
    ctx.stroke();

    // Target label
    ctx.fillStyle = 'rgba(28, 28, 30, 0.5)';
    ctx.font = `600 ${compact ? 8.5 : 9.5}px ui-monospace, monospace`;
    ctx.textAlign = 'right';
    ctx.fillText('TARGET 1.0', gRight, targetY - 6);

    // Ghost full spring curve
    const samples = 110;
    let peakX = gLeft;
    let peakY = targetY;
    let peakVal = 1;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const su = (i / samples) * simDur;
      const sv = springEval(su, stiffness, damping);
      const px = gLeft + (i / samples) * gW;
      const py = baseY - sv * spanY;
      if (sv > peakVal) {
        peakVal = sv;
        peakX = px;
        peakY = py;
      }
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(0, 113, 227, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Live animated Apple-blue spring curve up to `u`
    const curRatio = clamp(u / simDur, 0, 1);
    const activeN = Math.max(1, Math.round(curRatio * samples));
    ctx.beginPath();
    for (let i = 0; i <= activeN; i++) {
      const su = (i / activeN) * u;
      const sv = springEval(su, stiffness, damping);
      const px = gLeft + (su / simDur) * gW;
      const py = baseY - sv * spanY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#0071e3';
    ctx.lineWidth = compact ? 2.2 : 2.8;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Overshoot peak callout once playhead passes peak
    const peakT = ((peakX - gLeft) / gW) * simDur;
    if (u >= peakT * 0.92) {
      const alpha = smoothstep(peakT * 0.92, peakT + 0.1, u);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = 'rgba(0, 113, 227, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX, targetY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0071e3';
      ctx.font = `600 ${compact ? 8.5 : 9.5}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`+${Math.round((peakVal - 1) * 100)}% overshoot`, peakX, peakY - 8);
      ctx.restore();
    }

    // Current dot on spring curve
    const dotX = gLeft + curRatio * gW;
    const dotY = baseY - val * spanY;
    ctx.fillStyle = 'rgba(0, 113, 227, 0.18)';
    ctx.beginPath();
    ctx.arc(dotX, dotY, compact ? 7 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0071e3';
    ctx.beginPath();
    ctx.arc(dotX, dotY, compact ? 3.8 : 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Exact WWDC centered caption below baseline
    ctx.fillStyle = '#1d1d1f';
    ctx.font = `500 ${compact ? 10.5 : 12.5}px -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('bounce = 50%', gLeft + gW / 2, baseY + (compact ? 18 : 22));

    // Right panel: Synced iOS pill/card overshooting past target notch
    const rx = gRight + (compact ? 12 : 20);
    const rw = w - rx - (compact ? 10 : 16);
    if (rw > 40) {
      const railX = rx + rw / 2;
      // Vertical track
      ctx.strokeStyle = 'rgba(28, 28, 30, 0.12)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(railX, targetY - spanY * 0.34);
      ctx.lineTo(railX, baseY);
      ctx.stroke();

      // Target notch on rail
      ctx.strokeStyle = 'rgba(0, 113, 227, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx + 4, targetY);
      ctx.lineTo(rx + rw - 4, targetY);
      ctx.stroke();

      // Springing iOS pill
      const pillW = Math.min(rw - 4, compact ? 46 : 74);
      const pillH = compact ? 22 : 28;
      const pillX = railX - pillW / 2;
      const pillY = dotY - pillH / 2;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 113, 227, 0.25)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fillStyle = val > 1.01 ? '#0a84ff' : '#0071e3';
      ctx.fill();
      ctx.restore();

      // Subtle inner highlight
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${compact ? 8.5 : 10}px -apple-system, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val > 1.01 ? 'SPRING' : 'SETTLE', railX, dotY + 0.5);
    }

    ctx.restore();

    drawBadge(ctx, `spring(bounce: 0.50) · y=${val.toFixed(2)}`, w, h, false);
  },

  // 3. STAGGER — GSAP 5 colorful rounded blocks rotating & emerging left-to-right + mini timeline
  'stagger': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Deep charcoal GSAP stage (#111214)
    ctx.fillStyle = '#111214';
    ctx.fillRect(0, 0, w, h);

    // Exact 5 GSAP gradient palettes from stagger.webp
    const palettes = [
      ['#00e65b', '#b5ff9d'], // Green -> Lime
      ['#ffd1f7', '#4a5cff'], // Pink-lavender -> Periwinkle
      ['#ff7a00', '#ffc2f5'], // Orange -> Soft Pink
      ['#f5c6ff', '#4558ff'], // Lavender -> Indigo
      ['#00df66', '#9dff8a'], // Emerald -> Lime
    ];

    const count = 5;
    const staggerStep = 0.12;
    const itemDur = 0.58;
    const totalIn = (count - 1) * staggerStep + itemDur; // ~1.06s
    const cycle = 2.8;

    const rawT = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1) * (totalIn + 0.35)
      : t % cycle;

    // Map cycle time to entrance -> hold -> smooth staggered exit
    let playT = rawT;
    let exiting = false;
    if (!state.pointer.inside && rawT > 1.85) {
      exiting = true;
      playT = (rawT - 1.85) * 1.15;
    }

    // Upper hero stage: 5 rotating rounded squares
    const padX = compact ? 18 : 30;
    const availW = w - padX * 2;
    const gap = compact ? 10 : 16;
    const boxSize = Math.min(compact ? 34 : 56, (availW - gap * (count - 1)) / count);
    const totalRowW = boxSize * count + gap * (count - 1);
    const startX = (w - totalRowW) / 2;
    const rowCY = Math.round(h * (compact ? 0.38 : 0.36));

    ctx.save();
    for (let i = 0; i < count; i++) {
      const delay = i * staggerStep;
      let p;
      let alpha;
      let rot;
      let scale;
      let dy;

      if (!exiting) {
        const local = clamp((playT - delay) / itemDur, 0, 1);
        p = easeOutBack(local, 1.35);
        alpha = smoothstep(0, 0.35, local);
        rot = lerp(-0.95, 0, easeOutCubic(local));
        scale = lerp(0.58, 1.0, p);
        dy = lerp(10, 0, easeOutCubic(local));
      } else {
        const local = clamp((playT - delay * 0.7) / 0.42, 0, 1);
        alpha = 1 - smoothstep(0, 0.85, local);
        rot = lerp(0, 0.55, easeInCubic(local));
        scale = lerp(1.0, 0.65, easeInCubic(local));
        dy = lerp(0, -8, easeInCubic(local));
      }

      const cx = startX + i * (boxSize + gap) + boxSize / 2;
      const cy = rowCY + dy;

      // Subtle resting slot outline
      ctx.save();
      roundRect(ctx, cx - boxSize / 2, rowCY - boxSize / 2, boxSize, boxSize, boxSize * 0.22);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      if (alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(scale, scale);

        const hs = boxSize / 2;
        const grad = ctx.createLinearGradient(-hs, -hs, hs, hs);
        grad.addColorStop(0, palettes[i][0]);
        grad.addColorStop(1, palettes[i][1]);

        ctx.shadowColor = palettes[i][0];
        ctx.shadowBlur = compact ? 8 : 14;
        ctx.shadowOffsetY = 2;

        roundRect(ctx, -hs, -hs, boxSize, boxSize, boxSize * 0.22);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }
    }

    // Crisp horizontal hairline divider (matching reference strip aesthetic)
    const divY = Math.round(h * (compact ? 0.61 : 0.58));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX * 0.7, divY);
    ctx.lineTo(w - padX * 0.7, divY);
    ctx.stroke();

    // Lower mini Stagger Timeline (5 offset bars + sweeping playhead)
    const tlLeft = padX + (compact ? 8 : 26);
    const tlRight = w - padX;
    const tlW = tlRight - tlLeft;
    const tlTop = divY + (compact ? 7 : 10);
    const tlBot = h - (compact ? 32 : 38);
    const rowStep = (tlBot - tlTop) / count;
    const barH = Math.max(3.5, Math.min(6, rowStep * 0.55));
    const maxTime = totalIn + 0.2;

    for (let i = 0; i < count; i++) {
      const delay = i * staggerStep;
      const by = tlTop + i * rowStep + (rowStep - barH) / 2;
      const bx = tlLeft + (delay / maxTime) * tlW;
      const bw = (itemDur / maxTime) * tlW;

      // Track background
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      roundRect(ctx, tlLeft, by, tlW, barH, barH / 2);
      ctx.fill();

      // Stagger bar
      const barGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      barGrad.addColorStop(0, palettes[i][0]);
      barGrad.addColorStop(1, palettes[i][1]);
      ctx.fillStyle = barGrad;
      ctx.globalAlpha = exiting ? 0.4 : 0.92;
      roundRect(ctx, bx, by, bw, barH, barH / 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Delay label on left (non-compact)
      if (!compact) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.font = '500 8px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+${(delay).toFixed(2)}s`, tlLeft - 6, by + barH / 2 + 0.5);
      }
    }

    // Live playhead sweeping across the stagger timeline
    const headNorm = clamp((exiting ? maxTime : playT) / maxTime, 0, 1);
    const headX = tlLeft + headNorm * tlW;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(headX, tlTop - 3);
    ctx.lineTo(headX, tlBot + 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(headX, tlTop - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    drawBadge(ctx, `stagger: +${staggerStep.toFixed(2)}s · 5 items`, w, h, true);
  },

  // 4. SHARED ELEMENT TRANSITION — Android Compose Cupcake List ⇄ Detail with REAL cropped cupcake photo!
  'shared-element-transition': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Warm editorial studio backdrop (matching reference beige margin #f2eee6)
    ctx.fillStyle = '#f2eee6';
    ctx.fillRect(0, 0, w, h);

    // Smooth List (0) <-> Detail (1) transition with comfortable holds at both ends
    const cycle = 4.4;
    const ct = t % cycle;
    let p;
    if (state.pointer.inside) {
      p = clamp((state.pointer.x - 0.15) / 0.7, 0, 1);
    } else if (ct < 0.85) {
      p = 0;
    } else if (ct < 2.05) {
      p = easeInOutCubic((ct - 0.85) / 1.2);
    } else if (ct < 3.0) {
      p = 1;
    } else if (ct < 4.1) {
      p = 1 - easeInOutCubic((ct - 3.0) / 1.1);
    } else {
      p = 0;
    }

    // Centered crisp Android Material phone frame
    const phoneH = Math.min(h - (compact ? 18 : 26), compact ? 132 : 232);
    const phoneW = Math.round(phoneH * 0.68);
    const px = Math.round((w - phoneW) / 2);
    const py = Math.round((h - phoneH) / 2) - (compact ? 2 : 0);

    // Subtle side state indicators when wide enough (List on left, Detail on right)
    if (!compact && w > phoneW + 130) {
      const sideY = py + phoneH * 0.42;
      ctx.save();
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textBaseline = 'middle';

      // Left: LIST indicator
      ctx.textAlign = 'right';
      ctx.fillStyle = p < 0.5 ? '#18181b' : 'rgba(24, 24, 27, 0.35)';
      ctx.fillText('LIST VIEW', px - 18, sideY);
      ctx.font = '500 9px system-ui, sans-serif';
      ctx.fillStyle = p < 0.5 ? '#52525b' : 'rgba(24, 24, 27, 0.25)';
      ctx.fillText('Small avatar', px - 18, sideY + 14);

      // Right: DETAIL indicator
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = p >= 0.5 ? '#18181b' : 'rgba(24, 24, 27, 0.35)';
      ctx.fillText('DETAIL VIEW', px + phoneW + 18, sideY);
      ctx.font = '500 9px system-ui, sans-serif';
      ctx.fillStyle = p >= 0.5 ? '#52525b' : 'rgba(24, 24, 27, 0.25)';
      ctx.fillText('Expanded hero', px + phoneW + 18, sideY + 14);
      ctx.restore();
    }

    // Phone drop shadow & body
    ctx.save();
    ctx.shadowColor = 'rgba(24, 24, 27, 0.16)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    roundRect(ctx, px, py, phoneW, phoneH, compact ? 10 : 14);
    ctx.fillStyle = '#faf9fc';
    ctx.fill();
    ctx.restore();

    // Clip to phone interior
    ctx.save();
    roundRect(ctx, px, py, phoneW, phoneH, compact ? 10 : 14);
    ctx.clip();

    // Phone screen background
    ctx.fillStyle = '#faf9fc';
    ctx.fillRect(px, py, phoneW, phoneH);

    // Exact Android Material status bar (#757575, "10:10", "3G", signal/battery)
    const sbH = Math.max(11, Math.round(phoneH * 0.068));
    ctx.fillStyle = '#757575';
    ctx.fillRect(px, py, phoneW, sbH);
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.max(7, Math.round(sbH * 0.62))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('10:10', px + 6, py + sbH / 2 + 0.5);

    // Right status icons (3G + triangle + battery)
    ctx.textAlign = 'right';
    ctx.fillText('3G', px + phoneW - 22, py + sbH / 2 + 0.5);
    ctx.fillRect(px + phoneW - 10, py + sbH * 0.28, 4.5, sbH * 0.44);
    ctx.beginPath();
    ctx.moveTo(px + phoneW - 19, py + sbH * 0.72);
    ctx.lineTo(px + phoneW - 13, py + sbH * 0.72);
    ctx.lineTo(px + phoneW - 13, py + sbH * 0.28);
    ctx.closePath();
    ctx.fill();

    // Screen content rect below status bar
    const sx0 = px;
    const sy0 = py + sbH;
    const sw = phoneW;
    const sh = phoneH - sbH;

    // Subtle sibling list items (visible in List View, fade out during transition)
    const listAlpha = 1 - smoothstep(0.0, 0.35, p);
    if (listAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = listAlpha * 0.55;
      for (let row = 1; row <= 2; row++) {
        const ry = sy0 + 6 + row * (sh * 0.23);
        const rw = sw * 0.54;
        const rh = sh * 0.195;
        roundRect(ctx, sx0 + 6, ry, rw, rh, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Placeholder mini circle + line
        const mr = rh * 0.34;
        ctx.fillStyle = '#e5e7eb';
        ctx.beginPath();
        ctx.arc(sx0 + 6 + mr + 5, ry + rh / 2, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(sx0 + 6 + mr * 2 + 10, ry + rh * 0.32, rw * 0.34, 4);
      }
      ctx.restore();
    }

    // Geometry for State A (List card at top-left) & State B (Detail card filling lower area)
    const cardA = { x: sx0 + 6, y: sy0 + 6, w: sw * 0.54, h: sh * 0.21 };
    const cardB = { x: sx0 + 6, y: sy0 + sh * 0.35, w: sw - 12, h: sh * 0.62 };

    const curCard = {
      x: lerp(cardA.x, cardB.x, p),
      y: lerp(cardA.y, cardB.y, p),
      w: lerp(cardA.w, cardB.w, p),
      h: lerp(cardA.h, cardB.h, p),
    };

    // Shared circular Cupcake photo center & radius
    const rA = Math.min(cardA.h * 0.39, sw * 0.13);
    const cxA = cardA.x + rA + 5;
    const cyA = cardA.y + cardA.h * 0.5;

    const rB = Math.min(cardB.w * 0.27, cardB.h * 0.28);
    const cxB = cardB.x + rB + 8;
    const cyB = cardB.y + rB + 8;

    // Curved arc path for shared element motion (subtle outward bow)
    const arcLift = Math.sin(p * Math.PI) * sw * 0.08;
    const curCX = lerp(cxA, cxB, p) + arcLift;
    const curCY = lerp(cyA, cyB, p);
    const curR = lerp(rA, rB, p);

    // Subtle dashed motion arc + ghost endpoints showing shared-element continuity
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cxA, cyA);
    ctx.quadraticCurveTo((cxA + cxB) / 2 + sw * 0.16, (cyA + cyB) / 2, cxB, cyB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost start/end circles
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cxA, cyA, rA, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cxB, cyB, rB, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Shared Card Container
    roundRect(ctx, curCard.x, curCard.y, curCard.w, curCard.h, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Shared Circular Cupcake Photo — cropped directly from Frame 3 of shared-element-transition.webp!
    ctx.save();
    ctx.beginPath();
    ctx.arc(curCX, curCY, curR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    if (state.img && state.img.naturalWidth) {
      // Measured exact Frame 3 circular cupcake photo in 640x400 reference:
      // x: 444..544 (0.694..0.850, sw=0.156), y: 172..272 (0.430..0.680, sh=0.250)
      drawImageFit(ctx, state.img, curCX - curR, curCY - curR, curR * 2, curR * 2, {
        sx: 0.694,
        sy: 0.43,
        sw: 0.156,
        sh: 0.25,
        fit: 'cover',
      });
    } else {
      // Graceful fallback matching the pastel mint-blue cupcake photo palette
      ctx.fillStyle = '#c9ebee';
      ctx.fillRect(curCX - curR, curCY - curR, curR * 2, curR * 2);
      ctx.fillStyle = '#f3d8e3';
      ctx.fillRect(curCX - curR, curCY + curR * 0.38, curR * 2, curR * 0.62);
      ctx.fillStyle = '#c48352';
      ctx.beginPath();
      ctx.arc(curCX, curCY + curR * 0.22, curR * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8ad9d2';
      ctx.beginPath();
      ctx.arc(curCX, curCY + curR * 0.02, curR * 0.34, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();

    // Subtle crisp ring around active shared photo
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(curCX, curCY, curR, 0, Math.PI * 2);
    ctx.stroke();

    // Shared "Cupcake" Title interpolating smoothly from top-right of small circle -> below large circle
    const titleAX = cxA + rA + 5;
    const titleAY = cardA.y + (compact ? 9 : 13);
    const titleBX = cardB.x + 8;
    const titleBY = cyB + rB + (compact ? 10 : 14);
    const curTX = lerp(titleAX, titleBX, p);
    const curTY = lerp(titleAY, titleBY, p);
    const titleSize = lerp(compact ? 7.5 : 9.5, compact ? 10 : 13.5, p);

    ctx.fillStyle = '#1f2937';
    ctx.font = `500 ${titleSize.toFixed(1)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Cupcake', curTX, curTY);

    // Detail View body paragraph fading & sliding in cleanly as p -> 1
    const bodyAlpha = smoothstep(0.55, 0.96, p);
    if (bodyAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = bodyAlpha;
      const bodyY0 = titleBY + (compact ? 9 : 13) + (1 - bodyAlpha) * 6;
      const lineH = compact ? 6.5 : 9;
      ctx.fillStyle = '#4b5563';
      ctx.font = `400 ${compact ? 5.6 : 7.3}px system-ui, -apple-system, sans-serif`;
      const lines = [
        'Lorem ipsum dolor sit amet, consectetur',
        'adipiscing elit. Curabitur sit amet lobortis',
        'velit. Lorem ipsum dolor sit amet, elit.',
        'Curabitur sagittis, lectus posuere massa.',
      ];
      const maxLines = compact ? 3 : 4;
      for (let i = 0; i < maxLines; i++) {
        if (bodyY0 + i * lineH < curCard.y + curCard.h - 4) {
          ctx.fillText(lines[i], cardB.x + 8, bodyY0 + i * lineH);
        }
      }
      ctx.restore();
    }

    // Phone outer bezel stroke
    ctx.restore();
    roundRect(ctx, px, py, phoneW, phoneH, compact ? 10 : 14);
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const pct = Math.round(p * 100);
    drawBadge(ctx, `SharedElement · List ⇄ Detail · ${pct}%`, w, h, false);
  },

  // 5. SKELETON SCREEN — MUI 3-column video grid with shimmer sweep -> zero-CLS content reveal
  'skeleton-screen': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Clean MUI paper-white backdrop
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 0, w, h);

    // Cycle: 0..2.6s shimmer loading, 2.6..4.8s loaded cards, 4.8..5.4s fade back
    const cycle = 5.4;
    const ct = t % cycle;
    const manual = state.pointer.inside;
    const revealGlobal = manual
      ? smoothstep(0.35, 0.72, state.pointer.x)
      : ct < 2.4
        ? 0
        : ct < 3.1
          ? smoothstep(2.4, 3.1, ct)
          : ct < 4.7
            ? 1
            : 1 - smoothstep(4.7, 5.25, ct);

    // 3-column MUI layout geometry
    const padX = compact ? 14 : 24;
    const padTop = compact ? 16 : 26;
    const gap = compact ? 8 : 12;
    const cardW = (w - padX * 2 - gap * 2) / 3;
    const thumbH = Math.min(cardW * 0.92, h * (compact ? 0.46 : 0.48));
    const bar1Y = padTop + thumbH + (compact ? 8 : 12);
    const bar1H = compact ? 8 : 11;
    const bar2Y = bar1Y + bar1H + (compact ? 6 : 8);
    const bar2H = compact ? 8 : 11;

    // Loaded card editorial presets (zero layout shift!)
    const cards = [
      {
        bg1: '#1e3a5f',
        bg2: '#3b82f6',
        accent: '#93c5fd',
        dur: '04:12',
        title: 'Motion Curves 101',
        sub: 'Design Lab · 24K',
      },
      {
        bg1: '#3b1d4a',
        bg2: '#c026d3',
        accent: '#f0abfc',
        dur: '08:45',
        title: 'Spring Physics UI',
        sub: 'Craft Studio · 18K',
      },
      {
        bg1: '#143d32',
        bg2: '#10b981',
        accent: '#6ee7b7',
        dur: '03:28',
        title: 'Layout Transitions',
        sub: 'UI Weekly · 31K',
      },
    ];

    // Shimmer wave position sweeping left -> right
    const shimmerPhase = ((t * 0.85) % 1.45) - 0.22;
    const shimmerX = shimmerPhase * w;
    const shimmerW = w * 0.28;

    for (let i = 0; i < 3; i++) {
      const cx = padX + i * (cardW + gap);
      const localReveal = manual
        ? revealGlobal
        : clamp((revealGlobal - i * 0.14) / 0.72, 0, 1);

      // --- 1) SKELETON LAYER (crisp editorial warm-stone placeholders) ---
      if (localReveal < 0.99) {
        ctx.save();
        ctx.globalAlpha = 1 - localReveal;

        // Thumbnail stone rect with hairline border
        roundRect(ctx, cx, padTop, cardW, thumbH, 5);
        ctx.fillStyle = '#cbc4b8';
        ctx.fill();
        ctx.strokeStyle = 'rgba(28, 26, 23, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Line 1 (full width rounded bar)
        roundRect(ctx, cx, bar1Y, cardW, bar1H, 4);
        ctx.fillStyle = '#d3cdc2';
        ctx.fill();

        // Line 2 (60% width rounded bar)
        roundRect(ctx, cx, bar2Y, cardW * 0.6, bar2H, 4);
        ctx.fillStyle = '#dad4ca';
        ctx.fill();

        // Clip to the 3 skeleton shapes & paint angled shimmer wave
        ctx.beginPath();
        roundRect(ctx, cx, padTop, cardW, thumbH, 3);
        ctx.clip();
        const sg = ctx.createLinearGradient(shimmerX - shimmerW, padTop, shimmerX + shimmerW, padTop + thumbH * 0.35);
        sg.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sg.addColorStop(0.5, 'rgba(255, 255, 255, 0.68)');
        sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(cx, padTop, cardW, thumbH);
        ctx.restore();

        // Shimmer on text bars too
        ctx.save();
        ctx.globalAlpha = 1 - localReveal;
        const sgBar = ctx.createLinearGradient(shimmerX - shimmerW, 0, shimmerX + shimmerW, 0);
        sgBar.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sgBar.addColorStop(0.5, 'rgba(255, 255, 255, 0.72)');
        sgBar.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sgBar;
        roundRect(ctx, cx, bar1Y, cardW, bar1H, 4);
        ctx.fill();
        roundRect(ctx, cx, bar2Y, cardW * 0.6, bar2H, 4);
        ctx.fill();
        ctx.restore();
      }

      // --- 2) LOADED LAYER (exact same bounding boxes -> CLS 0.00) ---
      if (localReveal > 0.01) {
        const c = cards[i];
        ctx.save();
        ctx.globalAlpha = localReveal;

        // Thumbnail rich gradient artwork
        roundRect(ctx, cx, padTop, cardW, thumbH, 4);
        const tg = ctx.createLinearGradient(cx, padTop, cx + cardW, padTop + thumbH);
        tg.addColorStop(0, c.bg1);
        tg.addColorStop(1, c.bg2);
        ctx.fillStyle = tg;
        ctx.fill();

        // Minimal geometric visual inside thumbnail
        ctx.save();
        roundRect(ctx, cx, padTop, cardW, thumbH, 4);
        ctx.clip();
        ctx.fillStyle = c.accent;
        ctx.globalAlpha = localReveal * 0.25;
        ctx.beginPath();
        ctx.arc(cx + cardW * 0.75, padTop + thumbH * 0.3, cardW * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = localReveal * 0.85;
        // Center play triangle
        const pcx = cx + cardW / 2;
        const pcy = padTop + thumbH / 2;
        const pr = compact ? 7 : 10;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.moveTo(pcx - pr * 0.35, pcy - pr * 0.52);
        ctx.lineTo(pcx + pr * 0.62, pcy);
        ctx.lineTo(pcx - pr * 0.35, pcy + pr * 0.52);
        ctx.closePath();
        ctx.fill();

        // Duration pill
        if (!compact) {
          roundRect(ctx, cx + cardW - 32, padTop + thumbH - 16, 28, 12, 3);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '600 7.5px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(c.dur, cx + cardW - 18, padTop + thumbH - 10);
        }
        ctx.restore();

        // Title & subtitle aligned 1:1 with the skeleton bars
        ctx.fillStyle = '#18181b';
        ctx.font = `600 ${compact ? 7.5 : 9.5}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(compact ? c.title.slice(0, 10) : c.title, cx + 1, bar1Y + bar1H / 2);

        ctx.fillStyle = '#71717a';
        ctx.font = `500 ${compact ? 6.5 : 8}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(compact ? c.sub.slice(0, 9) : c.sub, cx + 1, bar2Y + bar2H / 2);

        ctx.restore();
      }
    }

    const phaseText = revealGlobal < 0.5 ? 'Shimmer Loading…' : 'Loaded (CLS 0.00)';
    drawBadge(ctx, `Skeleton · ${phaseText}`, w, h, false);
  },

  // 6. ANTICIPATION — Real 1887 Muybridge standing broad jump (Crouch wind-up -> Explosive launch!)
  'anticipation': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Deep archival darkroom charcoal backdrop
    ctx.fillStyle = '#141311';
    ctx.fillRect(0, 0, w, h);

    // Cycle: long coiled anticipation hold (0..1.45s) -> explosive launch (1.45..2.65s) -> reset
    const cycle = 2.85;
    const ct = t % cycle;
    let phase; // 0 = wind-up crouch, 1 = launch
    let windupEnergy = 0;
    let launchBlend = 0;

    if (state.pointer.inside) {
      launchBlend = smoothstep(0.42, 0.58, state.pointer.x);
      windupEnergy = clamp(state.pointer.x / 0.45, 0, 1) * (1 - launchBlend);
      phase = launchBlend > 0.5 ? 1 : 0;
    } else if (ct < 1.45) {
      phase = 0;
      windupEnergy = smoothstep(0.15, 1.25, ct);
      launchBlend = 0;
    } else if (ct < 1.68) {
      phase = 1;
      launchBlend = easeOutCubic((ct - 1.45) / 0.23);
      windupEnergy = 1 - launchBlend;
    } else if (ct < 2.6) {
      phase = 1;
      launchBlend = 1;
      windupEnergy = 0;
    } else {
      phase = 0;
      launchBlend = 1 - smoothstep(2.6, 2.85, ct);
      windupEnergy = 0;
    }

    // Main film viewport rect
    const padX = compact ? 12 : 20;
    const padTop = compact ? 10 : 14;
    const padBot = compact ? 34 : 40;
    const fw = w - padX * 2;
    const fh = h - padTop - padBot;

    ctx.save();
    roundRect(ctx, padX, padTop, fw, fh, 8);
    ctx.fillStyle = '#1c1a17';
    ctx.fill();
    ctx.clip();

    if (state.img && state.img.naturalWidth) {
      // Frame 1 (left half of anticipation.webp): crouched, arms pulled far back
      // Frame 2 (right half of anticipation.webp): fully extended, leaping forward/up
      const crouchRect = { sx: 0.004, sy: 0.01, sw: 0.486, sh: 0.98, fit: 'cover' };
      const launchRect = { sx: 0.508, sy: 0.01, sw: 0.486, sh: 0.98, fit: 'cover' };

      // Slight downward coil compression during wind-up
      const coilDY = windupEnergy * (compact ? 2.5 : 4);
      const launchDX = launchBlend * (compact ? 3 : 5);
      const launchDY = -launchBlend * (compact ? 2 : 3.5);

      if (launchBlend < 0.99) {
        ctx.save();
        ctx.globalAlpha = 1 - launchBlend * 0.82;
        ctx.translate(0, coilDY);
        drawImageFit(ctx, state.img, padX, padTop, fw, fh, crouchRect);
        ctx.restore();
      }

      if (launchBlend > 0.01) {
        ctx.save();
        ctx.globalAlpha = launchBlend;
        ctx.translate(launchDX, launchDY);
        drawImageFit(ctx, state.img, padX, padTop, fw, fh, launchRect);
        ctx.restore();
      }
    } else {
      // Fallback archival grid
      ctx.strokeStyle = 'rgba(255, 245, 225, 0.12)';
      for (let y = padTop; y < padTop + fh; y += 8) {
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(padX + fw, y);
        ctx.stroke();
      }
    }

    // Warm archival vignette
    const vig = ctx.createRadialGradient(
      padX + fw * 0.5,
      padTop + fh * 0.5,
      Math.min(fw, fh) * 0.25,
      padX + fw * 0.5,
      padTop + fh * 0.5,
      Math.max(fw, fh) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(12, 10, 8, 0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(padX, padTop, fw, fh);

    // Kinetic vector overlay: Amber coiled backward arrow during Wind-up; Bright forward arc on Launch
    if (launchBlend < 0.5) {
      const a = 0.45 + 0.55 * windupEnergy;
      ctx.save();
      ctx.globalAlpha = a * (1 - launchBlend * 2);
      const ax1 = padX + fw * 0.36;
      const ay1 = padTop + fh * 0.52;
      const pull = (compact ? 18 : 28) * (0.5 + 0.5 * windupEnergy);
      const ax2 = ax1 - pull;
      const ay2 = ay1 - pull * 0.35;

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = compact ? 2 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax1, ay1);
      ctx.lineTo(ax2, ay2);
      ctx.stroke();

      // Arrowhead pointing back-up along arms
      const ang = Math.atan2(ay2 - ay1, ax2 - ax1);
      ctx.beginPath();
      ctx.moveTo(ax2, ay2);
      ctx.lineTo(ax2 - Math.cos(ang - 0.5) * 7, ay2 - Math.sin(ang - 0.5) * 7);
      ctx.moveTo(ax2, ay2);
      ctx.lineTo(ax2 - Math.cos(ang + 0.5) * 7, ay2 - Math.sin(ang + 0.5) * 7);
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.font = `600 ${compact ? 8.5 : 10}px ui-monospace, monospace`;
      ctx.textAlign = 'left';
      ctx.fillText('← COIL / WIND-UP', padX + 10, padTop + 16);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = smoothstep(0.5, 0.9, launchBlend);
      const sx = padX + fw * 0.25;
      const sy = padTop + fh * 0.78;
      const ex = padX + fw * 0.82;
      const ey = padTop + fh * 0.22;

      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = compact ? 1.8 : 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(padX + fw * 0.55, padTop + fh * 0.35, ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#38bdf8';
      ctx.font = `600 ${compact ? 8.5 : 10}px ui-monospace, monospace`;
      ctx.textAlign = 'right';
      ctx.fillText('EXPLOSIVE LAUNCH ↗', padX + fw - 10, padTop + 16);
      ctx.restore();
    }

    ctx.restore();

    // Film border
    roundRect(ctx, padX, padTop, fw, fh, 8);
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle 2-phase progress bar at top-right (never overlaps bottom-right tabs)
    const pillW = compact ? 90 : 126;
    const pillH = 6;
    const pillX = padX + fw - pillW - 8;
    const pillY = padTop + fh - 12;
    roundRect(ctx, pillX, pillY, pillW, pillH, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fill();
    const prog = state.pointer.inside ? state.pointer.x : clamp(ct / 2.6, 0, 1);
    roundRect(ctx, pillX, pillY, Math.max(4, pillW * prog), pillH, 3);
    ctx.fillStyle = phase === 0 ? '#f59e0b' : '#38bdf8';
    ctx.fill();

    drawBadge(
      ctx,
      phase === 0 ? '1. 蹲低蓄力 Wind-up' : '2. 蹬地跃起 Launch',
      w,
      h,
      true
    );
  },

  // 7. MICRO-INTERACTION — Bootstrap Switch (OFF grey left <-> ON blue right) with pointer tap, squash & ripple
  'micro-interaction': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Clean warm-white UI canvas
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 0, w, h);

    // Support direct click toggling OR automatic 3.8s tactile demo loop
    const custom = state.custom;
    if (custom.lastClick === undefined) {
      custom.lastClick = state.clickCount;
    }
    if (custom.lastClick !== state.clickCount) {
      custom.lastClick = state.clickCount;
      custom.manualMode = true;
      custom.manualOn = !custom.manualOn;
      custom.toggleT = t;
    }

    let isOn = false;
    let pressDepth = 0;
    let rippleAge = 99;
    let springP = 0;
    let cursorX = w * 0.65;
    let cursorY = h * 0.72;
    let showCursor = !custom.manualMode;

    const swW = compact ? 86 : 126;
    const swH = compact ? 44 : 62;
    const swX = (w - swW) / 2;
    const swY = (h - swH) / 2 - (compact ? 4 : 6);
    const swCX = swX + swW / 2;
    const swCY = swY + swH / 2;

    if (custom.manualMode) {
      const dt = Math.max(0, t - (custom.toggleT || 0));
      isOn = !!custom.manualOn;
      const sp = springEval(dt, 280, 18);
      springP = isOn ? sp : 1 - sp;
      rippleAge = dt;
      pressDepth = state.pointer.down ? 1 : dt < 0.09 ? 1 - dt / 0.09 : 0;
    } else {
      // Auto-loop: 0..1.9s toggle ON, 1.9..3.8s toggle OFF
      const cycle = 3.8;
      const ct = t % cycle;
      const half = ct >= 1.9;
      const lt = half ? ct - 1.9 : ct;

      // Cursor approach (0..0.45s), press (0.45..0.62s), release & toggle at 0.62s
      const targetX = half ? swX + swW * 0.72 : swX + swW * 0.3;
      const targetY = swCY + 4;
      const restX = swX + swW + (compact ? 16 : 28);
      const restY = swY + swH + (compact ? 10 : 18);

      if (lt < 0.45) {
        const a = easeInOutCubic(lt / 0.45);
        cursorX = lerp(restX, targetX, a);
        cursorY = lerp(restY, targetY, a);
      } else if (lt < 1.2) {
        cursorX = targetX;
        cursorY = targetY;
      } else {
        const a = easeInOutCubic((lt - 1.2) / 0.55);
        cursorX = lerp(targetX, restX, a);
        cursorY = lerp(targetY, restY, a);
      }

      if (lt >= 0.45 && lt < 0.62) {
        pressDepth = smoothstep(0.45, 0.54, lt);
      } else if (lt >= 0.62 && lt < 0.72) {
        pressDepth = 1 - (lt - 0.62) / 0.1;
      }

      const toggled = lt >= 0.62;
      isOn = half ? !toggled : toggled;
      const dt = toggled ? lt - 0.62 : 0;
      const sp = toggled ? springEval(dt, 280, 17) : 0;
      springP = half ? (toggled ? 1 - sp : 1) : (toggled ? sp : 0);
      rippleAge = toggled ? dt : 99;
    }

    const pClamped = clamp(springP, 0, 1);

    ctx.save();

    // Expanding tactile ripple ring on toggle
    if (rippleAge < 0.55) {
      const rp = easeOutCubic(rippleAge / 0.55);
      const rr = swH * (0.55 + rp * 0.95);
      ctx.strokeStyle = isOn
        ? `rgba(13, 110, 253, ${(1 - rp) * 0.42})`
        : `rgba(108, 117, 125, ${(1 - rp) * 0.35})`;
      ctx.lineWidth = 2.2 * (1 - rp) + 0.6;
      ctx.beginPath();
      ctx.arc(swCX, swCY, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bootstrap focus halo during press / toggle
    const haloAlpha = Math.max(pressDepth * 0.32, rippleAge < 0.4 ? (1 - rippleAge / 0.4) * 0.25 : 0);
    if (haloAlpha > 0.01) {
      roundRect(ctx, swX - 5, swY - 5, swW + 10, swH + 10, (swH + 10) / 2);
      ctx.fillStyle = `rgba(13, 110, 253, ${haloAlpha})`;
      ctx.fill();
    }

    // Switch track (OFF: white + #cfd4da border -> ON: Bootstrap Blue #0d6efd)
    const trackFill = lerpColor([255, 255, 255], [13, 110, 253], pClamped);
    const trackStroke = lerpColor([207, 212, 218], [13, 110, 253], pClamped);
    roundRect(ctx, swX, swY, swW, swH, swH / 2);
    ctx.fillStyle = trackFill;
    ctx.fill();
    ctx.strokeStyle = trackStroke;
    ctx.lineWidth = compact ? 2.4 : 3.2;
    ctx.stroke();

    // Switch knob (OFF: grey #b8bcc2 on left -> ON: pure white #ffffff on right)
    // Subtle pill squash-stretch when pressed!
    const pad = swH * 0.14;
    const knobD = swH - pad * 2;
    const stretch = pressDepth * (knobD * 0.22);
    const knobW = knobD + stretch;
    const travel = swW - pad * 2 - knobD;
    const baseKX = swX + pad + travel * springP;
    const kx = clamp(baseKX - stretch * pClamped, swX + pad, swX + swW - pad - knobW);
    const ky = swY + pad;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    roundRect(ctx, kx, ky, knobW, knobD, knobD / 2);
    ctx.fillStyle = lerpColor([184, 188, 194], [255, 255, 255], pClamped);
    ctx.fill();
    ctx.restore();

    // Crisp state pill above switch: OFF / ON
    const pillY = swY - (compact ? 18 : 26);
    ctx.font = `700 ${compact ? 10 : 11.5}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pClamped > 0.5 ? '#0d6efd' : '#71717a';
    ctx.fillText(pClamped > 0.5 ? '● ON' : '○ OFF', swCX, pillY);

    // Animated pointer cursor
    if (showCursor) {
      drawCursor(ctx, cursorX, cursorY, compact ? 0.9 : 1.15, pressDepth > 0.35);
    }

    ctx.restore();

    drawBadge(
      ctx,
      custom.manualMode
        ? `Switch · ${pClamped > 0.5 ? 'ON' : 'OFF'} (click to toggle)`
        : `Switch · ${pClamped > 0.5 ? 'ON (#0d6efd)' : 'OFF'} · 180ms`,
      w,
      h,
      false
    );
  },

  // 8. SCROLL-DRIVEN ANIMATION — Chrome Polar Bear article scrolling 1:1 with bright RED top progress bar
  'scroll-driven-animation': (ctx, w, h, t, state) => {
    const compact = w < 290;

    // Warm editorial desk backdrop
    ctx.fillStyle = '#eeebe3';
    ctx.fillRect(0, 0, w, h);

    // Scroll progress 0 -> 1 -> 0 (or direct vertical pointer scrub!)
    const cycle = 5.4;
    const ct = t % cycle;
    let progress;
    if (state.pointer.inside) {
      progress = clamp((state.pointer.y - 0.12) / 0.76, 0, 1);
    } else if (ct < 2.6) {
      progress = easeInOutCubic(ct / 2.6);
    } else if (ct < 3.1) {
      progress = 1;
    } else if (ct < 5.0) {
      progress = 1 - easeInOutCubic((ct - 3.1) / 1.9);
    } else {
      progress = 0;
    }

    // Mini browser viewport centered
    const padX = compact ? 12 : 22;
    const padTop = compact ? 10 : 14;
    const padBot = compact ? 34 : 38;
    const vx = padX;
    const vy = padTop;
    const vw = w - padX * 2;
    const vh = h - padTop - padBot;

    // Browser shadow & frame
    ctx.save();
    ctx.shadowColor = 'rgba(24, 24, 27, 0.12)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, vx, vy, vw, vh, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    // Clip to browser viewport
    ctx.save();
    roundRect(ctx, vx, vy, vw, vh, 8);
    ctx.clip();

    // White article page background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(vx, vy, vw, vh);

    // Pinned RED reading progress bar at the very top (exact Chrome Polar Bear demo!)
    const barH = compact ? 5 : 7;
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(vx, vy, vw, barH);
    ctx.fillStyle = '#e61919';
    ctx.fillRect(vx, vy, Math.max(2, vw * progress), barH);

    // Scrollable Polar Bear Wikipedia-style article content (clipped below the red bar)
    const contentTop = vy + barH;
    const contentH = vh - barH;
    const scrollBarW = compact ? 7 : 10;
    const artX = vx + (compact ? 12 : 22);
    const artW = vw - scrollBarW - (compact ? 22 : 42);

    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, contentTop, vw - scrollBarW, contentH);
    ctx.clip();

    // Virtual document height & scroll offset
    const docH = compact ? 235 : 370;
    const maxScroll = Math.max(40, docH - contentH);
    const scrollY = progress * maxScroll;

    let cy = contentTop + (compact ? 16 : 22) - scrollY;

    const sections = [
      {
        heading: 'Naming and etymology',
        lines: [
          'Constantine John Phipps was the first to describe the polar',
          'bear as a distinct species in 1774 in his report about his',
          '1773 expedition towards the North Pole. He chose the name',
          'Ursus maritimus, the Latin for "maritime bear".',
        ],
      },
      {
        heading: 'Taxonomy and evolution',
        lines: [
          'The bear family, Ursidae, is thought to have split from',
          'other carnivorans about 38 million years ago. The oldest',
          'known polar bear fossil is a 130,000 to 110,000-year-old',
          'jaw bone found on Prince Charles Foreland in 2004.',
        ],
      },
      {
        heading: 'Habitat and distribution',
        lines: [
          'Polar bears are classified as marine mammals because they',
          'spend most of their lives on the sea ice of the Arctic',
          'Ocean, depending on the ocean for their food and habitat.',
        ],
      },
    ];

    const hSize = compact ? 11.5 : 16;
    const pSize = compact ? 7.5 : 10;
    const lineH = compact ? 10.5 : 14.5;

    for (const sec of sections) {
      // Serif heading (exact reference typography!)
      ctx.fillStyle = '#09090b';
      ctx.font = `700 ${hSize}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(sec.heading, artX, cy);

      // Subtle hairline rule under heading
      cy += compact ? 4 : 6;
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(artX, cy);
      ctx.lineTo(artX + artW, cy);
      ctx.stroke();

      // Clean sans-serif paragraph
      cy += compact ? 12 : 16;
      ctx.fillStyle = '#3f3f46';
      ctx.font = `400 ${pSize}px system-ui, -apple-system, sans-serif`;
      for (const line of sec.lines) {
        if (cy > contentTop - 16 && cy < vy + vh + 16) {
          ctx.fillText(line, artX, cy);
        }
        cy += lineH;
      }
      cy += compact ? 10 : 16;
    }

    ctx.restore();

    // Authentic right-side scrollbar track + thumb locked 1:1 with red progress bar
    const trackX = vx + vw - scrollBarW;
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(trackX, contentTop, scrollBarW, contentH);
    const thumbH = Math.max(18, contentH * 0.28);
    const thumbY = contentTop + 2 + (contentH - thumbH - 4) * progress;
    roundRect(ctx, trackX + 2, thumbY, scrollBarW - 4, thumbH, 3);
    ctx.fillStyle = state.pointer.inside ? '#e61919' : '#a1a1aa';
    ctx.fill();

    // Floating red percentage pill tucked cleanly at top-right inside viewport
    if (!compact) {
      const pctStr = `${Math.round(progress * 100)}%`;
      const pxPill = vx + vw - scrollBarW - 36;
      const pyPill = contentTop + 6;
      roundRect(ctx, pxPill, pyPill, 30, 15, 4);
      ctx.fillStyle = 'rgba(230, 25, 25, 0.1)';
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.font = '700 8.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pctStr, pxPill + 15, pyPill + 8);
    }

    ctx.restore();

    // Browser outer hairline border
    roundRect(ctx, vx, vy, vw, vh, 8);
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawBadge(ctx, `scroll() · progress ${Math.round(progress * 100)}%`, w, h, false);
  },
};
