// Typography & Visual Style 60fps Canvas live demos for Yihui Atlas.
// 10 terms crafted 1-to-1 with their reference imagery and editorial `look` cues.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeOutBack,
  springEval,
  roundRect,
  drawImageFit,
  drawBadge,
} from './engine.js';

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const FONT_SERIF = 'Georgia, "Times New Roman", Cambria, serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// Helper: draw crisp dashed or solid guide line
function drawLine(ctx, x1, y1, x2, y2, color, width = 1, dash = null) {
  ctx.save();
  ctx.beginPath();
  if (dash) ctx.setLineDash(dash);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

// Helper: small pill label (never placed in bottom-right .visual-tabs zone)
function drawPill(ctx, text, x, y, opts = {}) {
  const {
    bg = 'rgba(28, 26, 23, 0.82)',
    fg = '#f6f3ec',
    border = 'rgba(255, 255, 255, 0.14)',
    fontSize = 9,
    padX = 6,
    h = 17,
    align = 'left',
  } = opts;
  ctx.save();
  ctx.font = `600 ${fontSize}px ${FONT_MONO}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  const px = align === 'right' ? x - pw : align === 'center' ? x - pw / 2 : x;
  roundRect(ctx, px, y, pw, h, 5);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, px + padX, y + h / 2 + 0.5);
  ctx.restore();
}

// ============================================================================
// 1. KINETIC TYPOGRAPHY — 2x2 stroke-by-stroke cursive "play" reveal
// Ref: 4 frames on warm cream (#f0ece0): p -> pla -> plau -> play
// ============================================================================
function drawKineticTypography(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 290;

  // Warm cream paper matching reference image
  ctx.fillStyle = '#f0ece0';
  ctx.fillRect(0, 0, w, h);

  // Subtle editorial baseline & cap-height guides
  const baseY = h * 0.67;
  const capY = h * 0.25;
  drawLine(ctx, 16, baseY, w - 16, baseY, 'rgba(196, 30, 74, 0.14)', 1, [4, 4]);
  drawLine(ctx, 16, capY, w - 16, capY, 'rgba(28, 26, 23, 0.08)', 1, [2, 4]);

  // Progress 0..1 (either pointer-scrubbed or 4.8s smooth loop)
  const cycle = 4.8;
  const rawP = state.pointer.inside
    ? clamp((state.pointer.x - 0.06) / 0.88)
    : (t % cycle) / cycle;

  // 4 stages: 0..0.22 (p), 0.22..0.46 (pla), 0.46..0.70 (plau), 0.70..1.0 (play + settle)
  const frames = [
    { sx: 0.008, sy: 0.008, sw: 0.484, sh: 0.484, label: 'p', step: 1 },
    { sx: 0.508, sy: 0.008, sw: 0.484, sh: 0.484, label: 'pla', step: 2 },
    { sx: 0.008, sy: 0.508, sw: 0.484, sh: 0.484, label: 'plau', step: 3 },
    { sx: 0.508, sy: 0.508, sw: 0.484, sh: 0.484, label: 'play', step: 4 },
  ];

  // Map progress to continuous stage index 0..3.99
  const stageF = rawP < 0.78 ? (rawP / 0.78) * 3.2 : 3.2 + ((rawP - 0.78) / 0.22) * 0.8;
  const curIdx = clamp(Math.floor(stageF), 0, 3);
  const localT = clamp(stageF - curIdx, 0, 1);

  // Target frame rect (centered, generous breathing room)
  const padX = w * 0.14;
  const padY = h * 0.12;
  const fw = w - padX * 2;
  const fh = h - padY * 2 - 12;

  // Elastic micro-pop when final "play" completes
  const settlePop = curIdx === 3 ? 1 + (springEval(localT * 1.4, 240, 14) - 1) * 0.06 : 1;
  const liftY = curIdx === 3 ? -Math.sin(clamp(localT * 1.6) * Math.PI) * 3 : 0;

  if (img && img.naturalWidth) {
    ctx.save();
    ctx.translate(w / 2, h / 2 - 4 + liftY);
    ctx.scale(settlePop, settlePop);
    ctx.translate(-w / 2, -(h / 2 - 4));

    // Base frame (previous completed stroke)
    const prevIdx = Math.max(0, curIdx - 1);
    const curFrame = frames[curIdx];
    const prevFrame = frames[prevIdx];

    if (curIdx === 0) {
      // Reveal "p" from left to right with soft clip
      const reveal = easeOutCubic(clamp(localT * 1.35));
      ctx.save();
      ctx.beginPath();
      ctx.rect(padX, padY, fw * reveal, fh);
      ctx.clip();
      drawImageFit(ctx, img, padX, padY, fw, fh, {
        fit: 'contain',
        sx: curFrame.sx,
        sy: curFrame.sy,
        sw: curFrame.sw,
        sh: curFrame.sh,
      });
      ctx.restore();
    } else {
      // Draw previous frame underneath so earlier strokes stay rock-solid
      drawImageFit(ctx, img, padX, padY, fw, fh, {
        fit: 'contain',
        sx: prevFrame.sx,
        sy: prevFrame.sy,
        sw: prevFrame.sw,
        sh: prevFrame.sh,
      });

      // Directional left-to-right writing wipe + smooth alpha blend for new stroke
      const wipe = easeInOutCubic(clamp(localT * 1.45));
      const clipLeft = padX + fw * lerp(curIdx * 0.18, 1.05, wipe);
      ctx.save();
      ctx.beginPath();
      ctx.rect(padX, padY, Math.max(0, clipLeft - padX), fh);
      ctx.clip();
      ctx.globalAlpha = smoothstep(0, 0.35, localT);
      drawImageFit(ctx, img, padX, padY, fw, fh, {
        fit: 'contain',
        sx: curFrame.sx,
        sy: curFrame.sy,
        sw: curFrame.sw,
        sh: curFrame.sh,
      });
      ctx.restore();
    }

    // Subtle specular sheen sweep across completed "play"
    if (curIdx === 3 && localT > 0.25) {
      const sheenP = clamp((localT - 0.25) / 0.55);
      const sx = lerp(padX - 40, padX + fw + 40, sheenP);
      const grad = ctx.createLinearGradient(sx - 28, padY, sx + 28, padY + fh);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.28)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(padX, padY, fw, fh);
    }

    ctx.restore();
  } else {
    // Fallback expressive kinetic type if image not yet loaded
    ctx.save();
    ctx.font = `italic 800 ${Math.round(h * 0.34)}px ${FONT_SERIF}`;
    ctx.fillStyle = '#c41e4a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(frames[curIdx].label, w / 2, h / 2);
    ctx.restore();
  }

  // Animated crimson writing nib indicator along the baseline
  const nibX = lerp(w * 0.22, w * 0.78, easeInOutCubic(clamp(rawP / 0.85)));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w * 0.22, baseY);
  ctx.lineTo(nibX, baseY);
  ctx.strokeStyle = 'rgba(196, 30, 74, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(nibX, baseY, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#c41e4a';
  ctx.fill();
  ctx.restore();

  // Top-right 4-step sequence pills
  const stepGap = compact ? 18 : 24;
  const startX = w - 12 - stepGap * 4 + 4;
  for (let i = 0; i < 4; i++) {
    const active = i <= curIdx;
    const isCurrent = i === curIdx;
    const bx = startX + i * stepGap;
    const by = 12;
    roundRect(ctx, bx, by, stepGap - 4, 5, 2.5);
    ctx.fillStyle = isCurrent
      ? '#c41e4a'
      : active
      ? 'rgba(196, 30, 74, 0.38)'
      : 'rgba(28, 26, 23, 0.12)';
    ctx.fill();
  }

  drawBadge(ctx, `STROKE ${curIdx + 1}/4 · ${frames[curIdx].label}`, w, h, false);
}

// ============================================================================
// 2. VISUAL HIERARCHY — Coral bold headline + 4 pink secondary lines + gaze path
// Ref: Thick coral-red bar (#dc4a4e) over 4 thin pink bars (#eaa4c2)
// ============================================================================
function drawVisualHierarchy(ctx, w, h, t, state) {
  const compact = w < 290;

  // Clean Swiss paper
  ctx.fillStyle = '#fbf9f5';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural margin rails
  const leftM = compact ? w * 0.14 : w * 0.18;
  const rightM = w * 0.08;
  const barW = w - leftM - rightM;
  drawLine(ctx, leftM - 8, 14, leftM - 8, h - 36, 'rgba(28, 26, 23, 0.07)', 1);

  // Geometry matching reference proportions
  const titleY = h * 0.22;
  const titleH = clamp(h * 0.16, 22, 42);
  const lineStartY = titleY + titleH + h * 0.11;
  const lineGap = (h * 0.78 - lineStartY) / 3;
  const lineH = clamp(h * 0.024, 3.5, 6);

  // Reading scan cycle (0..1): dwells on ① Title (0..0.38), ② Line 1 (0.38..0.64), ③ Body (0.64..1.0)
  const scanP = state.pointer.inside
    ? clamp((state.pointer.y - 0.18) / 0.65)
    : (t % 4.5) / 4.5;

  let activeTier = 0;
  let gazeX = leftM + barW * 0.28;
  let gazeY = titleY + titleH / 2;

  if (scanP < 0.38) {
    activeTier = 0;
    const p = easeInOutCubic(scanP / 0.38);
    gazeX = lerp(leftM + barW * 0.12, leftM + barW * 0.72, p);
    gazeY = titleY + titleH / 2;
  } else if (scanP < 0.66) {
    activeTier = 1;
    const p = easeInOutCubic((scanP - 0.38) / 0.28);
    gazeX = lerp(leftM + barW * 0.1, leftM + barW * 0.68, p);
    gazeY = lineStartY + lineH / 2;
  } else {
    activeTier = 2;
    const p = easeInOutCubic((scanP - 0.66) / 0.34);
    gazeX = lerp(leftM + barW * 0.1, leftM + barW * 0.58, p);
    gazeY = lerp(lineStartY + lineGap, lineStartY + lineGap * 2.6, p);
  }

  // ① Primary bold coral-red headline block (exact ref color #dc4a4e)
  const titleGlow = activeTier === 0 ? 1 : 0.76;
  ctx.save();
  if (activeTier === 0) {
    ctx.shadowColor = 'rgba(220, 74, 78, 0.26)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
  }
  roundRect(ctx, leftM, titleY, barW, titleH, 3);
  ctx.fillStyle = `rgba(220, 74, 78, ${titleGlow})`;
  ctx.fill();
  ctx.restore();

  // Crisp subtle typographic label inside coral bar
  if (!compact) {
    ctx.save();
    ctx.font = `700 ${Math.round(titleH * 0.42)}px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.textBaseline = 'middle';
    ctx.fillText('PRIMARY HEADLINE', leftM + 12, titleY + titleH / 2 + 0.5);
    ctx.restore();
  }

  // ② & ③ 4 thin pink secondary lines (exact ref color #eaa4c2, 4th line 78% width)
  const widths = [1.0, 1.0, 1.0, 0.78];
  for (let i = 0; i < 4; i++) {
    const ly = lineStartY + i * lineGap;
    const lw = barW * widths[i];
    const isFocused = (i === 0 && activeTier === 1) || (i > 0 && activeTier === 2);
    roundRect(ctx, leftM, ly, lw, lineH, lineH / 2);
    ctx.fillStyle = isFocused ? '#d96b98' : '#eaa4c2';
    ctx.fill();
  }

  // Left-margin numbered hierarchy badges (① ② ③)
  const tiers = [
    { num: '1', label: '32px', y: titleY + titleH / 2, active: activeTier === 0 },
    { num: '2', label: '16px', y: lineStartY + lineH / 2, active: activeTier === 1 },
    { num: '3', label: '12px', y: lineStartY + lineGap * 2, active: activeTier === 2 },
  ];

  // Dotted F-pattern reading trajectory connecting ① -> ② -> ③
  ctx.save();
  ctx.beginPath();
  ctx.setLineDash([3, 3]);
  ctx.moveTo(leftM - 22, tiers[0].y);
  ctx.lineTo(leftM - 22, tiers[2].y);
  ctx.strokeStyle = 'rgba(220, 74, 78, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  for (const tier of tiers) {
    const cx = leftM - 22;
    const r = tier.active ? 9 : 7.5;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, tier.y, r, 0, Math.PI * 2);
    ctx.fillStyle = tier.active ? '#dc4a4e' : '#ede7dc';
    ctx.fill();
    ctx.font = `700 ${tier.active ? 10 : 9}px ${FONT_MONO}`;
    ctx.fillStyle = tier.active ? '#fff' : '#7b746a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tier.num, cx, tier.y + 0.5);

    if (!compact) {
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillStyle = tier.active ? '#dc4a4e' : 'rgba(28, 26, 23, 0.38)';
      ctx.textAlign = 'right';
      ctx.fillText(tier.label, cx - 13, tier.y + 0.5);
    }
    ctx.restore();
  }

  // Animated eye-tracking focus ring
  const pulse = 1 + Math.sin(t * 6) * 0.14;
  ctx.save();
  ctx.beginPath();
  ctx.arc(gazeX, gazeY, 13 * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(220, 74, 78, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(gazeX, gazeY, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#dc4a4e';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  const tierNames = ['① DISPLAY · 32px', '② SUBHEAD · 16px', '③ BODY · 12px'];
  drawBadge(ctx, `SCAN ${tierNames[activeTier]}`, w, h, false);
}

// ============================================================================
// 3. LINE HEIGHT — Side-by-side ferry journal specimen + live morph
// Compare the same passage at two line heights.
// ============================================================================
function drawLineHeight(ctx, w, h, t, state) {
  const compact = w < 290;

  ctx.fillStyle = '#fbf9f5';
  ctx.fillRect(0, 0, w, h);

  const lines = compact
    ? ['At dusk the', 'last ferry', 'leaves a blue', 'seam across', 'the river.']
    : [
        'At dusk the last ferry',
        'leaves a blue seam',
        'across the river.',
        'For a minute the town',
        'has two rows of lamps,',
        'one on either bank.',
      ];

  // Center hairline divider
  const midX = Math.round(w * 0.49);
  const leftX = compact ? 10 : 14;
  const rx = midX + (compact ? 8 : 12);
  const leftColW = Math.max(36, midX - leftX - (compact ? 6 : 10));
  const calX = w - (compact ? 9 : 18);
  const rightColW = Math.max(36, calX - rx - (compact ? 6 : 8));
  const clipBottom = h - (compact ? 22 : 28);

  drawLine(ctx, midX, 14, midX, clipBottom, 'rgba(28, 26, 23, 0.1)', 1);

  // Animated right-column line-height: 1.05x -> 1.60x (dwell) -> 2.15x -> 1.05x
  let lh;
  if (state.pointer.inside) {
    lh = lerp(1.0, 2.2, clamp((state.pointer.y - 0.1) / 0.8));
  } else {
    const cyc = (t % 5.6) / 5.6;
    if (cyc < 0.25) lh = lerp(1.05, 1.6, easeInOutCubic(cyc / 0.25));
    else if (cyc < 0.48) lh = 1.6; // dwell on optimal 1.6x
    else if (cyc < 0.72) lh = lerp(1.6, 2.15, easeInOutCubic((cyc - 0.48) / 0.24));
    else if (cyc < 0.82) lh = 2.15;
    else lh = lerp(2.15, 1.05, easeInOutCubic((cyc - 0.82) / 0.18));
  }

  // Fit font size cleanly to the narrower column so lines never collide across the divider
  let fontSize = compact ? clamp(w * 0.042, 8, 9.6) : clamp(w * 0.031, 10.5, 14.2);
  const maxTextW = Math.min(leftColW, rightColW);
  ctx.save();
  ctx.font = `${fontSize}px ${FONT_SERIF}`;
  let widest = 0;
  for (const line of lines) widest = Math.max(widest, ctx.measureText(line).width);
  if (widest > maxTextW && widest > 0) {
    fontSize = Math.max(6.8, fontSize * (maxTextW / widest) * 0.96);
  }
  ctx.restore();

  const topY = compact ? 23 : 33;
  const isOptimal = lh >= 1.45 && lh <= 1.75;

  // Column headers
  ctx.save();
  ctx.font = `600 ${compact ? 7.5 : 9}px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(28, 26, 23, 0.48)';
  ctx.textBaseline = 'top';
  ctx.fillText('FIXED 1.08×', leftX, compact ? 9 : 11, leftColW);

  ctx.fillStyle = isOptimal ? '#15803d' : '#c93b2b';
  const liveHeader = compact
    ? `LIVE ${lh.toFixed(2)}×`
    : `LIVE ${lh.toFixed(2)}×${isOptimal ? ' · IDEAL' : ''}`;
  ctx.fillText(liveHeader, rx, compact ? 9 : 11, Math.max(36, w - rx - 8));
  ctx.restore();

  // Left column (fixed tight 1.08x, hard-clipped inside left half)
  const leftLH = fontSize * 1.08;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, topY - 4, midX - 4, clipBottom - (topY - 4));
  ctx.clip();
  ctx.font = `${fontSize}px ${FONT_SERIF}`;
  ctx.fillStyle = 'rgba(28, 26, 23, 0.78)';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < lines.length; i++) {
    const ly = topY + fontSize + i * leftLH;
    if (ly > clipBottom - 2) break;
    ctx.fillText(lines[i], leftX, ly, leftColW);
  }
  ctx.restore();

  // Right column (animated leading + baseline & leading measurement calipers, hard-clipped inside right half)
  const rightLH = fontSize * lh;
  const maxLines = Math.min(lines.length, Math.floor((clipBottom - topY - fontSize) / rightLH) + 1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(midX + 2, topY - 4, w - midX - 2, clipBottom - (topY - 4));
  ctx.clip();

  // Shaded leading band between line 0 and line 1
  if (maxLines >= 2) {
    const b0 = topY + fontSize;
    const b1 = b0 + rightLH;
    const capTop1 = b1 - fontSize * 0.72;

    // Subtle coral/green highlight in the inter-line breathing gap
    ctx.fillStyle = isOptimal ? 'rgba(21, 128, 61, 0.09)' : 'rgba(201, 59, 43, 0.09)';
    ctx.fillRect(rx - 2, b0 + 1.5, Math.max(10, calX - rx - 3), Math.max(0, capTop1 - b0 - 1.5));

    // Baseline hairlines for line 1 and line 2
    const calColor = isOptimal ? 'rgba(21, 128, 61, 0.7)' : 'rgba(201, 59, 43, 0.75)';
    drawLine(ctx, rx - 2, b0, calX + 2, b0, calColor, 1, [3, 2]);
    drawLine(ctx, rx - 2, b1, calX + 2, b1, calColor, 1, [3, 2]);

    // Vertical double-arrow caliper on right margin
    drawLine(ctx, calX, b0, calX, b1, calColor, 1.2);
    ctx.fillStyle = calColor;
    ctx.beginPath();
    ctx.moveTo(calX, b0);
    ctx.lineTo(calX - 2.3, b0 + 3.8);
    ctx.lineTo(calX + 2.3, b0 + 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(calX, b1);
    ctx.lineTo(calX - 2.3, b1 - 3.8);
    ctx.lineTo(calX + 2.3, b1 - 3.8);
    ctx.closePath();
    ctx.fill();
  }

  ctx.font = `${fontSize}px ${FONT_SERIF}`;
  ctx.fillStyle = '#181614';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < maxLines; i++) {
    const ly = topY + fontSize + i * rightLH;
    if (ly > clipBottom - 2) break;
    ctx.fillText(lines[i], rx, ly, rightColW);
  }
  ctx.restore();

  const status = lh < 1.3 ? 'CRAMPED' : lh > 1.85 ? 'LOOSE' : 'OPTIMAL';
  if (!state.isCleanThumb) drawBadge(ctx, `LEADING ${lh.toFixed(2)}× · ${status}`, w, h, false);
}

// ============================================================================
// 4. BENTO GRID — Magic UI 4-card asymmetric grid with live micro-widgets
// Ref: Save your files (narrow) + Notifications (wide) / Integrations (wide) + Calendar (narrow)
// ============================================================================
function drawBentoGrid(ctx, w, h, t, state) {
  const compact = w < 290;

  // Warm off-white matching Magic UI ref
  ctx.fillStyle = '#f6f3ec';
  ctx.fillRect(0, 0, w, h);

  const pad = compact ? 10 : 14;
  const gap = compact ? 7 : 10;
  const usableW = w - pad * 2;
  const usableH = h - pad * 2 - 22; // leave breathing room above bottom-left badge
  const rowH = (usableH - gap) / 2;

  const narrowW = (usableW - gap) * 0.37;
  const wideW = usableW - gap - narrowW;

  const cards = [
    { x: pad, y: pad, w: narrowW, h: rowH, title: 'Save your files', span: '1×1', id: 0 },
    { x: pad + narrowW + gap, y: pad, w: wideW, h: rowH, title: 'Notifications', span: '2×1', id: 1 },
    { x: pad, y: pad + rowH + gap, w: wideW, h: rowH, title: 'Integrations', span: '2×1', id: 2 },
    { x: pad + wideW + gap, y: pad + rowH + gap, w: narrowW, h: rowH, title: 'Calendar', span: '1×1', id: 3 },
  ];

  // Determine focused card (pointer hover or smooth auto cycle)
  let focusIdx = Math.floor((t * 0.55) % 4);
  if (state.pointer.inside) {
    const px = state.pointer.x * w;
    const py = state.pointer.y * h;
    for (const c of cards) {
      if (px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h) {
        focusIdx = c.id;
        break;
      }
    }
  }

  // Subtle dashed outer grid rail
  ctx.save();
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.08)';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.strokeRect(pad - 3, pad - 3, usableW + 6, usableH + 6);
  ctx.restore();

  for (const c of cards) {
    const isFocus = c.id === focusIdx;
    ctx.save();
    if (isFocus) {
      ctx.shadowColor = 'rgba(28, 26, 23, 0.11)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;
    }
    roundRect(ctx, c.x, c.y, c.w, c.h, 9);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = isFocus ? 'rgba(99, 102, 241, 0.65)' : 'rgba(28, 26, 23, 0.09)';
    ctx.lineWidth = isFocus ? 1.5 : 1;
    ctx.stroke();
    ctx.restore();

    // Clip inside card for micro-widgets
    ctx.save();
    roundRect(ctx, c.x, c.y, c.w, c.h, 9);
    ctx.clip();

    const innerPad = compact ? 7 : 10;
    const titleY = c.y + c.h - (compact ? 11 : 14);

    // Card-specific live micro-widgets matching Magic UI ref
    if (c.id === 0) {
      // Save your files: drifting mini document previews
      const drift = (t * 10) % (c.w * 0.75);
      for (let i = 0; i < 2; i++) {
        const dx = c.x + innerPad + i * (c.w * 0.56) - drift * 0.35;
        const dy = c.y + innerPad;
        const dw = c.w * 0.48;
        const dh = c.h * 0.48;
        roundRect(ctx, dx, dy, dw, dh, 4);
        ctx.fillStyle = '#f8f6f2';
        ctx.fill();
        ctx.strokeStyle = 'rgba(28,26,23,0.08)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        // mini text lines
        ctx.fillStyle = 'rgba(28,26,23,0.35)';
        ctx.fillRect(dx + 5, dy + 6, dw * 0.6, 2.5);
        ctx.fillStyle = 'rgba(28,26,23,0.14)';
        ctx.fillRect(dx + 5, dy + 12, dw * 0.75, 2);
        ctx.fillRect(dx + 5, dy + 17, dw * 0.5, 2);
      }
    } else if (c.id === 1) {
      // Notifications: staggered toast pills sliding in
      const toastColors = ['#6366f1', '#10b981', '#f59e0b'];
      for (let i = 0; i < 3; i++) {
        const phase = ((t * 0.65 + i * 0.33) % 1);
        const slide = easeOutCubic(clamp(phase * 2.2));
        const ty = c.y + innerPad + i * (compact ? 13 : 18);
        if (ty + 11 > titleY - 8) continue;
        const tx = c.x + c.w * 0.32 + (1 - slide) * 14;
        const tw = c.w * 0.6;
        roundRect(ctx, tx, ty, tw, compact ? 10 : 13, 4);
        ctx.fillStyle = '#f7f5f0';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(tx + 7, ty + (compact ? 5 : 6.5), 2.5, 0, Math.PI * 2);
        ctx.fillStyle = toastColors[i];
        ctx.fill();
        ctx.fillStyle = 'rgba(28,26,23,0.22)';
        ctx.fillRect(tx + 14, ty + (compact ? 4 : 5), tw * 0.55, 2.5);
      }
    } else if (c.id === 2) {
      // Integrations: User -> Center Hub -> 3 Service Nodes with animated data pulse
      const cy = c.y + c.h * 0.38;
      const ux = c.x + c.w * 0.18;
      const hx = c.x + c.w * 0.5;
      const sx = c.x + c.w * 0.82;
      const ys = [cy - c.h * 0.2, cy, cy + c.h * 0.2];
      const colors = ['#34a853', '#4285f4', '#fbbc05'];

      // Connector curves
      drawLine(ctx, ux, cy, hx, cy, 'rgba(28,26,23,0.14)', 1.2);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(hx, cy);
        ctx.quadraticCurveTo((hx + sx) / 2, ys[i], sx, ys[i]);
        ctx.strokeStyle = 'rgba(28,26,23,0.14)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Moving energy pulse dot
        const p = (t * 0.8 + i * 0.33) % 1;
        const px = lerp(hx, sx, p);
        const py = lerp(cy, ys[i], easeInOutCubic(p));
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = colors[i];
        ctx.fill();

        // Service node
        ctx.beginPath();
        ctx.arc(sx, ys[i], compact ? 4.5 : 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = colors[i];
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      // User & Hub circles
      ctx.beginPath();
      ctx.arc(ux, cy, compact ? 5 : 7, 0, Math.PI * 2);
      ctx.fillStyle = '#f3f1ec';
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,26,23,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hx, cy, compact ? 7 : 9.5, 0, Math.PI * 2);
      ctx.fillStyle = isFocus ? '#6366f1' : '#1f1d1a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx, cy, compact ? 2.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    } else if (c.id === 3) {
      // Calendar: crisp mini 4x3 date grid with active highlight
      const gx = c.x + innerPad;
      const gy = c.y + innerPad + 2;
      const cell = compact ? 7 : 10;
      const activeDay = Math.floor(t * 2) % 12;
      for (let idx = 0; idx < 12; idx++) {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const dx = gx + col * (cell + 3);
        const dy = gy + row * (cell + 3);
        roundRect(ctx, dx, dy, cell, cell, 2.5);
        ctx.fillStyle = idx === activeDay ? '#6366f1' : '#f1eee7';
        ctx.fill();
      }
    }

    // Card title at bottom-left of tile
    ctx.font = `600 ${compact ? 8.5 : 10.5}px ${FONT_SANS}`;
    ctx.fillStyle = '#1d1b18';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(c.title, c.x + innerPad, titleY);

    // Span pill top-right inside active tile
    if (isFocus && !compact) {
      drawPill(ctx, c.span, c.x + c.w - 6, c.y + 6, {
        align: 'right',
        bg: 'rgba(99, 102, 241, 0.12)',
        fg: '#4f46e5',
        border: 'rgba(99, 102, 241, 0.25)',
        fontSize: 8,
        h: 14,
        padX: 5,
      });
    }

    ctx.restore();
  }

  drawBadge(ctx, `BENTO · TILE ${focusIdx + 1}/4 (${cards[focusIdx].span})`, w, h, false);
}

// ============================================================================
// 5. GLASSMORPHISM — Real CC0 translucent frosted glass specimen + live specular refraction sweep
// ============================================================================
function drawGlassmorphism(ctx, w, h, t, state) {
  const compact = w < 290;
  const img = state.img;

  // Harmonious pastel violet-indigo studio backdrop matching CC0 glassmorphism.webp
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#6d5ce7');
  bg.addColorStop(0.5, '#9b7cf6');
  bg.addColorStop(1, '#d8c4ff');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Draw real CC0 square glassmorphism artwork cleanly centered (no cropping of frosted card)
  let gx = 0, gy = 0, gw = w, gh = h;
  if (img && img.naturalWidth > 0) {
    const sc = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    gw = img.naturalWidth * sc;
    gh = img.naturalHeight * sc;
    gx = (w - gw) * 0.5;
    gy = (h - gh) * 0.5;
    // Soft full-bleed blurred background fill on side wings
    ctx.save();
    ctx.filter = 'blur(18px) saturate(115%)';
    drawImageFit(ctx, img, -16, -16, w + 32, h + 32, { fit: 'cover' });
    ctx.restore();
    ctx.drawImage(img, gx, gy, gw, gh);
  }

  // Locate the real frosted glass square inside glassmorphism.webp (u: 0.17..0.82, v: 0.18..0.82)
  const cardX = gx + gw * 0.175;
  const cardY = gy + gh * 0.18;
  const cardW = gw * 0.645;
  const cardH = gh * 0.645;
  const sweep = state.pointer.inside
    ? clamp(state.pointer.x, 0, 1)
    : 0.5 + 0.45 * Math.sin(t * 0.95);
  const blurPx = Math.round(lerp(8, 24, sweep));

  // Diagonal animated glass specular sheen sweeping across the real frosted panel
  ctx.save();
  roundRect(ctx, cardX, cardY, cardW, cardH, 8);
  ctx.clip();
  const sx = lerp(cardX - cardW * 0.4, cardX + cardW * 1.4, sweep);
  const sheen = ctx.createLinearGradient(sx - cardW * 0.28, cardY, sx + cardW * 0.28, cardY + cardH);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.12)');
  sheen.addColorStop(0.52, 'rgba(255, 255, 255, 0.34)');
  sheen.addColorStop(0.60, 'rgba(255, 255, 255, 0.10)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.restore();

  // Crisp luminous 1px specular glass rim highlight pulsing softly along top-left & bottom-right edge
  ctx.save();
  roundRect(ctx, cardX, cardY, cardW, cardH, 8);
  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.65 + 0.3 * sweep).toFixed(2)})`);
  borderGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
  borderGrad.addColorStop(1, `rgba(255, 255, 255, ${(0.85 - 0.25 * sweep).toFixed(2)})`);
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  if (!compact) {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 16, 32, 0.62)';
    roundRect(ctx, 10, 10, 128, 19, 4);
    ctx.fill();
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.fillText(`GLASS · BLUR ${blurPx}px`, 17, 19.5);
    ctx.restore();
  }

  drawBadge(ctx, `BACKDROP-BLUR ${blurPx}px · 1px RIM`, w, h, true);
}

