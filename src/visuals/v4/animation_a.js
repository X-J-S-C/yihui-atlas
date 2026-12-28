// High-craft 60fps Canvas visual demos for Yihui Atlas v4.0 — Wave 2 Slice 3:
// `animation` first 38 terms (动画表演核心法则 13 + 帧率与轨目节奏 12 + 角色表演与步态力学 12 + 作画风格与传统工艺 1).
// Zero external dependencies, deterministic, HiDPI-safe, interactive, and card-clean.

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
  drawBadge as _drawBadge,
  mulberry32,
  hash2D,
  valueNoise2D,
  drawPaperGrain,
  drawFilmGrain,
  drawVolumetricRays,
  drawPerspectiveGrid,
  drawWaveform,
  drawEditorialLabel as _drawEditorialLabel,
} from '../engine.js';

const TWO_PI = Math.PI * 2;
const PI = Math.PI;

let _cardMode = false;

function drawBadge(ctx, text, w, h, dark = true) {
  if (_cardMode) return;
  _drawBadge(ctx, text, w, h, dark);
}

function drawEditorialLabel(ctx, text, x, y, opts = {}) {
  if (_cardMode) return;
  _drawEditorialLabel(ctx, text, x, y, opts);
}

// ── Shared Visual Craft Helpers ──────────────────────────────────────────────

function drawStudioBg(ctx, w, h, topCol = '#19181d', botCol = '#0f0e13', glowCol = 'rgba(245,158,11,0.09)', gx = 0.5, gy = 0.44) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, topCol);
  bg.addColorStop(1, botCol);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const r = Math.max(w, h) * 0.65;
  const rg = ctx.createRadialGradient(w * gx, h * gy, 4, w * gx, h * gy, r);
  rg.addColorStop(0, glowCol);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);
}

function drawPaperDesk(ctx, w, h, warm = true) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (warm) {
    g.addColorStop(0, '#f5efe2');
    g.addColorStop(1, '#e8decb');
  } else {
    g.addColorStop(0, '#eef2f6');
    g.addColorStop(1, '#dce3ec');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { alpha: 0.08, tone: 'light', seed: 42 });
}

function drawPegbar(ctx, w, y = 10, dark = false) {
  ctx.save();
  const cx = w * 0.5;
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(42,36,30,0.14)';
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(42,36,30,0.25)';
  ctx.lineWidth = 1;
  // Center round peg hole
  ctx.beginPath();
  ctx.arc(cx, y, 3.2, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();
  // Side oblong peg holes
  for (const dir of [-1, 1]) {
    roundRect(ctx, cx + dir * 48 - 7, y - 2.3, 14, 4.6, 2.3);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSliderBar(ctx, x, y, width, frac, labelL, labelR, accent = '#f59e0b', dark = true) {
  if (_cardMode) return;
  ctx.save();
  const f = clamp(frac, 0, 1);
  roundRect(ctx, x, y, width, 4, 2);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.15)' : 'rgba(28,25,22,0.14)';
  ctx.fill();

  roundRect(ctx, x, y, Math.max(3, width * f), 4, 2);
  ctx.fillStyle = accent;
  ctx.fill();

  const kx = x + width * f;
  ctx.beginPath();
  ctx.arc(kx, y + 2, 5.2, 0, TWO_PI);
  ctx.fillStyle = dark ? '#faf7f0' : '#1f1c18';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillStyle = dark ? 'rgba(245,242,235,0.72)' : 'rgba(28,25,22,0.68)';
  ctx.textBaseline = 'bottom';
  if (labelL) {
    ctx.textAlign = 'left';
    ctx.fillText(labelL, x, y - 4);
  }
  if (labelR) {
    ctx.textAlign = 'right';
    ctx.fillText(labelR, x + width, y - 4);
  }
  ctx.restore();
}

function drawLimb(ctx, x1, y1, x2, y2, r1, r2, fill, stroke = null) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) {
    ctx.beginPath();
    ctx.arc(x1, y1, Math.max(r1, r2), 0, TWO_PI);
    ctx.fillStyle = fill;
    ctx.fill();
    return;
  }
  const nx = -dy / dist;
  const ny = dx / dist;
  const ang = Math.atan2(dy, dx);
  ctx.beginPath();
  ctx.arc(x1, y1, r1, ang + PI * 0.5, ang - PI * 0.5, false);
  ctx.arc(x2, y2, r2, ang - PI * 0.5, ang + PI * 0.5, false);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  void nx; void ny;
}

// Analytical 2-bone IK solver
function solve2BoneIK(sx, sy, tx, ty, l1, l2, bendDir = 1) {
  const dx = tx - sx;
  const dy = ty - sy;
  const maxReach = Math.max(0.01, l1 + l2 - 0.05);
  const minReach = Math.abs(l1 - l2) + 0.05;
  const d = clamp(Math.hypot(dx, dy), minReach, maxReach);
  const baseAng = Math.atan2(dy, dx);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const a = Math.acos(cosA) * bendDir;
  const jx = sx + Math.cos(baseAng + a) * l1;
  const jy = sy + Math.sin(baseAng + a) * l1;
  const ex = sx + Math.cos(baseAng) * d;
  const ey = sy + Math.sin(baseAng) * d;
  return { jx, jy, ex, ey };
}

function drawCapsuleBody(ctx, x1, y1, x2, y2, rTop, rBot, fill, highlight = null) {
  drawLimb(ctx, x1, y1, x2, y2, rTop, rBot, fill);
  if (highlight) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1 + nx * rTop * 0.45, y1 + ny * rTop * 0.45);
    ctx.lineTo(x2 + nx * rBot * 0.45, y2 + ny * rBot * 0.45);
    ctx.stroke();
  }
}

