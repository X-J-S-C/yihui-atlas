// Yihui Atlas — Product Craft & Spatial Aesthetics Live Canvas Demos
// 6 editorial-grade 60fps Canvas demonstrations:
// command-palette, affordance, fitts-law, undo-grace-window, harmonic-layering, borrowed-scenery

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
  drawBadge,
  drawImageFit,
} from './engine.js';

const PAPER = '#f4efe6';
const PAPER_DEEP = '#e9e1d4';
const PAPER_CARD = '#fcf9f3';
const INK = '#1c1a17';
const INK_MID = '#5d564c';
const INK_SOFT = '#8c8376';
const INK_NIGHT = '#161513';
const INK_NIGHT_MID = '#24211d';
const VERMILION = '#b83b2a';
const VERMILION_BRIGHT = '#d85a47';

function drawPaperWash(ctx, w, h) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const grd = ctx.createRadialGradient(w * 0.5, h * 0.38, 1, w * 0.5, h * 0.5, Math.max(1, Math.hypot(w, h) * 0.62));
  grd.addColorStop(0, 'rgba(255, 252, 245, 0.52)');
  grd.addColorStop(1, 'rgba(216, 206, 190, 0.28)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
}

function drawPointerCursor(ctx, x, y, scale = 1, pressed = false) {
  ctx.save();
  ctx.translate(x, y);
  const s = scale * (pressed ? 0.9 : 1);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 14);
  ctx.lineTo(3.6, 10.8);
  ctx.lineTo(6.3, 15.8);
  ctx.lineTo(8.3, 14.8);
  ctx.lineTo(5.6, 9.7);
  ctx.lineTo(10.2, 9.7);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = PAPER_CARD;
  ctx.stroke();
  ctx.restore();
}

function drawKeyCap(ctx, text, x, y, h, dark = false) {
  ctx.save();
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const tw = ctx.measureText(text).width;
  const kw = Math.max(h, tw + 10);
  roundRect(ctx, x - kw, y - h / 2, kw, h, 4);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.1)' : 'rgba(28,26,23,0.06)';
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.18)' : 'rgba(28,26,23,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = dark ? 'rgba(244,239,230,0.85)' : INK_MID;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x - kw / 2, y + 0.5);
  ctx.restore();
  return kw;
}

