// High-craft 60fps Canvas live demos for Product & UX terms (9 terms).
// Every demo faithfully matches its reference image & `look` ("看点") 1-to-1.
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

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// Helper: draw crisp editorial pointer cursor at (x, y)
function drawCursor(ctx, x, y, clicking = false, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  const s = scale * (clicking ? 0.88 : 1);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(20, 18, 15, 0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 14);
  ctx.lineTo(3.6, 10.6);
  ctx.lineTo(6.6, 15.8);
  ctx.lineTo(8.8, 14.6);
  ctx.lineTo(5.8, 9.5);
  ctx.lineTo(10.5, 9.2);
  ctx.closePath();
  ctx.fillStyle = '#1c1a17';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

// Helper: draw subtle warm paper background with ultra-fine dot grid
function drawPaperBg(ctx, w, h, bg = '#f6f3ec') {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(28, 26, 23, 0.045)';
  const step = 18;
  for (let y = 12; y < h; y += step) {
    for (let x = 12; x < w; x += step) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

// Helper: draw elevated white editorial card
function drawCard(ctx, x, y, cw, ch, r = 10) {
  ctx.save();
  ctx.shadowColor = 'rgba(28, 26, 23, 0.08)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  roundRect(ctx, x, y, cw, ch, r);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  roundRect(ctx, x, y, cw, ch, r);
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.09)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// Helper: draw arrow from (x1, y1) to (x2, y2) with head
function drawArrow(ctx, x1, y1, x2, y2, color = '#242038', lw = 1.5, head = 6) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const DEMOS = {
  // 1. EMPTY STATE — Ant Design empty inbox tray + "暂无数据" + pulsing CTA → populated item
  'empty-state': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h, '#f6f3ec');
    const compact = w < 300;
    const padX = compact ? 14 : 26;
    const padTop = compact ? 12 : 16;
    const padBot = compact ? 34 : 38;
    const cw = w - padX * 2;
    const ch = h - padTop - padBot;
    const cx = padX;
    const cy = padTop;

    drawCard(ctx, cx, cy, cw, ch, 12);

    // Subtle card header bar
    const hh = compact ? 22 : 26;
    ctx.save();
    roundRect(ctx, cx, cy, cw, ch, 12);
    ctx.clip();
    ctx.fillStyle = '#faf9f6';
    ctx.fillRect(cx, cy, cw, hh);
    ctx.strokeStyle = 'rgba(28,26,23,0.06)';
    ctx.beginPath();
    ctx.moveTo(cx, cy + hh);
    ctx.lineTo(cx + cw, cy + hh);
    ctx.stroke();

    // Header title
    ctx.fillStyle = '#5c5852';
    ctx.font = `600 ${compact ? 9.5 : 10.5}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('任务列表', cx + 12, cy + hh / 2);

    // Cycle: 0..3.6 empty idle (t=1.2 shows crisp empty state!), 3.6..4.4 click CTA, 4.4..7.2 populated, 7.2..8.0 reset
    const cycle = (t + state.clickCount * 3.8) % 8.0;
    const isPopulated = cycle >= 4.2 && cycle < 7.3;
    const popIn = isPopulated ? clamp((cycle - 4.2) / 0.55) : 0;
    const popOut = cycle >= 7.0 ? clamp((cycle - 7.0) / 0.45) : 0;
    const itemAlpha = isPopulated ? easeOutCubic(popIn) * (1 - easeInCubic(popOut)) : 0;
    const emptyAlpha = 1 - itemAlpha;

    // Count pill in header
    const countText = itemAlpha > 0.5 ? '1 项' : '0 项';
    ctx.font = `600 ${compact ? 8.5 : 9.5}px ${FONT_MONO}`;
    const ctw = ctx.measureText(countText).width;
    roundRect(ctx, cx + cw - ctw - 20, cy + hh / 2 - 8, ctw + 12, 16, 8);
    ctx.fillStyle = itemAlpha > 0.5 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(28, 26, 23, 0.06)';
    ctx.fill();
    ctx.fillStyle = itemAlpha > 0.5 ? '#059669' : '#8c8881';
    ctx.textAlign = 'center';
    ctx.fillText(countText, cx + cw - ctw / 2 - 14, cy + hh / 2 + 0.5);
    ctx.textAlign = 'left';

    const midX = cx + cw / 2;
    const bodyY = cy + hh;
    const bodyH = ch - hh;
    const sc = Math.min(cw / 320, bodyH / 168);

    // --- EMPTY STATE ILLUSTRATION (exact Ant Design inbox tray + floating sheet + speech bubble) ---
    if (emptyAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = emptyAlpha;
      const breath = Math.sin(t * 2.2) * 2.5 * sc;
      const trayY = bodyY + bodyH * 0.43;

      // Ground ellipse shadow
      ctx.fillStyle = 'rgba(28, 26, 23, 0.055)';
      ctx.beginPath();
      ctx.ellipse(midX, trayY + 26 * sc, (34 - breath * 0.4) * sc, 5.5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back slanted walls of inbox
      ctx.fillStyle = '#e5e3de';
      ctx.beginPath();
      ctx.moveTo(midX - 24 * sc, trayY - 8 * sc);
      ctx.lineTo(midX + 24 * sc, trayY - 8 * sc);
      ctx.lineTo(midX + 32 * sc, trayY + 4 * sc);
      ctx.lineTo(midX - 32 * sc, trayY + 4 * sc);
      ctx.closePath();
      ctx.fill();

      // Floating document sheet rising from tray
      ctx.save();
      ctx.translate(0, breath);
      roundRect(ctx, midX - 20 * sc, trayY - 34 * sc, 40 * sc, 44 * sc, 4 * sc);
      ctx.fillStyle = '#f8f7f4';
      ctx.fill();
      ctx.strokeStyle = '#e6e4de';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Sheet thumbnail rect
      roundRect(ctx, midX - 14 * sc, trayY - 28 * sc, 28 * sc, 15 * sc, 2 * sc);
      ctx.fillStyle = '#dedcd6';
      ctx.fill();

      // Sheet text lines
      ctx.fillStyle = '#e4e2dc';
      roundRect(ctx, midX - 14 * sc, trayY - 9 * sc, 24 * sc, 3 * sc, 1.5 * sc);
      ctx.fill();
      roundRect(ctx, midX - 14 * sc, trayY - 3 * sc, 16 * sc, 3 * sc, 1.5 * sc);
      ctx.fill();
      ctx.restore();

      // Front inbox tray with Ant Design center U-notch
      ctx.fillStyle = '#dcdad4';
      ctx.beginPath();
      ctx.moveTo(midX - 32 * sc, trayY + 4 * sc);
      ctx.lineTo(midX - 11 * sc, trayY + 4 * sc);
      ctx.quadraticCurveTo(midX - 10 * sc, trayY + 12 * sc, midX, trayY + 12 * sc);
      ctx.quadraticCurveTo(midX + 10 * sc, trayY + 12 * sc, midX + 11 * sc, trayY + 4 * sc);
      ctx.lineTo(midX + 32 * sc, trayY + 4 * sc);
      ctx.lineTo(midX + 32 * sc, trayY + 21 * sc);
      ctx.quadraticCurveTo(midX + 32 * sc, trayY + 25 * sc, midX + 27 * sc, trayY + 25 * sc);
      ctx.lineTo(midX - 27 * sc, trayY + 25 * sc);
      ctx.quadraticCurveTo(midX - 32 * sc, trayY + 25 * sc, midX - 32 * sc, trayY + 21 * sc);
      ctx.closePath();
      ctx.fill();

      // Subtle top rim highlight on tray
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(midX - 31 * sc, trayY + 4.5 * sc);
      ctx.lineTo(midX - 11 * sc, trayY + 4.5 * sc);
      ctx.moveTo(midX + 11 * sc, trayY + 4.5 * sc);
      ctx.lineTo(midX + 31 * sc, trayY + 4.5 * sc);
      ctx.stroke();

      // Floating speech bubble top-right with ▲ ■ ●
      const bFloat = Math.sin(t * 2.2 + 1.1) * 2.5 * sc;
      const bx = midX + 35 * sc;
      const by = trayY - 35 * sc + bFloat;
      ctx.fillStyle = '#d4d1ca';
      ctx.beginPath();
      ctx.ellipse(bx, by, 14 * sc, 11 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      // Speech tail
      ctx.beginPath();
      ctx.moveTo(bx - 7 * sc, by + 7 * sc);
      ctx.lineTo(bx - 12 * sc, by + 13 * sc);
      ctx.lineTo(bx - 2 * sc, by + 9 * sc);
      ctx.closePath();
      ctx.fill();

      // ▲ ■ ● tiny shapes inside bubble
      ctx.fillStyle = '#ffffff';
      // Triangle
      ctx.beginPath();
      ctx.moveTo(bx - 6 * sc, by - 2.2 * sc);
      ctx.lineTo(bx - 8.2 * sc, by + 2 * sc);
      ctx.lineTo(bx - 3.8 * sc, by + 2 * sc);
      ctx.closePath();
      ctx.fill();
      // Square
      ctx.fillRect(bx - 1.8 * sc, by - 2 * sc, 3.8 * sc, 3.8 * sc);
      // Circle
      ctx.beginPath();
      ctx.arc(bx + 6 * sc, by, 2 * sc, 0, Math.PI * 2);
      ctx.fill();

      // "暂无数据" text (exact Ant Design look)
      ctx.fillStyle = '#8b867e';
      ctx.font = `500 ${Math.max(10, 12.5 * sc)}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('暂无数据', midX, trayY + 40 * sc);

      // Primary CTA button (+ 新建条目) with gentle pulse
      const btnW = Math.max(76, 94 * sc);
      const btnH = Math.max(22, 26 * sc);
      const btnX = midX - btnW / 2;
      const btnY = trayY + 54 * sc;
      const clicking = cycle >= 3.85 && cycle < 4.25;
      const btnScale = clicking ? 0.94 : 1;
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);

      // Soft pulsing ring around CTA
      if (!clicking) {
        roundRect(ctx, btnX - 4 * pulse, btnY - 4 * pulse, btnW + 8 * pulse, btnH + 8 * pulse, 7 + 2 * pulse);
        ctx.strokeStyle = `rgba(37, 99, 235, ${0.28 * (1 - pulse)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(midX, btnY + btnH / 2);
      ctx.scale(btnScale, btnScale);
      roundRect(ctx, -btnW / 2, -btnH / 2, btnW, btnH, 6);
      ctx.fillStyle = clicking ? '#1d4ed8' : '#2563eb';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${Math.max(9.5, 11 * sc)}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+ 新建条目', 0, 0.5);
      ctx.restore();

      // Click ripple
      if (cycle >= 3.9 && cycle < 4.4) {
        const rp = (cycle - 3.9) / 0.5;
        ctx.beginPath();
        ctx.arc(midX + 10 * sc, btnY + btnH / 2, rp * 26 * sc, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(37, 99, 235, ${(1 - rp) * 0.55})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Animated cursor gliding in to click CTA
      if (cycle >= 2.8 && cycle < 4.45) {
        const moveP = easeInOutCubic(clamp((cycle - 2.8) / 0.95));
        const curX = lerp(cx + cw * 0.82, midX + 12 * sc, moveP);
        const curY = lerp(cy + ch * 0.85, btnY + btnH * 0.55, moveP);
        drawCursor(ctx, curX, curY, clicking, compact ? 0.85 : 1);
      }

      ctx.restore();
    }

    // --- POPULATED FIRST ITEM (springs in after CTA click) ---
    if (itemAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = itemAlpha;
      const sp = springEval(Math.max(0, cycle - 4.2), 210, 15);
      const slideY = (1 - sp) * 24;
      const rowW = cw - 28;
      const rowH = Math.max(44, 54 * sc);
      const rowX = cx + 14;
      const rowY = bodyY + (bodyH - rowH) * 0.42 + slideY;

      roundRect(ctx, rowX, rowY, rowW, rowH, 8);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Check badge
      const avR = Math.max(11, 13 * sc);
      ctx.beginPath();
      ctx.arc(rowX + 12 + avR, rowY + rowH / 2, avR, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(rowX + 12 + avR - 4.5, rowY + rowH / 2);
      ctx.lineTo(rowX + 12 + avR - 1.2, rowY + rowH / 2 + 3.5);
      ctx.lineTo(rowX + 12 + avR + 5, rowY + rowH / 2 - 3.5);
      ctx.stroke();

      // Text
      const tx = rowX + 22 + avR * 2;
      ctx.fillStyle = '#1c1a17';
      ctx.font = `600 ${Math.max(10.5, 12.5 * sc)}px ${FONT_SANS}`;
      ctx.textBaseline = 'middle';
      ctx.fillText('我的第一条待办任务', tx, rowY + rowH * 0.37);

      ctx.fillStyle = '#78716c';
      ctx.font = `400 ${Math.max(9, 10.5 * sc)}px ${FONT_SANS}`;
      ctx.fillText('刚刚创建 · 空状态已引导完成冷启动', tx, rowY + rowH * 0.67);

      // Subtle ghost second row hint
      if (!compact) {
        roundRect(ctx, rowX, rowY + rowH + 10, rowW, 24, 6);
        ctx.strokeStyle = 'rgba(28,26,23,0.09)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#a8a29e';
        ctx.font = `400 10px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText('+ 继续添加下一条…', rowX + rowW / 2, rowY + rowH + 22.5);
        ctx.textAlign = 'left';
      }

      ctx.restore();
    }

    ctx.restore();
    drawBadge(ctx, itemAlpha > 0.5 ? 'POPULATED · 1 ITEM' : 'EMPTY STATE · 0 ITEMS', w, h, false);
  },

  // 2. WIREFRAME — Real overhead notebook sketch photo + glowing drafting vectors + Lo-Fi⇄Hi-Fi morph preview
  'wireframe': (ctx, w, h, t, state) => {
    const compact = w < 300;
    if (state.img) {
      drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });
      // Subtle editorial dark vignette so overlays read crisply
      const vg = ctx.createRadialGradient(w * 0.42, h * 0.52, w * 0.15, w * 0.5, h * 0.5, w * 0.78);
      vg.addColorStop(0, 'rgba(18, 17, 15, 0.06)');
      vg.addColorStop(1, 'rgba(18, 17, 15, 0.48)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = '#1c1a17';
      ctx.fillRect(0, 0, w, h);
    }

    // Animated pen-tip drafting pulse right at the Sharpie tip in the photo (~0.37w, 0.65h)
    const tipX = w * 0.375;
    const tipY = h * 0.655;
    const ringP = (t * 0.85) % 1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4 + ringP * 18, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - ringP) * 0.75})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.restore();

    // Floating translucent "Sketch → Hi-Fi UI" morph inspector card (top-right, clear of bottom-right pill)
    const cardW = compact ? w * 0.48 : Math.min(184, w * 0.42);
    const cardH = compact ? h * 0.60 : Math.min(168, h * 0.64);
    const cardX = w - cardW - (compact ? 10 : 16);
    const cardY = compact ? 10 : 16;

    // Wipe split ratio (0..1): pointer X scrubs when hovered, else smooth ping-pong
    const wipe = state.pointer.inside
      ? clamp((state.pointer.x - cardX / w) / (cardW / w), 0.08, 0.92)
      : 0.5 + 0.38 * Math.sin(t * 1.15 - 0.6);
    const splitX = cardX + cardW * wipe;

    // Card frame shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, cardX, cardY, cardW, cardH, 10);
    ctx.fillStyle = '#fbfaf7';
    ctx.fill();
    ctx.restore();

    // Helper to draw either Lo-Fi Wireframe or Hi-Fi UI inside the card
    const drawMiniUI = (hiFi) => {
      const p = compact ? 8 : 11;
      const ix = cardX + p;
      const iy = cardY + p;
      const iw = cardW - p * 2;
      const ih = cardH - p * 2;

      // Background
      ctx.fillStyle = hiFi ? '#ffffff' : '#f4f3ef';
      ctx.fillRect(cardX, cardY, cardW, cardH);

      // Top Nav bar
      const navH = ih * 0.14;
      if (hiFi) {
        roundRect(ctx, ix, iy, iw, navH, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(ix + 8, iy + navH / 2, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        roundRect(ctx, ix + 15, iy + navH / 2 - 2, iw * 0.28, 4, 2);
        ctx.fill();
        // Nav CTA
        roundRect(ctx, ix + iw - 26, iy + 3, 22, navH - 6, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      } else {
        roundRect(ctx, ix, iy, iw, navH, 3);
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(ix + 6, iy + navH / 2 - 2, iw * 0.32, 4);
        ctx.strokeRect(ix + iw - 24, iy + 3, 20, navH - 6);
      }

      // Hero media box
      const heroY = iy + navH + 7;
      const heroH = ih * 0.36;
      if (hiFi) {
        const g = ctx.createLinearGradient(ix, heroY, ix + iw, heroY + heroH);
        g.addColorStop(0, '#4f46e5');
        g.addColorStop(1, '#0ea5e9');
        roundRect(ctx, ix, heroY, iw, heroH, 6);
        ctx.fillStyle = g;
        ctx.fill();
        // Decorative sun/mountain silhouette
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(ix + iw * 0.78, heroY + heroH * 0.32, heroH * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, ix + 8, heroY + heroH * 0.32, iw * 0.45, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        roundRect(ctx, ix + 8, heroY + heroH * 0.56, iw * 0.32, 3.5, 1.5);
        ctx.fill();
      } else {
        roundRect(ctx, ix, heroY, iw, heroH, 3);
        ctx.fillStyle = '#e7e5e0';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Classic wireframe X cross inside image placeholder
        ctx.beginPath();
        ctx.moveTo(ix + 2, heroY + 2);
        ctx.lineTo(ix + iw - 2, heroY + heroH - 2);
        ctx.moveTo(ix + iw - 2, heroY + 2);
        ctx.lineTo(ix + 2, heroY + heroH - 2);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.stroke();
      }

      // 2-column feature cards
      const gridY = heroY + heroH + 7;
      const gridH = ih * 0.24;
      const gap = 6;
      const colW = (iw - gap) / 2;
      for (let i = 0; i < 2; i++) {
        const bx = ix + i * (colW + gap);
        if (hiFi) {
          roundRect(ctx, bx, gridY, colW, gridH, 5);
          ctx.fillStyle = i === 0 ? '#eef2ff' : '#ecfeff';
          ctx.fill();
          ctx.strokeStyle = i === 0 ? 'rgba(79,70,229,0.2)' : 'rgba(14,165,233,0.2)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = i === 0 ? '#4f46e5' : '#0284c7';
          roundRect(ctx, bx + 6, gridY + 6, colW * 0.55, 4, 2);
          ctx.fill();
          ctx.fillStyle = '#94a3b8';
          roundRect(ctx, bx + 6, gridY + 14, colW * 0.72, 3, 1.5);
          ctx.fill();
        } else {
          roundRect(ctx, bx, gridY, colW, gridH, 2);
          ctx.strokeStyle = '#9ca3af';
          ctx.setLineDash([3, 2]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(bx + 6, gridY + 6, colW * 0.55, 4);
          ctx.fillRect(bx + 6, gridY + 14, colW * 0.72, 3);
        }
      }

      // Bottom CTA row
      const ctaY = gridY + gridH + 7;
      const ctaH = Math.max(12, ih - (ctaY - iy));
      if (hiFi) {
        roundRect(ctx, ix, ctaY, iw * 0.58, ctaH, 5);
        ctx.fillStyle = '#10b981';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, ix + iw * 0.14, ctaY + ctaH / 2 - 2, iw * 0.3, 4, 2);
        ctx.fill();
        roundRect(ctx, ix + iw * 0.64, ctaY, iw * 0.36, ctaH, 5);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        roundRect(ctx, ix, ctaY, iw * 0.58, ctaH, 2);
        ctx.fillStyle = '#d6d3cd';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.stroke();
        roundRect(ctx, ix + iw * 0.64, ctaY, iw * 0.36, ctaH, 2);
        ctx.strokeStyle = '#9ca3af';
        ctx.setLineDash([3, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };

    // Clip left side (Lo-Fi Wireframe)
    ctx.save();
    roundRect(ctx, cardX, cardY, cardW, cardH, 10);
    ctx.clip();

    ctx.save();
    ctx.beginPath();
    ctx.rect(cardX, cardY, splitX - cardX, cardH);
    ctx.clip();
    drawMiniUI(false);
    ctx.restore();

    // Clip right side (Hi-Fi UI)
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, cardY, cardX + cardW - splitX, cardH);
    ctx.clip();
    drawMiniUI(true);
    ctx.restore();

    // Wipe divider line
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(splitX, cardY);
    ctx.lineTo(splitX, cardY + cardH);
    ctx.stroke();

    // Divider handle knob
    ctx.beginPath();
    ctx.arc(splitX, cardY + cardH / 2, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#0ea5e9';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Card outer border
    roundRect(ctx, cardX, cardY, cardW, cardH, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Dashed leader line connecting notebook sketch to morph card
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(w * 0.44, h * 0.56);
    ctx.lineTo(cardX, cardY + cardH * 0.55);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const pct = Math.round((1 - wipe) * 100);
    drawBadge(ctx, `WIREFRAME · LO-FI → HI-FI ${pct}%`, w, h, true);
  },

  // 3. MVP — Buffer's iconic 2-page early MVP demand test (Landing → Email Capture, skipping Pricing!)
  'mvp': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h, '#f6f3ec');
    const compact = w < 300;
    const cycle = (t + state.clickCount * 2.5) % 7.2;

    // Top MVP step strip: [1. Landing] ──▶ (Pricing skipped) ──▶ [2. Email Capture]
    const stripY = compact ? 10 : 14;
    const stripH = compact ? 18 : 22;
    const midX = w / 2;

    const onPage2 = cycle >= 2.3;
    const drawPill = (x, y, text, active, dashed = false) => {
      ctx.font = `600 ${compact ? 8 : 9.5}px ${FONT_SANS}`;
      const tw = ctx.measureText(text).width;
      const pw = tw + (compact ? 10 : 14);
      roundRect(ctx, x - pw / 2, y, pw, stripH, stripH / 2);
      if (dashed) {
        ctx.fillStyle = 'rgba(28, 26, 23, 0.03)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(28, 26, 23, 0.22)';
        ctx.setLineDash([3, 2]);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#9ca3af';
      } else if (active) {
        ctx.fillStyle = '#16a34a';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#57534e';
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + stripH / 2 + 0.5);
      ctx.textAlign = 'left';
    };

    if (!compact) {
      drawPill(w * 0.20, stripY, '1. 介绍页', !onPage2);
      drawPill(w * 0.50, stripY, '价目页 (首版跳过)', false, true);
      drawPill(w * 0.80, stripY, '2. 留邮箱页', onPage2);
      // Curved bypass arc over skipped pricing page
      ctx.save();
      ctx.strokeStyle = onPage2 ? '#16a34a' : 'rgba(22, 163, 74, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(w * 0.29, stripY + stripH / 2);
      ctx.quadraticCurveTo(midX, stripY - 7, w * 0.70, stripY + stripH / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else {
      drawPill(w * 0.28, stripY, '1. 介绍页', !onPage2);
      drawPill(w * 0.72, stripY, '2. 邮箱页', onPage2);
      drawArrow(ctx, w * 0.43, stripY + stripH / 2, w * 0.56, stripY + stripH / 2, '#16a34a', 1.4, 5);
    }

    // Two Buffer pages side-by-side in crisp cards (matching reference image 1-to-1!)
    const cardsY = stripY + stripH + (compact ? 8 : 12);
    const cardsH = h - cardsY - (compact ? 32 : 36);
    const gap = compact ? 10 : 16;
    const sidePad = compact ? 10 : 18;
    const cardW = (w - sidePad * 2 - gap) / 2;
    const c1X = sidePad;
    const c2X = sidePad + cardW + gap;

    // Card 1: Buffer Landing Page (top half of state.img)
    drawCard(ctx, c1X, cardsY, cardW, cardsH, 8);
    ctx.save();
    roundRect(ctx, c1X + 2, cardsY + 2, cardW - 4, cardsH - 4, 6);
    ctx.clip();
    if (state.img) {
      drawImageFit(ctx, state.img, c1X + 4, cardsY + 4, cardW - 8, cardsH - 8, {
        sx: 0.06,
        sy: 0.01,
        sw: 0.88,
        sh: 0.45,
        fit: 'contain',
      });
    } else {
      // Crisp vector fallback
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(c1X, cardsY, cardW, cardsH);
      ctx.fillStyle = '#1c1a17';
      ctx.font = `700 10px ${FONT_SANS}`;
      ctx.fillText('1. Choose times', c1X + 10, cardsY + 24);
      ctx.fillText('2. Add tweets', c1X + 10, cardsY + 46);
      ctx.fillText('3. Relax', c1X + 10, cardsY + 68);
    }
    ctx.restore();

    // Active border on Card 1
    if (!onPage2) {
      roundRect(ctx, c1X, cardsY, cardW, cardsH, 8);
      ctx.strokeStyle = 'rgba(22, 163, 74, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Highlight ring on green "Plans and Pricing" button inside Card 1
    const btnX = c1X + cardW * 0.77;
    const btnY = cardsY + cardsH * 0.49;
    const clicking = cycle >= 1.65 && cycle < 2.15;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.5);
    if (!onPage2) {
      roundRect(ctx, btnX - cardW * 0.17, btnY - cardsH * 0.09, cardW * 0.34, cardsH * 0.17, 4);
      ctx.strokeStyle = clicking ? '#15803d' : `rgba(22, 163, 74, ${0.4 + 0.5 * pulse})`;
      ctx.lineWidth = clicking ? 2.2 : 1.5;
      ctx.stroke();
    }

    // Card 2: Buffer Email Capture Page (bottom half of state.img)
    drawCard(ctx, c2X, cardsY, cardW, cardsH, 8);
    ctx.save();
    roundRect(ctx, c2X + 2, cardsY + 2, cardW - 4, cardsH - 4, 6);
    ctx.clip();
    if (state.img) {
      drawImageFit(ctx, state.img, c2X + 4, cardsY + 4, cardW - 8, cardsH - 8, {
        sx: 0.06,
        sy: 0.51,
        sw: 0.88,
        sh: 0.46,
        fit: 'contain',
      });
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(c2X, cardsY, cardW, cardsH);
      ctx.fillStyle = '#1c1a17';
      ctx.font = `700 10px ${FONT_SANS}`;
      ctx.fillText("You caught us!", c2X + 10, cardsY + 28);
    }
    if (!onPage2) {
      ctx.fillStyle = 'rgba(246, 243, 236, 0.48)';
      ctx.fillRect(c2X, cardsY, cardW, cardsH);
    }
    ctx.restore();

    if (onPage2) {
      roundRect(ctx, c2X, cardsY, cardW, cardsH, 8);
      ctx.strokeStyle = 'rgba(22, 163, 74, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Animated signal packet shooting from "Plans and Pricing" → Page 2
    if (cycle >= 1.9 && cycle < 2.65) {
      const sp = easeInOutCubic((cycle - 1.9) / 0.75);
      const px = lerp(btnX, c2X + cardW * 0.5, sp);
      const py = lerp(btnY, cardsY + cardsH * 0.5, sp) - Math.sin(sp * Math.PI) * 26;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#16a34a';
      ctx.shadowColor = 'rgba(22, 163, 74, 0.65)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.restore();
    }

    // Animated cursor on Page 1
    if (cycle < 2.2) {
      const mp = easeInOutCubic(clamp(cycle / 1.4));
      drawCursor(ctx, lerp(c1X + cardW * 0.25, btnX, mp), lerp(cardsY + cardsH * 0.8, btnY, mp), clicking, compact ? 0.8 : 0.95);
    }

    // Validated Demand confirmation pill popping on Page 2
    if (cycle >= 3.3 && cycle < 6.8) {
      const pop = springEval(cycle - 3.3, 220, 14);
      const fade = cycle > 6.3 ? 1 - (cycle - 6.3) / 0.5 : 1;
      const leads = 12 + Math.floor(t / 7.2) + state.clickCount;
      const label = `✓ 已留邮箱 · 有效需求 #${leads}`;
      ctx.save();
      ctx.globalAlpha = clamp(fade);
      ctx.font = `600 ${compact ? 8.5 : 10}px ${FONT_SANS}`;
      const lw = ctx.measureText(label).width + 16;
      const lh = compact ? 18 : 22;
      const lx = c2X + cardW / 2;
      const ly = cardsY + cardsH * 0.78 - (1 - pop) * 10;
      ctx.translate(lx, ly);
      ctx.scale(0.85 + 0.15 * pop, 0.85 + 0.15 * pop);
      roundRect(ctx, -lw / 2, -lh / 2, lw, lh, lh / 2);
      ctx.fillStyle = '#15803d';
      ctx.shadowColor = 'rgba(21, 128, 61, 0.3)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0.5);
      ctx.restore();
    }

    drawBadge(ctx, onPage2 ? 'MVP · EMAIL VALIDATION' : 'MVP · 2-PAGE BUFFER TEST', w, h, false);
  },

  // 4. USER STORY — Exact Atlassian Chinese stories with sequential WHO / WHAT / WHY clause spotlight
  'user-story': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h, '#f6f3ec');
    const compact = w < 300;
    const padX = compact ? 12 : 22;
    const padTop = compact ? 10 : 14;
    const cw = w - padX * 2;
    const ch = h - padTop - (compact ? 32 : 36);

    drawCard(ctx, padX, padTop, cw, ch, 12);

    // Determine active clause: 0 = WHO, 1 = WHAT, 2 = WHY, 3 = ALL
    let phase = Math.floor((t * 0.55) % 4);
    if (state.pointer.inside) {
      phase = Math.min(2, Math.floor(state.pointer.x * 3));
    }

    const clauses = [
      { key: 'WHO', label: '角色 WHO', text: '作为 Max，', color: '#4f46e5', bg: 'rgba(79, 70, 229, 0.13)' },
      { key: 'WHAT', label: '行动 WHAT', text: '我想邀请我的朋友，', color: '#d97706', bg: 'rgba(217, 119, 6, 0.14)' },
      { key: 'WHY', label: '价值 WHY', text: '从而能一起享用这项服务。', color: '#059669', bg: 'rgba(5, 150, 105, 0.14)' },
    ];

    // Top 3 formula pills
    const pillY = padTop + (compact ? 12 : 16);
    const pillH = compact ? 18 : 22;
    const pillGap = compact ? 6 : 10;
    const pillW = (cw - (compact ? 24 : 40) - pillGap * 2) / 3;
    const startX = padX + (compact ? 12 : 20);

    clauses.forEach((c, i) => {
      const px = startX + i * (pillW + pillGap);
      const active = phase === i || phase === 3;
      roundRect(ctx, px, pillY, pillW, pillH, 6);
      ctx.fillStyle = active ? c.color : 'rgba(28, 26, 23, 0.05)';
      ctx.fill();
      ctx.fillStyle = active ? '#ffffff' : '#78716c';
      ctx.font = `600 ${compact ? 8 : 10}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.label, px + pillW / 2, pillY + pillH / 2 + 0.5);
    });
    ctx.textAlign = 'left';

    // Hero story box (exact Atlassian first bullet)
    const heroY = pillY + pillH + (compact ? 14 : 20);
    const fontSize = compact ? 12 : 16;
    ctx.font = `600 ${fontSize}px ${FONT_SANS}`;

    // Layout the 3 clauses cleanly across 2 lines
    const line1 = [clauses[0], clauses[1]];
    const line2 = [clauses[2]];

    const drawClauseRow = (items, yPos, idxOffset) => {
      let curX = startX + 10;
      if (idxOffset === 0) {
        // Bullet dot
        ctx.fillStyle = '#1c1a17';
        ctx.beginPath();
        ctx.arc(startX + 2, yPos, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      items.forEach((c, j) => {
        const idx = idxOffset + j;
        const active = phase === idx || phase === 3;
        const tw = ctx.measureText(c.text).width;
        const padH = 4;
        const padV = compact ? 3 : 4;

        if (active) {
          roundRect(ctx, curX - padH, yPos - fontSize / 2 - padV, tw + padH * 2, fontSize + padV * 2, 5);
          ctx.fillStyle = c.bg;
          ctx.fill();

          // Crisp colored underline
          ctx.fillStyle = c.color;
          ctx.fillRect(curX - padH + 2, yPos + fontSize / 2 + padV - 2, tw + padH * 2 - 4, 2);
        }

        ctx.fillStyle = active ? c.color : '#292524';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.text, curX, yPos);
        curX += tw + 2;
      });
    };

    drawClauseRow(line1, heroY + (compact ? 6 : 10), 0);
    drawClauseRow(line2, heroY + (compact ? 28 : 40), 2);

    // Secondary muted stories from Atlassian reference (only when vertical space clears bottom badge)
    if (!compact && h >= 220) {
      const divY = heroY + 62;
      const maxSecW = Math.max(60, cw - 36);
      ctx.strokeStyle = 'rgba(28, 26, 23, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(startX, divY);
      ctx.lineTo(padX + cw - 20, divY);
      ctx.stroke();

      ctx.font = `400 10px ${FONT_SANS}`;
      ctx.fillStyle = '#8c8881';
      ctx.fillText('• 作为 Sascha，我想组织自己的工作，以便能更有掌控感。', startX, divY + 16, maxSecW);
      if (divY + 34 < padTop + ch - 10) {
        ctx.fillText('• 作为一名经理，我希望能了解同事们的工作进展，以便更好汇报。', startX, divY + 32, maxSecW);
      }
    }

    const badgeMap = ['WHO · 作为 Max', 'WHAT · 邀请我的朋友', 'WHY · 一起享用服务', 'USER STORY · WHO + WHAT + WHY'];
    drawBadge(ctx, badgeMap[phase], w, h, false);
  },

  // 5. USER FLOW — Exact lavender flowchart from reference (Entry point → Screen → ◇ System check → Error / Goals met)
  'user-flow': (ctx, w, h, t, state) => {
    // Exact lavender backdrop matching reference image
    ctx.fillStyle = '#eaecff';
    ctx.fillRect(0, 0, w, h);

    const compact = w < 300;
    const sc = Math.min(w / 440, h / 260);

    // Node coordinates (scaled cleanly, leaving bottom-right clear of .visual-tabs)
    const col1 = w * 0.20;
    const col2 = w * 0.48;
    const col3 = w * 0.78;

    const r1 = h * 0.16;
    const r2 = h * 0.42;
    const r3 = h * 0.66;
    const r4 = h * 0.82;

    const nw = Math.max(54, 86 * sc);
    const nh = Math.max(20, 30 * sc);
    const dw = Math.max(66, 104 * sc);
    const dh = Math.max(30, 48 * sc);

    // Cycle: 0..4.4 Happy Path (visible at t=1.2!), 4.4..8.0 Error Branch
    const cycle = (t + state.clickCount * 4.4) % 8.0;
    const isErrorBranch = cycle >= 4.4;
    const branchT = isErrorBranch ? (cycle - 4.4) / 3.6 : cycle / 4.4;

    // Define waypoints for token animation
    const happyPts = [
      { x: col1, y: r1 },
      { x: col2, y: r1 },
      { x: col2, y: r2 },
      { x: col2, y: r3 },
      { x: col2, y: r4 },
      { x: col3, y: r4 },
    ];
    const errorPts = [
      { x: col1, y: r1 },
      { x: col2, y: r1 },
      { x: col2, y: r2 },
      { x: col3, y: r2 },
    ];
    const pts = isErrorBranch ? errorPts : happyPts;
    const segCount = pts.length - 1;
    const rawSeg = clamp(branchT * 1.18, 0, 1) * segCount;
    const segIdx = Math.min(segCount - 1, Math.floor(rawSeg));
    const segFrac = easeInOutCubic(clamp(rawSeg - segIdx));
    const tokenX = lerp(pts[segIdx].x, pts[segIdx + 1].x, segFrac);
    const tokenY = lerp(pts[segIdx].y, pts[segIdx + 1].y, segFrac);

    // Draw connector arrows
    const arrowCol = '#312b54';
    const activeCol = isErrorBranch ? '#e11d48' : '#10b981';
    const gap = 5 * sc;

    // Entry → Screen1
    drawArrow(ctx, col1 + nw / 2 + gap, r1, col2 - nw / 2 - gap, r1, segIdx >= 0 ? activeCol : arrowCol, 1.5, 5.5 * sc);
    // Screen1 → Diamond
    drawArrow(ctx, col2, r1 + nh / 2 + gap, col2, r2 - dh / 2 - gap, segIdx >= 1 ? activeCol : arrowCol, 1.5, 5.5 * sc);
    // Diamond → Error
    drawArrow(ctx, col2 + dw / 2 + gap, r2, col3 - nw / 2 - gap, r2, isErrorBranch && segIdx >= 2 ? '#e11d48' : arrowCol, 1.5, 5.5 * sc);
    // Diamond → Screen2
    drawArrow(ctx, col2, r2 + dh / 2 + gap, col2, r3 - nh / 2 - gap, !isErrorBranch && segIdx >= 2 ? '#10b981' : arrowCol, 1.5, 5.5 * sc);
    // Screen2 → Screen3
    drawArrow(ctx, col2, r3 + nh / 2 + gap, col2, r4 - nh / 2 - gap, !isErrorBranch && segIdx >= 3 ? '#10b981' : arrowCol, 1.5, 5.5 * sc);
    // Screen3 → Goals met
    drawArrow(ctx, col2 + nw / 2 + gap, r4, col3 - nw / 2 - gap, r4, !isErrorBranch && segIdx >= 4 ? '#10b981' : arrowCol, 1.5, 5.5 * sc);

    // Helper: draw pill / rect / diamond nodes matching exact reference palette
    const near = (nx, ny) => Math.hypot(tokenX - nx, tokenY - ny) < 28 * sc;

    const drawNodeRect = (x, y, label, pill = false, activeGlow = false, isErr = false) => {
      ctx.save();
      const s = activeGlow ? 1.05 : 1;
      ctx.translate(x, y);
      ctx.scale(s, s);
      if (activeGlow) {
        ctx.shadowColor = isErr ? 'rgba(225, 29, 72, 0.38)' : 'rgba(76, 61, 158, 0.35)';
        ctx.shadowBlur = 12;
      }
      roundRect(ctx, -nw / 2, -nh / 2, nw, nh, pill ? nh / 2 : 6 * sc);
      ctx.fillStyle = pill ? '#4c3d9e' : '#bfb8f7';
      ctx.fill();
      if (activeGlow) {
        ctx.strokeStyle = isErr ? '#e11d48' : '#10b981';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = pill ? '#ffffff' : '#18152d';
      ctx.font = `600 ${Math.max(8, 10.5 * sc)}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0.5);
      ctx.restore();
    };

    const drawDiamond = (x, y, label, activeGlow = false) => {
      ctx.save();
      const s = activeGlow ? 1.06 : 1;
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.beginPath();
      ctx.moveTo(0, -dh / 2);
      ctx.lineTo(dw / 2, 0);
      ctx.lineTo(0, dh / 2);
      ctx.lineTo(-dw / 2, 0);
      ctx.closePath();
      ctx.fillStyle = '#8443b8';
      if (activeGlow) {
        ctx.shadowColor = isErrorBranch ? 'rgba(225, 29, 72, 0.45)' : 'rgba(16, 185, 129, 0.45)';
        ctx.shadowBlur = 14;
      }
      ctx.fill();
      if (activeGlow) {
        ctx.strokeStyle = isErrorBranch ? '#fb7185' : '#34d399';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${Math.max(7.5, 9.5 * sc)}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0.5);
      ctx.restore();
    };

    drawNodeRect(col1, r1, 'Entry point', true, near(col1, r1));
    drawNodeRect(col2, r1, 'Screen', false, near(col2, r1));
    drawDiamond(col2, r2, 'System check', near(col2, r2));
    drawNodeRect(col3, r2, 'Error', false, isErrorBranch && near(col3, r2), true);
    drawNodeRect(col2, r3, 'Screen', false, !isErrorBranch && near(col2, r3));
    drawNodeRect(col2, r4, 'Screen', false, !isErrorBranch && near(col2, r4));
    drawNodeRect(col3, r4, 'Goals met', true, !isErrorBranch && near(col3, r4));

    // Glowing user-token traversing the path
    ctx.save();
    ctx.beginPath();
    ctx.arc(tokenX, tokenY, 5.5 * sc, 0, Math.PI * 2);
    ctx.fillStyle = isErrorBranch && segIdx >= 2 ? '#fb7185' : '#10b981';
    ctx.shadowColor = isErrorBranch && segIdx >= 2 ? 'rgba(225, 29, 72, 0.8)' : 'rgba(16, 185, 129, 0.85)';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    drawBadge(
      ctx,
      isErrorBranch ? 'BRANCH · CHECK → ERROR' : 'HAPPY PATH · CHECK → GOALS MET',
      w,
      h,
      false
    );
  },

  // 6. ACCEPTANCE CRITERIA — Exact 5 product-search Chinese criteria with live QA runner & key callouts
  'acceptance-criteria': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h, '#f6f3ec');
    const compact = w < 300;
    const padX = compact ? 10 : 20;
    const padTop = compact ? 10 : 14;
    const cw = w - padX * 2;
    const ch = h - padTop - (compact ? 30 : 34);

    drawCard(ctx, padX, padTop, cw, ch, 11);

    const allItems = [
      { text: '返回与搜索词完全匹配的所有产品', tag: '' },
      { text: '输入至少三个字符时返回模糊匹配', tag: '≥ 3 字符', key: true },
      { text: '清晰有序展示名称、图像和价格', tag: '' },
      { text: '支持分页，每页最多显示 20 条结果', tag: '≤ 20 条/页', key: true },
      { text: '无结果时显示提示与后续步骤', tag: '' },
    ];
    const items = compact ? allItems.slice(0, 3) : allItems;

    // Automated QA runner cycle: 7.5s total; at t=1.2s, items 0..1 are passed & item 2 is scanning
    const cycle = (t + 1.0 + state.clickCount * 1.5) % 7.5;
    const passedCount = Math.min(allItems.length, Math.floor(cycle / 1.05));
    const scanningIdx = passedCount < items.length ? passedCount : -1;

    // Header bar with live pass progress
    const hh = compact ? 22 : 26;
    ctx.save();
    roundRect(ctx, padX, padTop, cw, ch, 11);
    ctx.clip();
    ctx.fillStyle = '#faf9f6';
    ctx.fillRect(padX, padTop, cw, hh);
    ctx.strokeStyle = 'rgba(28,26,23,0.06)';
    ctx.beginPath();
    ctx.moveTo(padX, padTop + hh);
    ctx.lineTo(padX + cw, padTop + hh);
    ctx.stroke();

    ctx.fillStyle = '#292524';
    ctx.font = `600 ${compact ? 9 : 10.5}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('产品搜索 · 验收标准', padX + 12, padTop + hh / 2);

    // Progress bar in header
    const barW = compact ? 48 : 74;
    const barH = 5;
    const barX = padX + cw - barW - 12;
    const barY = padTop + hh / 2 - barH / 2;
    roundRect(ctx, barX, barY, barW, barH, 3);
    ctx.fillStyle = 'rgba(28, 26, 23, 0.08)';
    ctx.fill();
    roundRect(ctx, barX, barY, barW * (passedCount / 5), barH, 3);
    ctx.fillStyle = passedCount === 5 ? '#10b981' : '#2563eb';
    ctx.fill();

    // Checklist rows
    const bodyY = padTop + hh + 4;
    const bodyH = ch - hh - 8;
    const rowH = bodyH / items.length;

    items.forEach((item, i) => {
      const ry = bodyY + i * rowH;
      const midY = ry + rowH / 2;
      const isPassed = i < passedCount;
      const isScanning = i === scanningIdx;

      if (isScanning) {
        roundRect(ctx, padX + 6, ry + 1, cw - 12, rowH - 2, 6);
        ctx.fillStyle = 'rgba(37, 99, 235, 0.07)';
        ctx.fill();
      } else if (item.key && isPassed) {
        roundRect(ctx, padX + 6, ry + 1, cw - 12, rowH - 2, 6);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.07)';
        ctx.fill();
      }

      // Status circle
      const cx = padX + (compact ? 16 : 22);
      const r = compact ? 5.5 : 7;
      if (isPassed) {
        const passAge = cycle - i * 1.05;
        const pop = springEval(Math.max(0, passAge), 240, 14);
        ctx.save();
        ctx.translate(cx, midY);
        ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = '#10b981';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, 0);
        ctx.lineTo(-r * 0.1, r * 0.34);
        ctx.lineTo(r * 0.44, -r * 0.34);
        ctx.stroke();
        ctx.restore();
      } else if (isScanning) {
        ctx.beginPath();
        ctx.arc(cx, midY, r - 0.5, t * 5, t * 5 + Math.PI * 1.35);
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx, midY, r - 0.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#d6d3cd';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      // Key measurable callout pill (≥ 3 字符 / ≤ 20 条/页) — compute width first so main text never collides
      const showTag = Boolean(item.tag && !compact && w >= 330);
      let tagReserve = 12;
      if (showTag) {
        ctx.font = `600 9px ${FONT_MONO}`;
        const tw = ctx.measureText(item.tag).width;
        const pw = tw + 10;
        const px = padX + cw - pw - 10;
        tagReserve = pw + 18;
        roundRect(ctx, px, midY - 8, pw, 16, 4);
        ctx.fillStyle = isPassed ? 'rgba(16, 185, 129, 0.16)' : 'rgba(217, 119, 6, 0.14)';
        ctx.fill();
        ctx.fillStyle = isPassed ? '#047857' : '#b45309';
        ctx.textAlign = 'center';
        ctx.fillText(item.tag, px + pw / 2, midY + 0.5);
        ctx.textAlign = 'left';
      }

      // Criterion text constrained cleanly before any right-hand tag
      const txtX = cx + r + 8;
      const maxTxtW = Math.max(40, padX + cw - txtX - tagReserve);
      ctx.fillStyle = isPassed ? '#1c1a17' : isScanning ? '#1e40af' : '#78716c';
      ctx.font = `${item.key ? 600 : 400} ${compact ? 8.5 : 10.5}px ${FONT_SANS}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(item.text, txtX, midY + 0.5, maxTxtW);
    });

    ctx.restore();
    drawBadge(
      ctx,
      passedCount === 5 ? 'AC SUITE · 5/5 VERIFIED ✓' : `AC SUITE · ${passedCount}/5 PASSED`,
      w,
      h,
      false
    );
  },

  // 7. PROGRESSIVE DISCLOSURE — Exact GOV.UK "Help with nationality" Details toggle
  'progressive-disclosure': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h, '#f6f3ec');
    const compact = w < 300;
    const padX = compact ? 12 : 24;
    const padTop = compact ? 10 : 16;
    const cw = w - padX * 2;
    const ch = h - padTop - (compact ? 32 : 36);

    drawCard(ctx, padX, padTop, cw, ch, 10);

    // Cycle: 0..1.0 collapsed, 1.0..1.5 opening (at t=1.2s actively expanding!), 1.5..4.6 expanded, 4.6..5.1 closing, 5.1..6.4 collapsed
    const cycle = (t + state.clickCount * 2.8) % 6.4;
    let openAmt = 0;
    if (cycle >= 1.0 && cycle < 1.55) {
      openAmt = easeOutCubic((cycle - 1.0) / 0.55);
    } else if (cycle >= 1.55 && cycle < 4.55) {
      openAmt = 1;
    } else if (cycle >= 4.55 && cycle < 5.05) {
      openAmt = 1 - easeInOutCubic((cycle - 4.55) / 0.5);
    }
    const clicking = (cycle >= 0.9 && cycle < 1.15) || (cycle >= 4.45 && cycle < 4.7);

    const ix = padX + (compact ? 12 : 20);
    const iw = cw - (compact ? 24 : 40);

    // Subtle form context field above ("Nationality")
    const fieldY = padTop + (compact ? 12 : 16);
    ctx.fillStyle = '#1c1a17';
    ctx.font = `700 ${compact ? 10 : 12.5}px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    ctx.fillText('What is your nationality?', ix, fieldY);

    const inputY = fieldY + (compact ? 16 : 21);
    const inputH = compact ? 22 : 28;
    roundRect(ctx, ix, inputY, Math.min(iw * 0.72, 220), inputH, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#0b0c0c';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#505a5f';
    ctx.font = `400 ${compact ? 9.5 : 11.5}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('British', ix + 9, inputY + inputH / 2 + 0.5);

    // Exact GOV.UK Details trigger: ▸ / ▾ Help with nationality
    const trigY = inputY + inputH + (compact ? 14 : 18);
    const linkText = 'Help with nationality';
    ctx.font = `500 ${compact ? 10.5 : 13}px ${FONT_SANS}`;
    const linkW = ctx.measureText(linkText).width;

    // Authentic GOV.UK yellow focus flash when clicked
    if (clicking) {
      ctx.fillStyle = '#ffdd00';
      ctx.fillRect(ix - 3, trigY - 9, linkW + 22, 20);
      ctx.fillStyle = '#0b0c0c';
      ctx.fillRect(ix - 3, trigY + 10, linkW + 22, 2.5);
    }

    // Rotating triangle indicator (0° → 90°)
    ctx.save();
    ctx.translate(ix + 5, trigY);
    ctx.rotate(openAmt * (Math.PI / 2));
    ctx.fillStyle = clicking ? '#0b0c0c' : openAmt > 0.5 ? '#003078' : '#1d70b8';
    ctx.beginPath();
    ctx.moveTo(-3.5, -4.5);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(-3.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Underlined link text
    const linkX = ix + 15;
    ctx.fillStyle = clicking ? '#0b0c0c' : openAmt > 0.5 ? '#003078' : '#1d70b8';
    ctx.textBaseline = 'middle';
    ctx.fillText(linkText, linkX, trigY);
    ctx.fillRect(linkX, trigY + (compact ? 6 : 7.5), linkW, openAmt > 0.5 ? 1.8 : 1.1);

    // Smoothly expanding grey-bordered details panel
    if (openAmt > 0.01) {
      const boxY = trigY + (compact ? 14 : 18);
      const maxBoxH = Math.max(40, padTop + ch - boxY - 10);
      const curH = maxBoxH * openAmt;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ix, boxY, iw, curH);
      ctx.clip();
      ctx.globalAlpha = smoothstep(0.05, 0.65, openAmt);

      // Authentic GOV.UK 4px left grey bar (#b1b4b6)
      ctx.fillStyle = '#b1b4b6';
      ctx.fillRect(ix + 3, boxY, 4, maxBoxH);

      // Exact explanation text from reference
      const lines = compact
        ? [
            'We need to know your nationality',
            'to work out which elections you’re',
            'entitled to vote in.',
          ]
        : [
            'We need to know your nationality so we can work',
            'out which elections you’re entitled to vote in. If',
            'you cannot provide your nationality, you’ll have',
            'to send copies of identity documents by post.',
          ];
      ctx.fillStyle = '#0b0c0c';
      ctx.font = `400 ${compact ? 8.5 : 10.5}px ${FONT_SANS}`;
      ctx.textBaseline = 'top';
      const lh = compact ? 12.5 : 15;
      lines.forEach((line, idx) => {
        ctx.fillText(line, ix + 16, boxY + 2 + idx * lh);
      });
      ctx.restore();
    }

    // Animated cursor moving to click the disclosure trigger
    if (cycle < 1.6 || (cycle >= 3.9 && cycle < 5.2)) {
      const isSecond = cycle >= 3.9;
      const mp = isSecond
        ? easeInOutCubic(clamp((cycle - 3.9) / 0.55))
        : easeInOutCubic(clamp(cycle / 0.85));
      const curX = lerp(padX + cw * 0.72, linkX + linkW * 0.45, mp);
      const curY = lerp(padTop + ch * 0.78, trigY + 2, mp);
      drawCursor(ctx, curX, curY, clicking, compact ? 0.82 : 0.95);
    }

    drawBadge(ctx, openAmt > 0.5 ? 'DISCLOSURE · EXPANDED' : 'DISCLOSURE · COLLAPSED', w, h, false);
  },

  // 8. SCOPE CREEP — Animated Jira Burnup Chart (red stepped Work scope climbing above green Completed work)
  'scope-creep': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h, '#f6f3ec');
    const compact = w < 300;
    const padX = compact ? 10 : 18;
    const padTop = compact ? 10 : 14;
    const cw = w - padX * 2;
    const ch = h - padTop - (compact ? 30 : 34);

    drawCard(ctx, padX, padTop, cw, ch, 10);

    // Legend at top matching Jira reference
    const legY = padTop + (compact ? 12 : 16);
    const legX = padX + (compact ? 10 : 16);
    const legend = [
      { label: 'Work scope', color: '#c0392b' },
      { label: 'Completed work', color: '#2ea078' },
      { label: 'Guideline', color: '#9ca3af' },
    ];
    let lx = legX;
    ctx.font = `600 ${compact ? 7.5 : 9.5}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    legend.forEach((item) => {
      ctx.beginPath();
      ctx.arc(lx + 3.5, legY, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.fillStyle = '#44403c';
      ctx.fillText(item.label, lx + 10, legY + 0.5);
      lx += ctx.measureText(item.label).width + (compact ? 18 : 24);
    });

    // Plot area
    const plotL = padX + (compact ? 24 : 34);
    const plotR = padX + cw - (compact ? 12 : 18);
    const plotT = legY + (compact ? 12 : 16);
    const plotB = padTop + ch - (compact ? 18 : 22);
    const plotW = plotR - plotL;
    const plotH = plotB - plotT;

    const toX = (u) => plotL + u * plotW;
    const toY = (sp) => plotB - (sp / 42) * plotH;

    // Horizontal gridlines & Y ticks (0..40 SP)
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.06)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#8c8881';
    ctx.font = `500 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let sp = 0; sp <= 40; sp += 10) {
      const y = toY(sp);
      ctx.beginPath();
      ctx.moveTo(plotL, y);
      ctx.lineTo(plotR, y);
      ctx.stroke();
      ctx.fillText(String(sp), plotL - 5, y);
    }

    // X-axis dates
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const dates = compact ? ['May 06', 'May 10', 'May 15'] : ['May 06', 'May 08', 'May 10', 'May 13', 'May 15'];
    dates.forEach((d, i) => {
      const u = i / (dates.length - 1);
      ctx.fillText(d, toX(u), plotB + 5);
    });
    ctx.textAlign = 'left';

    // Original v1.0 baseline (28.5 SP)
    ctx.save();
    ctx.strokeStyle = 'rgba(192, 57, 43, 0.25)';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(plotL, toY(28.5));
    ctx.lineTo(plotR, toY(28.5));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Stepped data (directly modeled on Jira burnup reference)
    const scopeSteps = [
      [0.0, 28.5],
      [0.10, 31.0],
      [0.24, 32.0],
      [0.38, 33.5],
      [0.68, 35.0],
      [0.82, 36.5],
      [0.93, 37.5],
      [1.0, 37.5],
    ];
    const doneSteps = [
      [0.0, 0.0],
      [0.05, 3.0],
      [0.14, 7.0],
      [0.25, 9.5],
      [0.34, 13.5],
      [0.44, 19.5],
      [0.72, 24.5],
      [0.81, 27.5],
      [0.94, 28.5],
      [1.0, 30.0],
    ];

    // Playhead u (0..1): pointer scrubs if hovered, else smooth loop (starts around 0.65 at t=1.2s!)
    const prog = state.pointer.inside
      ? clamp((state.pointer.x - plotL / w) / (plotW / w), 0.05, 1)
      : clamp(((t * 0.17 + 0.45) % 1.25), 0.05, 1);

    const evalStep = (arr, u) => {
      let val = arr[0][1];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i][0] <= u) val = arr[i][1];
      }
      return val;
    };

    const curScope = evalStep(scopeSteps, prog);
    const curDone = evalStep(doneSteps, prog);

    // Guideline (diagonal grey from 0 to current scope at deadline)
    ctx.strokeStyle = 'rgba(156, 163, 175, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(0));
    ctx.lineTo(toX(1), toY(curScope));
    ctx.stroke();

    // Helper to draw stepped series up to `prog`
    const drawStepped = (arr, color, fillAboveBase = false) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      let lastY = toY(arr[0][1]);
      ctx.moveTo(toX(0), lastY);
      for (let i = 1; i < arr.length; i++) {
        const [u, val] = arr[i];
        if (u > prog) break;
        const x = toX(u);
        const y = toY(val);
        ctx.lineTo(x, lastY);
        ctx.lineTo(x, y);
        lastY = y;
      }
      ctx.lineTo(toX(prog), lastY);
      ctx.stroke();

      // Subtle shaded creep area above original 28.5 SP baseline
      if (fillAboveBase) {
        ctx.lineTo(toX(prog), toY(28.5));
        ctx.lineTo(toX(0), toY(28.5));
        ctx.closePath();
        ctx.fillStyle = 'rgba(192, 57, 43, 0.11)';
        ctx.fill();
      }

      // Dots at each jump
      ctx.fillStyle = color;
      for (let i = 0; i < arr.length; i++) {
        const [u, val] = arr[i];
        if (u > prog) break;
        ctx.beginPath();
        ctx.arc(toX(u), toY(val), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    drawStepped(scopeSteps, '#c0392b', true);
    drawStepped(doneSteps, '#2ea078', false);

    // Playhead vertical line
    ctx.save();
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toX(prog), plotT);
    ctx.lineTo(toX(prog), plotB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active endpoint markers
    ctx.beginPath();
    ctx.arc(toX(prog), toY(curScope), 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(toX(prog), toY(curDone), 4, 0, Math.PI * 2);
    ctx.fillStyle = '#2ea078';
    ctx.fill();
    ctx.stroke();

    // Floating creep callout when scope exceeds original 28.5 SP
    const added = +(curScope - 28.5).toFixed(1);
    if (added > 0 && !compact) {
      const pillText = `+${added} SP 蔓延`;
      ctx.font = `600 9px ${FONT_SANS}`;
      const pw = ctx.measureText(pillText).width + 12;
      const px = clamp(toX(prog) - pw / 2, plotL + 4, plotR - pw - 4);
      const py = toY(curScope) - 22;
      roundRect(ctx, px, py, pw, 16, 4);
      ctx.fillStyle = '#c0392b';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, px + pw / 2, py + 8.5);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    drawBadge(
      ctx,
      `SCOPE ${curScope.toFixed(1)} · DONE ${curDone.toFixed(0)} · +${added} CREEP`,
      w,
      h,
      false
    );
  },

  // 9. DOGFOODING — Real GitHub Projects board (team using own board) + live closed-loop feedback HUD
  'dogfooding': (ctx, w, h, t, state) => {
    const compact = w < 300;
    if (state.img) {
      drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover', alignY: 0.35 });
    } else {
      ctx.fillStyle = '#f6f8fa';
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle dark scrim at bottom & top-right so HUD overlays stay razor-sharp
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.08)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.38)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 4-step continuous closed loop: Build → Use Daily → Catch Friction → Ship Fix
    const cycle = (t * 0.42) % 4;
    const stepIdx = Math.floor(cycle);
    const stepFrac = cycle - stepIdx;

    // Highlight an active row on the real GitHub Projects board!
    // Row around y = 0.75*h ("At risk" / "On track" Tracking row in Electric Unicorns Backlog)
    const rowY = stepIdx === 2 ? h * 0.735 : h * 0.825;
    const rowH = h * 0.085;
    ctx.save();
    roundRect(ctx, w * 0.04, rowY, w * 0.92, rowH, 5);
    ctx.fillStyle = stepIdx === 2
      ? 'rgba(245, 158, 11, 0.22)'
      : stepIdx === 3
        ? 'rgba(16, 185, 129, 0.22)'
        : 'rgba(59, 130, 246, 0.16)';
    ctx.fill();
    ctx.strokeStyle = stepIdx === 2
      ? 'rgba(245, 158, 11, 0.85)'
      : stepIdx === 3
        ? 'rgba(16, 185, 129, 0.85)'
        : 'rgba(59, 130, 246, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // Floating dark-glass Closed-Loop Dogfooding HUD (top-right, safe from bottom-right pill)
    const hudW = compact ? w * 0.54 : Math.min(204, w * 0.46);
    const hudH = compact ? 74 : 92;
    const hudX = w - hudW - (compact ? 8 : 14);
    const hudY = compact ? 8 : 14;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    roundRect(ctx, hudX, hudY, hudW, hudH, 10);
    ctx.fillStyle = 'rgba(18, 20, 26, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 4 nodes in a neat rounded rectangle orbit inside HUD
    const padInnerX = compact ? 28 : 42;
    const padInnerY = compact ? 18 : 23;
    const nodes = [
      { x: hudX + padInnerX, y: hudY + padInnerY, label: 'Build', zh: '开发', color: '#38bdf8' },
      { x: hudX + hudW - padInnerX, y: hudY + padInnerY, label: 'Use Daily', zh: '自用', color: '#a78bfa' },
      { x: hudX + hudW - padInnerX, y: hudY + hudH - padInnerY, label: 'Catch Bug', zh: '踩坑', color: '#f59e0b' },
      { x: hudX + padInnerX, y: hudY + hudH - padInnerY, label: 'Ship Fix', zh: '修复', color: '#10b981' },
    ];

    // Draw closed loop track
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    ctx.lineTo(nodes[1].x, nodes[1].y);
    ctx.lineTo(nodes[2].x, nodes[2].y);
    ctx.lineTo(nodes[3].x, nodes[3].y);
    ctx.closePath();
    ctx.stroke();

    // Orbiting luminous pulse
    const nA = nodes[stepIdx];
    const nB = nodes[(stepIdx + 1) % 4];
    const px = lerp(nA.x, nB.x, easeInOutCubic(stepFrac));
    const py = lerp(nA.y, nB.y, easeInOutCubic(stepFrac));
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fillStyle = nA.color;
    ctx.shadowColor = nA.color;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.restore();

    // Draw node pills
    nodes.forEach((n, i) => {
      const active = i === stepIdx;
      const txt = compact ? n.zh : `${n.zh} · ${n.label}`;
      ctx.font = `600 ${compact ? 8 : 8.5}px ${FONT_SANS}`;
      const tw = ctx.measureText(txt).width + 10;
      const th = compact ? 15 : 18;
      roundRect(ctx, n.x - tw / 2, n.y - th / 2, tw, th, th / 2);
      ctx.fillStyle = active ? n.color : 'rgba(30, 34, 44, 0.96)';
      ctx.fill();
      ctx.strokeStyle = active ? '#ffffff' : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = active ? 1.3 : 1;
      ctx.stroke();
      ctx.fillStyle = active ? '#0f172a' : 'rgba(241, 245, 249, 0.82)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, n.x, n.y + 0.5);
    });
    ctx.textAlign = 'left';

    const stageLabels = [
      'DOGFOODING · 1. BUILD FEATURE',
      'DOGFOODING · 2. TEAM USES DAILY',
      'DOGFOODING · 3. CATCH FRICTION',
      'DOGFOODING · 4. SHIP FIX ✓',
    ];
    drawBadge(ctx, stageLabels[stepIdx], w, h, true);
  },
};