// ============================================================================
// 6. COLOR 60-30-10 — Real living room photo + proportional animated swatch bar
// Ref: Grey-white wall/sofa (60%) + Honey wood table (30%) + Mustard yellow pillows (10%)
// ============================================================================
function drawColor603010(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 290;

  ctx.fillStyle = '#181715';
  ctx.fillRect(0, 0, w, h);

  // Preserve full square Mondrian painting cleanly with contain fit
  let rx0 = 0, ry0 = 0, rw0 = w, rh0 = h;
  if (img && img.naturalWidth && img.naturalHeight) {
    const padTop = compact ? 28 : 34;
    const availH = Math.max(40, h - padTop - 22);
    const sc = Math.min((w - 20) / img.naturalWidth, availH / img.naturalHeight);
    rw0 = img.naturalWidth * sc;
    rh0 = img.naturalHeight * sc;
    rx0 = (w - rw0) / 2;
    ry0 = padTop + (availH - rh0) / 2;
    ctx.drawImage(img, rx0, ry0, rw0, rh0);
  }

  // 4 phases: 0 = Overview, 1 = 60% Neutral White Canvas, 2 = 30% Black Grid & Red Block, 3 = 10% Blue/Yellow Accent
  let phase = Math.floor((t / 2.2) % 4);
  if (state.pointer.inside) {
    if (state.pointer.x < 0.6) phase = 1;
    else if (state.pointer.x < 0.9) phase = 2;
    else phase = 3;
  }

  // Spotlight mask regions calibrated to Mondrian CMA 1967.215 composition
  const regions = {
    1: { x: 0.24, y: 0.24, rw: 0.68, rh: 0.64, color: '#ece8df', label: '60% BASE · 留白米白画布' },
    2: { x: 0.04, y: 0.04, rw: 0.20, rh: 0.42, color: '#d03c2a', label: '30% SECOND · 朱红与墨线' },
    3: { x: 0.14, y: 0.87, rw: 0.48, rh: 0.10, color: '#265196', label: '10% ACCENT · 蓝黄点睛块' },
  };

  if (phase > 0) {
    const r = regions[phase];
    const rx = rx0 + r.x * rw0;
    const ry = ry0 + r.y * rh0;
    const rw = r.rw * rw0;
    const rh = r.rh * rh0;

    ctx.save();
    ctx.fillStyle = 'rgba(14, 13, 12, 0.46)';
    ctx.beginPath();
    ctx.rect(rx0, ry0, rw0, rh0);
    ctx.rect(rx, ry, rw, rh);
    ctx.fill('evenodd');

    roundRect(ctx, rx, ry, rw, rh, 4);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!compact) {
      drawPill(ctx, r.label, Math.min(w - 148, Math.max(12, rx + 4)), Math.max(38, ry - 20), {
        bg: 'rgba(18, 17, 15, 0.86)',
        fg: '#fbf9f5',
        border: r.color,
        fontSize: 9,
      });
    }
    ctx.restore();
  } else {
    const pins = [
      { x: 0.58, y: 0.54, c: '#ece8df', txt: '60%' },
      { x: 0.14, y: 0.24, c: '#d03c2a', txt: '30%' },
      { x: 0.36, y: 0.92, c: '#eab308', txt: '10%' },
    ];
    for (const p of pins) {
      const px = rx0 + p.x * rw0;
      const py = ry0 + p.y * rh0;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(18, 17, 15, 0.78)';
      ctx.fill();
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.font = `700 8px ${FONT_MONO}`;
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.txt, px, py + 0.5);
      ctx.restore();
    }
  }

  // Top proportional 60 / 30 / 10 bar
  const barX = 12;
  const barY = 10;
  const barW = w - 24;
  const barH = compact ? 16 : 20;

  ctx.save();
  roundRect(ctx, barX, barY, barW, barH, 6);
  ctx.clip();

  const segs = [
    { frac: 0.6, bg: '#ece8df', fg: '#1c1a17', text: '60% BASE', id: 1 },
    { frac: 0.3, bg: '#c83a28', fg: '#ffffff', text: '30%', id: 2 },
    { frac: 0.1, bg: '#255298', fg: '#ffffff', text: '10%', id: 3 },
  ];

  let curX = barX;
  for (const s of segs) {
    const sw = barW * s.frac;
    const dimmed = phase > 0 && phase !== s.id;
    ctx.fillStyle = s.bg;
    ctx.globalAlpha = dimmed ? 0.42 : 1;
    ctx.fillRect(curX, barY, sw + 0.5, barH);

    ctx.globalAlpha = dimmed ? 0.55 : 1;
    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    ctx.fillStyle = s.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (sw > 26) ctx.fillText(s.text, curX + sw / 2, barY + barH / 2 + 0.5);
    curX += sw;
  }
  ctx.restore();

  roundRect(ctx, barX, barY, barW, barH, 6);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const badgeText =
    phase === 1
      ? '60% BASE · CANVAS'
      : phase === 2
      ? '30% SECOND · RED/INK'
      : phase === 3
      ? '10% ACCENT · BLUE/YELLOW'
      : '60-30-10 · MONDRIAN BALANCE';
  drawBadge(ctx, badgeText, w, h, true);
}