function drawStarburst(ctx, cx, cy, rOuter, rInner, spikes, rot = 0, fill = '#fbbf24') {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = rot + (i * PI) / spikes;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function getFrac(state, t, period = 4.2, phase = 0) {
  if (state.pointer && state.pointer.inside) {
    return clamp(state.pointer.x, 0, 1);
  }
  return 0.5 + 0.46 * Math.sin((t * TWO_PI) / period + phase);
}

// ── 38 High-Craft Animation Demos ────────────────────────────────────────────

const RAW_DEMOS = {
  // 1. 弧线运动轨迹 — 对比直线摆臂 vs 抛物弧线挥手 + 轨迹残影 + 曲率滑杆
  'arc-motion-trajectory': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#19181f', '#100f15', 'rgba(245,158,11,0.10)', 0.72, 0.45);
    const curvature = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.5 + 0.48 * Math.sin(t * 0.9 + 0.4);

    // Subtle divider
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 16);
    ctx.lineTo(w * 0.5, h - 42);
    ctx.stroke();
    ctx.setLineDash([]);

    const phase = (t * 0.95) % 2;
    const swing = phase < 1 ? easeInOutCubic(phase) : easeInOutCubic(2 - phase);

    const drawArmPanel = (cx, isArc, curv) => {
      const shX = cx - 18;
      const shY = h * 0.54;
      const startX = cx - 34;
      const startY = h * 0.70;
      const endX = cx + 44;
      const endY = h * 0.30;

      // Subtle torso silhouette
      drawCapsuleBody(ctx, shX - 8, shY + 2, shX - 10, shY + 46, 13, 15, isArc ? '#2d3345' : '#2a2832', 'rgba(255,255,255,0.12)');
      // Head
      ctx.beginPath();
      ctx.arc(shX - 8, shY - 18, 12.5, 0, TWO_PI);
      ctx.fillStyle = isArc ? '#f3c69f' : '#9ca3af';
      ctx.fill();
      ctx.fillStyle = '#18171c';
      ctx.beginPath();
      ctx.arc(shX - 3, shY - 19, 1.8, 0, TWO_PI);
      ctx.fill();

      const evalWrist = (u) => {
        const lx = lerp(startX, endX, u);
        const ly = lerp(startY, endY, u);
        if (!isArc) return { x: lx, y: ly };
        const bulge = Math.sin(u * PI) * (36 * curv);
        const dx = endX - startX;
        const dy = endY - startY;
        const len = Math.hypot(dx, dy) || 1;
        // Outward lower-right natural shoulder arc normal
        const nx = -dy / len;
        const ny = dx / len;
        return { x: lx + nx * bulge, y: ly + ny * bulge };
      };

      // Trail path
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const p = evalWrist(i / 24);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = isArc ? 'rgba(245,158,11,0.48)' : 'rgba(244,63,94,0.42)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Ghost sample beads (onion spacing along trajectory)
      const samples = 9;
      for (let i = 0; i < samples; i++) {
        const u = i / (samples - 1);
        const p = evalWrist(u);
        const near = 1 - clamp(Math.abs(u - swing) * 3.2, 0, 1);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.3 + near * 2.2, 0, TWO_PI);
        ctx.fillStyle = isArc
          ? `rgba(251,191,36,${(0.28 + near * 0.72).toFixed(2)})`
          : `rgba(244,63,94,${(0.25 + near * 0.7).toFixed(2)})`;
        ctx.fill();
      }

      // Ghost arm afterimages
      for (let g = 3; g >= 1; g--) {
        const gu = clamp(swing - (phase < 1 ? 1 : -1) * g * 0.08, 0, 1);
        const gw = evalWrist(gu);
        const ik = solve2BoneIK(shX, shY, gw.x, gw.y, 32, 32, 1);
        ctx.save();
        ctx.globalAlpha = 0.09 + (4 - g) * 0.05;
        drawLimb(ctx, shX, shY, ik.jx, ik.jy, 5.5, 4.2, isArc ? '#fbbf24' : '#f43f5e');
        drawLimb(ctx, ik.jx, ik.jy, gw.x, gw.y, 4.2, 3.2, isArc ? '#fbbf24' : '#f43f5e');
        ctx.restore();
      }

      // Active arm
      const wp = evalWrist(swing);
      const ik = solve2BoneIK(shX, shY, wp.x, wp.y, 33, 33, 1);
      drawLimb(ctx, shX, shY, ik.jx, ik.jy, 6.2, 4.8, isArc ? '#38bdf8' : '#64748b');
      drawLimb(ctx, ik.jx, ik.jy, wp.x, wp.y, 4.8, 3.6, isArc ? '#f3c69f' : '#cbd5e1');
      // Hand glow
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 5.2, 0, TWO_PI);
      ctx.fillStyle = isArc ? '#fde68a' : '#fda4af';
      ctx.fill();
      ctx.strokeStyle = isArc ? '#f59e0b' : '#f43f5e';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Label
      drawEditorialLabel(ctx, isArc ? 'NATURAL ARC' : 'LINEAR RIGID', cx - 36, 16, {
        accent: isArc ? '#f59e0b' : '#f43f5e',
        fontSize: 8.5,
      });
    };

    drawArmPanel(w * 0.25, false, 0);
    drawArmPanel(w * 0.75, true, curvature);

    drawSliderBar(ctx, w * 0.44, h - 18, w * 0.50, curvature, '机械 0%', `弧度 ${Math.round(curvature * 100)}%`, '#f59e0b', true);
    drawBadge(ctx, `ARC ${Math.round(curvature * 100)}%`, w, h, true);
  },

  // 2. 动画舞台焦点调度 — 3角色抢戏 vs 点击开启舞台调度（配角定格让位+聚光独舞）
  'staging-clear-focus': (ctx, w, h, t, state) => {
    const autoCycle = Math.floor(t / 2.6) % 2 === 0;
    const staged = state.clickCount > 0 ? (state.clickCount % 2 === 1) : autoCycle;
    const blend = staged ? 1 : 0;

    drawStudioBg(ctx, w, h, staged ? '#111420' : '#1f191d', '#0b0c12', staged ? 'rgba(251,191,36,0.12)' : 'rgba(244,63,94,0.10)', 0.5, 0.35);

    // Stage floor
    const floorY = h * 0.78;
    const fg = ctx.createLinearGradient(0, floorY, 0, h);
    fg.addColorStop(0, staged ? '#1b2030' : '#262028');
    fg.addColorStop(1, '#0c0d12');
    ctx.fillStyle = fg;
    ctx.fillRect(0, floorY, w, h - floorY);

    // Spotlight cone when staged
    if (staged) {
      drawVolumetricRays(ctx, w * 0.5, -18, w, h, {
        color: '#fbbf24',
        count: 5,
        spread: 0.42,
        angle: PI * 0.5,
        alpha: 0.22,
      });
      // Floor pool of light
      ctx.save();
      const lg = ctx.createRadialGradient(w * 0.5, floorY + 2, 4, w * 0.5, floorY + 2, 62);
      lg.addColorStop(0, 'rgba(253,224,71,0.42)');
      lg.addColorStop(0.65, 'rgba(245,158,11,0.14)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, floorY + 2, 62, 11, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    const drawActor = (cx, isHero, side) => {
      const active = isHero || !staged;
      const bounce = active ? Math.abs(Math.sin(t * (isHero ? 5.2 : 6.4 + side))) * 16 : 0;
      const armWave = active ? Math.sin(t * (isHero ? 7.2 : 8.5 + side * 2)) : 0;
      const xShift = !isHero && staged ? side * 14 : 0;
      const px = cx + xShift;
      const py = floorY - bounce;

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(px, floorY + 2, 16 - bounce * 0.25, 3.8, 0, 0, TWO_PI);
      ctx.fill();

      const bodyCol = isHero ? '#f59e0b' : (staged ? '#2c3548' : (side < 0 ? '#38bdf8' : '#ec4899'));
      const headCol = isHero ? '#fef3c7' : (staged ? '#475569' : '#f8fafc');
      const alpha = (!isHero && staged) ? 0.55 : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      // Legs
      const legSplit = active ? Math.sin(t * 6 + side) * 10 : 5;
      drawLimb(ctx, px - 4, py - 24, px - 6 - legSplit * 0.5, py - 2, 4.5, 3.5, bodyCol);
      drawLimb(ctx, px + 4, py - 24, px + 6 + legSplit * 0.5, py - 2, 4.5, 3.5, bodyCol);
      // Torso
      drawCapsuleBody(ctx, px, py - 46, px, py - 22, 9.5, 8.5, bodyCol, isHero ? 'rgba(255,255,255,0.35)' : null);
      // Arms: supporting actors turn/gesture gently toward hero when staged
      if (!isHero && staged) {
        drawLimb(ctx, px, py - 42, px - side * 16, py - 34, 3.8, 3, bodyCol);
        drawLimb(ctx, px, py - 42, px + side * 7, py - 24, 3.8, 3, bodyCol);
      } else {
        drawLimb(ctx, px - 7, py - 42, px - 22, py - 56 + armWave * 14, 4, 3.2, bodyCol);
        drawLimb(ctx, px + 7, py - 42, px + 22, py - 56 - armWave * 14, 4, 3.2, bodyCol);
      }
      // Head
      ctx.beginPath();
      ctx.arc(px, py - 59, 10.5, 0, TWO_PI);
      ctx.fillStyle = headCol;
      ctx.fill();
      // Eyes look toward hero when staged
      const lookDir = !isHero && staged ? -side * 3.5 : Math.sin(t * 3 + side) * 2;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(px + lookDir - 2.5, py - 60, 1.5, 0, TWO_PI);
      ctx.arc(px + lookDir + 2.5, py - 60, 1.5, 0, TWO_PI);
      ctx.fill();

      // Gaze guiding arrow from supporting actors to hero
      if (!isHero && staged) {
        ctx.strokeStyle = 'rgba(251,191,36,0.36)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(px - side * 14, py - 59);
        ctx.lineTo(w * 0.5 + side * 24, py - 59);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    };

    drawActor(w * 0.24, false, -1);
    drawActor(w * 0.76, false, 1);
    drawActor(w * 0.50, true, 0);

    drawEditorialLabel(ctx, staged ? 'STAGED · 唯一焦点' : 'UNSTAGED · 抢戏混乱', 14, 15, {
      accent: staged ? '#fbbf24' : '#f43f5e',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, staged ? 'STAGING ON · 点击对比' : 'CHAOS OFF · 点击开启调度', w, h, true);
    void blend;
  },

  // 3. 动作剪影可读性 — 奔跑挥剑一键涂黑：左贴胸糊团 vs 右舒展负形 + 滑杆切换
  'silhouette-readability': (ctx, w, h, t, state) => {
    drawPaperDesk(ctx, w, h, true);
    const silMix = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : smoothstep(0.15, 0.85, 0.5 + 0.5 * Math.sin(t * 1.15 - 0.3));

    const drawSwordsman = (cx, cy, isGood) => {
      const runBob = Math.sin(t * 7) * 3.5;
      const swing = Math.sin(t * 3.5) * 0.22;
      const y = cy + runBob;

      const mixCol = (r, g, b) => {
        const k = 1 - silMix;
        return `rgb(${Math.round(lerp(18, r, k))},${Math.round(lerp(17, g, k))},${Math.round(lerp(20, b, k))})`;
      };

      const skin = mixCol(244, 198, 158);
      const tunic = mixCol(48, 102, 168);
      const cape = mixCol(214, 68, 68);
      const blade = mixCol(226, 232, 240);
      const darkPants = mixCol(38, 44, 58);

      // Highlight negative space pockets for good pose when silhouette is high
      if (isGood && silMix > 0.45) {
        ctx.save();
        ctx.strokeStyle = `rgba(16,185,129,${((silMix - 0.45) * 1.1).toFixed(2)})`;
        ctx.setLineDash([2.5, 2.5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx + 18, y - 16, 10, 0, TWO_PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx - 12, y + 18, 9, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (!isGood) {
        // Bad pose: limbs tucked tightly across torso -> muddy black blob
        drawLimb(ctx, cx - 2, y + 8, cx - 6, y + 36, 6, 4.5, darkPants);
        drawLimb(ctx, cx + 3, y + 8, cx + 6, y + 35, 6, 4.5, darkPants);
        // Cape bunched tightly behind torso
        ctx.beginPath();
        ctx.ellipse(cx - 1, y - 2, 17, 22, 0.05, 0, TWO_PI);
        ctx.fillStyle = cape;
        ctx.fill();
        drawCapsuleBody(ctx, cx, y - 18, cx, y + 10, 12, 11, tunic);
        // Sword & arms held right across chest (zero negative space)
        drawLimb(ctx, cx - 7, y - 14, cx + 6, y - 2, 5, 4, skin);
        drawLimb(ctx, cx + 8, y - 14, cx - 4, y - 4, 5, 4, skin);
        drawLimb(ctx, cx - 6, y - 2, cx + 10, y - 18 + swing * 8, 2.6, 1.4, blade);
        // Head sunk into shoulders
        ctx.beginPath();
        ctx.arc(cx, y - 26, 10.5, 0, TWO_PI);
        ctx.fillStyle = skin;
        ctx.fill();
      } else {
        // Good pose: dynamic wide stance, trailing cape, extended sword arm with crisp negative space
        const legA = Math.sin(t * 7) * 8;
        // Trailing fluttering cape
        ctx.beginPath();
        ctx.moveTo(cx - 5, y - 18);
        ctx.quadraticCurveTo(cx - 32, y - 22 + Math.sin(t * 9) * 5, cx - 44, y - 4 + Math.cos(t * 8) * 5);
        ctx.quadraticCurveTo(cx - 26, y + 4, cx - 4, y - 2);
        ctx.closePath();
        ctx.fillStyle = cape;
        ctx.fill();

        // Spread running legs
        drawLimb(ctx, cx - 4, y + 8, cx - 22 - legA * 0.3, y + 32, 5.5, 4, darkPants);
        drawLimb(ctx, cx + 5, y + 8, cx + 22 + legA * 0.3, y + 34, 5.5, 4, darkPants);
        // Forward leaning torso
        drawCapsuleBody(ctx, cx + 6, y - 17, cx - 2, y + 10, 10.5, 9, tunic);
        // Back counter-balance arm
        drawLimb(ctx, cx - 2, y - 14, cx - 24, y - 2, 4.4, 3.4, skin);
        // Extended sword arm + clear sword silhouette
        const handX = cx + 30;
        const handY = y - 24 + swing * 12;
        drawLimb(ctx, cx + 8, y - 15, handX, handY, 4.6, 3.5, skin);
        // Guard & long blade cutting into clean sky negative space
        const tipX = handX + 26 * Math.cos(-0.62 + swing);
        const tipY = handY + 26 * Math.sin(-0.62 + swing);
        drawLimb(ctx, handX, handY, tipX, tipY, 2.8, 0.9, blade);
        drawLimb(ctx, handX - 4, handY - 4, handX + 4, handY + 4, 2, 2, mixCol(245, 158, 11));
        // Clear neck & forward head
        ctx.beginPath();
        ctx.arc(cx + 10, y - 30, 10, 0, TWO_PI);
        ctx.fillStyle = skin;
        ctx.fill();
      }

      // Verdict pill
      drawEditorialLabel(ctx, isGood ? '✓ 清晰负形' : '✕ 贴胸糊团', cx - 34, 15, {
        dark: false,
        accent: isGood ? '#059669' : '#e11d48',
        fontSize: 8.5,
      });
    };

    // Vertical light divider
    ctx.strokeStyle = 'rgba(28,25,22,0.12)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 14);
    ctx.lineTo(w * 0.5, h - 38);
    ctx.stroke();

    drawSwordsman(w * 0.25, h * 0.50, false);
    drawSwordsman(w * 0.74, h * 0.50, true);

    drawSliderBar(ctx, w * 0.46, h - 18, w * 0.48, silMix, '彩色', `剪影 ${Math.round(silMix * 100)}%`, '#18181b', false);
    drawBadge(ctx, `SILHOUETTE ${Math.round(silMix * 100)}%`, w, h, false);
  },

  // 4. 关键帧法与逐帧直绘 — 上排精准关键帧+中间帧 vs 下排逐帧即兴生长火焰
  'pose-to-pose-vs-straight-ahead': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#171821', '#0e1017', 'rgba(56,189,248,0.09)', 0.5, 0.3);
    const totalFrames = 16;
    const progress = state.pointer.inside
      ? clamp((state.pointer.x - 0.06) / 0.88, 0, 1)
      : (t * 0.34) % 1;
    const curFrame = Math.floor(progress * totalFrames);

    const midY = h * 0.46;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(14, midY);
    ctx.lineTo(w - 14, midY);
    ctx.stroke();

    // TOP LANE: Pose-to-Pose jumping character (Keyframes at 0, 0.5, 1.0 + inbetweens)
    const x0 = 38;
    const x1 = w - 38;
    const groundTop = midY - 12;

    const evalJumpPose = (u) => {
      const px = lerp(x0, x1, u);
      const arcY = Math.sin(u * PI) * 42;
      const py = groundTop - arcY;
      const sq = u < 0.14 || u > 0.86 ? 0.78 : (Math.abs(u - 0.5) < 0.16 ? 1.06 : 1.2);
      return { px, py, sx: 1 / sq, sy: sq, tilt: (0.5 - u) * 0.5 };
    };

    // Draw 3 fixed amber Keyframes first (always anchored!)
    const keys = [0, 0.5, 1];
    for (const ku of keys) {
      const p = evalJumpPose(ku);
      ctx.save();
      ctx.translate(p.px, p.py);
      ctx.scale(p.sx, p.sy);
      ctx.strokeStyle = 'rgba(251,191,36,0.75)';
      ctx.fillStyle = 'rgba(251,191,36,0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -10, 9, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // Key diamond on track
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(p.px, groundTop + 3);
      ctx.lineTo(p.px + 3.5, groundTop + 6.5);
      ctx.lineTo(p.px, groundTop + 10);
      ctx.lineTo(p.px - 3.5, groundTop + 6.5);
      ctx.closePath();
      ctx.fill();
    }

    // Inbetween blue ghost dots
    for (let f = 1; f < totalFrames; f++) {
      const u = f / totalFrames;
      if (Math.abs(u - 0.5) < 0.04) continue;
      const p = evalJumpPose(u);
      ctx.beginPath();
      ctx.arc(p.px, p.py - 10, f <= curFrame ? 2.6 : 1.6, 0, TWO_PI);
      ctx.fillStyle = f <= curFrame ? 'rgba(56,189,248,0.75)' : 'rgba(56,189,248,0.22)';
      ctx.fill();
    }

    // Active pose-to-pose character
    const ap = evalJumpPose(progress);
    ctx.save();
    ctx.translate(ap.px, ap.py);
    ctx.rotate(ap.tilt);
    ctx.scale(ap.sx, ap.sy);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -10, 9.5, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(3.5, -12, 1.7, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    drawEditorialLabel(ctx, 'POSE-TO-POSE · 关键帧锚定', 14, 13, { accent: '#fbbf24', fontSize: 8 });

    // BOTTOM LANE: Straight-Ahead improvisational organic flame growing frame by frame
    const groundBot = h - 34;
    drawEditorialLabel(ctx, 'STRAIGHT AHEAD · 逐帧野性生长', 14, midY + 12, { accent: '#fb7185', fontSize: 8 });

    const steps = Math.max(1, curFrame + 1);
    for (let f = 0; f < steps; f++) {
      const u = f / totalFrames;
      const fx = lerp(x0, x1, u);
      const age = (steps - 1 - f) / totalFrames;
      const isCur = f === steps - 1;
      const hFlame = 18 + (hash2D(f, 3, 19) * 26) + Math.sin(f * 0.9 + t * 2.2) * 8;
      const sway = (hash2D(f, 9, 31) - 0.5) * 18;
      ctx.save();
      ctx.globalAlpha = isCur ? 0.98 : clamp(0.18 + (1 - age) * 0.32, 0.14, 0.55);
      const fg = ctx.createLinearGradient(fx, groundBot, fx + sway, groundBot - hFlame);
      fg.addColorStop(0, '#dc2626');
      fg.addColorStop(0.55, '#f97316');
      fg.addColorStop(1, '#fef08a');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx - 7, groundBot);
      ctx.quadraticCurveTo(fx - 10 + sway * 0.4, groundBot - hFlame * 0.55, fx + sway, groundBot - hFlame);
      ctx.quadraticCurveTo(fx + 10 + sway * 0.4, groundBot - hFlame * 0.45, fx + 7, groundBot);
      ctx.closePath();
      ctx.fill();
      if (isCur) {
        // Spontaneous sparks
        for (let s = 0; s < 4; s++) {
          const sx = fx + sway + (hash2D(f, s, 7) - 0.5) * 20;
          const sy = groundBot - hFlame - 4 - hash2D(s, f, 11) * 14;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.8, 0, TWO_PI);
          ctx.fillStyle = '#fde047';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Bottom frame scrubber (right of badge, zero overlap)
    drawSliderBar(ctx, 108, h - 18, w - 122, progress, 'FRAME SCRUB', `F${String(curFrame + 1).padStart(2, '0')}/${totalFrames}`, '#38bdf8', true);
    drawBadge(ctx, `FRAME ${curFrame + 1}/${totalFrames}`, w, h, true);
  },

  // 5. 表演夸张张力 — 惊讶后仰角色随“夸张倍率”演进至下巴落地、反弓爆眼
  'exaggeration-push': (ctx, w, h, t, state) => {
    const push = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.5 + 0.48 * Math.sin(t * 1.1 - 0.4);
    const mult = 1 + push * 2.2;

    drawStudioBg(ctx, w, h, '#20171b', '#120e13', `rgba(244,63,94,${(0.06 + push * 0.16).toFixed(2)})`, 0.54, 0.45);

    const cx = w * 0.48;
    const baseY = h * 0.80;

    // Dramatic impact speed rays scaling with exaggeration
    if (push > 0.25) {
      ctx.save();
      ctx.strokeStyle = `rgba(251,191,36,${((push - 0.25) * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TWO_PI + t * 0.25;
        const r1 = 52 + (1 - push) * 24;
        const r2 = 115 + (i % 3) * 18;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, baseY - 58 + Math.sin(a) * r1 * 0.7);
        ctx.lineTo(cx + Math.cos(a) * r2, baseY - 58 + Math.sin(a) * r2 * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Extreme C-curve backward spine arc
    const leanX = -push * 36;
    const chestX = cx + leanX * 0.75;
    const chestY = baseY - 46 - push * 8;
    const headX = cx + leanX * 1.22;
    const headY = baseY - 82 - push * 14 + Math.sin(t * 18) * push * 1.6;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 3, 28 + push * 14, 5, 0, 0, TWO_PI);
    ctx.fill();

    // Braced legs leaning back
    drawLimb(ctx, cx - 6, baseY - 18, cx - 18 - push * 8, baseY, 6, 4.5, '#334155');
    drawLimb(ctx, cx + 8, baseY - 18, cx + 22 + push * 14, baseY, 6, 4.5, '#475569');

    // Stretched arching torso
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 17 - push * 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 16);
    ctx.quadraticCurveTo(cx + 12 + push * 14, baseY - 40, chestX, chestY);
    ctx.stroke();

    // Flailing startled arms
    const armShake = Math.sin(t * 22) * push * 5;
    drawLimb(ctx, chestX - 6, chestY + 4, chestX - 24 - push * 16, chestY - 12 - push * 14 + armShake, 5, 3.6, '#f3c69f');
    drawLimb(ctx, chestX + 8, chestY + 4, chestX + 26 + push * 18, chestY - 16 - push * 18 - armShake, 5, 3.6, '#f3c69f');

    // Head + jaw-drop exaggeration!
    const jawDrop = 4 + push * 46;
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(-push * 0.34);

    // Stretched cranium + dropping jaw capsule
    ctx.fillStyle = '#f5cba7';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15 + push * 2, 16, 0, 0, TWO_PI);
    ctx.fill();
    // Jaw stretching down toward floor
    roundRect(ctx, -11 + push * 2, 2, 22 - push * 3, jawDrop + 12, 9);
    ctx.fillStyle = '#f5cba7';
    ctx.fill();
    // Wide open shocked mouth interior
    roundRect(ctx, -7 + push * 1.5, 6, 14 - push * 2, Math.max(4, jawDrop + 3), 6);
    ctx.fillStyle = '#4c0519';
    ctx.fill();
    // Tiny uvula / tongue
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(0, 6 + jawDrop * 0.72, 4.5, 3 + push * 2, 0, 0, TWO_PI);
    ctx.fill();

    // Popping eyes!
    const eyeR = 4.2 + push * 6.5;
    const eyePop = push * 10;
    for (const dir of [-1, 1]) {
      const ex = dir * (6 + push * 2) + eyePop * 0.55;
      const ey = -4 - push * 3;
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR, 0, TWO_PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#1f1720';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Pinprick pupils shrink with shock
      ctx.beginPath();
      ctx.arc(ex + 2, ey, Math.max(1.2, 2.5 - push * 1.1), 0, TWO_PI);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    }

    // Hat popping off head into mid-air!
    const hatLift = push * 26;
    ctx.save();
    ctx.translate(-push * 8, -16 - hatLift);
    ctx.rotate(-push * 0.45);
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.ellipse(0, 2, 18, 4.2, 0, 0, TWO_PI);
    ctx.fill();
    roundRect(ctx, -11, -11, 22, 13, [7, 7, 2, 2]);
    ctx.fillStyle = '#be123c';
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Exaggeration gauge on right
    drawEditorialLabel(ctx, push < 0.35 ? 'REALISTIC 写实' : push < 0.72 ? 'PUSHED 强化' : 'EXTREME 卡通极限', 14, 15, {
      accent: '#fb7185',
      pill: true,
      fontSize: 8.5,
    });
    drawSliderBar(ctx, w * 0.40, h - 18, w * 0.54, push, '1.0x 写实', `${mult.toFixed(1)}x 夸张`, '#fb7185', true);
    drawBadge(ctx, `PUSH ${mult.toFixed(1)}x`, w, h, true);
  },

  // 6. 立体造型体积守恒 — 旋转卡通角色+透视经纬缠绕线+挤压拉长面积恒定100%
  'solid-drawing-volume': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#141923', '#0b0e15', 'rgba(56,189,248,0.10)', 0.5, 0.48);
    const showWire = state.clickCount % 2 === 0;
    const yaw = state.pointer.inside ? (state.pointer.x - 0.5) * PI * 1.6 : t * 0.95;

    // Periodic squash & stretch while preserving rx * ry = R^2
    const bouncePhase = (t * 1.45) % 1;
    let sy = 1;
    let hopY = 0;
    if (bouncePhase < 0.22) {
      const u = Math.sin((bouncePhase / 0.22) * PI);
      sy = 1 - 0.30 * u;
      hopY = 0;
    } else {
      const u = (bouncePhase - 0.22) / 0.78;
      hopY = Math.sin(u * PI) * 34;
      const stretch = Math.abs(Math.cos(u * PI));
      sy = 1 + 0.26 * stretch;
    }
    const sx = 1 / sy; // Exact 2D area conservation!

    const R = 36;
    const rx = R * sx;
    const ry = R * sy;
    const groundY = h * 0.78;
    const cx = w * 0.48;
    const cy = groundY - ry - hopY;

    // Ground ellipse grid
    ctx.strokeStyle = 'rgba(56,189,248,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 1, 56, 12, 0, 0, TWO_PI);
    ctx.stroke();

    // Ground shadow scales inversely with height
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 1, rx * (1 - hopY * 0.008), 6.5, 0, 0, TWO_PI);
    ctx.fill();

    // Ears in 3D orbit around yaw
    const drawEar = (side) => {
      const ang = yaw + side * 0.85;
      const z = Math.cos(ang);
      const ex = cx + Math.sin(ang) * rx * 0.78;
      const ey = cy - ry * 0.76;
      const er = 10.5 * (0.85 + z * 0.15);
      ctx.beginPath();
      ctx.ellipse(ex, ey, er * sx * 0.95, er * sy * 0.95, 0, 0, TWO_PI);
      ctx.fillStyle = z > 0 ? '#f59e0b' : '#b45309';
      ctx.fill();
      if (showWire) {
        ctx.strokeStyle = 'rgba(56,189,248,0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    // Draw back ears first
    if (Math.cos(yaw - 0.85) < 0) drawEar(-1);
    if (Math.cos(yaw + 0.85) < 0) drawEar(1);

    // Main volumetric shaded bean/sphere body
    const bodyGrad = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.3, 4, cx, cy, Math.max(rx, ry) * 1.15);
    bodyGrad.addColorStop(0, '#fde68a');
    bodyGrad.addColorStop(0.55, '#f59e0b');
    bodyGrad.addColorStop(1, '#78350f');
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 3D cross-contour latitude & longitude wrapping wireframe
    if (showWire) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
      ctx.clip();

      // Latitude rings (tilted slightly to reveal 3D curvature)
      ctx.strokeStyle = 'rgba(56,189,248,0.62)';
      ctx.lineWidth = 1;
      for (let lat = -2; lat <= 2; lat++) {
        const frac = lat * 0.34;
        const ringY = cy + frac * ry;
        const ringRx = rx * Math.sqrt(Math.max(0.05, 1 - frac * frac));
        ctx.beginPath();
        ctx.ellipse(cx, ringY, ringRx, Math.max(2, ringRx * 0.24), 0, 0, TWO_PI);
        ctx.stroke();
      }

      // Rotating meridian rings
      for (let m = 0; m < 4; m++) {
        const a = yaw + (m * PI) / 4;
        const cosA = Math.cos(a);
        ctx.strokeStyle = m === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(56,189,248,0.52)';
        ctx.lineWidth = m === 0 ? 1.5 : 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(1.5, Math.abs(cosA) * rx), ry, 0, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Face projected onto front hemisphere of rotating 3D sphere
    const faceZ = Math.cos(yaw);
    if (faceZ > -0.15) {
      const fx = cx + Math.sin(yaw) * rx * 0.56;
      const fy = cy - ry * 0.08;
      ctx.save();
      ctx.globalAlpha = clamp((faceZ + 0.15) * 1.4, 0, 1);
      const eyeSpread = 8.5 * Math.max(0.35, faceZ) * sx;
      ctx.fillStyle = '#1e1b18';
      ctx.beginPath();
      ctx.ellipse(fx - eyeSpread, fy, 2.3 * Math.max(0.4, faceZ), 3.2 * sy, 0, 0, TWO_PI);
      ctx.ellipse(fx + eyeSpread, fy, 2.3 * Math.max(0.4, faceZ), 3.2 * sy, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#1e1b18';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(fx, fy + 6 * sy, 4.8 * Math.max(0.4, faceZ), 0.15, PI - 0.15);
      ctx.stroke();
      ctx.restore();
    }

    // Front ears
    if (Math.cos(yaw - 0.85) >= 0) drawEar(-1);
    if (Math.cos(yaw + 0.85) >= 0) drawEar(1);

    // Volume readout card on right
    const rxPct = Math.round(sx * 100);
    const ryPct = Math.round(sy * 100);
    const volPct = Math.round(sx * sy * 100);
    drawEditorialLabel(ctx, `AREA ${volPct}%`, w - 14, 16, { align: 'right', accent: '#38bdf8', pill: true, fontSize: 8.5 });
    drawEditorialLabel(ctx, `W:${rxPct}% H:${ryPct}%`, w - 14, 38, { align: 'right', fontSize: 8, dark: true });

    drawBadge(ctx, showWire ? '3D MESH ON · 点击开关' : '3D MESH OFF · 点击开关', w, h, true);
  },

  // 7. 角色造型魅力语言 — 圆润友善 / 方形可靠 / 尖锐危险 三大原型实时变形
  'character-appeal-shape': (ctx, w, h, t, state) => {
    // 0 = Circle (Friendly), 1 = Square (Reliable), 2 = Triangle (Dangerous)
    const modePos = state.pointer.inside
      ? clamp(state.pointer.x, 0, 1) * 2
      : (state.clickCount > 0 ? (state.clickCount % 3) : (1 + Math.sin(t * 0.85 - 0.8)) );

    const cW = clamp(1 - Math.abs(modePos - 0), 0, 1);
    const sW = clamp(1 - Math.abs(modePos - 1), 0, 1);
    const tW = clamp(1 - Math.abs(modePos - 2), 0, 1);

    // Blend palette smoothly across the 3 archetypes
    const rCol = Math.round(cW * 249 + sW * 59 + tW * 168);
    const gCol = Math.round(cW * 158 + sW * 130 + tW * 48);
    const bCol = Math.round(cW * 58 + sW * 216 + tW * 218);
    const mainFill = `rgb(${rCol},${gCol},${bCol})`;

    drawStudioBg(ctx, w, h, '#17161e', '#0d0c13', `rgba(${rCol},${gCol},${bCol},0.16)`, 0.5, 0.46);

    const cx = w * 0.5;
    const cy = h * 0.50 + Math.sin(t * 3.4) * 3.5;
    const R = 42;

    // Morph polygon sampled at 48 angles so Circle -> Square -> Inverted Sharp Triangle morphs seamlessly!
    const sampleShape = (ang) => {
      // Circle radius
      const rC = R;
      // Superellipse (rounded square) radius
      const ca = Math.abs(Math.cos(ang));
      const sa = Math.abs(Math.sin(ang));
      const rS = R * 0.94 / Math.pow(Math.pow(ca, 6) + Math.pow(sa, 6), 1 / 6);
      // Sharp menacing triangle (wide horned top, pointed chin)
      const triPts = [
        { x: 0, y: R * 1.18 },
        { x: -R * 1.12, y: -R * 0.88 },
        { x: R * 1.12, y: -R * 0.88 },
      ];
      // Ray-segment intersection from origin along (cos, sin)
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let rT = R;
      for (let i = 0; i < 3; i++) {
        const p1 = triPts[i];
        const p2 = triPts[(i + 1) % 3];
        const ex = p2.x - p1.x;
        const ey = p2.y - p1.y;
        const det = dx * (-ey) - dy * (-ex);
        if (Math.abs(det) > 1e-5) {
          const dist = (p1.x * (-ey) - p1.y * (-ex)) / det;
          const u = (dx * p1.y - dy * p1.x) / det;
          if (dist > 0 && u >= -0.001 && u <= 1.001) {
            rT = dist;
            break;
          }
        }
      }
      const r = rC * cW + rS * sW + rT * tW;
      return { x: cx + dx * r, y: cy + dy * r };
    };

    // Subtle wireframe blueprint halo behind character
    ctx.save();
    ctx.strokeStyle = `rgba(${rCol},${gCol},${bCol},0.34)`;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const p = sampleShape((i / 48) * TWO_PI);
      const bx = cx + (p.x - cx) * 1.18;
      const by = cy + (p.y - cy) * 1.18;
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.82, 34 * (1 - tW * 0.35), 5.5, 0, 0, TWO_PI);
    ctx.fill();

    // Character silhouette body
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const p = sampleShape((i / 64) * TWO_PI);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(cx - 14, cy - 16, 4, cx, cy, R * 1.4);
    grad.addColorStop(0, '#fff7ed');
    grad.addColorStop(0.22, mainFill);
    grad.addColorStop(1, '#1e1b2e');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Morphing eyes & expression matching shape language
    const eyeY = cy - 6 - tW * 5;
    const eyeSep = 14 + sW * 3 + tW * 4;
    for (const dir of [-1, 1]) {
      const ex = cx + dir * eyeSep;
      ctx.save();
      ctx.translate(ex, eyeY);
      // Friendly round eyes -> Steady rectangular -> Sharp slanted triangle eyes
      ctx.fillStyle = tW > 0.5 ? '#fef08a' : '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.2, 6.2 - sW * 1.4 - tW * 1.2, dir * tW * 0.32, 0, TWO_PI);
      ctx.fill();
      // Pupil
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(Math.sin(t * 2) * 1.4, 0, 3.1 - tW * 1.2, 0, TWO_PI);
      ctx.fill();
      // Eyelid / brow accent
      ctx.strokeStyle = '#18151d';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const browTilt = dir * (-cW * 3 + sW * 0 + tW * 7);
      ctx.moveTo(-7, -8 - browTilt * 0.5);
      ctx.lineTo(7, -8 + browTilt * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // Morphing mouth: friendly warm smile / dependable flat grin / jagged sly smirk
    ctx.strokeStyle = '#18151d';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (tW > 0.5) {
      ctx.moveTo(cx - 12, cy + 12);
      ctx.lineTo(cx - 4, cy + 17);
      ctx.lineTo(cx + 4, cy + 13);
      ctx.lineTo(cx + 13, cy + 16);
    } else {
      const curve = cW * 10 + sW * 2 - tW * 4;
      ctx.moveTo(cx - 11, cy + 12);
      ctx.quadraticCurveTo(cx, cy + 12 + curve, cx + 11, cy + 12);
    }
    ctx.stroke();

    // Top 3 archetype selector pills
    const labels = [
      { txt: '● 圆润友善', wgt: cW, col: '#f59e0b' },
      { txt: '■ 方形可靠', wgt: sW, col: '#38bdf8' },
      { txt: '▲ 尖锐危险', wgt: tW, col: '#c084fc' },
    ];
    labels.forEach((lb, idx) => {
      const lx = 18 + idx * ((w - 36) / 3);
      drawEditorialLabel(ctx, lb.txt, lx, 15, {
        accent: lb.col,
        alpha: 0.4 + lb.wgt * 0.6,
        pill: lb.wgt > 0.55,
        fontSize: 8,
      });
    });

    const curName = cW >= sW && cW >= tW ? 'CIRCLE · 友善' : sW >= tW ? 'SQUARE · 可靠' : 'TRIANGLE · 危险';
    drawBadge(ctx, curName, w, h, true);
  },

  // 8. 全身贯通动态线 — 发光 C/S 形主弧线贯通头顶-脊背-脚尖，指针拖拽重塑全身姿势
  'line-of-action': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#15161f', '#0c0d13', 'rgba(251,146,60,0.12)', 0.52, 0.48);

    // Control point drives entire C-curve or S-curve pose
    const ctrlX = state.pointer.inside
      ? clamp(state.pointer.x, 0.16, 0.84) * w
      : w * (0.5 + 0.22 * Math.sin(t * 1.45));
    const ctrlY = state.pointer.inside
      ? clamp(state.pointer.y, 0.2, 0.78) * h
      : h * (0.48 + 0.10 * Math.cos(t * 2.9));

    const footX = w * 0.38;
    const footY = h * 0.82;
    const headBaseX = w * 0.56 + (ctrlX - w * 0.5) * 0.68;
    const headBaseY = h * 0.22 + Math.abs(ctrlX - w * 0.5) * 0.12;

    // Sample cubic/quadratic bezier spine curve (u=0 foot -> u=1 head)
    const isSCurve = (ctrlX - w * 0.5) < -18;
    const evalSpine = (u) => {
      if (!isSCurve) {
        const omt = 1 - u;
        return {
          x: omt * omt * footX + 2 * omt * u * ctrlX + u * u * headBaseX,
          y: omt * omt * footY + 2 * omt * u * ctrlY + u * u * headBaseY,
        };
      }
      // Graceful S-curve using cubic bezier
      const c1x = lerp(footX, ctrlX, 0.9) - 24;
      const c1y = lerp(footY, ctrlY, 0.6);
      const c2x = lerp(ctrlX, headBaseX, 0.85) + 46;
      const c2y = lerp(ctrlY, headBaseY, 0.55);
      const omt = 1 - u;
      return {
        x: omt * omt * omt * footX + 3 * omt * omt * u * c1x + 3 * omt * u * u * c2x + u * u * u * headBaseX,
        y: omt * omt * omt * footY + 3 * omt * omt * u * c1y + 3 * omt * u * u * c2y + u * u * u * headBaseY,
      };
    };

    const pFoot = evalSpine(0.0);
    const pKnee = evalSpine(0.24);
    const pHip = evalSpine(0.45);
    const pChest = evalSpine(0.74);
    const pHead = evalSpine(0.95);
    const pTop = evalSpine(1.0);
    const dirVecX = pTop.x - pChest.x;
    const dirVecY = pTop.y - pChest.y;
    const dirLen = Math.hypot(dirVecX, dirVecY) || 1;
    const tx = dirVecX / dirLen;
    const ty = dirVecY / dirLen;

    // Ground plane
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(24, footY + 4);
    ctx.lineTo(w - 24, footY + 4);
    ctx.stroke();

    // Character silhouette constructed directly along the Line of Action
    // Trailing leg
    const backFootX = pHip.x - tx * 24 + 28;
    const backFootY = footY - 10;
    drawLimb(ctx, pHip.x, pHip.y, (pHip.x + backFootX) * 0.5 + 8, (pHip.y + backFootY) * 0.5 - 4, 6, 4.8, '#334155');
    drawLimb(ctx, (pHip.x + backFootX) * 0.5 + 8, (pHip.y + backFootY) * 0.5 - 4, backFootX, backFootY, 4.8, 3.4, '#334155');

    // Primary drive leg aligned with line of action
    drawLimb(ctx, pHip.x, pHip.y, pKnee.x, pKnee.y, 6.8, 5.2, '#475569');
    drawLimb(ctx, pKnee.x, pKnee.y, pFoot.x, pFoot.y, 5.2, 3.6, '#475569');

    // Flowing torso along spine
    drawCapsuleBody(ctx, pChest.x, pChest.y, pHip.x, pHip.y, 11.5, 9.5, '#3b82f6', 'rgba(255,255,255,0.22)');

    // Sweeping arms echoing the line of action
    drawLimb(ctx, pChest.x, pChest.y, pChest.x + tx * 26 + 18, pChest.y + ty * 22 - 8, 4.8, 3.2, '#f3c69f');
    drawLimb(ctx, pChest.x, pChest.y, pChest.x - tx * 18 - 16, pChest.y - ty * 12 + 12, 4.5, 3, '#cbd5e1');

    // Head
    ctx.beginPath();
    ctx.arc(pHead.x, pHead.y, 11, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();

    // Glowing Line of Action overlaid from crown through spine to toe
    ctx.save();
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const p = evalSpine(i / 32);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Arrowhead at top showing force flow
    const ax = pTop.x + tx * 8;
    const ay = pTop.y + ty * 8;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - tx * 10 - ty * 5, ay - ty * 10 + tx * 5);
    ctx.lineTo(ax - tx * 10 + ty * 5, ay - ty * 10 - tx * 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Interactive draggable control handle
    ctx.beginPath();
    ctx.arc(ctrlX, ctrlY, 6, 0, TWO_PI);
    ctx.fillStyle = 'rgba(251,191,36,0.28)';
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawEditorialLabel(ctx, isSCurve ? 'S-CURVE · 优雅流动' : 'C-CURVE · 爆发蓄势', 14, 15, {
      accent: '#fbbf24',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, state.pointer.inside ? 'DRAG LINE OF ACTION' : '拖曳控制点重塑动态线', w, h, true);
  },

  // 9. 破除镜像对称动作 — 左镜像僵硬机器人 vs 右错高错拍自然灵动 + 不对称度滑杆
  'avoiding-twinning': (ctx, w, h, t, state) => {
    drawPaperDesk(ctx, w, h, false);
    const asym = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.52 + 0.44 * Math.sin(t * 1.15);

    ctx.strokeStyle = 'rgba(28,36,48,0.14)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 16);
    ctx.lineTo(w * 0.5, h - 38);
    ctx.stroke();

    const drawFigure = (cx, isAsym) => {
      const k = isAsym ? asym : 0;
      const baseY = h * 0.72;
      const hipShift = k * 7 * Math.sin(t * 2.2);
      const shTilt = k * 0.22 * Math.cos(t * 2.2 + 0.4);
      const waveL = Math.sin(t * 3.4);
      const waveR = Math.sin(t * 3.4 + k * 1.65);

      // Symmetry mirror axis on left panel
      if (!isAsym) {
        ctx.save();
        ctx.strokeStyle = 'rgba(225,29,72,0.45)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, 28);
        ctx.lineTo(cx, baseY + 8);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Legs
      const fLx = cx - 14 - k * 4;
      const fRx = cx + 14 + k * 6;
      const fRy = baseY - k * 4;
      drawLimb(ctx, cx - 7 + hipShift * 0.5, baseY - 28, fLx, baseY, 5.5, 4, isAsym ? '#1e3a5f' : '#64748b');
      drawLimb(ctx, cx + 7 + hipShift * 0.5, baseY - 28, fRx, fRy, 5.5, 4, isAsym ? '#1e3a5f' : '#64748b');

      // Torso
      const shCx = cx - hipShift * 0.4;
      const shCy = baseY - 56;
      drawCapsuleBody(ctx, shCx, shCy, cx + hipShift * 0.5, baseY - 28, 12, 10, isAsym ? '#0ea5e9' : '#94a3b8');

      // Shoulder line indicator
      const lShX = shCx - 13 * Math.cos(shTilt);
      const lShY = shCy - 13 * Math.sin(shTilt);
      const rShX = shCx + 13 * Math.cos(shTilt);
      const rShY = shCy + 13 * Math.sin(shTilt);

      // Arms
      const lHandX = lShX - 22 + k * 6;
      const lHandY = lShY - 12 + waveL * 18 + k * 12;
      const rHandX = rShX + 22 - k * 4;
      const rHandY = rShY - 12 + waveR * 18 - k * 10;
      drawLimb(ctx, lShX, lShY, lHandX, lHandY, 4.5, 3.4, isAsym ? '#f59e0b' : '#cbd5e1');
      drawLimb(ctx, rShX, rShY, rHandX, rHandY, 4.5, 3.4, isAsym ? '#f59e0b' : '#cbd5e1');

      // Shoulder tilt line highlight
      ctx.strokeStyle = isAsym ? '#059669' : '#e11d48';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lShX - 4, lShY);
      ctx.lineTo(rShX + 4, rShY);
      ctx.stroke();

      // Head tilted subtly on asymmetric side
      ctx.save();
      ctx.translate(shCx + k * 2, shCy - 16);
      ctx.rotate(-shTilt * 0.9);
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, TWO_PI);
      ctx.fillStyle = isAsym ? '#fbd3ad' : '#cbd5e1';
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-3.5, -1, 1.5, 0, TWO_PI);
      ctx.arc(3.5, -1, 1.5, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      drawEditorialLabel(ctx, isAsym ? 'ASYMMETRIC · 灵动错拍' : 'TWINNING · 镜像僵硬', cx - 48, 15, {
        dark: false,
        accent: isAsym ? '#059669' : '#e11d48',
        fontSize: 8,
      });
    };

    drawFigure(w * 0.25, false);
    drawFigure(w * 0.75, true);

    drawSliderBar(ctx, w * 0.42, h - 18, w * 0.52, asym, '0% 镜像', `错拍 ${Math.round(asym * 100)}%`, '#0284c7', false);
    drawBadge(ctx, `OFFSET ${Math.round(asym * 100)}%`, w, h, false);
  },

  // 10. 重心转移与负重感 — 同一角色抱气球 vs 抱巨石（髋沉、膝屈、重心垂线、落地微尘）
  'weight-shift-contrapposto': (ctx, w, h, t, state) => {
    const autoHeavy = Math.floor(t / 2.8) % 2 === 0;
    const heavy = state.clickCount > 0 ? (state.clickCount % 2 === 1) : autoHeavy;

    drawStudioBg(ctx, w, h, heavy ? '#1b1817' : '#151c26', '#0e0d0f', heavy ? 'rgba(245,158,11,0.12)' : 'rgba(56,189,248,0.12)', 0.5, 0.5);

    const floorY = h * 0.80;
    ctx.fillStyle = '#201e23';
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    ctx.stroke();

    const cx = w * 0.5;
    // Heavy lifts slowly with knee compression & landing tremor; light bounces effortlessly
    const cyc = (t * (heavy ? 0.52 : 1.15)) % 1;
    const lift = heavy
      ? (cyc < 0.45 ? easeInCubic(cyc / 0.45) : cyc < 0.7 ? 1 : 1 - easeOutCubic((cyc - 0.7) / 0.3))
      : 0.5 + 0.5 * Math.sin(cyc * TWO_PI);

    const tremble = heavy && cyc > 0.15 && cyc < 0.68 ? Math.sin(t * 48) * 1.6 : 0;
    const landShock = heavy && cyc > 0.88 ? (1 - (cyc - 0.88) / 0.12) : 0;

    const hipX = cx + (heavy ? -10 - lift * 6 : 4) + tremble * 0.5;
    const hipY = floorY - (heavy ? 24 + lift * 12 : 42 + lift * 12);
    const shX = hipX + (heavy ? 18 - lift * 8 : 2);
    const shY = hipY - (heavy ? 26 + lift * 6 : 30);

    // Ground impact dust ring when heavy boulder drops
    if (landShock > 0.05) {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + dir * (22 + (1 - landShock) * 28), floorY - 4 - (1 - landShock) * 8, 5 * landShock, 0, TWO_PI);
        ctx.fillStyle = `rgba(214,200,180,${(landShock * 0.65).toFixed(2)})`;
        ctx.fill();
      }
    }

    // Support legs via 2-bone IK
    const lFootX = cx - (heavy ? 22 : 10);
    const rFootX = cx + (heavy ? 22 : 12);
    const rFootY = heavy ? floorY : floorY - lift * 8;
    const lIK = solve2BoneIK(hipX - 4, hipY, lFootX, floorY - 2, 24, 24, -1);
    const rIK = solve2BoneIK(hipX + 4, hipY, rFootX, rFootY - 2, 24, 24, -1);

    drawLimb(ctx, hipX - 4, hipY, lIK.jx, lIK.jy, 6, 4.8, '#475569');
    drawLimb(ctx, lIK.jx, lIK.jy, lFootX, floorY - 2, 4.8, 3.8, '#475569');
    drawLimb(ctx, hipX + 4, hipY, rIK.jx, rIK.jy, 6, 4.8, '#64748b');
    drawLimb(ctx, rIK.jx, rIK.jy, rFootX, rFootY - 2, 4.8, 3.8, '#64748b');

    // Torso
    drawCapsuleBody(ctx, shX, shY, hipX, hipY, 11, 10, heavy ? '#d97706' : '#38bdf8', 'rgba(255,255,255,0.22)');

    // Head
    ctx.beginPath();
    ctx.arc(shX + (heavy ? 5 : 1), shY - 14, 10, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();

    // Object carried (Heavy Boulder vs Light Red Balloon)
    const objX = shX + (heavy ? 20 : 18) + tremble;
    const objY = heavy ? (shY + 8 - lift * 18) : (shY - 28 - lift * 12);

    // Arms gripping object
    drawLimb(ctx, shX, shY + 3, objX - 6, objY + (heavy ? 8 : 16), 4.6, 3.6, '#f3c69f');

    if (heavy) {
      // Heavy granite boulder
      ctx.save();
      ctx.translate(objX, objY);
      ctx.fillStyle = '#57534e';
      ctx.beginPath();
      ctx.moveTo(-22, 6);
      ctx.lineTo(-18, -14);
      ctx.lineTo(4, -20);
      ctx.lineTo(22, -8);
      ctx.lineTo(19, 12);
      ctx.lineTo(-8, 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#a8a29e';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#fafaf9';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('80 KG', 0, 2);
      ctx.restore();
    } else {
      // Light floating helium balloon
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(objX - 6, objY + 16);
      ctx.quadraticCurveTo(objX - 2, objY + 6, objX, objY);
      ctx.stroke();

      const bg = ctx.createRadialGradient(objX - 5, objY - 16, 2, objX, objY - 12, 18);
      bg.addColorStop(0, '#fda4af');
      bg.addColorStop(0.6, '#f43f5e');
      bg.addColorStop(1, '#9f1239');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(objX, objY - 12, 14, 17, 0, 0, TWO_PI);
      ctx.fill();
    }

    // Center of Gravity plumb line (golden vertical line)
    const cogX = heavy ? lerp(hipX, objX, 0.42) : lerp(hipX, shX, 0.5);
    const cogY = heavy ? lerp(hipY, objY, 0.35) : (hipY + shY) * 0.5;
    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cogX, cogY);
    ctx.lineTo(cogX, floorY + 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // COG crosshair
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cogX, cogY, 4, 0, TWO_PI);
    ctx.fill();
    // Base of support bar
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lFootX, floorY + 2);
    ctx.lineTo(rFootX, floorY + 2);
    ctx.stroke();
    ctx.restore();

    drawEditorialLabel(ctx, heavy ? 'HEAVY 80KG · 重心下沉' : 'LIGHT 0.1KG · 轻盈踮脚', 14, 15, {
      accent: heavy ? '#f59e0b' : '#38bdf8',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, heavy ? '巨石负重 · 点击换气球' : '气球轻盈 · 点击换巨石', w, h, true);
  },

  // 11. 动作弧线反转弹力 — 蓄力左弯 C 弧猛然翻折为出击右弯 C 弧
  'reversal-c-to-s': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#171520', '#0c0b12', 'rgba(249,115,22,0.12)', 0.55, 0.5);

    const uRaw = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : ((t * 0.65) % 1);
    // 0..0.48 windup to -1 (left C), 0.48..0.60 explosive snap to +1 (right C), 0.60..1.0 settle
    let curveDir;
    if (uRaw < 0.45) {
      curveDir = -easeInOutCubic(uRaw / 0.45);
    } else if (uRaw < 0.62) {
      curveDir = lerp(-1, 1.12, easeOutBack((uRaw - 0.45) / 0.17, 1.4));
    } else {
      curveDir = lerp(1.12, 0.85, smoothstep(0.62, 1.0, uRaw));
    }

    const baseX = w * 0.46;
    const baseY = h * 0.82;
    const drawCStroke = (bend, col, alpha, lw, isGhost) => {
      const topX = baseX + bend * 46;
      const topY = h * 0.24 + Math.abs(bend) * 8;
      const midX = baseX - bend * 38;
      const midY = h * 0.54;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(baseX - bend * 14, baseY);
      ctx.quadraticCurveTo(midX, midY, topX, topY);
      ctx.stroke();

      if (!isGhost) {
        // Legs & dynamic punching silhouette attached to flipped C-curve
        const hipX = lerp(baseX, midX, 0.55);
        const hipY = lerp(baseY, midY, 0.55);
        drawLimb(ctx, hipX, hipY, baseX - 24, baseY, 6, 4.2, '#475569');
        drawLimb(ctx, hipX, hipY, baseX + 26, baseY, 6, 4.2, '#64748b');
        drawCapsuleBody(ctx, topX - bend * 6, topY + 18, hipX, hipY, 11, 9.5, bend > 0 ? '#f97316' : '#38bdf8');
        // Head
        ctx.beginPath();
        ctx.arc(topX, topY + 4, 10.5, 0, TWO_PI);
        ctx.fillStyle = '#f3c69f';
        ctx.fill();
        // Punching fist shooting out along flip direction
        const fistX = topX + bend * 44;
        const fistY = topY + 18 - bend * 8;
        drawLimb(ctx, topX - bend * 4, topY + 20, fistX, fistY, 5, 6.2, bend > 0 ? '#fbbf24' : '#7dd3fc');
        if (bend > 0.72) {
          drawStarburst(ctx, fistX + 12, fistY, 15, 6, 7, t * 4, '#fde047');
        }
      }
      ctx.restore();
    };

    // Ghost windup left-C arc (cool cyan)
    drawCStroke(-1, '#38bdf8', 0.26, 2.5, true);
    // Ghost release right-C arc (warm orange)
    drawCStroke(1, '#fb923c', 0.24, 2.5, true);

    // Flip reversal arrow in middle
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(baseX, h * 0.42, 26, PI * 1.15, PI * 1.85);
    ctx.stroke();

    // Active reversing character
    const activeCol = curveDir >= 0 ? '#fb923c' : '#38bdf8';
    drawCStroke(curveDir, activeCol, 1, 4.2, false);

    drawEditorialLabel(ctx, curveDir < 0 ? 'ANTICIPATION · 左弯 C 弧蓄力' : 'REVERSAL SNAP · 右折 C 弧爆发', 14, 15, {
      accent: activeCol,
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, curveDir < 0 ? 'WINDUP (C-LEFT)' : 'SNAP FLIP (C-RIGHT)', w, h, true);
  },

  // 12. 甩动拖拽与波浪传递 — 龙头拖拽绯红鎏金长绸带/狐尾形成行云流水 S 波浪曳尾
  'drag-and-wave-principle': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#14121b', '#0a0910', 'rgba(244,63,94,0.13)', 0.5, 0.5);

    // Persistent multi-node chain stored in state.custom for silky inertia & wave propagation
    const N = 14;
    const segLen = Math.min(w, h) * 0.088;
    const leadX = state.pointer.inside
      ? clamp(state.pointer.x, 0.1, 0.9) * w
      : w * (0.5 + 0.30 * Math.sin(t * 2.15));
    const leadY = state.pointer.inside
      ? clamp(state.pointer.y, 0.16, 0.84) * h
      : h * (0.48 + 0.22 * Math.sin(t * 4.3));

    // Deterministic analytic wave trail when headless/non-interactive so frame diff & goldenTime are rock-solid
    const pts = [];
    for (let i = 0; i < N; i++) {
      const delay = i * 0.075;
      let px, py;
      if (state.pointer.inside) {
        if (!state.custom.chain || state.custom.chain.length !== N) {
          state.custom.chain = Array.from({ length: N }, (_, k) => ({ x: leadX - k * segLen, y: leadY }));
        }
        const ch = state.custom.chain;
        if (i === 0) {
          ch[0].x = lerp(ch[0].x, leadX, 0.42);
          ch[0].y = lerp(ch[0].y, leadY, 0.42);
        } else {
          const prev = ch[i - 1];
          const dx = ch[i].x - prev.x;
          const dy = ch[i].y - prev.y;
          const d = Math.hypot(dx, dy) || 1;
          // Follow with air-drag wave offset
          ch[i].x = prev.x + (dx / d) * segLen;
          ch[i].y = prev.y + (dy / d) * segLen + Math.sin(t * 6 - i * 0.7) * 0.4;
        }
        px = ch[i].x;
        py = ch[i].y;
      } else {
        const ti = t - delay;
        px = w * (0.5 + 0.30 * Math.sin(ti * 2.15)) - i * 3.8;
        py = h * (0.48 + 0.22 * Math.sin(ti * 4.3));
      }
      pts.push({ x: px, y: py });
    }

    // Draw flowing tapered silk ribbon with gold edge trim
    for (let i = N - 2; i >= 0; i--) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const u = i / (N - 1);
      const r1 = lerp(12, 2.2, u);
      const r2 = lerp(11, 1.4, (i + 1) / (N - 1));
      const hue = lerp(350, 38, u);
      const light = lerp(52, 66, u);
      drawLimb(ctx, p1.x, p1.y, p2.x, p2.y, r1, r2, `hsl(${hue}, 86%, ${light}%)`);
    }

    // Gold spine shimmer line along S-wave
    ctx.strokeStyle = 'rgba(254,240,138,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Joint phase delay markers
    for (let i = 1; i < N; i += 2) {
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 2.2, 0, TWO_PI);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
    }

    // Dragon / Silk head orb
    ctx.save();
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, 9, 0, TWO_PI);
    ctx.fillStyle = '#fde68a';
    ctx.fill();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    drawEditorialLabel(ctx, 'ROOT LEADS → TIP FOLLOWS (S-WAVE)', 14, 15, { accent: '#fb7185', pill: true, fontSize: 8 });
    drawBadge(ctx, state.pointer.inside ? 'DRAG DRAGON HEAD' : '拖拽龙头挥舞 S 波浪', w, h, true);
  },

  // 13. 反向发力与躯干扭转 — 骨盆先转、胸腔随后、手臂鞭梢甩出（肩髋交叉扭矩+逐级加速链）
  'counter-action-torque': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#141821', '#0b0e14', 'rgba(56,189,248,0.10)', 0.34, 0.5);
    const slowMo = state.clickCount % 2 === 1;
    const speed = slowMo ? 0.32 : 0.85;
    const u = (t * speed) % 1;

    // Sequential kinetic chain activation: Pelvis (0.05..0.45) -> Chest (0.22..0.64) -> Arm/Blade (0.40..0.78)
    const hipAng = lerp(-0.95, 0.85, easeInOutCubic(clamp((u - 0.05) / 0.40)));
    const chestAng = lerp(-1.15, 1.05, easeInOutCubic(clamp((u - 0.22) / 0.42)));
    const armAng = lerp(-1.45, 1.85, easeOutCubic(clamp((u - 0.40) / 0.36)));

    // Left: Top-down biomechanical torque diagram
    const cx = w * 0.34;
    const cy = h * 0.52;
    const R = Math.min(w, h) * 0.25;

    // Protractor rings
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TWO_PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.62, 0, TWO_PI);
    ctx.stroke();

    // Torque X-factor shaded wedge between pelvis axis and shoulder axis
    ctx.fillStyle = 'rgba(244,63,94,0.22)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R * 0.72, hipAng, chestAng, chestAng < hipAng);
    ctx.closePath();
    ctx.fill();

    // Pelvis bar (cyan)
    const drawAxisBar = (ang, len, col, lw) => {
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
    };
    drawAxisBar(hipAng, R * 0.56, '#38bdf8', 7);
    drawAxisBar(chestAng, R * 0.78, '#f59e0b', 6);

    // Whipping sword arm extending from right shoulder
    const rShX = cx + Math.cos(chestAng) * R * 0.76;
    const rShY = cy + Math.sin(chestAng) * R * 0.76;
    const bladeTipX = rShX + Math.cos(armAng) * R * 0.95;
    const bladeTipY = rShY + Math.sin(armAng) * R * 0.95;

    // Slash arc smear when whipping fast
    if (u > 0.42 && u < 0.80) {
      ctx.strokeStyle = 'rgba(254,240,138,0.65)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.15, Math.max(-1.2, armAng - 0.9), armAng);
      ctx.stroke();
    }
    drawLimb(ctx, rShX, rShY, bladeTipX, bladeTipY, 3.8, 1.4, '#fef08a');

    // Top-down head circle
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Right panel: Sequential angular velocity cascade bars
    const rx = w * 0.62;
    const rw = w * 0.32;
    const bell = (val, center, width) => Math.exp(-Math.pow((val - center) / width, 2));
    const vHip = bell(u, 0.25, 0.13);
    const vChest = bell(u, 0.43, 0.12) * 1.35;
    const vArm = bell(u, 0.56, 0.10) * 1.85;

    const bars = [
      { label: '1. 骨盆 PELVIS', v: vHip / 1.85, col: '#38bdf8' },
      { label: '2. 胸腔 CHEST', v: vChest / 1.85, col: '#f59e0b' },
      { label: '3. 鞭梢 WRIST', v: vArm / 1.85, col: '#f43f5e' },
    ];
    bars.forEach((b, idx) => {
      const by = 48 + idx * 36;
      if (!_cardMode) {
        ctx.font = '600 8.5px ui-monospace, monospace';
        ctx.fillStyle = 'rgba(245,242,235,0.82)';
        ctx.textAlign = 'left';
        ctx.fillText(b.label, rx, by - 5);
      }
      roundRect(ctx, rx, by, rw, 10, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fill();
      roundRect(ctx, rx, by, Math.max(4, rw * clamp(b.v, 0, 1)), 10, 4);
      ctx.fillStyle = b.col;
      ctx.fill();
    });

    const xDeg = Math.round(Math.abs((chestAng - hipAng) * 180 / PI));
    drawEditorialLabel(ctx, `TORQUE Δ ${xDeg}°`, 14, 15, { accent: '#f43f5e', pill: true, fontSize: 8.5 });
    drawBadge(ctx, slowMo ? 'SLOW-MO 0.35x · 点击恢复' : 'KINETIC CHAIN · 点击慢放', w, h, true);
  },

  // 14. 一拍二节奏韵味 — 24fps(一拍一) / 12fps(一拍二) / 8fps(一拍三) 同场弹跳 + 律表曝光格
  'animating-on-twos': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#17161c', '#0d0c11', 'rgba(251,191,36,0.08)', 0.5, 0.5);
    const focusIdx = state.clickCount % 3; // 0: all/2s, 1: 1s, 2: 3s

    const lanes = [
      { name: '1s · 一拍一 (24fps)', step: 1, col: '#38bdf8', y: h * 0.25 },
      { name: '2s · 一拍二 (12fps)', step: 2, col: '#fbbf24', y: h * 0.50 },
      { name: '3s · 一拍三 (8fps)', step: 3, col: '#fb7185', y: h * 0.75 },
    ];

    const frame24 = Math.floor(t * 24);
    const xL = 32;
    const xR = w - 26;

    lanes.forEach((ln, idx) => {
      const fQuant = Math.floor(frame24 / ln.step) * ln.step;
      const tQuant = fQuant / 24;
      const cycle = (tQuant * 0.72) % 2;
      const u = cycle < 1 ? easeInOutCubic(cycle) : easeInOutCubic(2 - cycle);
      const bx = lerp(xL, xR, u);
      const hop = Math.abs(Math.sin(tQuant * PI * 2.2)) * 16;
      const by = ln.y - hop;

      const isHL = (focusIdx === 0 && idx === 1) || (focusIdx === 1 && idx === 0) || (focusIdx === 2 && idx === 2);

      // Track baseline
      ctx.strokeStyle = isHL ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.10)';
      ctx.lineWidth = isHL ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(xL - 8, ln.y + 8);
      ctx.lineTo(xR + 8, ln.y + 8);
      ctx.stroke();

      // Exposure sheet ticks along the track showing frame holds
      const tickCount = 24;
      for (let k = 0; k < tickCount; k++) {
        const tx = lerp(xL, xR, k / (tickCount - 1));
        const isExposure = k % ln.step === 0;
        ctx.fillStyle = isExposure ? ln.col : 'rgba(255,255,255,0.12)';
        ctx.globalAlpha = isExposure ? (isHL ? 0.65 : 0.35) : 0.16;
        ctx.fillRect(tx - 1, ln.y + 10, 2, isExposure ? 5 : 2.5);
      }
      ctx.globalAlpha = 1;

      // Trailing quantized ghost dots
      for (let g = 1; g <= 3; g++) {
        const tg = Math.max(0, (fQuant - g * ln.step) / 24);
        const cg = (tg * 0.72) % 2;
        const ug = cg < 1 ? easeInOutCubic(cg) : easeInOutCubic(2 - cg);
        const gx = lerp(xL, xR, ug);
        const gy = ln.y - Math.abs(Math.sin(tg * PI * 2.2)) * 16;
        ctx.beginPath();
        ctx.arc(gx, gy, 7 - g * 1.4, 0, TWO_PI);
        ctx.fillStyle = ln.col;
        ctx.globalAlpha = 0.24 - g * 0.06;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Active bouncing ball with squash on contact
      const sq = hop < 2.2 ? 0.78 : 1.06;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(1 / sq, sq);
      ctx.beginPath();
      ctx.arc(0, 0, isHL ? 8.5 : 7.2, 0, TWO_PI);
      ctx.fillStyle = ln.col;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(-2.5, -2.5, 2.2, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      // Lane label
      if (!_cardMode) {
        ctx.font = `${isHL ? '700' : '500'} 8.5px ui-monospace, monospace`;
        ctx.fillStyle = isHL ? '#faf7f0' : 'rgba(245,242,235,0.58)';
        ctx.textAlign = 'left';
        ctx.fillText(ln.name, xL - 8, ln.y - 17);
      }
    });

    drawBadge(ctx, `EXPOSURE · F${String((frame24 % 24) + 1).padStart(2, '0')} · 点击切换高亮`, w, h, true);
  },

  // 15. 涂抹帧高速残影 — 高速甩头挥拳中段 1 帧扇形涂抹与多眼残影 + 按住慢放抓拍
  'smear-frame-motion': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#1b1622', '#0f0c14', 'rgba(236,72,153,0.14)', 0.5, 0.48);

    const slowHold = state.pointer.down || (state.clickCount % 2 === 1);
    // 12-frame loop: frames 0..4 hold left, frame 5 = SMEAR FRAME, frames 6..10 hold right, frame 11 = SMEAR BACK
    const fps = slowHold ? 2.4 : 13;
    const fIdx = Math.floor(t * fps) % 12;
    const isSmear = fIdx === 5 || fIdx === 11;
    const goingRight = fIdx === 5;
    const isRight = fIdx >= 6 && fIdx <= 10;

    const cx = w * 0.5;
    const cy = h * 0.48;

    // Shoulders base
    drawCapsuleBody(ctx, cx, cy + 20, cx, cy + 54, 18, 22, '#3b82f6', 'rgba(255,255,255,0.2)');

    if (isSmear) {
      // Dramatic fan-shaped multi-color smear arc + multiple eye & fist multiples!
      ctx.save();
      // Smear fan arc
      const fanGrad = ctx.createLinearGradient(cx - 56, cy, cx + 56, cy);
      fanGrad.addColorStop(0, '#f43f5e');
      fanGrad.addColorStop(0.35, '#fbbf24');
      fanGrad.addColorStop(0.68, '#fcd34d');
      fanGrad.addColorStop(1, '#38bdf8');

      ctx.beginPath();
      ctx.moveTo(cx - 54, cy + 8);
      ctx.quadraticCurveTo(cx, cy - 42, cx + 54, cy + 8);
      ctx.quadraticCurveTo(cx, cy + 28, cx - 54, cy + 8);
      ctx.closePath();
      ctx.fillStyle = fanGrad;
      ctx.fill();

      // Speed streak curves inside smear
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1.6;
      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(cx - 46, cy + 4 + s * 7);
        ctx.quadraticCurveTo(cx, cy - 26 + s * 9, cx + 46, cy + 4 + s * 7);
        ctx.stroke();
      }

      // 4 sets of comical smeared multiple eyes across the arc!
      const eyeCount = 4;
      for (let e = 0; e < eyeCount; e++) {
        const u = e / (eyeCount - 1);
        const ex = lerp(cx - 32, cx + 32, u);
        const ey = cy - 6 - Math.sin(u * PI) * 14;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 7.5, 4.5, (u - 0.5) * 0.7, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex + (goingRight ? 2 : -2), ey, 2.2, 0, TWO_PI);
        ctx.fill();
      }

      // Multiple smeared fist sweep below
      for (let m = 0; m < 5; m++) {
        const mu = m / 4;
        const fx = lerp(cx - 64, cx + 64, mu);
        const fy = cy + 28 + Math.sin(mu * PI) * 14;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 11, 6.5, (mu - 0.5) * -0.5, 0, TWO_PI);
        ctx.fillStyle = `rgba(253,224,71,${(0.35 + (goingRight ? mu : 1 - mu) * 0.6).toFixed(2)})`;
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Crisp settled head pose (facing left or right)
      const dir = isRight ? 1 : -1;
      const hx = cx + dir * 24;
      const hy = cy - 4;
      ctx.fillStyle = '#f5cba7';
      ctx.beginPath();
      ctx.arc(hx, hy, 22, 0, TWO_PI);
      ctx.fill();
      // Hair crest
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.moveTo(hx - dir * 18, hy - 14);
      ctx.quadraticCurveTo(hx, hy - 34, hx + dir * 16, hy - 14);
      ctx.closePath();
      ctx.fill();
      // Crisp eyes
      for (const off of [-5, 5]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx + dir * 8 + off * 0.6, hy - 3, 4.6, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(hx + dir * 10 + off * 0.6, hy - 3, 2.1, 0, TWO_PI);
        ctx.fill();
      }
      // Settled fist
      ctx.beginPath();
      ctx.arc(cx + dir * 52, cy + 26, 9, 0, TWO_PI);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
    }

    // Bottom 12-frame film strip highlighting the single red SMEAR slots
    const stripW = w - 40;
    const slotW = stripW / 12;
    for (let i = 0; i < 12; i++) {
      const sx = 20 + i * slotW;
      const smearSlot = i === 5 || i === 11;
      roundRect(ctx, sx + 1.5, h - 30, slotW - 3, 12, 2.5);
      ctx.fillStyle = i === fIdx
        ? (smearSlot ? '#f43f5e' : '#38bdf8')
        : (smearSlot ? 'rgba(244,63,94,0.34)' : 'rgba(255,255,255,0.12)');
      ctx.fill();
    }

    drawEditorialLabel(ctx, isSmear ? '★ SMEAR FRAME 涂抹帧抓拍!' : (slowHold ? 'SLOW-MO 慢放检视' : 'FAST ACTION · 点击/按住慢放'), 14, 15, {
      accent: isSmear ? '#f43f5e' : '#fbbf24',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, isSmear ? '1-FRAME SMEAR' : `F${String(fIdx + 1).padStart(2, '0')}/12`, w, h, true);
  },

  // 16. 轨目表间距图 — 传统原画纸轨目刻度条，拖动疏密分布改变同时间到达的小球加速性格
  'timing-spacing-chart': (ctx, w, h, t, state) => {
    drawPaperDesk(ctx, w, h, true);
    drawPegbar(ctx, w, 10, false);

    // bias: 0 = Ease-Out (bunch right), 0.5 = Slow-In & Slow-Out (bunch both ends), 1 = Ease-In (bunch left)
    const bias = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.5 + 0.46 * Math.sin(t * 0.95);

    const evalSpacing = (u) => {
      if (bias < 0.33) {
        const k = 1 - bias / 0.33;
        return lerp(easeInOutCubic(u), easeOutCubic(u), k);
      } else if (bias > 0.67) {
        const k = (bias - 0.67) / 0.33;
        return lerp(easeInOutCubic(u), easeInCubic(u), k);
      }
      return easeInOutCubic(u);
    };

    const xL = 34;
    const xR = w - 34;
    const trackY = h * 0.34;
    const chartY = h * 0.58;

    // Ping-pong time (same exact duration!)
    const raw = (t * 0.72) % 2;
    const uTime = raw < 1 ? raw : 2 - raw;

    // Top reference linear ball (faint) to show identical arrival timing
    const linX = lerp(xL, xR, uTime);
    ctx.beginPath();
    ctx.arc(linX, trackY - 22, 4.5, 0, TWO_PI);
    ctx.fillStyle = 'rgba(100,116,139,0.42)';
    ctx.fill();

    // Motion track line
    ctx.strokeStyle = 'rgba(37,99,235,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xL, trackY);
    ctx.lineTo(xR, trackY);
    ctx.stroke();

    // 9 inbetween frame positions along track & corresponding traditional Timing Chart ticks below
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      const fu = i / (steps - 1);
      const sp = evalSpacing(fu);
      const px = lerp(xL, xR, sp);

      // Ghost ring on upper track
      ctx.beginPath();
      ctx.arc(px, trackY, i === 0 || i === steps - 1 ? 6 : 3.2, 0, TWO_PI);
      ctx.strokeStyle = i === 0 || i === steps - 1 ? '#dc2626' : 'rgba(37,99,235,0.52)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Traditional animator's Timing Chart tick on lower bracket
      const isKey = i === 0 || i === steps - 1;
      const isBreak = i === 4;
      const tickH = isKey ? 15 : isBreak ? 11 : 7;
      ctx.strokeStyle = isKey ? '#dc2626' : isBreak ? '#d97706' : '#2563eb';
      ctx.lineWidth = isKey ? 2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(px, chartY - tickH);
      ctx.lineTo(px, chartY + tickH);
      ctx.stroke();

      if (isKey && !_cardMode) {
        // Circled keyframe numbers ① and ⑨
        ctx.beginPath();
        ctx.arc(px, chartY + 22, 7.5, 0, TWO_PI);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.font = '700 8.5px ui-monospace, monospace';
        ctx.fillStyle = '#dc2626';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(i === 0 ? '1' : '9', px, chartY + 22.5);
      }
    }

    // Horizontal timing chart spine line
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(xL, chartY);
    ctx.lineTo(xR, chartY);
    ctx.stroke();

    // Active ball driven by spacing chart
    const spPos = evalSpacing(uTime);
    const bx = lerp(xL, xR, spPos);
    const vel = Math.abs(evalSpacing(clamp(uTime + 0.02)) - evalSpacing(clamp(uTime - 0.02))) * 22;
    ctx.save();
    ctx.translate(bx, trackY);
    ctx.scale(1 + vel * 0.25, 1 / (1 + vel * 0.2));
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TWO_PI);
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(-3, -3, 3, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // Playhead pointer on timing chart
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(bx, chartY - 19);
    ctx.lineTo(bx - 4, chartY - 25);
    ctx.lineTo(bx + 4, chartY - 25);
    ctx.closePath();
    ctx.fill();

    const modeLbl = bias < 0.33 ? 'EASE-OUT · 急出缓刹' : bias > 0.67 ? 'EASE-IN · 蓄力猛冲' : 'SLOW IN-OUT · 两端挤密';
    drawEditorialLabel(ctx, modeLbl, 14, 15, { dark: false, accent: '#2563eb', fontSize: 8.5 });
    drawBadge(ctx, 'TIMING SAME · SPACING DIFF', w, h, false);
  },

  // 17. 中割关键过渡帧 — 起止姿态完全相同，仅改正中 1 张中割帧即可变轻柔拂面或霸气挥斩
  'breakdown-passing-pose': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#161822', '#0d0f16', 'rgba(251,191,36,0.11)', 0.5, 0.5);

    // 0 = Gentle Wide Arc (轻柔拂面), 1 = Crisp Low Slash (霸气挥斩), 2 = High Dramatic Lob (戏剧高抛)
    const mode = state.clickCount > 0 ? (state.clickCount % 3) : (Math.floor(t / 2.6) % 3);
    const shX = w * 0.34;
    const shY = h * 0.62;
    const keyA = { x: shX + 18, y: shY + 34 };
    const keyB = { x: shX + 78, y: shY - 54 };

    const breakdowns = [
      { name: '轻柔外弧拂面', x: shX + 92, y: shY + 12, col: '#34d399' },
      { name: '内收蓄肘霸气斩', x: shX + 12, y: shY - 24, col: '#f43f5e' },
      { name: '高举戏剧弧度', x: shX + 40, y: shY - 72, col: '#fbbf24' },
    ];
    const bd = breakdowns[mode];

    const evalHand = (u) => {
      const omt = 1 - u;
      return {
        x: omt * omt * keyA.x + 2 * omt * u * bd.x + u * u * keyB.x,
        y: omt * omt * keyA.y + 2 * omt * u * bd.y + u * u * keyB.y,
      };
    };

    // Torso & head anchor
    drawCapsuleBody(ctx, shX - 10, shY - 4, shX - 14, shY + 46, 14, 15, '#2b3244');
    ctx.beginPath();
    ctx.arc(shX - 10, shY - 26, 13, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();

    // Fixed Key A & Key B ghost arms (identical across all 3 modes!)
    for (const [kp, lbl] of [[keyA, 'KEY A'], [keyB, 'KEY B']]) {
      const ik = solve2BoneIK(shX, shY, kp.x, kp.y, 44, 42, 1);
      ctx.save();
      ctx.globalAlpha = 0.30;
      drawLimb(ctx, shX, shY, ik.jx, ik.jy, 5.5, 4.2, '#38bdf8');
      drawLimb(ctx, ik.jx, ik.jy, kp.x, kp.y, 4.2, 3.2, '#38bdf8');
      ctx.restore();
      ctx.beginPath();
      ctx.arc(kp.x, kp.y, 4.2, 0, TWO_PI);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      if (!_cardMode) {
        ctx.font = '600 8px ui-monospace, monospace';
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(lbl, kp.x + 8, kp.y + 3);
      }
    }

    // Breakdown pose ghost (amber/mode color highlight!)
    const bdMid = evalHand(0.5);
    const ikBd = solve2BoneIK(shX, shY, bdMid.x, bdMid.y, 44, 42, mode === 1 ? -1 : 1);
    ctx.save();
    ctx.globalAlpha = 0.42;
    drawLimb(ctx, shX, shY, ikBd.jx, ikBd.jy, 5.5, 4.2, bd.col);
    drawLimb(ctx, ikBd.jx, ikBd.jy, bdMid.x, bdMid.y, 4.2, 3.2, bd.col);
    ctx.restore();

    // Curved path
    ctx.strokeStyle = bd.col;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const p = evalHand(i / 24);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Breakdown anchor diamond
    ctx.fillStyle = bd.col;
    ctx.beginPath();
    ctx.arc(bdMid.x, bdMid.y, 5.5, 0, TWO_PI);
    ctx.fill();

    // Animated active arm sweeping A -> Breakdown -> B
    const raw = (t * 0.85) % 1.4;
    const u = easeInOutCubic(clamp(raw, 0, 1));
    const hp = evalHand(u);
    const ik = solve2BoneIK(shX, shY, hp.x, hp.y, 44, 42, mode === 1 ? -1 : 1);
    drawLimb(ctx, shX, shY, ik.jx, ik.jy, 6.2, 4.8, '#e2e8f0');
    drawLimb(ctx, ik.jx, ik.jy, hp.x, hp.y, 4.8, 3.6, '#f3c69f');
    ctx.beginPath();
    ctx.arc(hp.x, hp.y, 5.8, 0, TWO_PI);
    ctx.fillStyle = bd.col;
    ctx.fill();

    drawEditorialLabel(ctx, `BREAKDOWN · ${bd.name}`, 14, 15, { accent: bd.col, pill: true, fontSize: 8.5 });
    drawBadge(ctx, 'A/B 不变 · 点击切换中割帧', w, h, true);
  },

  // 18. 打击感顿帧停顿 — 重拳击中沙袋瞬间硬停 N 帧并微幅震屏，滑杆对比 0F 打空气 vs 5F 拳拳到肉
  'hitstop-impact-freeze': (ctx, w, h, t, state) => {
    const hitstopFrames = state.pointer.inside
      ? Math.round(clamp((state.pointer.x - 0.08) / 0.84, 0, 1) * 7)
      : (Math.floor(t / 2.2) % 2 === 0 ? 5 : 0);

    // 24fps discrete cycle of 24 frames: 0..6 windup, 7..9 punch launch, 10..(10+hitstop) FREEZE, rest recoil
    const cycleF = Math.floor(t * 24) % 28;
    const hitStart = 10;
    const hitEnd = hitStart + hitstopFrames;
    const inFreeze = hitstopFrames > 0 && cycleF >= hitStart && cycleF < hitEnd;

    // Micro screen shake during hitstop
    const shakeX = inFreeze ? (hash2D(cycleF, 1, 77) - 0.5) * 7.5 : 0;
    const shakeY = inFreeze ? (hash2D(cycleF, 2, 77) - 0.5) * 6.0 : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawStudioBg(ctx, w, h, inFreeze ? '#2a161b' : '#17161d', '#0d0c11', inFreeze ? 'rgba(251,191,36,0.22)' : 'rgba(244,63,94,0.10)', 0.62, 0.48);

    // Compute motion phase (frozen during hitstop!)
    let punchU = 0;
    let bagAngle = 0;
    let bagDent = 0;
    if (cycleF < 7) {
      punchU = -0.35 * (cycleF / 7);
    } else if (cycleF < hitStart) {
      punchU = lerp(-0.35, 1.0, (cycleF - 7) / (hitStart - 7));
    } else if (cycleF < hitEnd) {
      punchU = 1.0;
      bagDent = 1.0;
      bagAngle = 0.06;
    } else {
      const rec = (cycleF - hitEnd) / Math.max(1, 28 - hitEnd);
      punchU = lerp(1.0, 0, easeOutCubic(clamp(rec * 1.6)));
      bagDent = Math.max(0, 1 - rec * 3.5);
      bagAngle = Math.sin(rec * PI * 2.2) * Math.exp(-rec * 2.5) * (hitstopFrames > 0 ? 0.46 : 0.24);
    }

    // Hanging heavy punching bag
    const pivotX = w * 0.68;
    const pivotY = 12;
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(-bagAngle);
    // Chain
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 38);
    ctx.stroke();
    // Bag body with dent on left side upon impact
    const bagGrad = ctx.createLinearGradient(-22, 38, 22, 130);
    bagGrad.addColorStop(0, '#dc2626');
    bagGrad.addColorStop(0.55, '#991b1b');
    bagGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = bagGrad;
    ctx.beginPath();
    ctx.moveTo(-20, 40);
    ctx.lineTo(20, 40);
    ctx.quadraticCurveTo(24 + bagDent * 9, 86, 20, 130);
    ctx.lineTo(-20, 130);
    ctx.quadraticCurveTo(-20 + bagDent * 17, 86, -20, 40);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Striker arm & glowing boxing glove
    const shX = w * 0.20;
    const shY = h * 0.50;
    const fistX = lerp(w * 0.28, w * 0.58, punchU);
    const fistY = h * 0.49;
    drawLimb(ctx, shX, shY, fistX - 10, fistY, 9, 7, '#f3c69f');
    // Boxing glove
    ctx.beginPath();
    ctx.ellipse(fistX, fistY, 15, 12, 0, 0, TWO_PI);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Impact cross-flare & shock ring during hitstop or exact hit frame
    if (inFreeze || cycleF === hitStart) {
      drawStarburst(ctx, fistX + 12, fistY, inFreeze ? 28 : 14, 7, 8, cycleF * 0.4, '#fef08a');
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fistX + 12, fistY, inFreeze ? 22 : 12, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();

    drawEditorialLabel(ctx, inFreeze ? `HITSTOP LOCKED · ${hitstopFrames}F 卡肉顿帧!` : (hitstopFrames === 0 ? '0F HITSTOP · 像打空气' : `HITSTOP ${hitstopFrames}F · 拳拳到肉`), 14, 15, {
      accent: inFreeze ? '#fef08a' : (hitstopFrames > 0 ? '#f59e0b' : '#94a3b8'),
      pill: true,
      fontSize: 8.5,
    });
    drawSliderBar(ctx, w * 0.42, h - 18, w * 0.52, hitstopFrames / 7, '0F 飘忽', `${hitstopFrames}F 顿帧`, '#f59e0b', true);
    drawBadge(ctx, `HITSTOP ${hitstopFrames}F`, w, h, true);
  },

  // 19. 冲击黑闪高反差帧 — 拔刀斩击爆发瞬间切入 2 帧纯黑白刀刻剪影放射线 + 慢放步进
  'impact-frame-flash': (ctx, w, h, t, state) => {
    const slowMo = state.pointer.down || (state.clickCount % 2 === 1);
    const fps = slowMo ? 3.2 : 14;
    const fIdx = Math.floor(t * fps) % 16;
    // Frame 6 = PURE BLACK BG / WHITE SLASH IMPACT, Frame 7 = PURE WHITE BG / BLACK INVERTED IMPACT
    const isBlackImpact = fIdx === 6;
    const isWhiteImpact = fIdx === 7;
    const isImpact = isBlackImpact || isWhiteImpact;

    if (isBlackImpact) {
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, w, h);
    } else if (isWhiteImpact) {
      ctx.fillStyle = '#f8f6f0';
      ctx.fillRect(0, 0, w, h);
    } else {
      drawStudioBg(ctx, w, h, '#101624', '#080b12', fIdx >= 8 ? 'rgba(244,63,94,0.18)' : 'rgba(56,189,248,0.12)', 0.55, 0.5);
    }

    const cx = w * 0.52;
    const cy = h * 0.50;

    if (isImpact) {
      // Woodcut-sharp jagged radial impact rays + diagonal katana tear + crisp color rim accent
      const rayCol = isBlackImpact ? '#ffffff' : '#09090b';
      const accCol = isBlackImpact ? '#f43f5e' : '#2563eb';

      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TWO_PI + (isWhiteImpact ? 0.11 : 0);
        const rIn = 18 + hash2D(i, fIdx, 19) * 34;
        const rOut = Math.max(w, h) * 0.85;
        const spread = 0.025 + hash2D(i, 7, 13) * 0.04;
        ctx.fillStyle = i % 7 === 0 ? accCol : rayCol;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
        ctx.lineTo(cx + Math.cos(a - spread) * rOut, cy + Math.sin(a - spread) * rOut);
        ctx.lineTo(cx + Math.cos(a + spread) * rOut, cy + Math.sin(a + spread) * rOut);
        ctx.closePath();
        ctx.fill();
      }

      // Massive diagonal razor katana slash tearing across screen
      ctx.fillStyle = isBlackImpact ? '#ffffff' : '#09090b';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.86);
      ctx.lineTo(w * 0.48, h * 0.42);
      ctx.lineTo(w, h * 0.08);
      ctx.lineTo(w, h * 0.22);
      ctx.lineTo(w * 0.54, h * 0.56);
      ctx.lineTo(0, h * 0.96);
      ctx.closePath();
      ctx.fill();

      // Subtle crimson/cyan chromatic split edge (adds visual heat & palette richness)
      ctx.strokeStyle = isBlackImpact ? '#fb7185' : '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.90);
      ctx.lineTo(w, h * 0.14);
      ctx.stroke();

      // Swordsman high-contrast silhouette in center
      ctx.fillStyle = isBlackImpact ? '#09090b' : '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 26, cy + 8, 12, 0, TWO_PI);
      ctx.fill();
      drawCapsuleBody(ctx, cx - 22, cy + 20, cx - 34, cy + 56, 13, 10, isBlackImpact ? '#09090b' : '#ffffff');
    } else {
      // Normal colored iaido stance (frames 0..5 coil, frames 8..15 glowing after-slash sparks)
      const after = fIdx >= 8;
      const sx = after ? w * 0.66 : w * 0.30;
      const sy = h * 0.66;

      // Ground
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.moveTo(14, h * 0.82);
      ctx.lineTo(w - 14, h * 0.82);
      ctx.stroke();

      // Glowing lingering slash trail after impact
      if (after) {
        const fade = clamp(1 - (fIdx - 8) / 8, 0.1, 1);
        const sg = ctx.createLinearGradient(0, h * 0.86, w, h * 0.14);
        sg.addColorStop(0, `rgba(244,63,94,${(fade * 0.9).toFixed(2)})`);
        sg.addColorStop(0.5, `rgba(254,240,138,${fade.toFixed(2)})`);
        sg.addColorStop(1, `rgba(56,189,248,${(fade * 0.9).toFixed(2)})`);
        ctx.strokeStyle = sg;
        ctx.lineWidth = 4 * fade;
        ctx.beginPath();
        ctx.moveTo(12, h * 0.85);
        ctx.lineTo(w - 12, h * 0.14);
        ctx.stroke();

        // Embers
        for (let k = 0; k < 12; k++) {
          const ex = lerp(24, w - 24, hash2D(k, 3, 5)) + (fIdx - 8) * (hash2D(k, 9, 5) - 0.5) * 6;
          const ey = lerp(h * 0.8, h * 0.2, hash2D(k, 3, 5)) - (fIdx - 8) * 3;
          ctx.beginPath();
          ctx.arc(ex, ey, 2.2 * fade, 0, TWO_PI);
          ctx.fillStyle = k % 2 === 0 ? '#fde047' : '#fb7185';
          ctx.fill();
        }
      }

      // Samurai figure
      drawLimb(ctx, sx - 6, sy, sx - 20, h * 0.82, 5.5, 4, '#334155');
      drawLimb(ctx, sx + 6, sy, sx + 18, h * 0.82, 5.5, 4, '#475569');
      drawCapsuleBody(ctx, sx + (after ? 8 : -4), sy - 24, sx, sy, 10, 9, '#1e3a8a', '#38bdf8');
      ctx.beginPath();
      ctx.arc(sx + (after ? 12 : -2), sy - 36, 9.5, 0, TWO_PI);
      ctx.fillStyle = '#f3c69f';
      ctx.fill();
      // Katana blade glint
      drawLimb(ctx, sx + 6, sy - 16, sx + (after ? 44 : -26), sy - (after ? 40 : 6), 2.5, 1, '#e2e8f0');
    }

    // Frame timeline showing exact 2-frame Impact Flash window
    for (let i = 0; i < 16; i++) {
      const fx = 22 + i * ((w - 44) / 16);
      const imp = i === 6 || i === 7;
      roundRect(ctx, fx + 1, h - 28, (w - 44) / 16 - 2, 9, 2);
      ctx.fillStyle = i === fIdx ? '#f43f5e' : (imp ? '#fbbf24' : 'rgba(148,163,184,0.28)');
      ctx.fill();
    }

    drawEditorialLabel(ctx, isBlackImpact ? 'IMPACT F1 · 黑底白斩' : isWhiteImpact ? 'IMPACT F2 · 白底反色' : 'IAIDO SLASH · 点击慢放步进', 14, 15, {
      dark: !isWhiteImpact,
      accent: isImpact ? '#f43f5e' : '#38bdf8',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, slowMo ? `SLOW F${fIdx + 1}/16` : `F${fIdx + 1}/16 · 点击慢放`, w, h, !isWhiteImpact);
  },

  // 20. 动态停顿微幅呼吸 — 对比死定格（完全冻住）vs 动态停顿（2%缓慢下沉呼气+放大位移曲线）
  'moving-hold-breath': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#151820', '#0c0e14', 'rgba(52,211,153,0.09)', 0.72, 0.44);

    // Cycle: 0..0.28 quick move into pose, 0.28..0.92 HOLD period, 0.92..1.0 reset
    const u = (t * 0.42) % 1;
    const arrive = easeOutCubic(clamp(u / 0.26, 0, 1));
    const holdU = clamp((u - 0.26) / 0.68, 0, 1);
    const inHold = u >= 0.26 && u < 0.94;

    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 16);
    ctx.lineTo(w * 0.5, h - 54);
    ctx.stroke();

    const drawHoldChar = (cx, isMovingHold) => {
      const baseY = h * 0.62;
      // Moving Hold continues a subtle 2.5% settle drift during the hold!
      const drift = isMovingHold ? easeOutCubic(holdU) * 5.2 : 0;
      const headTurn = isMovingHold ? easeOutCubic(holdU) * 0.08 : 0;
      const liftY = lerp(24, 0, arrive) + drift;
      const shY = baseY - 34 + liftY;

      // Subtle motion aura ring on living moving hold
      if (isMovingHold && inHold) {
        ctx.strokeStyle = 'rgba(52,211,153,0.32)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, shY, 26 + holdU * 10, 0, TWO_PI);
        ctx.stroke();
      }

      // Torso & shoulders
      drawCapsuleBody(ctx, cx, shY, cx, baseY + 6, 15, 17, isMovingHold ? '#0f766e' : '#334155', isMovingHold ? 'rgba(167,243,208,0.35)' : null);
      // Raised arm settling gently
      const handY = shY - 12 + lerp(28, 0, arrive) + drift * 1.4;
      drawLimb(ctx, cx + 11, shY + 4, cx + 32, handY, 5, 3.6, isMovingHold ? '#f3c69f' : '#94a3b8');

      // Scarf / hair strand drifting slightly on moving hold
      ctx.strokeStyle = isMovingHold ? '#34d399' : '#64748b';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 10, shY - 2);
      ctx.quadraticCurveTo(cx - 24, shY + 6 + drift * 1.3, cx - 30 - drift * 0.6, shY + 18 + drift * 1.6);
      ctx.stroke();

      // Head
      ctx.save();
      ctx.translate(cx, shY - 18);
      ctx.rotate(headTurn);
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, TWO_PI);
      ctx.fillStyle = isMovingHold ? '#f3c69f' : '#cbd5e1';
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(4, -2, 1.8, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      // Micro displacement arrow when in moving hold
      if (isMovingHold && inHold) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx + 42, shY - 14);
        ctx.lineTo(cx + 42, shY - 4 + drift * 0.8);
        ctx.stroke();
      }

      drawEditorialLabel(ctx, isMovingHold ? 'MOVING HOLD · +2% 呼吸' : 'DEAD HOLD · 僵死定格', cx - 48, 15, {
        accent: isMovingHold ? '#34d399' : '#94a3b8',
        fontSize: 8,
      });
    };

    drawHoldChar(w * 0.25, false);
    drawHoldChar(w * 0.75, true);

    // Bottom 4x magnified displacement graph comparing flatline vs gentle drift curve
    const gx = 18;
    const gy = h - 46;
    const gw = w - 36;
    const gh = 26;
    roundRect(ctx, gx, gy, gw, gh, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();

    // Dead hold flatline (gray)
    ctx.strokeStyle = 'rgba(148,163,184,0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const f = i / 40;
      const val = f < 0.26 ? easeOutCubic(f / 0.26) * 0.75 : 0.75;
      const px = gx + 8 + f * (gw - 16);
      const py = gy + gh - 4 - val * (gh - 8);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Moving hold living curve (emerald)
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const f = i / 40;
      const val = f < 0.26 ? easeOutCubic(f / 0.26) * 0.75 : 0.75 + easeOutCubic((f - 0.26) / 0.74) * 0.22;
      const px = gx + 8 + f * (gw - 16);
      const py = gy + gh - 4 - val * (gh - 8);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Playhead on graph
    const phX = gx + 8 + u * (gw - 16);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(phX, gy + 2);
    ctx.lineTo(phX, gy + gh - 2);
    ctx.stroke();

    drawBadge(ctx, inHold ? 'IN HOLD · 2% SUBTLE DRIFT' : 'ENTERING POSE', w, h, true);
  },

  // 21. 表演停拍与情绪留白 — 冲出悬崖后悬空多停 0.6s 低头眨眼看镜头才坠落 + 停拍滑杆
  'beat-and-pause-rhythm': (ctx, w, h, t, state) => {
    const pauseDur = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1) * 1.2
      : 0.65;

    // Warm Warner/Looney desert sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1e3a5f');
    sky.addColorStop(0.62, '#c26d42');
    sky.addColorStop(1, '#451a14');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Canyon cliff ledge on left
    const cliffX = w * 0.42;
    const cliffY = h * 0.52;
    ctx.fillStyle = '#5c2d1f';
    ctx.beginPath();
    ctx.moveTo(0, cliffY);
    ctx.lineTo(cliffX, cliffY);
    ctx.lineTo(cliffX - 10, cliffY + 26);
    ctx.lineTo(cliffX - 4, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9a4e2c';
    ctx.fillRect(0, cliffY, cliffX, 6);

    // Cycle: run (0.65s) -> HANG PAUSE (pauseDur) -> DROP (0.55s) -> dust puff (0.45s)
    const runT = 0.65;
    const dropT = 0.55;
    const puffT = 0.45;
    const totalT = runT + pauseDur + dropT + puffT;
    const lt = t % totalT;

    let cx, cy, sy = 1, sx = 1, stateTxt = 'RUN';
    let lookDown = false, lookCam = false, blink = false, pauseFrac = 0;

    if (lt < runT) {
      const u = lt / runT;
      cx = lerp(24, cliffX + 54, u);
      cy = cliffY - 22 - Math.abs(Math.sin(u * PI * 5)) * 4;
      stateTxt = 'DASHING 冲出悬崖';
    } else if (lt < runT + pauseDur) {
      pauseFrac = (lt - runT) / Math.max(0.01, pauseDur);
      cx = cliffX + 54;
      cy = cliffY - 22 + Math.sin(pauseFrac * PI * 2) * 1.2;
      lookDown = pauseFrac < 0.45;
      lookCam = pauseFrac >= 0.45;
      blink = (pauseFrac > 0.56 && pauseFrac < 0.66) || (pauseFrac > 0.78 && pauseFrac < 0.87);
      stateTxt = `COMEDIC PAUSE 停拍 ${pauseDur.toFixed(1)}s`;
    } else if (lt < runT + pauseDur + dropT) {
      const u = (lt - runT - pauseDur) / dropT;
      cx = cliffX + 54;
      cy = lerp(cliffY - 22, h + 28, easeInCubic(u));
      sy = 1 + u * 1.45; // Stretches into classic vertical cartoon streak!
      sx = 1 / Math.sqrt(sy);
      stateTxt = 'PLUMMET! 骤坠';
    } else {
      const u = (lt - runT - pauseDur - dropT) / puffT;
      cx = cliffX + 54;
      cy = h + 40;
      stateTxt = 'POOF 谷底烟圈';
      // Rising canyon dust cloud
      ctx.save();
      ctx.globalAlpha = 1 - u;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.arc(cx + k * (10 + u * 18), h - 22 - u * 26, 9 + u * 10, 0, TWO_PI);
        ctx.fillStyle = '#fde68a';
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw cartoon coyote/critter character if visible
    if (cy < h + 24) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);

      // Feet dangling in mid-air
      const kick = lt < runT ? Math.sin(lt * 34) * 10 : 0;
      drawLimb(ctx, -5, 8, -7 - kick, 21, 3.8, 3.2, '#f59e0b');
      drawLimb(ctx, 5, 8, 7 + kick, 21, 3.8, 3.2, '#f59e0b');
      // Body
      drawCapsuleBody(ctx, 0, -10, 0, 10, 11, 10, '#ea580c', 'rgba(255,255,255,0.22)');
      // Head
      ctx.beginPath();
      ctx.arc(0, -21, 11.5, 0, TWO_PI);
      ctx.fillStyle = '#fed7aa';
      ctx.fill();
      // Ears
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.ellipse(-7, -33, 3.5, 8, -0.2, 0, TWO_PI);
      ctx.ellipse(7, -33, 3.5, 8, 0.2, 0, TWO_PI);
      ctx.fill();

      // Expressive eyes: looking down at abyss -> looking deadpan at camera + blinking!
      const pupilY = lookDown ? 2.6 : 0;
      const pupilX = lookCam ? 0 : 1.5;
      for (const dir of [-1, 1]) {
        const ex = dir * 4.2;
        const ey = -22;
        if (blink) {
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ex - 3.5, ey);
          ctx.lineTo(ex + 3.5, ey);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, ey, 3.8, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(ex + pupilX, ey + pupilY, 1.7, 0, TWO_PI);
          ctx.fill();
        }
      }
      // Small resigned "uh-oh" mouth during pause
      if (lookCam) {
        ctx.fillStyle = '#450a0a';
        ctx.beginPath();
        ctx.arc(0, -14.5, 2.2, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();

      // Pause beat progress ring hovering next to character
      if (pauseFrac > 0 && pauseDur > 0.05) {
        const rx = cx + 28;
        const ry = cy - 28;
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(rx, ry, 11, 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(rx, ry, 11, -PI * 0.5, -PI * 0.5 + pauseFrac * TWO_PI);
        ctx.stroke();
        ctx.font = '700 8px ui-monospace, monospace';
        ctx.fillStyle = '#fef9c3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?!', rx, ry + 0.5);
      }
    }

    drawEditorialLabel(ctx, stateTxt, 14, 15, { accent: '#fde047', pill: true, fontSize: 8.5 });
    drawSliderBar(ctx, w * 0.38, h - 18, w * 0.56, pauseDur / 1.2, '0.0s 直掉', `停拍 ${pauseDur.toFixed(1)}s`, '#fde047', true);
    drawBadge(ctx, `BEAT ${pauseDur.toFixed(1)}s`, w, h, true);
  },

  // 22. 缓冲落位细微余震 — 抬手/落位过冲几像素后极柔和落回平衡点 + 底部放大曲线对照硬刹车
  'cushioning-settle': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#15181f', '#0c0e13', 'rgba(251,191,36,0.10)', 0.5, 0.42);
    const cushionAmt = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.72 + 0.25 * Math.sin(t * 0.9);

    const cyc = (t * 0.55) % 1;
    // Hard linear stop vs cushioned subtle overshoot & settle
    const evalHard = (u) => clamp(u / 0.45, 0, 1);
    const evalCush = (u) => {
      if (u <= 0) return 0;
      const damp = lerp(24, 10.5, cushionAmt);
      return springEval(u * 2.1, 210, damp);
    };

    const pHard = evalHard(cyc);
    const pCush = evalCush(cyc);

    // Top visual: Two hands raising to stop at the exact golden target line
    const targetY = h * 0.24;
    const startY = h * 0.54;
    ctx.strokeStyle = 'rgba(251,191,36,0.42)';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(22, targetY);
    ctx.lineTo(w - 22, targetY);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawSettlingHand = (cx, val, col, label) => {
      const hy = lerp(startY, targetY, val);
      drawLimb(ctx, cx - 22, startY + 8, cx, hy, 5.5, 4.2, col);
      // Stylized gloved hand
      ctx.beginPath();
      ctx.arc(cx, hy, 7.5, 0, TWO_PI);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(cx - 2, hy - 2, 2.2, 0, TWO_PI);
      ctx.fill();
      if (!_cardMode) {
        ctx.font = '600 8px ui-monospace, monospace';
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, targetY - 9);
      }
    };

    drawSettlingHand(w * 0.30, pHard, '#94a3b8', 'HARD STOP 急刹');
    drawSettlingHand(w * 0.70, pCush, '#fbbf24', 'CUSHION 缓冲落位');

    // Bottom magnified settling curve inspector (zoomed on end settle region)
    const bx = 20;
    const by = h * 0.59;
    const bw = w - 40;
    const bh = h * 0.24;
    roundRect(ctx, bx, by, bw, bh, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Target 1.0 reference line inside magnifier
    const y100 = by + bh * 0.36;
    ctx.strokeStyle = 'rgba(251,191,36,0.28)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(bx + 6, y100);
    ctx.lineTo(bx + bw - 6, y100);
    ctx.stroke();
    ctx.setLineDash([]);

    const plotCurve = (fn, col, lw) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const v = fn(u);
        const px = bx + 8 + u * (bw - 16);
        const py = lerp(by + bh - 6, y100, v);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    plotCurve(evalHard, 'rgba(148,163,184,0.65)', 1.5);
    plotCurve(evalCush, '#fbbf24', 2.2);

    // Current playhead dot on magnified curve
    const curX = bx + 8 + cyc * (bw - 16);
    const curY = lerp(by + bh - 6, y100, pCush);
    ctx.beginPath();
    ctx.arc(curX, curY, 3.8, 0, TWO_PI);
    ctx.fillStyle = '#fef08a';
    ctx.fill();

    drawEditorialLabel(ctx, '4x END-SETTLE MAGNIFIER', bx + bw - 4, by - 9, { align: 'right', accent: '#fbbf24', fontSize: 7.5 });
    drawBadge(ctx, `CUSHION ${Math.round(cushionAmt * 100)}%`, w, h, true);
  },

  // 23. 洋葱皮前后透叠帧 — 暖光透写灯箱，红过去残影 + 当前墨线 + 绿未来残影 + 游标扫视密度
  'onion-skinning-ghost': (ctx, w, h, t, state) => {
    drawPaperDesk(ctx, w, h, true);
    drawPegbar(ctx, w, 10, false);

    // Warm lightbox backlight radial glow
    const lg = ctx.createRadialGradient(w * 0.5, h * 0.48, 10, w * 0.5, h * 0.48, w * 0.55);
    lg.addColorStop(0, 'rgba(255,253,245,0.65)');
    lg.addColorStop(1, 'rgba(232,220,198,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, w, h);

    const totalF = 16;
    const u = state.pointer.inside
      ? clamp((state.pointer.x - 0.06) / 0.88, 0, 1)
      : (t * 0.36) % 1;
    const curF = u * (totalF - 1);

    const drawLeapFrame = (f, col, alpha, isCurrent) => {
      const fu = clamp(f / (totalF - 1), 0, 1);
      // Eased arc spacing so onion skin reveals real spatial density!
      const sp = easeInOutCubic(fu);
      const px = lerp(36, w - 36, sp);
      const py = h * 0.68 - Math.sin(sp * PI) * 66;
      const pitch = (0.5 - sp) * 1.1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py);
      ctx.rotate(pitch);

      // Stylized leaping fox/acrobat figure
      ctx.strokeStyle = col;
      ctx.fillStyle = isCurrent ? 'rgba(24,24,27,0.10)' : 'transparent';
      ctx.lineWidth = isCurrent ? 2.2 : 1.5;

      // Torso teardrop
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 8, 0, 0, TWO_PI);
      if (isCurrent) ctx.fill();
      ctx.stroke();

      // Head
      ctx.beginPath();
      ctx.arc(15, -4, 7.2, 0, TWO_PI);
      if (isCurrent) ctx.fill();
      ctx.stroke();

      // Forward arms & trailing legs
      ctx.beginPath();
      ctx.moveTo(9, 2);
      ctx.lineTo(24, -10);
      ctx.moveTo(-10, 2);
      ctx.lineTo(-24, 12);
      ctx.moveTo(-11, -2);
      ctx.lineTo(-26, 2);
      ctx.stroke();

      ctx.restore();
    };

    // Dotted arc guide connecting frames
    ctx.strokeStyle = 'rgba(30,41,59,0.16)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const sp = easeInOutCubic(i / 24);
      const px = lerp(36, w - 36, sp);
      const py = h * 0.68 - Math.sin(sp * PI) * 66;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Past 3 frames in translucent coral-red
    for (let k = 3; k >= 1; k--) {
      if (curF - k >= 0) {
        drawLeapFrame(curF - k, '#e11d48', 0.14 + (4 - k) * 0.12, false);
      }
    }
    // Future 3 frames in translucent emerald-green
    for (let k = 3; k >= 1; k--) {
      if (curF + k <= totalF - 1) {
        drawLeapFrame(curF + k, '#059669', 0.14 + (4 - k) * 0.12, false);
      }
    }
    // Current frame in crisp dark ink
    drawLeapFrame(curF, '#18181b', 1.0, true);

    drawEditorialLabel(ctx, '← PAST 红过去', 14, 15, { dark: false, accent: '#e11d48', fontSize: 8 });
    drawEditorialLabel(ctx, 'FUTURE 绿未来 →', w - 14, 15, { align: 'right', dark: false, accent: '#059669', fontSize: 8 });
    drawSliderBar(ctx, 132, h - 18, w - 146, u, 'TIME', `F${String(Math.round(curF) + 1).padStart(2, '0')}/${totalF}`, '#18181b', false);
    drawBadge(ctx, `ONION SKIN · F${Math.round(curF) + 1}`, w, h, false);
  },

  // 24. 高频震颤咬牙帧 — 勇者拼命拔石中剑，1-3-2-4 不规则微距高频抖动传递肌肉极限张力
  'stagger-frame-tremble': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#1b171f', '#0e0c12', 'rgba(251,191,36,0.12)', 0.5, 0.56);

    const tension = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.72 + 0.25 * Math.sin(t * 1.4);

    // Classic animator's stagger frame index sequence: 1-3-2-4-3-5-2-4
    const seq = [1, 3, 2, 4, 3, 5, 2, 4];
    const step = Math.floor(t * 24) % seq.length;
    const sVal = seq[step];
    const amp = 1.2 + tension * 3.8;
    const jx = (sVal - 3) * amp;
    const jy = ((step % 2 === 0 ? -1 : 1) * (sVal * 0.45)) * tension;

    const cx = w * 0.5;
    const rockY = h * 0.78;

    // Radiant crack glow beneath the stone anvil
    const cg = ctx.createRadialGradient(cx, rockY - 12, 2, cx, rockY - 12, 42 + tension * 22);
    cg.addColorStop(0, `rgba(253,224,71,${(0.25 + tension * 0.45).toFixed(2)})`);
    cg.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 80, rockY - 80, 160, 100);

    // Tension energy lines radiating around pulling hero
    if (tension > 0.25) {
      ctx.strokeStyle = `rgba(244,63,94,${(tension * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * PI + PI + (step % 2) * 0.08;
        const r1 = 44;
        const r2 = 62 + hash2D(i, step, 3) * 18;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, rockY - 46 + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, rockY - 46 + Math.sin(a) * r2);
        ctx.stroke();
      }
    }

    // Sword embedded in stone (staggering slightly upward as pulled)
    const pullLift = (sVal - 1) * 1.4 * tension;
    ctx.save();
    ctx.translate(cx + jx * 0.65, rockY - 14 - pullLift);
    // Blade
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-4, -52, 8, 52);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, -52, 4, 52);
    // Golden crossguard & hilt
    roundRect(ctx, -18, -56, 36, 7, 3);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    roundRect(ctx, -4, -74, 8, 18, 2);
    ctx.fillStyle = '#7c2d12';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -76, 5, 0, TWO_PI);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.restore();

    // Hero gripping hilt & leaning hard with stagger ghosts!
    const drawHero = (ox, oy, alpha, ghostCol) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const hx = cx + ox;
      const hy = rockY - 68 + oy;
      // Planted feet bracing against stone
      drawLimb(ctx, hx - 12, hy + 28, cx - 34, rockY + 2, 6, 4.5, ghostCol || '#334155');
      drawLimb(ctx, hx + 12, hy + 28, cx + 34, rockY + 2, 6, 4.5, ghostCol || '#475569');
      // Straining torso leaning back
      drawCapsuleBody(ctx, hx, hy + 4, hx, hy + 30, 12, 10, ghostCol || '#2563eb');
      // Arms locked onto sword hilt
      drawLimb(ctx, hx - 11, hy + 8, cx + jx * 0.65 - 4, rockY - 76 - pullLift, 4.8, 3.8, ghostCol || '#f3c69f');
      drawLimb(ctx, hx + 11, hy + 8, cx + jx * 0.65 + 4, rockY - 76 - pullLift, 4.8, 3.8, ghostCol || '#f3c69f');
      // Gritting head
      ctx.beginPath();
      ctx.arc(hx, hy - 12, 11, 0, TWO_PI);
      ctx.fillStyle = ghostCol || '#f3c69f';
      ctx.fill();
      if (!ghostCol) {
        // Gritting clenched teeth + squeezed eyes
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hx - 6, hy - 15);
        ctx.lineTo(hx - 2, hy - 13);
        ctx.lineTo(hx - 6, hy - 11);
        ctx.moveTo(hx + 6, hy - 15);
        ctx.lineTo(hx + 2, hy - 13);
        ctx.lineTo(hx + 6, hy - 11);
        ctx.stroke();
        roundRect(ctx, hx - 5, hy - 8, 10, 4, 1.5);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    };

    // High-frequency stagger echo ghost
    drawHero(-jx * 1.1, -jy * 0.8, 0.25, '#fb7185');
    drawHero(jx, jy, 1.0, null);

    // Flying sweat droplets
    for (let d = 0; d < 3; d++) {
      const du = (t * 2.2 + d * 0.33) % 1;
      const sx = cx + (d === 1 ? -1 : 1) * (16 + du * 28);
      const sy = rockY - 82 - Math.sin(du * PI) * 18 + du * 12;
      ctx.fillStyle = `rgba(125,211,252,${(1 - du).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, TWO_PI);
      ctx.fill();
    }

    // Foreground cracked boulder
    ctx.fillStyle = '#44403c';
    ctx.beginPath();
    ctx.moveTo(cx - 46, h);
    ctx.lineTo(cx - 34, rockY - 12);
    ctx.lineTo(cx + 34, rockY - 12);
    ctx.lineTo(cx + 48, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, rockY - 12);
    ctx.lineTo(cx - 8, rockY + 2);
    ctx.lineTo(cx + 6, rockY + 12);
    ctx.stroke();

    // Bottom stagger sequence strip (1-3-2-4-3-5-2-4)
    const seqStr = seq.map((v, i) => (i === step ? `[${v}]` : ` ${v} `)).join('');
    drawEditorialLabel(ctx, `STAGGER SEQ: ${seqStr}`, 14, 15, { accent: '#fb7185', pill: true, fontSize: 8 });
    drawBadge(ctx, `TREMBLE ${Math.round(tension * 100)}%`, w, h, true);
  },

  // 25. 静蓄与瞬爆极端节奏 — 长达 18 帧纹丝不动积蓄势能，仅用 2 帧猛然爆射出击定格
  'holds-and-hits-rhythm': (ctx, w, h, t, state) => {
    const extremity = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.88;

    const totalF = 24;
    const holdF = Math.round(lerp(4, 18, extremity));
    const hitF = Math.max(2, Math.round(lerp(14, 2, extremity)));
    const fIdx = Math.floor(t * 16) % totalF;

    let phase = 'HOLD';
    let posU = 0;
    if (fIdx < holdF) {
      phase = 'HOLD';
      posU = 0;
    } else if (fIdx < holdF + hitF) {
      phase = 'HIT';
      posU = (fIdx - holdF + 1) / hitF;
    } else {
      phase = 'LOCK';
      posU = 1;
    }

    drawStudioBg(ctx, w, h, phase === 'HIT' ? '#2c121e' : '#111422', '#080a12', phase === 'HIT' ? 'rgba(253,224,71,0.24)' : 'rgba(56,189,248,0.11)', phase === 'HOLD' ? 0.25 : 0.78, 0.55);

    // Top 24-frame rhythm bar showing huge blue HOLD block vs razor-thin gold HIT block
    const barX = 16;
    const barW = w - 32;
    const cellW = barW / totalF;
    for (let i = 0; i < totalF; i++) {
      const col = i < holdF ? '#38bdf8' : i < holdF + hitF ? '#fbbf24' : '#f43f5e';
      roundRect(ctx, barX + i * cellW + 0.8, 12, cellW - 1.6, 8, 1.5);
      ctx.fillStyle = i === fIdx ? '#ffffff' : col;
      ctx.globalAlpha = i === fIdx ? 1 : (i < holdF + hitF && i >= holdF ? 0.85 : 0.34);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ground horizon
    const groundY = h * 0.78;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(16, groundY);
    ctx.lineTo(w - 16, groundY);
    ctx.stroke();

    const xStart = w * 0.22;
    const xEnd = w * 0.78;
    const px = lerp(xStart, xEnd, posU);

    // During HOLD: compressed inward pressure rings around coiled runner
    if (phase === 'HOLD') {
      const charge = fIdx / Math.max(1, holdF);
      for (let r = 0; r < 3; r++) {
        const rad = lerp(48, 14, (charge + r * 0.33) % 1);
        ctx.strokeStyle = `rgba(56,189,248,${(0.15 + charge * 0.55).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(xStart, groundY - 22, rad, 0, TWO_PI);
        ctx.stroke();
      }
    }

    // During HIT / LOCK: explosive golden lightning dash streak across screen
    if (phase === 'HIT' || phase === 'LOCK') {
      const fade = phase === 'HIT' ? 1 : clamp(1 - (fIdx - holdF - hitF) / Math.max(1, totalF - holdF - hitF), 0.15, 1);
      const streak = ctx.createLinearGradient(xStart, groundY - 24, px, groundY - 24);
      streak.addColorStop(0, 'rgba(56,189,248,0)');
      streak.addColorStop(0.6, `rgba(251,191,36,${(fade * 0.85).toFixed(2)})`);
      streak.addColorStop(1, `rgba(254,240,138,${fade.toFixed(2)})`);
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.moveTo(xStart, groundY - 24);
      ctx.lineTo(px, groundY - 40);
      ctx.lineTo(px, groundY - 8);
      ctx.closePath();
      ctx.fill();
    }

    // Character silhouette: deeply coiled on HOLD, hyper-stretched on HIT, triumphant sharp lock on LOCK
    ctx.save();
    ctx.translate(px, groundY);
    if (phase === 'HOLD') {
      drawLimb(ctx, -6, -16, -20, 0, 5.5, 4, '#38bdf8');
      drawLimb(ctx, 8, -16, 16, 0, 5.5, 4, '#38bdf8');
      drawCapsuleBody(ctx, 10, -28, -8, -14, 10, 9.5, '#0284c7');
      ctx.beginPath();
      ctx.arc(16, -34, 9, 0, TWO_PI);
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
    } else if (phase === 'HIT') {
      ctx.scale(1.9, 0.58);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(0, -40, 20, 12, 0, 0, TWO_PI);
      ctx.fill();
    } else {
      // Sharp locked strike pose with starburst
      drawLimb(ctx, -6, -24, -26, 0, 5.5, 4, '#475569');
      drawLimb(ctx, 8, -24, 24, 0, 5.5, 4, '#64748b');
      drawCapsuleBody(ctx, 12, -46, -2, -22, 10.5, 9, '#f43f5e');
      drawLimb(ctx, 12, -42, 42, -52, 4.5, 3, '#fde047');
      ctx.beginPath();
      ctx.arc(14, -58, 9.5, 0, TWO_PI);
      ctx.fillStyle = '#fef3c7';
      ctx.fill();
      if (fIdx === holdF + hitF) {
        drawStarburst(ctx, 42, -52, 22, 7, 8, t * 5, '#fef08a');
      }
    }
    ctx.restore();

    drawEditorialLabel(ctx, `HOLD ${holdF}F → HIT ${hitF}F`, 14, 29, {
      accent: phase === 'HIT' ? '#fef08a' : '#38bdf8',
      fontSize: 8.5,
    });
    drawSliderBar(ctx, w * 0.44, h - 18, w * 0.50, extremity, '平淡', '极端瞬爆', '#fbbf24', true);
    drawBadge(ctx, `${phase} · ${holdF}F/${hitF}F`, w, h, true);
  },

  // 26. 步态循环四关键态 — Contact / Down / Passing / Up 实时高亮 + 头部正弦波轨迹 + 情绪步频滑杆
  'walk-cycle-four-poses': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#151922', '#0b0e14', 'rgba(56,189,248,0.10)', 0.5, 0.45);
    // mood: 0 = Slumped slow walk (垂头丧气), 1 = Bouncy confident stride (得意大步)
    const mood = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.65 + 0.30 * Math.sin(t * 0.75);

    const freq = lerp(0.75, 1.55, mood);
    const cyc = (t * freq) % 1; // 1 full double-step cycle (2 steps)
    const stepPhase = (cyc * 2) % 1; // 0..1 single step: Contact(0) -> Down(0.25) -> Passing(0.5) -> Up(0.75)
    const poseIdx = Math.floor(stepPhase * 4) % 4;
    const poseNames = ['CONTACT 着地', 'DOWN 下压', 'PASSING 经过', 'UP 升起'];

    const groundY = h * 0.72;
    const cx = w * 0.52;

    // Scrolling ground ticks
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.moveTo(16, groundY);
    ctx.lineTo(w - 16, groundY);
    ctx.stroke();
    const scroll = (t * freq * 96) % 28;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    for (let x = w - scroll; x > 16; x -= 28) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x - 4, groundY + 5);
      ctx.stroke();
    }

    // Classic sinusoidal vertical bob: lowest at Down (0.25), highest at Up (0.75)
    const bobAmp = lerp(3.5, 10.5, mood);
    const bobAt = (p) => -Math.sin(p * TWO_PI) * bobAmp;
    const bobY = bobAt(stepPhase);

    // Draw real-time head height sine wave trail behind the walker!
    const headBaseY = groundY - 76 + (1 - mood) * 8;
    ctx.strokeStyle = 'rgba(251,191,36,0.62)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 54; i++) {
      const px = lerp(22, cx, i / 54);
      const backSteps = ((cx - px) / 56);
      const pSample = ((stepPhase - backSteps) % 1 + 1) % 1;
      const py = headBaseY + bobAt(pSample) - 14;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Foot stride trajectories (2-bone IK)
    const stride = lerp(16, 30, mood);
    const footPos = (p) => {
      // p in 0..1: 0..0.5 stance sliding back, 0.5..1.0 swing forward in arc
      if (p < 0.5) {
        const u = p / 0.5;
        return { x: cx + lerp(stride, -stride, u), y: groundY - 2 };
      }
      const u = (p - 0.5) / 0.5;
      return { x: cx + lerp(-stride, stride, u), y: groundY - 2 - Math.sin(u * PI) * lerp(9, 18, mood) };
    };

    const hipX = cx;
    const hipY = groundY - 40 + bobY;
    const fA = footPos(cyc);
    const fB = footPos((cyc + 0.5) % 1);
    const ikB = solve2BoneIK(hipX, hipY, fB.x, fB.y, 23, 23, -1);
    const ikA = solve2BoneIK(hipX, hipY, fA.x, fA.y, 23, 23, -1);

    // Back arm & back leg (darker depth separation)
    const armSwing = Math.cos(cyc * TWO_PI) * lerp(10, 26, mood);
    const lean = lerp(8, -3, mood);
    const shX = hipX + lean;
    const shY = hipY - 30;
    drawLimb(ctx, shX, shY + 4, shX - armSwing, shY + 26 - Math.abs(armSwing) * 0.2, 4.4, 3.2, '#475569');
    drawLimb(ctx, hipX, hipY, ikB.jx, ikB.jy, 5.8, 4.5, '#334155');
    drawLimb(ctx, ikB.jx, ikB.jy, fB.x, fB.y, 4.5, 3.6, '#334155');

    // Torso
    drawCapsuleBody(ctx, shX, shY, hipX, hipY, 10.5, 9.5, '#0ea5e9', 'rgba(255,255,255,0.28)');

    // Front leg
    drawLimb(ctx, hipX, hipY, ikA.jx, ikA.jy, 6, 4.8, '#38bdf8');
    drawLimb(ctx, ikA.jx, ikA.jy, fA.x, fA.y, 4.8, 3.8, '#7dd3fc');

    // Head + bob tracking dot
    const headX = shX + lerp(5, 0, mood);
    const headY = headBaseY + bobY;
    ctx.beginPath();
    ctx.arc(headX, headY, 10.5, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(headX, headY - 14, 3.5, 0, TWO_PI);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();

    // Front arm
    drawLimb(ctx, shX, shY + 4, shX + armSwing, shY + 26 - Math.abs(armSwing) * 0.2, 4.6, 3.4, '#f3c69f');

    // 4-pose indicator pills positioned cleanly to the right of bottom-left badge
    if (!_cardMode) {
      const stripX = 114;
      const pw = (w - stripX - 12) / 4;
      poseNames.forEach((nm, idx) => {
        const bx = stripX + idx * pw;
        const active = idx === poseIdx;
        roundRect(ctx, bx + 1.5, h - 28, pw - 3, 16, 4);
        ctx.fillStyle = active ? '#fbbf24' : 'rgba(255,255,255,0.08)';
        ctx.fill();
        ctx.font = `${active ? '700' : '500'} 7px ui-monospace, monospace`;
        ctx.fillStyle = active ? '#18181b' : 'rgba(245,242,235,0.65)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(nm.split(' ')[0], bx + pw * 0.5, h - 20);
      });
    }

    drawEditorialLabel(ctx, `${poseNames[poseIdx]} · ${mood < 0.4 ? '垂头丧气' : '得意大步'}`, 14, 15, {
      accent: '#fbbf24',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, `WALK · ${poseNames[poseIdx].split(' ')[0]}`, w, h, true);
  },

  // 27. 眼神跳动微扫表演 — 真实 1-2 帧瞬跳加轻微眨眼 vs 呆板匀速滑行假眼珠 + 指针吸引视线
  'eye-dart-saccade': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#171822', '#0d0e15', 'rgba(56,189,248,0.11)', 0.5, 0.38);

    // Target fixation points (discrete jumps every 0.85s, or quantized pointer attraction)
    const spots = [
      { x: -0.78, y: -0.25 },
      { x: 0.72, y: -0.15 },
      { x: 0.15, y: 0.45 },
      { x: -0.45, y: 0.25 },
      { x: 0.85, y: -0.35 },
    ];
    const stepT = 0.85;
    const idx = Math.floor(t / stepT) % spots.length;
    const prevIdx = (idx - 1 + spots.length) % spots.length;
    const localU = (t % stepT) / stepT;

    const tgt = state.pointer.inside
      ? { x: clamp((state.pointer.x - 0.5) * 2.2, -1, 1), y: clamp((state.pointer.y - 0.36) * 2.4, -0.7, 0.7) }
      : spots[idx];
    const prevTgt = spots[prevIdx];

    // REAL SACCADE: snaps in ~0.07s (1.5 frames at 24fps!) then holds with microscopic fixation life
    const snapU = state.pointer.inside ? 1 : easeOutCubic(clamp(localU / 0.08, 0, 1));
    const sacX = lerp(prevTgt.x, tgt.x, snapU) + Math.sin(t * 7.3) * 0.025;
    const sacY = lerp(prevTgt.y, tgt.y, snapU);
    const blinkAmt = (!state.pointer.inside && localU > 0.02 && localU < 0.14 && idx % 2 === 0)
      ? Math.sin(((localU - 0.02) / 0.12) * PI)
      : 0;

    // FAKE LINEAR SLIDE: slowly glides continuously like a dead robot
    const linX = lerp(prevTgt.x, tgt.x, localU);
    const linY = lerp(prevTgt.y, tgt.y, localU);

    // Floating luminescent target firefly dot
    const flyX = w * 0.5 + tgt.x * 112;
    const flyY = h * 0.32 + tgt.y * 28;
    ctx.save();
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(flyX, flyY, 4.2, 0, TWO_PI);
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.restore();

    // Draw expressive pair of eyes
    const drawEyePair = (cy, gx, gy, scale, lidClose, isReal) => {
      const sep = 34 * scale;
      for (const dir of [-1, 1]) {
        const ex = w * 0.5 + dir * sep;
        const rx = 21 * scale;
        const ry = 15 * scale;

        ctx.save();
        // Sclera
        ctx.beginPath();
        ctx.ellipse(ex, cy, rx, ry, 0, 0, TWO_PI);
        ctx.fillStyle = isReal ? '#fafaf9' : '#cbd5e1';
        ctx.fill();
        ctx.clip();

        // Iris & Pupil
        const ix = ex + gx * rx * 0.44;
        const iy = cy + gy * ry * 0.36;
        const irisG = ctx.createRadialGradient(ix - 2, iy - 2, 1, ix, iy, 10 * scale);
        irisG.addColorStop(0, isReal ? '#38bdf8' : '#64748b');
        irisG.addColorStop(0.75, isReal ? '#1d4ed8' : '#334155');
        irisG.addColorStop(1, '#0f172a');
        ctx.beginPath();
        ctx.arc(ix, iy, 9.5 * scale, 0, TWO_PI);
        ctx.fillStyle = irisG;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ix, iy, 4.6 * scale, 0, TWO_PI);
        ctx.fillStyle = '#09090b';
        ctx.fill();

        // Wet specular catchlight
        ctx.beginPath();
        ctx.arc(ix - 3 * scale, iy - 3 * scale, 2.4 * scale, 0, TWO_PI);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Upper eyelid blink
        if (lidClose > 0.01) {
          ctx.fillStyle = '#1f2433';
          ctx.fillRect(ex - rx - 2, cy - ry - 2, rx * 2 + 4, (ry * 2 + 4) * lidClose);
        }
        ctx.restore();

        // Crisp lash contour
        ctx.strokeStyle = isReal ? '#f59e0b' : '#64748b';
        ctx.lineWidth = isReal ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.ellipse(ex, cy, rx, ry, 0, 0, TWO_PI);
        ctx.stroke();
      }
    };

    // Top main pair: Living Saccade eyes
    drawEyePair(h * 0.36, sacX, sacY, 1.0, blinkAmt, true);
    drawEditorialLabel(ctx, 'SACCADE · 1-2帧瞬跳思考', 14, 15, { accent: '#38bdf8', pill: true, fontSize: 8.5 });

    // Bottom comparison strip: Dead linear sliding eyes + step vs ramp waveform
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(16, h * 0.60);
    ctx.lineTo(w - 16, h * 0.60);
    ctx.stroke();

    drawEyePair(h * 0.74, linX, linY, 0.56, 0, false);
    if (!_cardMode) {
      ctx.font = '600 8px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(148,163,184,0.82)';
      ctx.textAlign = 'left';
      ctx.fillText('ROBOTIC GLIDE', 16, h * 0.74);
    }

    // Tiny step vs linear waveform chart on bottom right
    const wx = w - 92;
    const wy = h * 0.66;
    const ww = 76;
    const wh = 26;
    ctx.strokeStyle = 'rgba(148,163,184,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh - 4);
    ctx.lineTo(wx + ww * 0.5, wy + 4);
    ctx.lineTo(wx + ww, wy + wh - 4);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh - 4);
    ctx.lineTo(wx + ww * 0.08, wy + 4);
    ctx.lineTo(wx + ww * 0.5, wy + 4);
    ctx.lineTo(wx + ww * 0.58, wy + wh - 4);
    ctx.lineTo(wx + ww, wy + wh - 4);
    ctx.stroke();

    drawBadge(ctx, state.pointer.inside ? 'TRACKING POINTER' : 'SACCADE 瞬跳 vs 匀速滑行', w, h, true);
  },

  // 28. 转头借眨眼顺滑过渡 — 左右转头正中自然眨眼+微幅弧线压头，点击开关对比机械木偶
  'blink-on-head-turn': (ctx, w, h, t, state) => {
    const autoOn = Math.floor(t / 3.0) % 2 === 0;
    const blinkBridge = state.clickCount > 0 ? (state.clickCount % 2 === 1) : autoOn;

    drawStudioBg(ctx, w, h, '#191720', '#0e0d14', blinkBridge ? 'rgba(52,211,153,0.11)' : 'rgba(244,63,94,0.10)', 0.5, 0.48);

    // Head turn ping-pong with holds at left (-1) and right (+1)
    const raw = (t * 0.62) % 2;
    const leg = raw < 1 ? raw : 2 - raw;
    const turnU = smoothstep(0.18, 0.82, leg);
    const yaw = lerp(-1, 1, turnU); // -1 facing left, 0 center, +1 facing right

    // Eye lead: eyes dart slightly ahead of head turn when bridge is ON!
    const eyeLeadU = blinkBridge ? smoothstep(0.08, 0.65, leg) : turnU;
    const eyeYaw = lerp(-1, 1, eyeLeadU);

    // Mid-turn blink & subtle downward dipping nose arc when bridge is ON
    const midBell = Math.sin(turnU * PI);
    const blinkAmt = blinkBridge ? Math.pow(midBell, 1.5) : 0;
    const dipY = blinkBridge ? midBell * 12 : 0;

    const cx = w * 0.5;
    const cy = h * 0.48 + dipY;

    // Draw nose-tip trajectory guide line behind head
    ctx.strokeStyle = blinkBridge ? 'rgba(52,211,153,0.48)' : 'rgba(244,63,94,0.45)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const fu = i / 24;
      const nx = cx + lerp(-1, 1, fu) * 28;
      const ny = h * 0.48 + 4 + (blinkBridge ? Math.sin(fu * PI) * 12 : 0);
      if (i === 0) ctx.moveTo(nx, ny);
      else ctx.lineTo(nx, ny);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Neck & collar
    drawCapsuleBody(ctx, cx, cy + 28, cx, cy + 56, 12, 22, '#334155');

    // Head oval
    const hg = ctx.createRadialGradient(cx - 10, cy - 14, 4, cx, cy, 42);
    hg.addColorStop(0, '#fde2c4');
    hg.addColorStop(0.7, '#eab387');
    hg.addColorStop(1, '#9a5d3e');
    ctx.beginPath();
    ctx.ellipse(cx, cy, 31, 35, 0, 0, TWO_PI);
    ctx.fillStyle = hg;
    ctx.fill();

    // Stylized hair cap shifting subtly in 2.5D with yaw
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx - yaw * 4, cy - 11, 31.5, PI * 1.05, TWO_PI - 0.05);
    ctx.fill();

    // Facial features sliding across curved spherical head projection
    const faceX = cx + yaw * 20;
    const eyeSep = 11 * Math.cos(yaw * 0.65);

    for (const dir of [-1, 1]) {
      const ex = faceX + dir * eyeSep;
      const ey = cy - 4;
      const rx = 4.8 * (0.75 + 0.25 * Math.cos(yaw));
      const ry = Math.max(0.6, 5.4 * (1 - blinkAmt));
      if (blinkAmt > 0.72) {
        // Gentle closed curved smile-blink eyelash
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ex, ey + 1, rx, 0.15, PI - 0.15);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, ey, rx, ry, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex + (eyeYaw - yaw) * 4 + yaw * 1.5, ey, Math.min(2.3, ry * 0.7), 0, TWO_PI);
        ctx.fill();
      }
    }

    // Nose dot highlighting the dipping arc
    const noseX = cx + yaw * 28;
    const noseY = cy + 4;
    ctx.beginPath();
    ctx.arc(noseX, noseY, 3.6, 0, TWO_PI);
    ctx.fillStyle = blinkBridge ? '#34d399' : '#f43f5e';
    ctx.fill();

    // Subtle smile
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(faceX, cy + 12, 6, 0.2, PI - 0.2);
    ctx.stroke();

    drawEditorialLabel(ctx, blinkBridge ? 'BLINK BRIDGE ON · 中程眨眼压弧' : 'NO BLINK · 机械直转木偶', 14, 15, {
      accent: blinkBridge ? '#34d399' : '#f43f5e',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, blinkBridge ? 'ARC + BLINK · 点击关闭对比' : 'FLAT TURN · 点击开启眨眼', w, h, true);
  },

  // 29. 口型同步与提前两帧 — 音轨波形驱动 A/O/M/F/E 口型跳跃，滑杆调节提前 -2F..+3F
  'lip-sync-viseme': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#141720', '#0b0d13', 'rgba(251,191,36,0.10)', 0.5, 0.38);

    // Lead offset in frames at 24fps (-2F late to +3F early; +2F is the golden industry sweet spot!)
    const leadFrames = state.pointer.inside
      ? Math.round(lerp(-2, 3, clamp((state.pointer.x - 0.08) / 0.84, 0, 1)))
      : 2;

    const seq = [
      { v: 'M', amp: 0.12 },
      { v: 'A', amp: 0.92 },
      { v: 'F', amp: 0.42 },
      { v: 'O', amp: 0.84 },
      { v: 'E', amp: 0.68 },
      { v: 'M', amp: 0.10 },
      { v: 'O', amp: 0.78 },
      { v: 'A', amp: 0.95 },
    ];
    const stepDur = 0.34;
    const tMouth = t + leadFrames / 24;
    const visIdx = ((Math.floor(tMouth / stepDur) % seq.length) + seq.length) % seq.length;
    const curVis = seq[visIdx].v;

    // Upper portrait face with crisp cartoon viseme mouth
    const cx = w * 0.5;
    const cy = h * 0.37;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 38, 0, 0, TWO_PI);
    ctx.fillStyle = '#f5cba7';
    ctx.fill();

    // Eyes
    for (const dir of [-1, 1]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + dir * 12, cy - 10, 4.8, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx + dir * 12, cy - 10, 2.2, 0, TWO_PI);
      ctx.fill();
    }

    // Viseme-specific mouth geometry (A / O / M / F / E)
    const my = cy + 12;
    ctx.save();
    ctx.translate(cx, my);
    if (curVis === 'M') {
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.quadraticCurveTo(0, 2, 12, 0);
      ctx.stroke();
    } else if (curVis === 'O') {
      ctx.fillStyle = '#4c0519';
      ctx.beginPath();
      ctx.ellipse(0, 2, 8.5, 10.5, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (curVis === 'F') {
      // Upper teeth biting lower lip!
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, -10, -3, 20, 4.5, 1.5);
      ctx.fill();
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-12, 3);
      ctx.quadraticCurveTo(0, 5, 12, 3);
      ctx.stroke();
    } else if (curVis === 'E') {
      roundRect(ctx, -14, -5, 28, 10, 5);
      ctx.fillStyle = '#4c0519';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-11, -4, 22, 3.2);
      ctx.fillRect(-10, 1.8, 20, 2.5);
    } else {
      // 'A' wide open expressive vowel
      ctx.fillStyle = '#4c0519';
      ctx.beginPath();
      ctx.ellipse(0, 3, 14, 11.5, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, -10, -7, 20, 4.2, 1.5);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, 10, 8, 4.5, 0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // Active Viseme pill on right
    if (!_cardMode) {
      const allVis = ['A', 'O', 'M', 'F', 'E'];
      allVis.forEach((v, idx) => {
        const vx = w - 26;
        const vy = 22 + idx * 17;
        const on = v === curVis;
        roundRect(ctx, vx - 9, vy - 7, 18, 14, 3);
        ctx.fillStyle = on ? '#fbbf24' : 'rgba(255,255,255,0.08)';
        ctx.fill();
        ctx.font = '700 8.5px ui-monospace, monospace';
        ctx.fillStyle = on ? '#18181b' : 'rgba(245,242,235,0.55)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(v, vx, vy + 0.5);
      });
    }

    // Bottom scrolling audio waveform & audio vs mouth lead playheads
    const wx = 18;
    const wy = h * 0.67;
    const ww = w - 36;
    const wh = 34;
    drawWaveform(ctx, wx, wy, ww, wh, (u) => {
      const sampleT = t + (u - 0.5) * 1.4;
      const sIdx = ((Math.floor(sampleT / stepDur) % seq.length) + seq.length) % seq.length;
      const local = ((sampleT % stepDur) + stepDur) % stepDur / stepDur;
      const env = Math.sin(local * PI) * seq[sIdx].amp;
      return Math.sin(sampleT * 52) * env * 0.85;
    }, { color: '#38bdf8', lineWidth: 1.6, fillAlpha: 0.2, samples: 120 });

    // Audio playhead (center cyan) vs Mouth Viseme playhead (shifted by leadFrames in amber!)
    const audioX = wx + ww * 0.5;
    const mouthX = audioX + (leadFrames / 24) * (ww / 1.4);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(audioX, wy);
    ctx.lineTo(audioX, wy + wh);
    ctx.stroke();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mouthX, wy - 4);
    ctx.lineTo(mouthX, wy + wh + 2);
    ctx.stroke();

    const leadTxt = leadFrames > 0 ? `+${leadFrames}F 提前 (自然)` : leadFrames === 0 ? '0F 齐平 (显滞)' : `${leadFrames}F 滞后`;
    drawEditorialLabel(ctx, `VISEME [${curVis}] · ${leadTxt}`, 14, 15, {
      accent: leadFrames === 2 || leadFrames === 1 ? '#34d399' : '#fbbf24',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, `AUDIO LEAD ${leadFrames >= 0 ? '+' : ''}${leadFrames}F`, w, h, true);
  },

  // 30. 部位领动性格暗示 — 切换鼻尖领路(好奇) / 胸膛领路(傲慢) / 骨盆领路(慵懒)
  'leading-with-head-hips': (ctx, w, h, t, state) => {
    const mode = state.clickCount > 0 ? (state.clickCount % 3) : (Math.floor(t / 2.6) % 3);
    const presets = [
      { id: 'HEAD', zh: '鼻尖领路 · 好奇侦探', col: '#38bdf8', headOff: 22, chestOff: 4, hipOff: -8, stride: 22, speed: 1.35 },
      { id: 'CHEST', zh: '胸膛领路 · 傲慢自信', col: '#fbbf24', headOff: -2, chestOff: 18, hipOff: -6, stride: 26, speed: 1.05 },
      { id: 'HIPS', zh: '骨盆领路 · 慵懒老炮', col: '#c084fc', headOff: -14, chestOff: -6, hipOff: 18, stride: 24, speed: 0.82 },
    ];
    const p = presets[mode];

    drawStudioBg(ctx, w, h, '#161620', '#0c0c12', 'rgba(255,255,255,0.06)', 0.52, 0.5);

    const groundY = h * 0.78;
    const cx = w * 0.48;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(16, groundY);
    ctx.lineTo(w - 16, groundY);
    ctx.stroke();

    const cyc = (t * p.speed) % 1;
    const bob = -Math.sin(cyc * TWO_PI * 2) * 5.5;
    const hipX = cx + p.hipOff;
    const hipY = groundY - 44 + bob;
    const chestX = cx + p.chestOff;
    const chestY = hipY - 30;
    const headX = cx + p.headOff;
    const headY = chestY - 22;

    // Legs via 2-bone IK
    const walkFoot = (u) => {
      if (u < 0.5) return { x: cx + lerp(p.stride, -p.stride, u * 2), y: groundY - 2 };
      const k = (u - 0.5) * 2;
      return { x: cx + lerp(-p.stride, p.stride, k), y: groundY - 2 - Math.sin(k * PI) * 14 };
    };
    const f1 = walkFoot(cyc);
    const f2 = walkFoot((cyc + 0.5) % 1);
    const ik2 = solve2BoneIK(hipX, hipY, f2.x, f2.y, 24, 24, -1);
    const ik1 = solve2BoneIK(hipX, hipY, f1.x, f1.y, 24, 24, -1);

    drawLimb(ctx, hipX, hipY, ik2.jx, ik2.jy, 5.5, 4.4, '#334155');
    drawLimb(ctx, ik2.jx, ik2.jy, f2.x, f2.y, 4.4, 3.6, '#334155');

    // Torso connecting hip to chest (visibly tilts according to leading center!)
    drawCapsuleBody(ctx, chestX, chestY, hipX, hipY, 11.5, 10, '#475569', 'rgba(255,255,255,0.22)');

    // Front leg
    drawLimb(ctx, hipX, hipY, ik1.jx, ik1.jy, 6, 4.8, '#64748b');
    drawLimb(ctx, ik1.jx, ik1.jy, f1.x, f1.y, 4.8, 3.8, '#94a3b8');

    // Neck + Head
    drawLimb(ctx, chestX, chestY - 4, headX, headY + 6, 4.5, 4, '#f3c69f');
    ctx.beginPath();
    ctx.arc(headX, headY, 11, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();
    // Nose pointer
    ctx.beginPath();
    ctx.arc(headX + 11, headY + 1, 2.5, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();

    // Swinging arm
    const armS = Math.cos(cyc * TWO_PI) * 18;
    drawLimb(ctx, chestX, chestY + 4, chestX + armS, chestY + 28, 4.5, 3.4, '#cbd5e1');

    // Glowing Leading Center pulling tether ring + forward arrow!
    const leadPt = mode === 0
      ? { x: headX + 13, y: headY + 1 }
      : mode === 1
        ? { x: chestX + 10, y: chestY + 4 }
        : { x: hipX + 10, y: hipY };

    ctx.save();
    ctx.shadowColor = p.col;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = p.col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(leadPt.x, leadPt.y, 8 + Math.sin(t * 7) * 1.5, 0, TWO_PI);
    ctx.stroke();

    // Pulling string & forward arrow
    ctx.beginPath();
    ctx.moveTo(leadPt.x + 9, leadPt.y);
    ctx.lineTo(leadPt.x + 42, leadPt.y);
    ctx.stroke();
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.moveTo(leadPt.x + 48, leadPt.y);
    ctx.lineTo(leadPt.x + 38, leadPt.y - 4.5);
    ctx.lineTo(leadPt.x + 38, leadPt.y + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawEditorialLabel(ctx, p.zh, 14, 15, { accent: p.col, pill: true, fontSize: 8.5 });
    drawBadge(ctx, `LEAD: ${p.id} · 点击切换性格`, w, h, true);
  },

  // 31. 待机微呼吸生命感 — 胸腔起伏、双肩滞后微沉微扬、手指衣摆微动 + 心率滑杆
  'breathing-idle-loop': (ctx, w, h, t, state) => {
    const rateFrac = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.35 + 0.32 * Math.sin(t * 0.7);
    const bpm = Math.round(lerp(56, 144, rateFrac));
    const breathHz = lerp(0.32, 1.35, rateFrac);
    const amp = lerp(1.0, 2.2, rateFrac);

    drawStudioBg(ctx, w, h, '#141a1d', '#0b0e11', `rgba(45,212,191,${(0.08 + rateFrac * 0.10).toFixed(2)})`, 0.5, 0.45);

    // Phase-staggered respiratory wave: Chest leads -> Shoulders lag 0.45rad -> Hands/hem lag 1.1rad!
    const omega = t * TWO_PI * breathHz;
    const chestBreath = Math.sin(omega) * amp;
    const shBreath = Math.sin(omega - 0.55) * amp;
    const handBreath = Math.sin(omega - 1.25) * amp;

    const cx = w * 0.5;
    const baseY = h * 0.72;

    // Expanding luminous lung aura rings behind chest
    const chestY = baseY - 46 - chestBreath * 1.4;
    for (let r = 0; r < 2; r++) {
      ctx.strokeStyle = `rgba(45,212,191,${(0.28 - r * 0.10).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, chestY, 24 + chestBreath * 3.5 + r * 12, 18 + chestBreath * 2.5 + r * 9, 0, 0, TWO_PI);
      ctx.stroke();
    }

    // Gentle swaying tunic hem (delayed phase)
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(cx - 16 - chestBreath * 0.8, chestY - 8);
    ctx.lineTo(cx + 16 + chestBreath * 0.8, chestY - 8);
    ctx.lineTo(cx + 21 + handBreath * 1.4, baseY + 6);
    ctx.lineTo(cx - 21 - handBreath * 1.4, baseY + 6);
    ctx.closePath();
    ctx.fill();

    // Expanding/contracting chest highlight
    ctx.beginPath();
    ctx.ellipse(cx, chestY + 2, 14 + chestBreath * 1.6, 13 + chestBreath * 1.1, 0, 0, TWO_PI);
    ctx.fillStyle = 'rgba(94,234,212,0.22)';
    ctx.fill();

    // Shoulders & relaxed dangling arms with lagged breathing motion
    for (const dir of [-1, 1]) {
      const shX = cx + dir * (17 + chestBreath * 0.8);
      const shY = chestY - 6 - shBreath * 2.2;
      const elbX = cx + dir * (25 + shBreath * 1.1);
      const elbY = shY + 22;
      const hndX = cx + dir * (23 + handBreath * 1.8);
      const hndY = elbY + 20 - handBreath * 1.4;
      drawLimb(ctx, shX, shY, elbX, elbY, 5.2, 4.2, '#14b8a6');
      drawLimb(ctx, elbX, elbY, hndX, hndY, 4.2, 3.2, '#f3c69f');
    }

    // Head subtly nods down slightly on inhale lift
    ctx.beginPath();
    ctx.arc(cx, chestY - 26 - shBreath * 0.8, 12.5, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();
    // Calm eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx - 4.2, chestY - 27 - shBreath * 0.8, 1.6, 0, TWO_PI);
    ctx.arc(cx + 4.2, chestY - 27 - shBreath * 0.8, 1.6, 0, TWO_PI);
    ctx.fill();

    // Bottom real-time breath rhythm waveform
    drawWaveform(ctx, 20, h - 42, w - 40, 18, (u) => {
      return Math.sin(omega - (1 - u) * TWO_PI * 1.8) * (0.45 + rateFrac * 0.45);
    }, { color: rateFrac > 0.65 ? '#fb7185' : '#2dd4bf', lineWidth: 1.6, fillAlpha: 0.16, samples: 80 });

    drawEditorialLabel(ctx, rateFrac < 0.45 ? `CALM IDLE · ${bpm} BPM 平静深息` : `PANTING · ${bpm} BPM 急促喘息`, 14, 15, {
      accent: rateFrac > 0.65 ? '#fb7185' : '#2dd4bf',
      pill: true,
      fontSize: 8.5,
    });
    drawSliderBar(ctx, w * 0.36, h - 17, w * 0.58, rateFrac, '平静', '急喘', rateFrac > 0.65 ? '#fb7185' : '#2dd4bf', true);
    drawBadge(ctx, `${bpm} BPM`, w, h, true);
  },

  // 32. 表情先收后放张力 — 左平缓直张嘴 vs 右先向鼻尖紧缩 3 帧再猛然绽放
  'facial-squash-anticipation': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#1c1620', '#100c14', 'rgba(251,191,36,0.10)', 0.72, 0.48);

    // Cycle: 0..0.22 neutral, 0.22..0.42 SQUASH-ANTICIPATION (right only), 0.42..0.82 EXPAND BURST, 0.82..1.0 settle
    const cyc = (t * 0.56 + state.clickCount * 0.2) % 1;
    let expandL = 0;
    let factorR = 0; // <0 compressed toward nose, >0 explosive burst!
    if (cyc < 0.22) {
      expandL = 0;
      factorR = 0;
    } else if (cyc < 0.42) {
      const u = (cyc - 0.22) / 0.20;
      expandL = easeInOutCubic(u) * 0.45;
      factorR = -Math.sin(u * PI * 0.5); // Tight inward facial squash!
    } else if (cyc < 0.82) {
      const u = (cyc - 0.42) / 0.40;
      expandL = lerp(0.45, 0.85, easeOutCubic(clamp(u * 1.4)));
      factorR = lerp(-1, 1.18, easeOutBack(clamp(u * 2.2), 1.6));
    } else {
      const u = (cyc - 0.82) / 0.18;
      expandL = lerp(0.85, 0, easeInOutCubic(u));
      factorR = lerp(1.0, 0, easeInOutCubic(u));
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 16);
    ctx.lineTo(w * 0.5, h - 30);
    ctx.stroke();

    const drawExpressiveFace = (cx, fVal, isRich) => {
      const cy = h * 0.52;
      const sx = fVal < 0 ? 1 + Math.abs(fVal) * 0.16 : 1 - fVal * 0.08;
      const sy = fVal < 0 ? 1 - Math.abs(fVal) * 0.18 : 1 + fVal * 0.15;

      // Inward squash arrows or outward burst rays on right face
      if (isRich && Math.abs(fVal) > 0.25) {
        ctx.save();
        ctx.strokeStyle = fVal < 0 ? '#38bdf8' : '#fde047';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TWO_PI;
          const r1 = fVal < 0 ? 54 : 44;
          const r2 = fVal < 0 ? 40 : 60;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);

      // Head
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, TWO_PI);
      ctx.fillStyle = isRich ? '#fbd3ad' : '#cbd5e1';
      ctx.fill();

      // Pinch scale pulls all facial features toward nose center when fVal < 0, expands when fVal > 0!
      const pinch = fVal < 0 ? (1 + fVal * 0.42) : (1 + fVal * 0.22);

      // Eyebrows
      for (const dir of [-1, 1]) {
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        const bx = dir * 12 * pinch;
        const by = -14 * pinch - fVal * 4;
        ctx.beginPath();
        ctx.moveTo(bx - 6, by + (fVal < 0 ? dir * -3 : dir * 1.5));
        ctx.lineTo(bx + 6, by + (fVal < 0 ? dir * 3 : dir * -1.5));
        ctx.stroke();

        // Eyes: squeezed tight ">" "<" on compression, sparkling wide open on expansion!
        const ex = dir * 11 * pinch;
        const ey = -4 * pinch;
        if (fVal < -0.35) {
          ctx.beginPath();
          ctx.moveTo(ex - dir * 4, ey - 3);
          ctx.lineTo(ex + dir * 3, ey);
          ctx.lineTo(ex - dir * 4, ey + 3);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, ey, 4.8 + Math.max(0, fVal) * 2.2, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(ex, ey, 2.2, 0, TWO_PI);
          ctx.fill();
        }
      }

      // Nose anchor dot
      ctx.beginPath();
      ctx.arc(0, 1, 2.5, 0, TWO_PI);
      ctx.fillStyle = '#d97706';
      ctx.fill();

      // Mouth: puckered tiny on compression, huge joyful wide laugh on expansion!
      const my = 12 * pinch;
      if (fVal < -0.2) {
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-6, my);
        ctx.quadraticCurveTo(0, my - 3, 6, my);
        ctx.stroke();
      } else {
        const openH = 2.5 + Math.max(0, fVal) * 14;
        const openW = 10 + Math.max(0, fVal) * 8;
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(0, my + openH * 0.25, openW, openH * 0.65, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.ellipse(0, my + openH * 0.55, openW * 0.55, openH * 0.3, 0, 0, TWO_PI);
        ctx.fill();
      }

      ctx.restore();

      drawEditorialLabel(ctx, isRich ? (fVal < -0.2 ? '1. SQUASH 先紧缩' : '2. BURST 猛绽放!') : 'FLAT · 平淡直张嘴', cx - 44, 15, {
        accent: isRich ? (fVal < -0.2 ? '#38bdf8' : '#fbbf24') : '#94a3b8',
        fontSize: 8,
      });
    };

    drawExpressiveFace(w * 0.25, expandL, false);
    drawExpressiveFace(w * 0.75, factorR, true);

    drawBadge(ctx, factorR < -0.2 ? 'COMPRESS 蓄力紧缩' : 'EXPAND 感染力绽放', w, h, true);
  },

  // 33. 手势重音情绪标点 — 手腕先扬起预备、在关键词重音果断下切定格并微松手指
  'hand-gesture-punctuation': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#151822', '#0b0d14', 'rgba(251,191,36,0.10)', 0.56, 0.45);

    // 3-beat dialogue phrase: [PREP -> STROKE! -> HOLD]
    const cyc = (t * 0.68 + state.clickCount * 0.35) % 1;
    let phase = 'PREP';
    let wx, wy, rot, fingerSpread = 0;
    const baseX = w * 0.44;
    const baseY = h * 0.56;

    if (cyc < 0.32) {
      // Preparation: wrist lifts up gracefully along cyan anticipation arc
      phase = 'PREP 扬腕预备';
      const u = easeInOutCubic(cyc / 0.32);
      wx = lerp(baseX, baseX + 18, u);
      wy = lerp(baseY + 8, baseY - 38, u);
      rot = lerp(0.2, -0.55, u);
      fingerSpread = 0.25;
    } else if (cyc < 0.48) {
      // Stroke: decisive crisp downward chop hitting exact accent beat!
      phase = 'STROKE! 重音下切';
      const u = easeOutBack((cyc - 0.32) / 0.16, 1.35);
      wx = lerp(baseX + 18, baseX + 54, u);
      wy = lerp(baseY - 38, baseY + 12, u);
      rot = lerp(-0.55, 0.36, u);
      fingerSpread = lerp(0.25, 0.95, u);
    } else {
      // Hold & micro finger settle cushion
      phase = 'HOLD 定格微松';
      const u = (cyc - 0.48) / 0.52;
      const settle = Math.sin(u * PI * 2) * Math.exp(-u * 4) * 3.5;
      wx = baseX + 54 + u * 3;
      wy = baseY + 12 + settle;
      rot = 0.36 - u * 0.14;
      fingerSpread = lerp(0.95, 0.55, easeOutCubic(u));
    }

    // Speaker silhouette on left
    drawCapsuleBody(ctx, w * 0.24, h * 0.54, w * 0.22, h * 0.86, 16, 19, '#2b3448');
    ctx.beginPath();
    ctx.arc(w * 0.24, h * 0.36, 14, 0, TWO_PI);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();

    // Conductor-baton trajectory arc (cyan prep -> gold accent strike!)
    ctx.strokeStyle = 'rgba(56,189,248,0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY + 8);
    ctx.quadraticCurveTo(baseX - 2, baseY - 24, baseX + 18, baseY - 38);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(251,191,36,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(baseX + 18, baseY - 38);
    ctx.quadraticCurveTo(baseX + 56, baseY - 22, baseX + 54, baseY + 12);
    ctx.stroke();

    // Accent hit diamond & ripple right at stroke peak
    if (cyc >= 0.42 && cyc < 0.72) {
      const rp = (cyc - 0.42) / 0.30;
      ctx.strokeStyle = `rgba(253,224,71,${(1 - rp).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(baseX + 58, baseY + 14, 8 + rp * 24, 0, TWO_PI);
      ctx.stroke();
    }

    // Forearm + expressive articulating hand
    const ik = solve2BoneIK(w * 0.28, h * 0.55, wx, wy, 48, 44, 1);
    drawLimb(ctx, w * 0.28, h * 0.55, ik.jx, ik.jy, 6.2, 4.8, '#3b82f6');
    drawLimb(ctx, ik.jx, ik.jy, wx, wy, 4.8, 3.8, '#f3c69f');

    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(rot);
    // Palm
    roundRect(ctx, -4, -6, 14, 12, 5);
    ctx.fillStyle = '#f3c69f';
    ctx.fill();
    // 4 fanning fingers with micro-settle release
    for (let f = 0; f < 4; f++) {
      const fang = (-0.25 + f * 0.18) * (0.4 + fingerSpread * 0.7);
      const flen = f === 1 ? 15 : 13;
      drawLimb(ctx, 8, -3 + f * 2.2, 8 + Math.cos(fang) * flen, -3 + f * 2.2 + Math.sin(fang) * flen, 2, 1.4, '#f3c69f');
    }
    ctx.restore();

    // Bottom speech emphasis punctuation ruler
    const words = [
      { txt: '听着，', u: 0.16, big: false },
      { txt: '这才是重点！', u: 0.46, big: true },
      { txt: '明白吗？', u: 0.78, big: false },
    ];
    const rx = 20;
    const rw = w - 40;
    const ry = h - 28;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + rw, ry);
    ctx.stroke();

    words.forEach((wd) => {
      const px = rx + wd.u * rw;
      const active = Math.abs(cyc - wd.u) < 0.14;
      ctx.beginPath();
      ctx.arc(px, ry, wd.big ? 4.5 : 2.8, 0, TWO_PI);
      ctx.fillStyle = wd.big ? '#fbbf24' : '#38bdf8';
      ctx.fill();
      if (!_cardMode) {
        ctx.font = `${wd.big ? '700 9px' : '500 8px'} system-ui, sans-serif`;
        ctx.fillStyle = active ? '#fef08a' : 'rgba(245,242,235,0.62)';
        ctx.textAlign = 'center';
        ctx.fillText(wd.txt, px, ry - 9);
      }
    });

    // Playhead dot
    ctx.beginPath();
    ctx.arc(rx + cyc * rw, ry, 3.2, 0, TWO_PI);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    drawEditorialLabel(ctx, phase, 14, 15, {
      accent: phase.startsWith('STROKE') ? '#fbbf24' : '#38bdf8',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, 'PREP → STROKE! → HOLD', w, h, true);
  },

  // 34. 二次回眸惊觉反应 — 瞥见异象后转回半秒才反应过来猛然甩回瞪大双眼 + 黄金三拍
  'double-take-reaction': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#191724', '#0e0c16', 'rgba(168,85,247,0.11)', 0.76, 0.42);

    // 3.6s comedic 3-beat loop (clickable to jump-replay)
    const lt = (t + state.clickCount * 1.1) % 3.6;
    let beat = 1;
    let lookRight = 0; // 0 = forward/left casual, 1 = looking right at anomaly
    let shock = 0;
    let smear = false;
    let blink = false;

    if (lt < 0.85) {
      // Beat 1: Casual glance at the weird glowing UFO
      beat = 1;
      lookRight = smoothstep(0.15, 0.45, lt);
    } else if (lt < 1.85) {
      // Beat 2: Turns casually back... blinks... 0.5s delayed brain processing!
      beat = 2;
      lookRight = 1 - smoothstep(0.85, 1.15, lt);
      blink = lt > 1.38 && lt < 1.54;
    } else if (lt < 2.02) {
      // Snap whip back with smear frame!
      beat = 3;
      lookRight = 1;
      smear = true;
      shock = 0.7;
    } else {
      // Beat 3: Explosive Double Take shock + hat pop + popping eyes!
      beat = 3;
      lookRight = 1;
      const su = clamp((lt - 2.02) / 0.35, 0, 1);
      shock = easeOutBack(su, 1.8);
    }

    // Floating absurd glowing alien UFO on the right
    const ufoX = w * 0.78;
    const ufoY = h * 0.42 + Math.sin(t * 4.5) * 6;
    ctx.save();
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(ufoX, ufoY - 5, 11, PI, 0);
    ctx.fill();
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.ellipse(ufoX, ufoY, 22, 7.5, 0, 0, TWO_PI);
    ctx.fill();
    // Tractor beam shimmer
    ctx.fillStyle = 'rgba(52,211,153,0.16)';
    ctx.beginPath();
    ctx.moveTo(ufoX - 10, ufoY + 6);
    ctx.lineTo(ufoX + 10, ufoY + 6);
    ctx.lineTo(ufoX + 24, h * 0.82);
    ctx.lineTo(ufoX - 24, h * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Character on the left performing the Double Take
    const cx = w * 0.32 - shock * 8;
    const cy = h * 0.56;
    drawCapsuleBody(ctx, cx, cy + 8, cx - 2, cy + 46, 15, 18, '#3b82f6');

    if (smear) {
      // High-speed whip smear between Beat 2 and Beat 3
      ctx.fillStyle = 'rgba(245,203,167,0.82)';
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy - 14, 34, 14, -0.1, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.save();
      ctx.translate(cx + shock * 4, cy - 14 - shock * 5);
      ctx.rotate(-shock * 0.16);
      // Head
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, TWO_PI);
      ctx.fillStyle = '#f5cba7';
      ctx.fill();

      // Eyes shift toward UFO on lookRight, pop HUGE on Beat 3!
      const eyeBaseX = lerp(-6, 10, lookRight);
      const eyeR = 4.2 + shock * 5.2;
      for (const off of [-5, 5]) {
        const ex = eyeBaseX + off * 0.85;
        const ey = -4;
        if (blink) {
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ex - 4, ey);
          ctx.lineTo(ex + 4, ey);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, ey, eyeR, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(ex + lookRight * 1.5, ey, Math.max(1.4, 2.2 - shock * 0.7), 0, TWO_PI);
          ctx.fill();
        }
      }

      // Mouth: flat casual -> shocked O scream!
      if (shock > 0.2) {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(eyeBaseX * 0.7, 9, 5 + shock * 4, 4 + shock * 7, 0, 0, TWO_PI);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(eyeBaseX - 4, 8);
        ctx.lineTo(eyeBaseX + 4, 8);
        ctx.stroke();
      }

      // Hat popping into midair on Beat 3!
      ctx.save();
      ctx.translate(-shock * 4, -18 - shock * 20);
      ctx.rotate(-shock * 0.35);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(0, 2, 20, 4, 0, 0, TWO_PI);
      ctx.fill();
      roundRect(ctx, -11, -10, 22, 12, [6, 6, 2, 2]);
      ctx.fillStyle = '#d97706';
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // Exclamation mark burst on Beat 3, "..." thinking dots on Beat 2 (safe top margin)
      if (beat === 3) {
        ctx.font = '900 20px system-ui, sans-serif';
        ctx.fillStyle = '#fb7185';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('!!', cx + 30, Math.max(24, cy - 58 - shock * 4));
      } else if (beat === 2 && lt > 1.2) {
        ctx.font = '700 13px ui-monospace, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('...?', cx - 22, Math.max(24, cy - 52));
      }
    }

    // Bottom 3-beat status strip (cleanly right of badge)
    if (!_cardMode) {
      const bLabels = ['① 初瞥', '② 回神', '③ 惊觉!'];
      const stripX = 112;
      const segW = (w - stripX - 12) / 3;
      bLabels.forEach((lbl, i) => {
        const bx = stripX + i * segW;
        const on = beat === i + 1;
        roundRect(ctx, bx + 1.5, h - 28, segW - 3, 16, 4);
        ctx.fillStyle = on ? (i === 2 ? '#f43f5e' : '#fbbf24') : 'rgba(255,255,255,0.08)';
        ctx.fill();
        ctx.font = '700 8px system-ui, sans-serif';
        ctx.fillStyle = on ? '#18181b' : 'rgba(245,242,235,0.6)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, bx + segW * 0.5, h - 20);
      });
    }

    drawEditorialLabel(ctx, `BEAT ${beat}/3 · DOUBLE TAKE`, 14, 15, {
      accent: beat === 3 ? '#f43f5e' : '#fbbf24',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, '点击重播三拍', w, h, true);
  },

  // 35. 背景全动画空间狂飙 — 逐帧手绘扭曲旋转街道、云海与建筑透视狂飙 + 点击开关透视网格
  'sakuga-background-animation': (ctx, w, h, t, state) => {
    const showGrid = state.clickCount % 2 === 0;
    // Dynamic rolling camera vanishing point + Dutch tilt roll!
    const vpX = state.pointer.inside
      ? clamp(state.pointer.x, 0.2, 0.8) * w
      : w * (0.5 + 0.16 * Math.sin(t * 1.45));
    const vpY = state.pointer.inside
      ? clamp(state.pointer.y, 0.22, 0.72) * h
      : h * (0.44 + 0.12 * Math.cos(t * 1.9));
    const roll = Math.sin(t * 1.35) * 0.24;

    // Dramatic sunset-to-indigo sakuga sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.5, '#312e81');
    sky.addColorStop(0.85, '#be185d');
    sky.addColorStop(1, '#f97316');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(vpX, vpY);
    ctx.rotate(roll);

    // Sweeping animated cloud streaks radiating outward from dynamic vanishing point
    for (let c = 0; c < 12; c++) {
      const a = (c / 12) * TWO_PI + t * 0.35;
      const dist = ((t * 130 + c * 31) % 180) + 18;
      ctx.strokeStyle = 'rgba(253,186,116,0.34)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * dist, Math.sin(a) * dist * 0.65);
      ctx.lineTo(Math.cos(a) * (dist + 38), Math.sin(a) * (dist + 38) * 0.65);
      ctx.stroke();
    }

    // Hand-drawn rushing 3D skyscraper canyon tumbling past camera!
    const rings = 9;
    const speed = (t * 2.8) % 1;
    for (let r = rings - 1; r >= 0; r--) {
      const z = (r + (1 - speed)) / rings; // 0 = near camera, 1 = far vanishing point
      const scale = 1 / (0.14 + z * 2.2);
      const halfRoad = 36 * scale;
      const bldH = 88 * scale;
      const bldW = 42 * scale;
      const alpha = clamp(1.1 - z, 0.15, 1);

      for (const side of [-1, 1]) {
        const bx = side * halfRoad;
        const topY = -bldH * (0.65 + hash2D(r, side + 2, 7) * 0.45);
        const botY = 42 * scale;
        const outerX = bx + side * bldW;

        // Facade polygon with slight dynamic fisheye curve feel
        ctx.fillStyle = side < 0
          ? `rgba(${Math.round(lerp(24, 56, z))},${Math.round(lerp(26, 42, z))},${Math.round(lerp(48, 86, z))},${alpha.toFixed(2)})`
          : `rgba(${Math.round(lerp(36, 72, z))},${Math.round(lerp(22, 34, z))},${Math.round(lerp(56, 84, z))},${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(bx, topY);
        ctx.lineTo(outerX, topY * 1.12);
        ctx.lineTo(outerX, botY * 1.08);
        ctx.lineTo(bx, botY);
        ctx.closePath();
        ctx.fill();

        // Neon window strips rushing past
        ctx.strokeStyle = side < 0 ? `rgba(56,189,248,${(alpha * 0.72).toFixed(2)})` : `rgba(251,113,133,${(alpha * 0.72).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.8, 1.8 * scale * 0.35);
        ctx.stroke();
      }
    }

    // Optional cyan dynamic 3D perspective wireframe grid (revealing the sakuga secret!)
    if (showGrid) {
      ctx.strokeStyle = 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TWO_PI;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * w, Math.sin(a) * w);
        ctx.stroke();
      }
      for (let k = 1; k <= 5; k++) {
        const rad = ((k * 36 + t * 90) % 180);
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 1.3, rad * 0.9, 0, 0, TWO_PI);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Central dashing sakuga hero silhouette & wind scarf cutting through the canyon
    const hx = w * 0.5 + Math.cos(t * 3.1) * 14;
    const hy = h * 0.56 + Math.sin(t * 4.2) * 8;
    // Fluttering scarf
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy - 8);
    ctx.quadraticCurveTo(hx - 24, hy - 14 + Math.sin(t * 22) * 8, hx - 46, hy - 2 + Math.cos(t * 19) * 9);
    ctx.stroke();
    // Hero body
    drawCapsuleBody(ctx, hx + 6, hy - 12, hx - 6, hy + 8, 8, 7, '#09090b', '#fef08a');
    ctx.beginPath();
    ctx.arc(hx + 10, hy - 18, 7.5, 0, TWO_PI);
    ctx.fillStyle = '#09090b';
    ctx.fill();

    drawEditorialLabel(ctx, showGrid ? 'BG ANIM · 透视网格显影' : 'SAKUGA BG · 空间狂飙', 14, 15, {
      accent: '#38bdf8',
      pill: true,
      fontSize: 8.5,
    });
    drawBadge(ctx, showGrid ? 'GRID ON · 点击开关透视网' : 'GRID OFF · 点击显影网格', w, h, true);
  },

  // 36. 多节链摆延迟传递 — 五节串联链摆随鼠标摇曳 + 底部五条错开相位的正弦角度波形
  'pendulum-chain-physics': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#12151f', '#0a0c12', 'rgba(56,189,248,0.10)', 0.5, 0.34);

    const N = 5;
    const cols = ['#38bdf8', '#2dd4bf', '#a3e635', '#fbbf24', '#fb7185'];
    const segLen = Math.min(w, h) * 0.115;

    // Driver X oscillation (or pointer-driven)
    const freq = 2.6;
    const rootX = state.pointer.inside
      ? lerp(w * 0.22, w * 0.78, clamp(state.pointer.x, 0, 1))
      : w * (0.5 + 0.22 * Math.sin(t * freq));
    const rootY = 24;

    // Top slide rail
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.18, rootY);
    ctx.lineTo(w * 0.82, rootY);
    ctx.stroke();

    // Compute phase-lagged angles for each of the 5 chain joints
    const driveBias = state.pointer.inside ? (state.pointer.x - 0.5) * 1.4 : 0;
    const angles = [];
    for (let i = 0; i < N; i++) {
      const lag = i * 0.55;
      const amp = 0.28 + i * 0.11;
      const ang = Math.sin(t * freq - lag) * amp + driveBias * (0.25 + i * 0.12) * Math.cos(lag * 0.5);
      angles.push(ang);
    }

    // Draw 5-link pendulum chain hanging from root slider
    let px = rootX;
    let py = rootY;
    for (let i = 0; i < N; i++) {
      const nx = px + Math.sin(angles[i]) * segLen;
      const ny = py + Math.cos(angles[i]) * segLen;
      drawLimb(ctx, px, py, nx, ny, 5.2 - i * 0.5, 4.4 - i * 0.45, cols[i]);
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, TWO_PI);
      ctx.fillStyle = '#fafaf9';
      ctx.fill();
      px = nx;
      py = ny;
    }
    // Tip orb
    ctx.beginPath();
    ctx.arc(px, py, 4.8, 0, TWO_PI);
    ctx.fillStyle = cols[N - 1];
    ctx.fill();

    // Driver carriage block on top rail
    roundRect(ctx, rootX - 9, rootY - 5, 18, 10, 3);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    // Bottom real-time oscilloscope: 5 phase-shifted sine waves matching the 5 joint colors!
    const ox = 18;
    const oy = h * 0.68;
    const ow = w - 36;
    const oh = h * 0.23;
    roundRect(ctx, ox, oy, ow, oh, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Center zero line
    const midY = oy + oh * 0.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(ox + 6, midY);
    ctx.lineTo(ox + ow - 6, midY);
    ctx.stroke();

    for (let i = 0; i < N; i++) {
      const lag = i * 0.55;
      const amp = 0.42 + i * 0.11;
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let s = 0; s <= 64; s++) {
        const u = s / 64;
        const ts = t - (1 - u) * 2.4;
        const val = Math.sin(ts * freq - lag) * amp;
        const sx = ox + 6 + u * (ow - 12);
        const sy = midY - val * (oh * 0.42);
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    drawEditorialLabel(ctx, '5-JOINT PHASE LAG · 错相正弦波', 14, 15, { accent: '#fbbf24', fontSize: 8 });
    drawBadge(ctx, 'Δφ = 31.5° / JOINT', w, h, true);
  },

  // 37. 眉眼不对称潜台词 — 左右眉独立高度与倾角微调，仅凭 3px 不对称在狐疑/嘲讽/委屈/狡黠间切换
  'eyebrow-asymmetry-subtext': (ctx, w, h, t, state) => {
    drawStudioBg(ctx, w, h, '#1b1822', '#0f0d15', 'rgba(245,158,11,0.11)', 0.5, 0.48);

    const presets = [
      { name: '狐疑 SKEPTICAL', lY: -5.5, lTilt: -0.22, rY: 3.5, rTilt: 0.25, mouth: -0.15, col: '#fbbf24' },
      { name: '嘲讽 SMUG', lY: -4.0, lTilt: 0.18, rY: 2.5, rTilt: -0.30, mouth: 0.65, col: '#fb7185' },
      { name: '委屈 PLEADING', lY: -2.0, lTilt: -0.34, rY: -5.0, rTilt: 0.38, mouth: -0.55, col: '#38bdf8' },
      { name: '狡黠 SCHEMING', lY: 3.8, lTilt: 0.34, rY: -5.8, rTilt: -0.12, mouth: 0.85, col: '#c084fc' },
    ];

    let lY, rY, lTilt, rTilt, mouthCurve, moodName, accent;
    if (state.pointer.inside) {
      // Independent left (X) & right (Y) eyebrow control!
      lY = lerp(-6.5, 5.5, clamp(state.pointer.x, 0, 1));
      rY = lerp(-6.5, 5.5, clamp(state.pointer.y, 0, 1));
      lTilt = (lY - rY) * 0.04;
      rTilt = (rY - lY) * 0.04;
      mouthCurve = clamp((rY - lY) * 0.09, -0.7, 0.85);
      const diff = Math.abs(lY - rY);
      moodName = diff < 1.2 ? '对称直白 NEUTRAL' : (lY < rY ? '狐疑 / 审视' : '狡黠 / 挑衅');
      accent = diff < 1.2 ? '#94a3b8' : '#fbbf24';
    } else {
      const idx = state.clickCount > 0 ? (state.clickCount % presets.length) : (Math.floor(t / 2.2) % presets.length);
      const nextIdx = (idx + 1) % presets.length;
      const blend = state.clickCount > 0 ? 0 : smoothstep(0.76, 1.0, (t % 2.2) / 2.2);
      const a = presets[idx];
      const b = presets[nextIdx];
      lY = lerp(a.lY, b.lY, blend);
      rY = lerp(a.rY, b.rY, blend);
      lTilt = lerp(a.lTilt, b.lTilt, blend);
      rTilt = lerp(a.rTilt, b.rTilt, blend);
      mouthCurve = lerp(a.mouth, b.mouth, blend);
      moodName = a.name;
      accent = a.col;
    }

    const cx = w * 0.5;
    const cy = h * 0.54;

    // Close-up character portrait
    const fg = ctx.createRadialGradient(cx - 12, cy - 16, 6, cx, cy, 56);
    fg.addColorStop(0, '#fde2c4');
    fg.addColorStop(0.75, '#e8b388');
    fg.addColorStop(1, '#a16241');
    ctx.beginPath();
    ctx.ellipse(cx, cy, 44, 48, 0, 0, TWO_PI);
    ctx.fillStyle = fg;
    ctx.fill();

    // Hair bangs framing brow region
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx, cy - 14, 45, PI * 1.08, TWO_PI - 0.08);
    ctx.fill();

    // Eyes with subtle lid asymmetry matching brow height!
    const drawEye = (ex, browOffset, side) => {
      const ey = cy - 4;
      const lidDrop = clamp((browOffset + 4) * 0.055, 0, 0.45);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, 10.5, 8.5, 0, 0, TWO_PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.clip();
      // Iris & pupil slightly glancing sideways for extra subtext
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(ex + (rY - lY) * 0.35, ey, 5.2, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex + (rY - lY) * 0.35, ey, 2.5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2, ey - 2, 1.8, 0, TWO_PI);
      ctx.fill();
      // Asymmetric upper eyelid
      if (lidDrop > 0.04) {
        ctx.fillStyle = '#d49a70';
        ctx.fillRect(ex - 12, ey - 10, 24, 17 * lidDrop);
      }
      ctx.restore();
      void side;
    };
    drawEye(cx - 17, lY, -1);
    drawEye(cx + 17, rY, 1);

    // Left & Right Independent Eyebrows!
    const drawBrow = (bx, byOffset, tilt, col) => {
      ctx.save();
      ctx.translate(bx, cy - 19 + byOffset);
      ctx.rotate(tilt);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 1.5);
      ctx.quadraticCurveTo(0, -2.5, 12, 1.5);
      ctx.stroke();
      // Subtle accent highlighter line
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11, -3);
      ctx.lineTo(11, -3);
      ctx.stroke();
      ctx.restore();
    };
    drawBrow(cx - 17, lY, lTilt, '#38bdf8');
    drawBrow(cx + 17, rY, rTilt, '#fb7185');

    // Subtle asymmetric smirk mouth
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy + 22 - mouthCurve * 2);
    ctx.quadraticCurveTo(cx + 2, cy + 23 + mouthCurve * 4, cx + 13, cy + 20 - mouthCurve * 6);
    ctx.stroke();

    // Side vertical brow pixel offset gauges (L & R)
    const drawGauge = (gx, val, lbl, col) => {
      const gy = h * 0.28;
      const gh = h * 0.44;
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.stroke();
      const ky = lerp(gy, gy + gh, clamp((val + 6.5) / 12, 0, 1));
      ctx.beginPath();
      ctx.arc(gx, ky, 4.5, 0, TWO_PI);
      ctx.fillStyle = col;
      ctx.fill();
      if (!_cardMode) {
        ctx.font = '700 8px ui-monospace, monospace';
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.fillText(lbl, gx, gy - 7);
      }
    };
    drawGauge(30, lY, `L ${lY >= 0 ? '+' : ''}${lY.toFixed(1)}`, '#38bdf8');
    drawGauge(w - 30, rY, `R ${rY >= 0 ? '+' : ''}${rY.toFixed(1)}`, '#fb7185');

    const deltaPx = Math.abs(lY - rY).toFixed(1);
    drawEditorialLabel(ctx, `${moodName} · Δ${deltaPx}px`, 14, 15, { accent, pill: true, fontSize: 8.5 });
    drawBadge(ctx, `BROW Δ ${deltaPx}px · 移动双轴微调`, w, h, true);
  },

  // 38. 手绘线条呼吸抖动 — 静止物体由 3 张手工重描微异线稿循环播放，散发温暖铅笔手绘生命气
  'boiling-line-jitter': (ctx, w, h, t, state) => {
    drawPaperDesk(ctx, w, h, true);
    drawPegbar(ctx, w, 10, false);

    // Boil intensity (0 = sterile digital vector, 1 = warm 3-frame hand-drawn line boil!)
    const boilAmt = state.pointer.inside
      ? clamp((state.pointer.x - 0.08) / 0.84, 0, 1)
      : 0.72 + 0.24 * Math.sin(t * 0.9);

    // 3 distinct hand-traced drawing sheets cycling at 8fps!
    const sheetIdx = Math.floor(t * 8) % 3;
    const sheetNames = ['DRAWING A', 'DRAWING B', 'DRAWING C'];

    // Helper: strokes any polyline with deterministic per-sheet organic hand-drawn jitter
    const strokeBoilPath = (pts, close, lw = 2.2, col = '#272320', seedBase = 1) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const subPts = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (!close && i === pts.length - 1) {
          subPts.push(a);
          break;
        }
        const segs = 3;
        for (let s = 0; s < segs; s++) {
          const u = s / segs;
          const jSeed = seedBase * 100 + i * 17 + s * 5;
          const jx = (hash2D(jSeed, sheetIdx, 31) - 0.5) * 3.2 * boilAmt;
          const jy = (hash2D(jSeed, sheetIdx, 73) - 0.5) * 3.2 * boilAmt;
          subPts.push({ x: lerp(a.x, b.x, u) + jx, y: lerp(a.y, b.y, u) + jy });
        }
      }
      subPts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      if (close) ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };

    const tableY = h * 0.72;
    // Wooden table edge line with line boil
    strokeBoilPath([{ x: 20, y: tableY }, { x: w - 20, y: tableY }], false, 1.8, '#57534e', 2);

    // Warm ceramic teacup (left-center, completely stationary!)
    const cupX = w * 0.38;
    const cupY = tableY;
    const cupPts = [
      { x: cupX - 24, y: cupY - 40 },
      { x: cupX + 24, y: cupY - 40 },
      { x: cupX + 20, y: cupY - 6 },
      { x: cupX + 12, y: cupY },
      { x: cupX - 12, y: cupY },
      { x: cupX - 20, y: cupY - 6 },
    ];
    // Warm watercolor wash fill inside cup
    ctx.fillStyle = '#e07a5f';
    ctx.beginPath();
    cupPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    // Boiled graphite outlines (double-pass sketchy pencil feel)
    strokeBoilPath(cupPts, true, 2.4, '#1f1c18', 11);
    strokeBoilPath(cupPts, true, 0.9, 'rgba(42,36,30,0.38)', 19);

    // Cup handle
    const hdlPts = [
      { x: cupX + 22, y: cupY - 34 },
      { x: cupX + 35, y: cupY - 30 },
      { x: cupX + 35, y: cupY - 14 },
      { x: cupX + 20, y: cupY - 12 },
    ];
    strokeBoilPath(hdlPts, false, 2.4, '#1f1c18', 23);

    // Rising boiled steam wisps above tea
    for (let s = -1; s <= 1; s++) {
      const sx = cupX + s * 10;
      const steamPts = [
        { x: sx, y: cupY - 46 },
        { x: sx + 4, y: cupY - 58 },
        { x: sx - 4, y: cupY - 70 },
        { x: sx + 3, y: cupY - 82 },
      ];
      strokeBoilPath(steamPts, false, 1.6, 'rgba(92,80,68,0.65)', 30 + s * 4);
    }

    // Sleeping curled cat beside teacup (stationary, alive purely through line boil!)
    const catX = w * 0.67;
    const catY = tableY;
    const catPts = [
      { x: catX - 26, y: catY },
      { x: catX - 28, y: catY - 22 },
      { x: catX - 14, y: catY - 34 },
      { x: catX + 6, y: catY - 32 },
      { x: catX + 12, y: catY - 44 }, // Left ear
      { x: catX + 18, y: catY - 32 },
      { x: catX + 24, y: catY - 43 }, // Right ear
      { x: catX + 28, y: catY - 24 },
      { x: catX + 26, y: catY },
    ];
    ctx.fillStyle = '#f2cc8f';
    ctx.beginPath();
    catPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    strokeBoilPath(catPts, true, 2.3, '#1f1c18', 47);

    // Sleeping closed eyes on cat
    strokeBoilPath([{ x: catX + 9, y: catY - 19 }, { x: catX + 14, y: catY - 17 }, { x: catX + 19, y: catY - 19 }], false, 1.8, '#1f1c18', 53);

    // Top-right 3-sheet A / B / C indicator chips
    if (!_cardMode) {
      sheetNames.forEach((nm, idx) => {
        const chipX = w - 84 + idx * 24;
        const active = idx === sheetIdx && boilAmt > 0.05;
        roundRect(ctx, chipX, 12, 20, 15, 3);
        ctx.fillStyle = active ? '#e07a5f' : 'rgba(28,25,22,0.10)';
        ctx.fill();
        ctx.font = '700 8.5px ui-monospace, monospace';
        ctx.fillStyle = active ? '#faf7f0' : 'rgba(28,25,22,0.55)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(nm.slice(-1), chipX + 10, 20);
      });
    }

    drawEditorialLabel(ctx, boilAmt < 0.08 ? '0% STERILE VECTOR 死板矢量' : `3-FRAME BOIL · ${sheetNames[sheetIdx]}`, 14, 15, {
      dark: false,
      accent: '#e07a5f',
      fontSize: 8.5,
    });
    drawSliderBar(ctx, w * 0.46, h - 18, w * 0.48, boilAmt, '0% 矢量', `沸腾 ${Math.round(boilAmt * 100)}%`, '#e07a5f', false);
    drawBadge(ctx, `BOIL ${Math.round(boilAmt * 100)}% · 8fps`, w, h, false);
  },
};