export const DEMOS = {
  // 1. 命令面板（Command Palette）
  'command-palette'(ctx, w, h, t, state = {}) {
    const isSmall = Boolean(state.isCard || w < 290);
    drawPaperWash(ctx, w, h);

    // Subtle dimmed backdrop behind the floating modal
    ctx.fillStyle = 'rgba(28, 26, 23, 0.08)';
    ctx.fillRect(0, 0, w, h);

    // Cycle: type "导" -> "导出" -> hold & move selection -> clear
    const cycle = t % 6.2;
    let query = '';
    if (cycle < 0.7) {
      query = '';
    } else if (cycle < 1.35) {
      query = '导';
    } else if (cycle < 4.7) {
      query = '导出';
    } else if (cycle < 5.3) {
      query = '导';
    } else {
      query = '';
    }

    const panelW = clamp(w * (isSmall ? 0.84 : 0.64), 190, 440);
    const inputH = isSmall ? 34 : 44;
    const rowH = isSmall ? 28 : 36;
    const allItems = [
      { label: '新建图鉴词条', meta: '动作', key: 'N', match: 0 },
      { label: '导出 PNG 图板', meta: '导出', key: '↵', match: 1 },
      { label: '导出 SVG 矢量稿', meta: '导出', key: '⇧↵', match: 1 },
      { label: '切换宣纸 / 墨夜', meta: '视图', key: 'T', match: 0 },
    ];
    const items = query.length >= 2
      ? allItems.filter((it) => it.match)
      : query.length === 1
        ? allItems.slice(0, 3)
        : allItems;

    const listH = items.length * rowH + (isSmall ? 10 : 14);
    const panelH = inputH + listH;
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2 - (isSmall ? 2 : 6);

    // Subtle elevation shadow
    ctx.save();
    ctx.shadowColor = 'rgba(28, 26, 23, 0.14)';
    ctx.shadowBlur = isSmall ? 16 : 30;
    ctx.shadowOffsetY = isSmall ? 6 : 12;
    roundRect(ctx, px, py, panelW, panelH, isSmall ? 9 : 12);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.restore();

    roundRect(ctx, px, py, panelW, panelH, isSmall ? 9 : 12);
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.13)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Search icon
    const iconX = px + (isSmall ? 14 : 18);
    const iconY = py + inputH / 2;
    ctx.save();
    ctx.strokeStyle = query ? VERMILION : INK_SOFT;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(iconX + 3, iconY - 1, isSmall ? 4.2 : 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(iconX + 6.8, iconY + 2.8);
    ctx.lineTo(iconX + 10.2, iconY + 6.2);
    ctx.stroke();
    ctx.restore();

    // Query text & caret
    const textX = iconX + (isSmall ? 17 : 22);
    ctx.save();
    ctx.font = `${isSmall ? 12 : 14}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const displayText = query || '输入命令或搜索…';
    ctx.fillStyle = query ? INK : INK_SOFT;
    ctx.fillText(displayText, textX, iconY + 0.5);

    const caretOn = Math.floor(t * 2.2) % 2 === 0;
    if (caretOn) {
      const tw = query ? ctx.measureText(query).width : 0;
      ctx.fillStyle = VERMILION;
      ctx.fillRect(textX + tw + 1.5, iconY - (isSmall ? 6 : 8), 1.6, isSmall ? 12 : 16);
    }
    ctx.restore();

    // Shortcut badge on right
    if (!isSmall) {
      drawKeyCap(ctx, '⌘K', px + panelW - 14, iconY, 20, false);
    } else {
      drawKeyCap(ctx, '⌘K', px + panelW - 10, iconY, 17, false);
    }

    // Divider
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 1, py + inputH);
    ctx.lineTo(px + panelW - 1, py + inputH);
    ctx.stroke();

    // Active row index animation
    let activeIdx = 0;
    if (query.length >= 2) {
      activeIdx = cycle > 2.85 && cycle < 4.5 ? 1 : 0;
    } else {
      activeIdx = 0;
    }
    const targetY = py + inputH + (isSmall ? 5 : 7) + activeIdx * rowH;

    // Vermilion active highlight bar
    roundRect(ctx, px + 6, targetY, panelW - 12, rowH - 2, 6);
    ctx.fillStyle = 'rgba(184, 59, 42, 0.085)';
    ctx.fill();

    // Left vermilion hairline indicator
    roundRect(ctx, px + 6, targetY + 5, 2.5, rowH - 12, 2);
    ctx.fillStyle = VERMILION;
    ctx.fill();

    // Draw rows
    items.forEach((item, i) => {
      const ry = py + inputH + (isSmall ? 5 : 7) + i * rowH + (rowH - 2) / 2;
      const isActive = i === activeIdx;
      ctx.save();
      ctx.font = `${isActive ? 600 : 400} ${isSmall ? 11 : 13}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isActive ? INK : INK_MID;
      ctx.fillText(item.label, px + (isSmall ? 16 : 20), ry + 0.5);

      if (!isSmall) {
        drawKeyCap(ctx, item.key, px + panelW - 14, ry, 18, false);
        ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = isActive ? VERMILION : INK_SOFT;
        ctx.textAlign = 'right';
        ctx.fillText(item.meta, px + panelW - 46, ry + 0.5);
      } else if (isActive) {
        drawKeyCap(ctx, '↵', px + panelW - 12, ry, 16, false);
      }
      ctx.restore();
    });

    if (!isSmall) {
      drawBadge(ctx, `COMMAND PALETTE · ${items.length} MATCH`, w, h, false);
    }
  },

  // 2. 可供性（Affordance）
  affordance(ctx, w, h, t, state = {}) {
    const isSmall = Boolean(state.isCard || w < 290);
    drawPaperWash(ctx, w, h);

    const midX = w / 2;
    const padX = isSmall ? 16 : 36;
    const colW = (w - padX * 2) / 2;

    // Subtle vertical divider
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midX, isSmall ? 18 : 30);
    ctx.lineTo(midX, h - (isSmall ? 18 : 44));
    ctx.stroke();
    ctx.restore();

    // Headers (adaptive copy so narrow viewports never collide across center divider)
    ctx.save();
    const tight = w < 360;
    ctx.font = `600 ${tight ? 10 : 12}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const maxColTxt = Math.max(40, colW - 14);
    ctx.fillStyle = INK_SOFT;
    ctx.fillText(tight ? '弱可供性 · 无提示' : '弱可供性 · 平贴无提示', padX + colW * 0.5, isSmall ? 22 : 34, maxColTxt);
    ctx.fillStyle = VERMILION;
    ctx.fillText(tight ? '强可供性 · 有触感' : '强可供性 · 触感清晰', midX + colW * 0.5, isSmall ? 22 : 34, maxColTxt);
    ctx.restore();

    // LEFT SIDE: flat, ambiguous button & slider
    const leftCX = padX + colW * 0.5;
    const btnW = clamp(colW * 0.68, 74, 132);
    const btnH = isSmall ? 28 : 36;
    const btnY = h * 0.34 - btnH / 2;

    roundRect(ctx, leftCX - btnW / 2, btnY, btnW, btnH, 4);
    ctx.fillStyle = 'rgba(28, 26, 23, 0.05)';
    ctx.fill();
    ctx.font = `${isSmall ? 11 : 13}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
    ctx.fillStyle = INK_MID;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('导出', leftCX, btnY + btnH / 2 + 0.5);

    const sliderW = clamp(colW * 0.72, 76, 150);
    const sliderY = h * 0.64;
    ctx.fillStyle = 'rgba(28, 26, 23, 0.14)';
    ctx.fillRect(leftCX - sliderW / 2, sliderY - 1, sliderW, 2);
    ctx.fillStyle = 'rgba(28, 26, 23, 0.25)';
    ctx.fillRect(leftCX - sliderW / 2, sliderY - 1, sliderW * 0.42, 2);

    // RIGHT SIDE: elevated button + tactile slider + subtle grip ticks + cursor feedback
    const rightCX = midX + colW * 0.5;
    const phase = t % 4.4;
    const hoverBtn = smoothstep(0.3, 0.7, phase) * (1 - smoothstep(1.9, 2.2, phase));
    const pressBtn = smoothstep(1.0, 1.15, phase) * (1 - smoothstep(1.38, 1.56, phase));
    const dragT = easeInOutCubic(clamp((phase - 2.4) / 1.5));
    const sliderRatio = lerp(0.34, 0.78, phase < 2.2 ? 0.34 : dragT);

    // Elevated button
    const liftY = -hoverBtn * 2 + pressBtn * 2.5;
    ctx.save();
    ctx.shadowColor = `rgba(184, 59, 42, ${0.18 + hoverBtn * 0.12 - pressBtn * 0.1})`;
    ctx.shadowBlur = isSmall ? 8 : 16 * (1 - pressBtn * 0.55);
    ctx.shadowOffsetY = (isSmall ? 3 : 5) * (1 - pressBtn * 0.65);
    roundRect(ctx, rightCX - btnW / 2, btnY + liftY, btnW, btnH, 8);
    ctx.fillStyle = hoverBtn > 0.2 ? '#c54330' : VERMILION;
    ctx.fill();
    ctx.restore();

    // Top highlight rim
    roundRect(ctx, rightCX - btnW / 2 + 1, btnY + liftY + 1, btnW - 2, btnH - 2, 7);
    ctx.strokeStyle = 'rgba(255, 248, 240, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 ${isSmall ? 11 : 13}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
    ctx.fillStyle = PAPER_CARD;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('导出图板', rightCX, btnY + liftY + btnH / 2 + 0.5);

    // Tactile slider
    roundRect(ctx, rightCX - sliderW / 2, sliderY - 3, sliderW, 6, 3);
    ctx.fillStyle = PAPER_DEEP;
    ctx.fill();
    roundRect(ctx, rightCX - sliderW / 2, sliderY - 3, sliderW * sliderRatio, 6, 3);
    ctx.fillStyle = VERMILION;
    ctx.fill();

    const thumbX = rightCX - sliderW / 2 + sliderW * sliderRatio;
    const thumbR = isSmall ? 8 : 10.5;
    ctx.save();
    ctx.shadowColor = 'rgba(28, 26, 23, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.arc(thumbX, sliderY, thumbR, 0, Math.PI * 2);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(thumbX, sliderY, thumbR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Grip lines inside thumb
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 1;
    [-2.2, 0, 2.2].forEach((dx) => {
      ctx.beginPath();
      ctx.moveTo(thumbX + dx, sliderY - 3.2);
      ctx.lineTo(thumbX + dx, sliderY + 3.2);
      ctx.stroke();
    });

    // Animated pointer showing clear affordance interaction (offset slightly to right edge so label stays unobstructed)
    const cursorX = phase < 2.2
      ? lerp(rightCX + btnW * 0.42, rightCX + btnW * 0.28, easeOutCubic(clamp(phase / 0.55)))
      : lerp(rightCX + btnW * 0.28, thumbX, easeInOutCubic(clamp((phase - 2.2) / 0.35)));
    const cursorY = phase < 2.2
      ? lerp(btnY + btnH + 14, btnY + btnH * 0.72 + liftY, easeOutCubic(clamp(phase / 0.55)))
      : lerp(btnY + btnH * 0.72, sliderY + 2, easeInOutCubic(clamp((phase - 2.2) / 0.35)));
    drawPointerCursor(ctx, cursorX, cursorY, isSmall ? 0.8 : 0.92, pressBtn > 0.35 || (phase > 2.4 && phase < 3.9));

    if (!isSmall) {
      drawBadge(ctx, 'AFFORDANCE · SIGNIFIER + FEEDBACK', w, h, false);
    }
  },

  // 3. 菲茨定律（Fitts's Law）
  'fitts-law'(ctx, w, h, t, state = {}) {
    const isSmall = Boolean(state.isCard || w < 290);
    drawPaperWash(ctx, w, h);

    const startX = isSmall ? w * 0.14 : w * 0.12;
    const startY = h * 0.54;

    // Far + small target (top-right)
    const farX = isSmall ? w * 0.83 : w * 0.82;
    const farY = isSmall ? h * 0.25 : h * 0.24;
    const farR = isSmall ? 9 : 13;

    // Near + large target (bottom-center-right)
    const nearX = isSmall ? w * 0.5 : w * 0.48;
    const nearY = isSmall ? h * 0.69 : h * 0.68;
    const nearR = isSmall ? 24 : 36;

    // Dashed hit-zone rings
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.2)';
    ctx.beginPath();
    ctx.arc(farX, farY, farR + 6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(184, 59, 42, 0.35)';
    ctx.beginPath();
    ctx.arc(nearX, nearY, nearR + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Targets
    ctx.beginPath();
    ctx.arc(farX, farY, farR, 0, Math.PI * 2);
    ctx.fillStyle = PAPER_DEEP;
    ctx.fill();
    ctx.strokeStyle = INK_MID;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(nearX, nearY, nearR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(184, 59, 42, 0.12)';
    ctx.fill();
    ctx.strokeStyle = VERMILION;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Start anchor dot
    ctx.beginPath();
    ctx.arc(startX, startY, isSmall ? 4 : 5, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();

    // Curved trajectory guides
    const farCtrlX = lerp(startX, farX, 0.45);
    const farCtrlY = lerp(startY, farY, 0.12) - (isSmall ? 10 : 20);
    const nearCtrlX = lerp(startX, nearX, 0.42);
    const nearCtrlY = lerp(startY, nearY, 0.85) + (isSmall ? 6 : 12);

    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(93, 86, 76, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(farCtrlX, farCtrlY, farX, farY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(184, 59, 42, 0.45)';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(nearCtrlX, nearCtrlY, nearX, nearY);
    ctx.stroke();
    ctx.restore();

    // Animated pointers racing simultaneously
    const cycle = t % 3.6;
    const farProgress = easeInOutCubic(clamp(cycle / 2.2));
    const nearProgress = easeOutCubic(clamp(cycle / 0.82));

    const bezierPt = (p0x, p0y, cpx, cpy, p1x, p1y, u) => {
      const m = 1 - u;
      return [
        m * m * p0x + 2 * m * u * cpx + u * u * p1x,
        m * m * p0y + 2 * m * u * cpy + u * u * p1y,
      ];
    };

    const [fx, fy] = bezierPt(startX, startY, farCtrlX, farCtrlY, farX, farY, farProgress);
    const [nx, ny] = bezierPt(startX, startY, nearCtrlX, nearCtrlY, nearX, nearY, nearProgress);

    // Hit ripple when near arrives
    if (cycle > 0.78 && cycle < 1.65) {
      const rp = clamp((cycle - 0.78) / 0.85);
      ctx.beginPath();
      ctx.arc(nearX, nearY, nearR + rp * 18, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(184, 59, 42, ${(1 - rp) * 0.45})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    drawPointerCursor(ctx, fx, fy, isSmall ? 0.75 : 0.88, cycle > 2.2 && cycle < 2.45);
    drawPointerCursor(ctx, nx, ny, isSmall ? 0.78 : 0.92, cycle > 0.8 && cycle < 1.05);

    if (!isSmall) {
      ctx.save();
      ctx.font = `600 ${w < 340 ? 9.5 : 11}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillStyle = INK_MID;
      ctx.textAlign = 'center';
      ctx.fillText('远而小 · 680ms', Math.min(farX, w - 52), farY + farR + 20);
      ctx.fillStyle = VERMILION;
      ctx.fillText('近而大 · 240ms', nearX, Math.max(22, nearY - nearR - 14));
      ctx.restore();
      drawBadge(ctx, 'MT = a + b · log₂(2D / W)', w, h, false);
    }
  },

  // 4. 可撤销宽限期（Undo Grace Window）
  'undo-grace-window'(ctx, w, h, t, state = {}) {
    const isSmall = Boolean(state.isCard || w < 290);
    drawPaperWash(ctx, w, h);

    const cardW = clamp(w * (isSmall ? 0.84 : 0.72), 210, 420);
    const cardH = isSmall ? 30 : h < 210 ? 32 : 42;
    const gap = isSmall ? 6 : 8;
    const startX = (w - cardW) / 2;
    const topY = isSmall ? 16 : h < 210 ? 14 : 30;

    // Cycle: 0-0.6 idle, 0.6-1.15 collapse middle card, 1.15-4.1 countdown toast, 4.1-4.8 undo spring restore
    const cycle = t % 5.4;
    const collapseT = cycle < 0.6
      ? 0
      : cycle < 4.1
        ? easeInCubic(clamp((cycle - 0.6) / 0.5))
        : 1 - springEval((cycle - 4.1) * 1.4, 210, 15);
    const middleScale = clamp(1 - collapseT, 0, 1.06);
    const middleAlpha = clamp(1 - collapseT, 0, 1);

    const rows = [
      { title: '晨间构思草图', meta: '09:14', active: false },
      { title: '旧版页脚备份', meta: '昨日', active: true },
      { title: '宣纸配色变量表', meta: '本周', active: false },
    ];

    let yCursor = topY;
    rows.forEach((row) => {
      if (row.active) {
        if (middleAlpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = middleAlpha;
          const rh = cardH * Math.max(0.05, middleScale);
          roundRect(ctx, startX, yCursor, cardW, rh, 8);
          ctx.fillStyle = '#f8ece9';
          ctx.fill();
          ctx.strokeStyle = 'rgba(184, 59, 42, 0.25)';
          ctx.lineWidth = 1;
          ctx.stroke();

          if (middleScale > 0.45) {
            ctx.font = `${isSmall ? 11 : 13}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
            ctx.fillStyle = VERMILION;
            ctx.textBaseline = 'middle';
            ctx.fillText(row.title, startX + 14, yCursor + rh / 2 + 0.5);
          }
          ctx.restore();
        }
        yCursor += (cardH + gap) * clamp(1 - collapseT, 0, 1);
      } else {
        roundRect(ctx, startX, yCursor, cardW, cardH, 8);
        ctx.fillStyle = PAPER_CARD;
        ctx.fill();
        ctx.strokeStyle = 'rgba(28, 26, 23, 0.1)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = `${isSmall ? 11 : 13}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
        ctx.fillStyle = INK;
        ctx.textBaseline = 'middle';
        ctx.fillText(row.title, startX + 14, yCursor + cardH / 2 + 0.5);

        if (!isSmall) {
          ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          ctx.fillStyle = INK_SOFT;
          ctx.textAlign = 'right';
          ctx.fillText(row.meta, startX + cardW - 14, yCursor + cardH / 2 + 0.5);
          ctx.textAlign = 'left';
        }
        yCursor += cardH + gap;
      }
    });

    // Toast window at bottom (clears list cards and keeps generous spacing before 撤销 button)
    const toastIn = smoothstep(0.85, 1.25, cycle) * (1 - smoothstep(4.05, 4.35, cycle));
    if (toastIn > 0.01) {
      const tw = clamp(cardW * 0.96, 210, 340);
      const th = isSmall ? 28 : 34;
      const tx = (w - tw) / 2;
      const ty = h - th - (isSmall ? 10 : 34) + (1 - toastIn) * 12;
      const remain = 1 - clamp((cycle - 1.15) / 2.95);

      ctx.save();
      ctx.globalAlpha = toastIn;
      ctx.shadowColor = 'rgba(28, 26, 23, 0.22)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      roundRect(ctx, tx, ty, tw, th, 8);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = toastIn;
      const fontSz = tw < 240 ? 10.5 : 12;
      ctx.font = `${fontSz}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
      ctx.fillStyle = PAPER;
      ctx.textBaseline = 'middle';
      const toastMsg = tw < 250 ? '已删除「页脚备份」' : '已删除「旧版页脚备份」';
      ctx.fillText(toastMsg, tx + 12, ty + th / 2 - 1, tw - 66);

      // Subtle vertical separator before Undo action
      ctx.strokeStyle = 'rgba(244, 239, 230, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx + tw - 48, ty + 7);
      ctx.lineTo(tx + tw - 48, ty + th - 8);
      ctx.stroke();

      ctx.font = `600 ${fontSz}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
      ctx.fillStyle = VERMILION_BRIGHT;
      ctx.textAlign = 'right';
      ctx.fillText('撤销', tx + tw - 12, ty + th / 2 - 1);

      // Vermilion countdown hairline at bottom of toast
      const barW = Math.max(0, (tw - 8) * remain);
      roundRect(ctx, tx + 4, ty + th - 4, barW, 2.5, 2);
      ctx.fillStyle = VERMILION_BRIGHT;
      ctx.fill();
      ctx.restore();
    }

    if (!isSmall) {
      drawBadge(ctx, 'UNDO GRACE WINDOW · 3.0s', w, h, false);
    }
  },

  // 5. 泛音叠层（Harmonic Layering）
  'harmonic-layering'(ctx, w, h, t, state = {}) {
    const isSmall = Boolean(state.isCard || w < 290);
    ctx.fillStyle = INK_NIGHT;
    ctx.fillRect(0, 0, w, h);

    // Subtle acoustic radial glow
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 1, w * 0.5, h * 0.42, Math.max(1, w * 0.58));
    glow.addColorStop(0, 'rgba(216, 90, 71, 0.14)');
    glow.addColorStop(0.55, 'rgba(230, 188, 116, 0.05)');
    glow.addColorStop(1, 'rgba(22, 21, 19, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const padX = isSmall ? 14 : 38;
    const waveW = Math.max(10, w - padX * 2);
    const waveY = h * (isSmall ? 0.43 : 0.42);
    const amp = clamp(h * (isSmall ? 0.17 : 0.19), 20, 60);

    // Subtle grid baseline hairlines
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 239, 230, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, waveY);
    ctx.lineTo(padX + waveW, waveY);
    ctx.stroke();
    if (!isSmall) {
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = 'rgba(244, 239, 230, 0.045)';
      for (const s of [-0.65, 0.65]) {
        ctx.beginPath();
        ctx.moveTo(padX, waveY + s * amp);
        ctx.lineTo(padX + waveW, waveY + s * amp);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Always-alive breathing gains (never drop to zero at any t!)
    const g1 = 0.54 + 0.12 * Math.sin(t * 1.15);
    const g2 = 0.22 + 0.16 * (0.5 + 0.5 * Math.sin(t * 0.85 - 0.8));
    const g3 = 0.15 + 0.13 * (0.5 + 0.5 * Math.sin(t * 0.68 - 2.0));
    const g4 = 0.09 + 0.09 * (0.5 + 0.5 * Math.sin(t * 0.52 - 3.1));

    const speed = t * 1.85;
    const harmonics = [
      { mult: 1, gain: g1, phase: speed * 0.55, color: 'rgba(244, 239, 230, 0.34)', lw: isSmall ? 1.0 : 1.2 },
      { mult: 2, gain: g2, phase: speed * 0.92, color: 'rgba(230, 188, 116, 0.44)', lw: isSmall ? 0.95 : 1.1 },
      { mult: 3, gain: g3, phase: speed * 1.32, color: 'rgba(216, 90, 71, 0.46)', lw: isSmall ? 0.95 : 1.1 },
      { mult: 4, gain: g4, phase: speed * 1.68, color: 'rgba(108, 180, 173, 0.42)', lw: isSmall ? 0.9 : 1.05 },
    ];

    // Individual overtone hairlines
    harmonics.forEach((hrm) => {
      ctx.save();
      ctx.beginPath();
      const steps = isSmall ? 72 : 108;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = padX + u * waveW;
        const y = waveY - Math.sin(u * Math.PI * 2 * hrm.mult + hrm.phase) * amp * hrm.gain;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hrm.color;
      ctx.lineWidth = hrm.lw;
      ctx.stroke();
      ctx.restore();
    });

    // Combined composite waveform (normalized slightly to keep peaks lush and inside frame)
    const compositePath = () => {
      const steps = isSmall ? 96 : 144;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = padX + u * waveW;
        let sum = 0;
        for (let k = 0; k < harmonics.length; k++) {
          const hrm = harmonics[k];
          sum += Math.sin(u * Math.PI * 2 * hrm.mult + hrm.phase) * hrm.gain;
        }
        const y = waveY - sum * amp * 0.88;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    };

    // Luminous halo under composite wave
    ctx.save();
    compositePath();
    ctx.strokeStyle = 'rgba(244, 239, 230, 0.22)';
    ctx.lineWidth = isSmall ? 5.5 : 8.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Soft warm glow core
    compositePath();
    ctx.strokeStyle = 'rgba(232, 186, 118, 0.32)';
    ctx.lineWidth = isSmall ? 3.2 : 4.4;
    ctx.stroke();

    // Crisp ivory foreground stroke
    compositePath();
    ctx.strokeStyle = '#faf6ee';
    ctx.lineWidth = isSmall ? 1.85 : 2.4;
    ctx.stroke();
    ctx.restore();

    // Live harmonic spectrum bars below
    const barSpecs = [
      { label: 'f₀', val: clamp(g1 / 0.72, 0.22, 1), col: '#f4efe6' },
      { label: '2f₀', val: clamp(g2 / 0.45, 0.16, 1), col: '#e6bc74' },
      { label: '3f₀', val: clamp(g3 / 0.34, 0.14, 1), col: VERMILION_BRIGHT },
      { label: '4f₀', val: clamp(g4 / 0.24, 0.12, 1), col: '#6cb4ad' },
    ];
    const barCount = barSpecs.length;
    const barW = isSmall ? 12 : 20;
    const barGap = isSmall ? 9 : 16;
    const totalBW = barCount * barW + (barCount - 1) * barGap;
    const bx0 = (w - totalBW) / 2;
    const baseY = h * (isSmall ? 0.85 : 0.82);
    const maxBH = isSmall ? 24 : 38;

    barSpecs.forEach((b, i) => {
      const bx = bx0 + i * (barW + barGap);
      const bh = Math.max(3, b.val * maxBH);
      // Track slot
      roundRect(ctx, bx, baseY - maxBH, barW, maxBH, 3);
      ctx.fillStyle = 'rgba(244, 239, 230, 0.06)';
      ctx.fill();
      // Active bar
      roundRect(ctx, bx, baseY - bh, barW, bh, 3);
      ctx.fillStyle = b.col;
      ctx.fill();

      if (!isSmall) {
        ctx.save();
        ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = 'rgba(244, 239, 230, 0.68)';
        ctx.textAlign = 'center';
        ctx.fillText(b.label, bx + barW / 2, baseY + 14);
        ctx.restore();
      }
    });

    if (!isSmall) {
      drawBadge(ctx, 'HARMONIC LAYERING · f₀ + 2f₀ + 3f₀ + 4f₀', w, h, true);
    }
  },

  // 6. 借景构景（Shakkei / Borrowed Scenery）
  'borrowed-scenery'(ctx, w, h, t, state = {}) {
    const isSmall = Boolean(state.isCard || w < 290);
    const hasPointer = Boolean(state.pointer && state.pointer.inside && typeof state.pointer.x === 'number');
    const pxNorm = hasPointer
      ? clamp(state.pointer.x, 0, 1) - 0.5
      : Math.sin(t * 0.42) * 0.34;
    const bgShift = -pxNorm * (isSmall ? 12 : 28);
    const fgShift = pxNorm * (isSmall ? 5 : 12);

    ctx.save();
    if (state.img && state.img.naturalWidth > 0) {
      // Real borrowed-scenery garden photograph with overscan for smooth parallax
      const overscan = isSmall ? 18 : 42;
      ctx.save();
      drawImageFit(ctx, state.img, -overscan + bgShift, -overscan * 0.35, w + overscan * 2, h + overscan * 0.7, { fit: 'cover' });
      // Subtle atmospheric vignette to anchor the wooden frame
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.max(1, Math.min(w, h) * 0.28), w * 0.5, h * 0.5, Math.max(1, Math.hypot(w, h) * 0.58));
      vig.addColorStop(0, 'rgba(20, 16, 12, 0)');
      vig.addColorStop(1, 'rgba(20, 16, 12, 0.32)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } else {
      // High-craft 4-layer misty ink-wash mountain landscape (zero stick figures or circle sun)
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#dcd8ce');
      sky.addColorStop(0.38, '#ebe6da');
      sky.addColorStop(0.72, '#f2ede2');
      sky.addColorStop(1, '#d3cec2');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const drawRidge = (baseY, amp, freq, phase, color, mistAlpha) => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-24, h + 10);
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = -24 + u * (w + 48);
          const n = Math.sin(u * Math.PI * freq + phase) * amp
            + Math.sin(u * Math.PI * (freq * 2.13) + phase * 1.4) * (amp * 0.34)
            + Math.cos(u * Math.PI * (freq * 3.7) - phase * 0.6) * (amp * 0.14);
          ctx.lineTo(x, baseY + n);
        }
        ctx.lineTo(w + 24, h + 10);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();

        // Atmospheric mist band hugging the base of the ridge
        const mist = ctx.createLinearGradient(0, baseY - amp * 0.25, 0, Math.min(h, baseY + amp * 2.1));
        mist.addColorStop(0, 'rgba(242, 237, 226, 0)');
        mist.addColorStop(0.55, `rgba(242, 237, 226, ${mistAlpha})`);
        mist.addColorStop(1, 'rgba(242, 237, 226, 0)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, baseY - amp * 0.25, w, Math.max(1, amp * 2.35));
        ctx.restore();
      };

      drawRidge(h * 0.42, isSmall ? 18 : 34, 1.35, 0.4 + bgShift * 0.008, 'rgba(128, 138, 142, 0.26)', 0.42);
      drawRidge(h * 0.51, isSmall ? 16 : 30, 1.72, 1.9 + bgShift * 0.013, 'rgba(92, 106, 110, 0.38)', 0.34);
      drawRidge(h * 0.61, isSmall ? 14 : 26, 2.05, 3.2 + bgShift * 0.020, 'rgba(60, 72, 74, 0.56)', 0.26);
      drawRidge(h * 0.72, isSmall ? 11 : 20, 2.40, 4.7 + bgShift * 0.028, 'rgba(38, 46, 46, 0.78)', 0.14);

      // Gentle drifting cloud-mist veil
      const veilX = Math.sin(t * 0.25) * (w * 0.08);
      const veil = ctx.createRadialGradient(w * 0.5 + veilX, h * 0.49, 1, w * 0.5 + veilX, h * 0.49, Math.max(1, w * 0.55));
      veil.addColorStop(0, 'rgba(252, 249, 242, 0.36)');
      veil.addColorStop(1, 'rgba(252, 249, 242, 0)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);
    }

    // When a real Shugakuin shakkei photograph is mounted, preserve its genuine Rinuntei pavilion eave
    // and avoid heavy artificial mullions; add a delicate parallax sightline frame + 3-depth plane tags.
    if (state.img && state.img.naturalWidth > 0) {
      const borderW = isSmall ? 8 : 14;
      ctx.fillStyle = '#1e1712';
      ctx.fillRect(0, 0, w, borderW);
      ctx.fillRect(0, h - borderW, w, borderW);
      ctx.fillRect(0, 0, borderW, h);
      ctx.fillRect(w - borderW, 0, borderW, h);
      ctx.strokeStyle = 'rgba(244, 224, 198, 0.20)';
      ctx.lineWidth = 1;
      ctx.strokeRect(borderW + 0.5, borderW + 0.5, w - borderW * 2 - 1, h - borderW * 2 - 1);

      if (!isSmall) {
        // Subtle 3-layer shakkei depth callouts: Foreground Eave -> Midground Garden -> Borrowed Mountain
        const planes = [
          { x: w * 0.78 + fgShift * 0.4, y: h * 0.14, label: '1· EAVE FRAME', color: '#f3d5a5' },
          { x: w * 0.24 + bgShift * 0.25, y: h * 0.66, label: '2· GARDEN POND', color: '#a7f3d0' },
          { x: w * 0.26 + bgShift * 0.55, y: h * 0.36, label: '3· BORROWED HILLS', color: '#bae6fd' },
        ];
        ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textBaseline = 'middle';
        for (const pl of planes) {
          const tw = ctx.measureText(pl.label).width;
          const pw = tw + 14;
          const ph = 18;
          const px = clamp(pl.x - pw / 2, borderW + 6, w - borderW - pw - 6);
          const py = clamp(pl.y - ph / 2, borderW + 6, h - borderW - ph - 26);
          ctx.fillStyle = 'rgba(18, 15, 12, 0.72)';
          roundRect(ctx, px, py, pw, ph, 4);
          ctx.fill();
          ctx.strokeStyle = pl.color;
          ctx.globalAlpha = 0.55;
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = pl.color;
          ctx.fillText(pl.label, px + 7, py + ph / 2);
        }
      }
    } else {
      // Fallback procedural walnut architectural window/eave perspective frame with parallax
      const pillarW = isSmall ? 18 : 38;
      const eaveH = isSmall ? 20 : 40;
      const sillH = isSmall ? 18 : 34;
      const woodDark = '#241b16';
      const woodMid = '#3b2d24';
      const woodRim = 'rgba(244, 224, 198, 0.14)';

      const eaveShadow = ctx.createLinearGradient(0, eaveH, 0, eaveH + (isSmall ? 16 : 28));
      eaveShadow.addColorStop(0, 'rgba(18, 14, 10, 0.42)');
      eaveShadow.addColorStop(1, 'rgba(18, 14, 10, 0)');
      ctx.fillStyle = eaveShadow;
      ctx.fillRect(0, eaveH, w, isSmall ? 16 : 28);

      const mullionW = isSmall ? 3 : 5;
      ctx.fillStyle = 'rgba(36, 27, 22, 0.72)';
      const m1 = w * 0.33 + fgShift * 0.65;
      const m2 = w * 0.67 + fgShift * 0.65;
      ctx.fillRect(m1, eaveH, mullionW, Math.max(0, h - eaveH - sillH));
      ctx.fillRect(m2, eaveH, mullionW, Math.max(0, h - eaveH - sillH));
      ctx.fillStyle = woodRim;
      ctx.fillRect(m1 + mullionW - 1, eaveH, 1, Math.max(0, h - eaveH - sillH));
      ctx.fillRect(m2, eaveH, 1, Math.max(0, h - eaveH - sillH));

      ctx.fillStyle = woodDark;
      ctx.fillRect(0, 0, w, eaveH);
      ctx.fillStyle = woodMid;
      ctx.fillRect(0, eaveH - 4, w, 4);
      ctx.fillStyle = woodRim;
      ctx.fillRect(0, eaveH - 1, w, 1);

      ctx.fillStyle = woodDark;
      ctx.fillRect(0, h - sillH, w, sillH);
      ctx.fillStyle = '#4c3a2f';
      ctx.fillRect(0, h - sillH, w, 4);
      ctx.fillStyle = woodRim;
      ctx.fillRect(0, h - sillH, w, 1);

      ctx.fillStyle = woodDark;
      ctx.fillRect(0, 0, pillarW, h);
      ctx.fillRect(w - pillarW, 0, pillarW, h);
      ctx.fillStyle = woodMid;
      ctx.fillRect(pillarW - 4, 0, 4, h);
      ctx.fillRect(w - pillarW, 0, 4, h);
      ctx.fillStyle = woodRim;
      ctx.fillRect(pillarW - 1, eaveH, 1, Math.max(0, h - eaveH - sillH));
      ctx.fillRect(w - pillarW, eaveH, 1, Math.max(0, h - eaveH - sillH));
    }

    if (!isSmall) {
      drawBadge(ctx, state.img ? 'SHAKKEI · 借景实拍 · PARALLAX' : 'SHAKKEI · 借景构景 · PARALLAX', w, h, true);
    }
    ctx.restore();
  },
};