// ============================================================================
// 7. LETTER SPACING — Ferry title, tracking and gap calipers
// ============================================================================
function drawLetterSpacing(ctx, w, h, t, state) {
  const compact = w < 290;

  ctx.fillStyle = '#fbf9f5';
  ctx.fillRect(0, 0, w, h);

  // Helper to draw tracked text and return character boxes
  function drawTracked(text, x, y, fontSize, trackingEm, color, showCalipers = false) {
    ctx.save();
    ctx.font = `500 ${fontSize}px ${FONT_SANS}`;
    ctx.textBaseline = 'alphabetic';
    const extraPx = fontSize * trackingEm;
    let cx = x;
    const boxes = [];

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const cw = ctx.measureText(ch).width;
      boxes.push({ x: cx, w: cw, ch });
      cx += cw + (i < text.length - 1 ? extraPx : 0);
    }

    // Optional inter-character gap calipers
    if (showCalipers) {
      for (let i = 0; i < boxes.length - 1; i++) {
        const b1 = boxes[i];
        const b2 = boxes[i + 1];
        if (b1.ch === ' ' || b2.ch === ' ') continue;
        const gx1 = b1.x + b1.w;
        const gx2 = b2.x;
        const gw = gx2 - gx1;

        if (Math.abs(gw) > 0.6) {
          ctx.fillStyle = gw >= 0 ? 'rgba(217, 70, 62, 0.14)' : 'rgba(59, 130, 246, 0.18)';
          ctx.fillRect(Math.min(gx1, gx2), y - fontSize * 0.72, Math.abs(gw), fontSize * 0.82);

          // Tiny top dimension ticks
          const ty = y - fontSize * 0.86;
          drawLine(ctx, gx1, ty, gx2, ty, gw >= 0 ? '#d9463e' : '#2563eb', 1);
        }
      }
    }

    ctx.fillStyle = color;
    for (const b of boxes) {
      ctx.fillText(b.ch, b.x, y);
    }
    ctx.restore();
    return cx - x;
  }

  // Animated tracking em: -0.04em -> +0.28em
  const trackEm = state.pointer.inside
    ? lerp(-0.04, 0.30, clamp((state.pointer.x - 0.08) / 0.84))
    : lerp(-0.04, 0.28, (Math.sin(t * 1.15 - Math.PI / 2) + 1) / 2);

  // Top hero live tracking specimen
  const heroSize = clamp(w * 0.068, 16, 26);
  const heroY = h * 0.34;
  drawLine(ctx, 16, heroY + 2, w - 16, heroY + 2, 'rgba(28, 26, 23, 0.1)', 1);
  const sample = 'Last Ferry';
  drawTracked(sample, 18, heroY, heroSize, trackEm, '#181614', true);

  // Divider between live hero and MDN reference stack
  drawLine(ctx, 16, h * 0.45, w - 16, h * 0.45, 'rgba(28, 26, 23, 0.08)', 1, [3, 3]);

  // Bottom 3 stacked MDN reference comparison rows
  const presets = [
    { em: -0.04, label: '-0.04em' },
    { em: 0.0, label: '0.00em' },
    { em: 0.26, label: '+0.26em' },
  ];
  const refSize = clamp(w * 0.036, 10, 14);
  const startY = compact ? h * 0.54 : h * 0.58;
  const endY = compact ? h - 32 : h * 0.84;
  const stepY = (endY - startY) / 2;

  for (let i = 0; i < presets.length; i++) {
    const p = presets[i];
    const ry = startY + i * stepY;
    const isNear = Math.abs(trackEm - p.em) < 0.06;

    // Indicator dot
    ctx.beginPath();
    ctx.arc(18, ry - refSize * 0.3, isNear ? 3 : 2, 0, Math.PI * 2);
    ctx.fillStyle = isNear ? '#d9463e' : 'rgba(28, 26, 23, 0.2)';
    ctx.fill();

    if (!compact) {
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillStyle = isNear ? '#d9463e' : 'rgba(28, 26, 23, 0.42)';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(p.label, 27, ry - 1);
    }

    drawTracked(
      sample,
      compact ? 28 : 78,
      ry,
      refSize,
      p.em,
      isNear ? '#181614' : 'rgba(28, 26, 23, 0.48)',
      false
    );
  }

  const sign = trackEm >= 0 ? '+' : '';
  if (!state.isCleanThumb) drawBadge(ctx, `TRACKING ${sign}${trackEm.toFixed(2)}em`, w, h, false);
}