function wrapDemo(fn) {
  return (ctx, w, h, t, state, term) => {
    const isCard = !!(state?.isCard || w < 240);
    const prevCard = _cardMode;
    _cardMode = isCard;
    ctx.save();
    try {
      if (w < 240 || h < 150) {
        const s = Math.min(w / 320, h / 200);
        const lw = w / s;
        const lh = h / s;
        ctx.scale(s, s);
        fn(ctx, lw, lh, t, state, term);
      } else {
        fn(ctx, w, h, t, state, term);
      }
    } finally {
      ctx.restore();
      _cardMode = prevCard;
    }
  };
}

export const DEMOS = Object.fromEntries(
  Object.entries(RAW_DEMOS).map(([slug, fn]) => [slug, wrapDemo(fn)])
);

export const META = {
  'arc-motion-trajectory': { goldenTime: 1.45 },
  'staging-clear-focus': { goldenTime: 1.20 },
  'silhouette-readability': { goldenTime: 1.65 },
  'pose-to-pose-vs-straight-ahead': { goldenTime: 1.55 },
  'exaggeration-push': { goldenTime: 1.75 },
  'solid-drawing-volume': { goldenTime: 1.42 },
  'character-appeal-shape': { goldenTime: 1.35 },
  'line-of-action': { goldenTime: 1.15 },
  'avoiding-twinning': { goldenTime: 1.50 },
  'weight-shift-contrapposto': { goldenTime: 1.10 },
  'reversal-c-to-s': { goldenTime: 0.88 },
  'drag-and-wave-principle': { goldenTime: 1.40 },
  'counter-action-torque': { goldenTime: 0.42 },
  'animating-on-twos': { goldenTime: 1.35 },
  'smear-frame-motion': { goldenTime: 1.35 },
  'timing-spacing-chart': { goldenTime: 1.55 },
  'breakdown-passing-pose': { goldenTime: 1.35 },
  'hitstop-impact-freeze': { goldenTime: 0.48 },
  'impact-frame-flash': { goldenTime: 1.61 },
  'moving-hold-breath': { goldenTime: 1.65 },
  'beat-and-pause-rhythm': { goldenTime: 1.05 },
  'cushioning-settle': { goldenTime: 1.25 },
  'onion-skinning-ghost': { goldenTime: 1.45 },
  'stagger-frame-tremble': { goldenTime: 1.35 },
  'holds-and-hits-rhythm': { goldenTime: 1.22 },
  'walk-cycle-four-poses': { goldenTime: 1.40 },
  'eye-dart-saccade': { goldenTime: 1.35 },
  'blink-on-head-turn': { goldenTime: 0.82 },
  'lip-sync-viseme': { goldenTime: 1.45 },
  'leading-with-head-hips': { goldenTime: 1.35 },
  'breathing-idle-loop': { goldenTime: 1.50 },
  'facial-squash-anticipation': { goldenTime: 1.15 },
  'hand-gesture-punctuation': { goldenTime: 0.68 },
  'double-take-reaction': { goldenTime: 2.35 },
  'sakuga-background-animation': { goldenTime: 1.45 },
  'pendulum-chain-physics': { goldenTime: 1.45 },
  'eyebrow-asymmetry-subtext': { goldenTime: 1.35 },
  'boiling-line-jitter': { goldenTime: 1.40 },
};