// ============================================================================
// 8. CEL SHADING — 4-Pass Real Toon Render Pipeline (Donnie DeBoer, PD-self)
// Ref 2x2 grid: TL=Normals, TR=Sobel Edges, BL=Flat Cel Fill, BR=Final Cel + Ink Outline
// ============================================================================
function drawCelShading(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 290;

  ctx.fillStyle = '#1b1a19';
  ctx.fillRect(0, 0, w, h);

  const passes = [
    { name: '01 NORMALS', sx: 0.0, sy: 0.0, sw: 0.5, sh: 0.5, accent: '#a78bfa' },
    { name: '02 INK EDGES', sx: 0.5, sy: 0.0, sw: 0.5, sh: 0.5, accent: '#e2e8f0' },
    { name: '03 TOON BANDS', sx: 0.0, sy: 0.5, sw: 0.5, sh: 0.5, accent: '#fbbf24' },
    { name: '04 FINAL CEL+INK', sx: 0.5, sy: 0.5, sw: 0.5, sh: 0.5, accent: '#34d399' },
  ];

  const pos = state.pointer.inside
    ? clamp(state.pointer.x, 0.001, 0.999) * 3.0
    : ((t * 0.55) % 3.0);
  const idxA = Math.min(2, Math.floor(pos));
  const idxB = idxA + 1;
  const splitP = pos - idxA;
  const splitX = Math.round(w * (1 - splitP));
  const passA = passes[idxA];
  const passB = passes[idxB];

  if (img && img.naturalWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', sx: passA.sx, sy: passA.sy, sw: passA.sw, sh: passA.sh });
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, w - splitX, h);
    ctx.clip();
    drawImageFit(ctx, img, 0, 0, w, h, { fit: 'cover', sx: passB.sx, sy: passB.sy, sw: passB.sw, sh: passB.sh });
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 8;
  drawLine(ctx, splitX, 0, splitX, h, '#ffffff', 1.8);
  ctx.restore();

  const hy = h * 0.5;
  ctx.save();
  ctx.beginPath();
  ctx.arc(splitX, hy, compact ? 9 : 11, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 19, 18, 0.86)';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.font = `700 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◄►', splitX, hy + 0.5);
  ctx.restore();

  drawPill(ctx, passA.name, 10, 10, {
    bg: 'rgba(18, 17, 15, 0.78)',
    fg: '#f5f2eb',
    border: passA.accent,
  });
  drawPill(ctx, passB.name, w - 10, 10, {
    align: 'right',
    bg: 'rgba(18, 17, 15, 0.82)',
    fg: passB.accent,
    border: passB.accent,
  });

  drawBadge(ctx, `CEL PIPELINE · ${passA.name} → ${passB.name}`, w, h, true);
}

// ============================================================================
// 9. WOODBLOCK PRINT — Hokusai Great Wave multi-block registration reveal
// Ref: Hokusai's Great Wave off Kanagawa (Key Sumi -> Indigo -> Ochre registration)
// ============================================================================
function drawWoodblockPrint(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 290;

  // Warm washi paper base
  ctx.fillStyle = '#e7dfcc';
  ctx.fillRect(0, 0, w, h);

  // Build cached offscreen monochrome Sumi key-block once when image loads
  if (img && img.naturalWidth && !state.custom.keyCanvas) {
    const kc = document.createElement('canvas');
    kc.width = img.naturalWidth;
    kc.height = img.naturalHeight;
    const kctx = kc.getContext('2d');
    if (kctx) {
      kctx.filter = 'grayscale(100%) contrast(155%) brightness(106%)';
      kctx.drawImage(img, 0, 0);
      state.custom.keyCanvas = kc;
    }
  }

  // Registration cycle 0..1 (5.4s loop, or pointer.x scrubs)
  const p = state.pointer.inside
    ? clamp(state.pointer.x)
    : (t % 5.4) / 5.4;

  // 3 stages:
  // 0.00..0.28: Sumi Key Block (墨版)
  // 0.28..0.60: Indigo Color Plate (靛蓝套印) with slight 4px -> 0px kento registration snap
  // 0.60..1.00: Full Multi-Block Registered Print (完整套色)
  const pad = compact ? 6 : 10;
  const dw = w - pad * 2;
  const dh = h - pad * 2;

  let stage = 0;
  let regOffset = 0;

  if (img && img.naturalWidth) {
    ctx.save();
    roundRect(ctx, pad, pad, dw, dh, 4);
    ctx.clip();

    if (p < 0.28) {
      stage = 0;
      const reveal = easeOutCubic(clamp(p / 0.22));
      ctx.globalAlpha = lerp(0.25, 0.94, reveal);
      drawImageFit(ctx, state.custom.keyCanvas || img, pad, pad, dw, dh, { fit: 'cover' });
    } else if (p < 0.60) {
      stage = 1;
      const local = (p - 0.28) / 0.32;
      regOffset = (1 - easeOutBack(clamp(local * 1.45), 1.2)) * 6;

      // Key block underneath
      drawImageFit(ctx, state.custom.keyCanvas || img, pad, pad, dw, dh, { fit: 'cover' });

      // Indigo-tinted plate sliding into register
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = smoothstep(0, 0.35, local) * 0.85;
      drawImageFit(ctx, img, pad + regOffset, pad - regOffset * 0.6, dw, dh, { fit: 'cover' });
      ctx.restore();

      // Subtle Prussian blue glaze pass
      ctx.fillStyle = `rgba(18, 56, 98, ${0.14 * (1 - local * 0.5)})`;
      ctx.fillRect(pad, pad, dw, dh);
    } else {
      stage = 2;
      const local = (p - 0.60) / 0.40;
      const settle = easeOutCubic(clamp(local * 2.2));
      regOffset = (1 - settle) * 2.5;

      // Full rich Hokusai woodblock print
      drawImageFit(ctx, img, pad, pad, dw, dh, { fit: 'cover' });

      // Very slight authentic hand-printed registration ghost fading to 1px craft edge
      if (regOffset > 0.2) {
        ctx.save();
        ctx.globalAlpha = 0.22 * (1 - settle);
        drawImageFit(ctx, state.custom.keyCanvas || img, pad - regOffset, pad + regOffset * 0.5, dw, dh, { fit: 'cover' });
        ctx.restore();
      }
    }

    // Subtle horizontal woodgrain / washi fiber texture overlay
    ctx.strokeStyle = 'rgba(92, 74, 48, 0.045)';
    ctx.lineWidth = 1;
    for (let y = pad + 4; y < pad + dh; y += 7) {
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(pad + dw, y);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Traditional Japanese Kento (见当) L-shaped registration marks at corners
  const kLen = compact ? 10 : 14;
  const kColor = stage === 2 ? 'rgba(185, 45, 36, 0.85)' : 'rgba(28, 26, 23, 0.65)';
  ctx.save();
  ctx.strokeStyle = kColor;
  ctx.lineWidth = 1.6;
  // Top-left L mark
  ctx.beginPath();
  ctx.moveTo(pad - 2, pad + kLen);
  ctx.lineTo(pad - 2, pad - 2);
  ctx.lineTo(pad + kLen, pad - 2);
  // Top-right L mark
  ctx.moveTo(w - pad - kLen, pad - 2);
  ctx.lineTo(w - pad + 2, pad - 2);
  ctx.lineTo(w - pad + 2, pad + kLen);
  ctx.stroke();
  ctx.restore();

  // Top-left 4 traditional ukiyo-e pigment swatches matching Red Fuji (CMA 1930.189)
  const pigments = [
    { c: '#201e1c', on: true },
    { c: '#2d5d88', on: stage >= 1 },
    { c: '#385f46', on: stage >= 1 },
    { c: '#b55036', on: stage >= 2 },
  ];
  for (let i = 0; i < pigments.length; i++) {
    const sx = pad + 8 + i * 15;
    const sy = pad + 8;
    roundRect(ctx, sx, sy, 11, 11, 3);
    ctx.fillStyle = pigments[i].c;
    ctx.globalAlpha = pigments[i].on ? 0.95 : 0.25;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const labels = [
    'PLATE 1/3 · SUMI KEY BLOCK',
    `PLATE 2/3 · INDIGO Δ${Math.abs(regOffset).toFixed(1)}px`,
    'PLATE 3/3 · REGISTERED PRINT',
  ];
  drawBadge(ctx, labels[stage], w, h, true);
}

// ============================================================================
// 10. EDITORIAL GRID — Swiss Basel Poster + Animated 6-Col / 14° Modular Grid
// Ref: "Alte und neue Formen in Japan" Gewerbemuseum Basel poster (gold & black)
// ============================================================================
function drawEditorialGrid(ctx, w, h, t, state) {
  const img = state.img;
  const compact = w < 290;

  // Deep museum gallery charcoal
  ctx.fillStyle = '#151412';
  ctx.fillRect(0, 0, w, h);

  // Subtle background drafting ticks
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let gx = 12; gx < w; gx += 20) {
    ctx.fillRect(gx, 0, 1, h);
  }

  // Compute exact centered poster rect matching 560x788 aspect ratio (~0.7106)
  const posterRatio = 560 / 788;
  const marginY = compact ? 10 : 14;
  const ph = h - marginY * 2;
  const pw = Math.min(ph * posterRatio, w - 28);
  const px = Math.round((w - pw) / 2);
  const py = Math.round((h - ph) / 2);

  // Gallery drop shadow + real Swiss poster
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#f4c553';
  ctx.fillRect(px, py, pw, ph);
  ctx.restore();

  if (img && img.naturalWidth) {
    drawImageFit(ctx, img, px, py, pw, ph, { fit: 'contain' });
  }

  // Grid X-Ray reveal progress (0 = pure poster, 1 = full Swiss grid + modular axes)
  const gridAlpha = state.pointer.inside
    ? clamp((state.pointer.x - 0.1) / 0.8)
    : smoothstep(0.08, 0.88, (Math.sin(t * 1.1 - Math.PI / 2) + 1) / 2);

  if (gridAlpha > 0.02) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();

    // 1. 6-column vertical Swiss grid bands + 0.5px hairlines
    const cols = 6;
    const gutter = pw * 0.03;
    const outerM = pw * 0.07;
    const colW = (pw - outerM * 2 - gutter * (cols - 1)) / cols;

    for (let c = 0; c < cols; c++) {
      const cx = px + outerM + c * (colW + gutter);
      ctx.fillStyle = `rgba(220, 38, 38, ${0.1 * gridAlpha})`;
      ctx.fillRect(cx, py, colW, ph);
      drawLine(ctx, cx, py, cx, py + ph, `rgba(239, 68, 68, ${0.42 * gridAlpha})`, 0.7);
      drawLine(ctx, cx + colW, py, cx + colW, py + ph, `rgba(239, 68, 68, ${0.42 * gridAlpha})`, 0.7);
    }

    // 2. Horizontal baseline rhythm
    const rows = 10;
    for (let r = 1; r < rows; r++) {
      const ry = py + (ph / rows) * r;
      drawLine(ctx, px, ry, px + pw, ry, `rgba(56, 189, 248, ${0.32 * gridAlpha})`, 0.65);
    }

    // 3. Signature 14° tilted modular axis matching the poster's diagonal black blocks!
    const diagColor = `rgba(255, 255, 255, ${0.78 * gridAlpha})`;
    drawLine(ctx, px, py + ph * 0.64, px + pw, py + ph * 0.81, diagColor, 1.2, [4, 3]);
    drawLine(ctx, px + pw * 0.25, py, px + pw * 0.04, py + ph * 0.66, diagColor, 1.2, [4, 3]);

    // 4. Highlight exact typography column anchors ("Alte und neue..." + "5. Sept. bis...")
    const col1X = px + pw * 0.13;
    const col2X = px + pw * 0.55;
    drawLine(ctx, col1X, py + ph * 0.78, col1X, py + ph * 0.98, `rgba(239, 68, 68, ${0.9 * gridAlpha})`, 1.5);
    drawLine(ctx, col2X, py + ph * 0.76, col2X, py + ph * 0.92, `rgba(239, 68, 68, ${0.9 * gridAlpha})`, 1.5);

    ctx.restore();

    // Top margin caliper above poster
    if (!compact) {
      const cy = py - 5;
      drawLine(ctx, px, cy, px + pw, cy, `rgba(244, 197, 83, ${0.65 * gridAlpha})`, 1);
      drawPill(ctx, '6-COL · 14° AXIS', px + pw + 10, py + 8, {
        bg: 'rgba(28, 26, 23, 0.85)',
        fg: '#f4c553',
        border: 'rgba(244, 197, 83, 0.35)',
        fontSize: 8.5,
      });
    }
  }

  // Side column telemetry on wide drawers (kept clear of bottom-right tabs)
  if (!compact && px > 72) {
    drawPill(ctx, `GRID ${Math.round(gridAlpha * 100)}%`, 12, 12, {
      bg: 'rgba(28, 26, 23, 0.8)',
      fg: '#f5f2eb',
    });
  }

  drawBadge(ctx, `SWISS GRID · ${Math.round(gridAlpha * 100)}% OVERLAY`, w, h, true);
}

export const DEMOS = {
  'kinetic-typography': drawKineticTypography,
  'visual-hierarchy': drawVisualHierarchy,
  'line-height': drawLineHeight,
  'bento-grid': drawBentoGrid,
  'glassmorphism': drawGlassmorphism,
  'color-60-30-10': drawColor603010,
  'letter-spacing': drawLetterSpacing,
  'cel-shading': drawCelShading,
  'woodblock-print': drawWoodblockPrint,
  'editorial-grid': drawEditorialGrid,
};
