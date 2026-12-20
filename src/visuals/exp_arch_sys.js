// Yihui Atlas — Architecture & Systems Editorial Visuals
// 6 high-craft 60fps Canvas demos:
//   1. clerestory-light      — 高侧窗采光 (light paper)
//   2. cantilever            — 悬挑结构 (light paper)
//   3. circuit-breaker       — 熔断器模式 (dark ink)
//   4. optimistic-locking    — 乐观锁 (light paper)
//   5. kv-cache-prefix       — 前缀缓存命中 (dark ink)
//   6. speculative-decoding  — 推测解码 (dark ink)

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

const PAPER_BG = '#f4efe6';
const PAPER_INK = '#1e1c19';
const PAPER_MUTED = 'rgba(30, 28, 25, 0.48)';
const PAPER_LINE = 'rgba(30, 28, 25, 0.14)';
const VERMILION_LIGHT = '#b83b2a';

const INK_BG = '#161513';
const INK_FG = '#f2ede4';
const INK_MUTED = 'rgba(242, 237, 228, 0.48)';
const INK_LINE = 'rgba(242, 237, 228, 0.14)';
const VERMILION_DARK = '#d85a47';
const JADE_DARK = '#4da688';
const JADE_SOFT = 'rgba(77, 166, 136, 0.22)';

const MONO = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const MONO_SM = '500 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function isCompact(state, w) {
  return Boolean(state && state.isCard) || w < 290;
}

function getPointerX(state, fallback) {
  if (state && state.pointer && state.pointer.inside && typeof state.pointer.x === 'number') {
    return clamp(state.pointer.x, 0, 1);
  }
  return fallback;
}

function fillPaper(ctx, w, h) {
  ctx.fillStyle = PAPER_BG;
  ctx.fillRect(0, 0, w, h);
  const grd = ctx.createRadialGradient(w * 0.5, h * 0.35, 1, w * 0.5, h * 0.5, Math.max(1, Math.hypot(w, h) * 0.65));
  grd.addColorStop(0, 'rgba(255, 252, 245, 0.45)');
  grd.addColorStop(1, 'rgba(180, 168, 148, 0.16)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
}

function fillInk(ctx, w, h) {
  ctx.fillStyle = INK_BG;
  ctx.fillRect(0, 0, w, h);
  const grd = ctx.createRadialGradient(w * 0.5, h * 0.3, 1, w * 0.5, h * 0.5, Math.max(1, Math.hypot(w, h) * 0.68));
  grd.addColorStop(0, 'rgba(48, 44, 38, 0.35)');
  grd.addColorStop(1, 'rgba(10, 9, 8, 0.5)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------------------
// 1. Clerestory Lighting — 高侧窗采光
// ---------------------------------------------------------------------------
function drawClerestoryLight(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  const autoCycle = 0.5 - 0.5 * Math.cos(t * 0.38);
  const phase = getPointerX(state, autoCycle);
  const elevDeg = lerp(24, 64, phase);
  const elevRad = (elevDeg * Math.PI) / 180;

  ctx.save();
  if (state && state.img && state.img.naturalWidth > 0) {
    // Real clerestory gallery photograph with soft breathing zenith glow
    drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });

    const breathe = 0.14 + 0.08 * Math.sin(t * 0.9);
    const zen = ctx.createRadialGradient(
      w * lerp(0.28, 0.52, phase),
      h * 0.08,
      1,
      w * lerp(0.36, 0.56, phase),
      h * 0.24,
      Math.max(1, Math.hypot(w, h) * 0.65)
    );
    zen.addColorStop(0, `rgba(255, 232, 186, ${breathe + 0.12})`);
    zen.addColorStop(0.45, `rgba(255, 224, 168, ${breathe * 0.55})`);
    zen.addColorStop(1, 'rgba(20, 18, 16, 0)');
    ctx.fillStyle = zen;
    ctx.fillRect(0, 0, w, h);

    // Subtle edge darkening for editorial contrast
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.max(1, Math.min(w, h) * 0.32), w * 0.5, h * 0.5, Math.max(1, Math.hypot(w, h) * 0.62));
    vig.addColorStop(0, 'rgba(18, 16, 14, 0)');
    vig.addColorStop(1, 'rgba(18, 16, 14, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Restrained architectural photography framing ticks
    const tickPad = compact ? 10 : 18;
    const tickLen = compact ? 8 : 14;
    ctx.strokeStyle = 'rgba(252, 248, 240, 0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    // TL
    ctx.moveTo(tickPad, tickPad + tickLen); ctx.lineTo(tickPad, tickPad); ctx.lineTo(tickPad + tickLen, tickPad);
    // TR
    ctx.moveTo(w - tickPad - tickLen, tickPad); ctx.lineTo(w - tickPad, tickPad); ctx.lineTo(w - tickPad, tickPad + tickLen);
    // BL
    ctx.moveTo(tickPad, h - tickPad - tickLen); ctx.lineTo(tickPad, h - tickPad); ctx.lineTo(tickPad + tickLen, h - tickPad);
    // BR
    ctx.moveTo(w - tickPad - tickLen, h - tickPad); ctx.lineTo(w - tickPad, h - tickPad); ctx.lineTo(w - tickPad, h - tickPad - tickLen);
    ctx.stroke();

    if (!compact) {
      drawBadge(ctx, `CLERESTORY · ALT ${Math.round(elevDeg)}°`, w, h, true);
    }
    ctx.restore();
    return;
  }

  // Fallback: refined fair-faced concrete gallery section study (no black boxes, no stick figure)
  const baseBg = ctx.createLinearGradient(0, 0, 0, h);
  baseBg.addColorStop(0, '#dad5cc');
  baseBg.addColorStop(0.55, '#e8e3da');
  baseBg.addColorStop(1, '#cfc9bf');
  ctx.fillStyle = baseBg;
  ctx.fillRect(0, 0, w, h);

  const ceilY = h * 0.16;
  const floorY = h * 0.78;
  const backWallLeft = w * 0.12;
  const backWallRight = w * 0.90;
  const backWallH = Math.max(20, floorY - ceilY);

  // Interior gallery concrete wall gradient (smooth tonal wash)
  const wallGrd = ctx.createLinearGradient(backWallLeft, ceilY, backWallRight, floorY);
  wallGrd.addColorStop(0, '#b7b3ac');
  wallGrd.addColorStop(0.45, '#c9c4bc');
  wallGrd.addColorStop(1, '#aba69e');
  ctx.fillStyle = wallGrd;
  ctx.fillRect(backWallLeft, ceilY, Math.max(10, backWallRight - backWallLeft), backWallH);

  // Subtle board-formed concrete panel seams & tie-rod holes
  ctx.strokeStyle = 'rgba(42, 39, 34, 0.08)';
  ctx.lineWidth = 1;
  const seamRows = compact ? 3 : 4;
  for (let i = 1; i < seamRows; i++) {
    const sy = lerp(ceilY, floorY, i / seamRows);
    ctx.beginPath();
    ctx.moveTo(backWallLeft, sy);
    ctx.lineTo(backWallRight, sy);
    ctx.stroke();
  }
  const seamCols = compact ? 3 : 5;
  for (let j = 1; j < seamCols; j++) {
    const sx = lerp(backWallLeft, backWallRight, j / seamCols);
    ctx.beginPath();
    ctx.moveTo(sx, ceilY);
    ctx.lineTo(sx, floorY);
    ctx.stroke();
  }

  // Polished concrete floor plane
  const floorGrd = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrd.addColorStop(0, '#a6a097');
  floorGrd.addColorStop(0.35, '#bdb7ae');
  floorGrd.addColorStop(1, '#9a948b');
  ctx.fillStyle = floorGrd;
  ctx.fillRect(0, floorY, w, Math.max(0, h - floorY));

  // Soft clerestory aperture geometry on upper left roof slope
  const apLeft = w * 0.12;
  const apRight = w * 0.34;
  const apTopY = ceilY - (compact ? 14 : 26);
  const apBotY = ceilY;

  // Sky glow inside aperture
  const skyAp = ctx.createLinearGradient(apLeft, apTopY, apRight, apBotY);
  skyAp.addColorStop(0, '#fff9eb');
  skyAp.addColorStop(1, 'rgba(248, 232, 198, 0.65)');
  ctx.fillStyle = skyAp;
  ctx.beginPath();
  ctx.moveTo(apLeft, apTopY);
  ctx.lineTo(apRight, apBotY);
  ctx.lineTo(apLeft, apBotY);
  ctx.closePath();
  ctx.fill();

  // Warmth shifts gently with sun elevation
  const warmR = Math.round(lerp(250, 255, phase));
  const warmG = Math.round(lerp(218, 240, phase));
  const warmB = Math.round(lerp(154, 210, phase));

  // Compute volumetric diagonal beam landing on floor / right wall
  const shiftX = lerp(w * 0.36, w * 0.66, 1 - phase);
  const beamEndL = clamp(apLeft + (floorY - apBotY) / Math.tan(elevRad) * 0.72, backWallLeft + 10, backWallRight - 24);
  const beamEndR = clamp(beamEndL + (compact ? w * 0.24 : w * 0.28), beamEndL + 28, backWallRight + 16);

  ctx.save();
  ctx.beginPath();
  ctx.rect(backWallLeft, ceilY, Math.max(10, backWallRight - backWallLeft), backWallH);
  ctx.clip();

  // Multi-layered soft volumetric daylight shafts
  for (let layer = 0; layer < 3; layer++) {
    const spread = layer * (compact ? 10 : 18);
    const alpha = layer === 0 ? 0.42 : layer === 1 ? 0.22 : 0.11;
    const beamGrd = ctx.createLinearGradient(apLeft, apBotY, (beamEndL + beamEndR) * 0.5, floorY);
    beamGrd.addColorStop(0, `rgba(${warmR}, ${warmG}, ${warmB}, ${alpha})`);
    beamGrd.addColorStop(0.6, `rgba(${warmR}, ${warmG}, ${warmB}, ${alpha * 0.48})`);
    beamGrd.addColorStop(1, `rgba(${warmR}, ${warmG}, ${warmB}, 0.04)`);
    ctx.fillStyle = beamGrd;
    ctx.beginPath();
    ctx.moveTo(apLeft, apBotY);
    ctx.lineTo(apRight + spread * 0.4, apBotY);
    ctx.lineTo(beamEndR + spread, floorY);
    ctx.lineTo(Math.max(backWallLeft, beamEndL - spread), floorY);
    ctx.closePath();
    ctx.fill();
  }

  // Soft washed ambient glow hugging the upper concrete wall
  const wallGlow = ctx.createRadialGradient(
    lerp(apLeft, shiftX, 0.45),
    ceilY + backWallH * 0.32,
    1,
    lerp(apLeft, shiftX, 0.45),
    ceilY + backWallH * 0.42,
    Math.max(1, w * 0.45)
  );
  wallGlow.addColorStop(0, `rgba(${warmR}, ${warmG}, ${warmB}, 0.28)`);
  wallGlow.addColorStop(1, `rgba(${warmR}, ${warmG}, ${warmB}, 0)`);
  ctx.fillStyle = wallGlow;
  ctx.fillRect(backWallLeft, ceilY, Math.max(10, backWallRight - backWallLeft), backWallH);
  ctx.restore();

  // Natural decaying luminous pool on the polished floor
  const poolCX = (beamEndL + Math.min(backWallRight, beamEndR)) * 0.5;
  const poolRX = Math.max(18, (Math.min(backWallRight, beamEndR) - beamEndL) * 0.65);
  const poolGrd = ctx.createRadialGradient(poolCX, floorY + 2, 1, poolCX, floorY + 2, poolRX);
  poolGrd.addColorStop(0, `rgba(${warmR}, ${warmG}, ${warmB}, 0.52)`);
  poolGrd.addColorStop(0.6, `rgba(${warmR}, ${warmG}, ${warmB}, 0.18)`);
  poolGrd.addColorStop(1, `rgba(${warmR}, ${warmG}, ${warmB}, 0)`);
  ctx.fillStyle = poolGrd;
  ctx.fillRect(0, floorY - 2, w, Math.max(8, h - floorY + 2));

  // Crisp light architectural ceiling edge & clerestory sill (concrete tone, not harsh black)
  ctx.fillStyle = '#5c5851';
  ctx.fillRect(0, ceilY - (compact ? 6 : 9), apLeft, compact ? 6 : 9);
  ctx.fillRect(apRight, ceilY - (compact ? 6 : 9), w - apRight, compact ? 6 : 9);
  ctx.fillStyle = '#4e4a44';
  ctx.fillRect(0, floorY, w, 1.5);

  // Subtle architectural elevation datum & angle hairline on detail view
  if (!compact) {
    ctx.strokeStyle = 'rgba(42, 39, 34, 0.24)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(apLeft, apBotY);
    ctx.lineTo(poolCX, floorY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = MONO_SM;
    ctx.fillStyle = PAPER_MUTED;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('CLERESTORY APERTURE', apLeft, ceilY - 32);
    ctx.textAlign = 'right';
    ctx.fillText(`ELEV ${Math.round(elevDeg)}°`, backWallRight, ceilY - 14);

    drawBadge(ctx, `CONCRETE GALLERY · ALT ${Math.round(elevDeg)}°`, w, h, false);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 2. Cantilever — 悬挑结构 (Fallingwater Photo + Live Structural Tension / Moment Overlay)
// ---------------------------------------------------------------------------
function drawCantilever(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  const loadPhase = getPointerX(state, 0.5 + 0.5 * Math.sin(t * 0.95));
  const deflect = lerp(0, compact ? 2.8 : 5.0, loadPhase);

  if (state && state.img && (state.img.naturalWidth || state.img.width)) {
    drawImageFit(ctx, state.img, 0, 0, w, h, { fit: 'cover' });
    // Refined moody architectural blueprint glaze so structural diagram lines stay razor-sharp
    const glaze = ctx.createLinearGradient(0, 0, w, h);
    glaze.addColorStop(0, 'rgba(16, 18, 20, 0.54)');
    glaze.addColorStop(0.55, 'rgba(16, 18, 20, 0.34)');
    glaze.addColorStop(1, 'rgba(14, 15, 17, 0.62)');
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, w, h);

    // Structural schematic aligned with Fallingwater's iconic left-to-right overhanging terrace
    const anchorX = w * 0.72;
    const slabY = h * 0.52;
    const tipX = w * 0.14;
    const voidY = h * 0.74;

    ctx.save();
    // Anchor stone core highlight bracket on right
    ctx.strokeStyle = 'rgba(244, 239, 230, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(anchorX, h * 0.24, w * 0.20, h * 0.56);
    ctx.setLineDash([]);

    // Upper-fiber vermilion tension vector along cantilevered slab (flexes slightly with load)
    ctx.strokeStyle = VERMILION_DARK;
    ctx.lineWidth = compact ? 2.2 : 3.0;
    ctx.beginPath();
    ctx.moveTo(anchorX + w * 0.08, slabY);
    ctx.quadraticCurveTo(lerp(anchorX, tipX, 0.55), slabY + deflect * 0.25, tipX, slabY + deflect);
    ctx.stroke();

    // Glowing bending moment diagram M(x) above the terrace
    const mPeak = (compact ? 22 : 34) * lerp(0.75, 1.0, loadPhase);
    ctx.fillStyle = 'rgba(216, 90, 71, 0.22)';
    ctx.beginPath();
    ctx.moveTo(anchorX, slabY - 6);
    ctx.lineTo(anchorX, slabY - 6 - mPeak);
    ctx.quadraticCurveTo(lerp(anchorX, tipX, 0.45), slabY - 6 - mPeak * 0.28, tipX, slabY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Downward live tip load arrow
    const loadTop = slabY - (compact ? 26 : 38);
    const loadBot = slabY + deflect - 4;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tipX + 10, loadTop);
    ctx.lineTo(tipX + 10, loadBot);
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(tipX + 10, loadBot + 2);
    ctx.lineTo(tipX + 6, loadBot - 6);
    ctx.lineTo(tipX + 14, loadBot - 6);
    ctx.closePath();
    ctx.fill();

    // Unsupported void span dimension line beneath terrace
    ctx.strokeStyle = 'rgba(244, 239, 230, 0.78)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(tipX, voidY);
    ctx.lineTo(anchorX - 6, voidY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(tipX, voidY - 5); ctx.lineTo(tipX, voidY + 5);
    ctx.moveTo(anchorX - 6, voidY - 5); ctx.lineTo(anchorX - 6, voidY + 5);
    ctx.stroke();

    if (!compact) {
      ctx.font = MONO_SM;
      ctx.fillStyle = '#fca5a5';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('TENSION M(x)', anchorX - 6, slabY - 10 - mPeak);

      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'left';
      ctx.fillText('LOAD', tipX + 18, loadTop + 8);

      ctx.fillStyle = '#f8f4ec';
      ctx.textAlign = 'center';
      ctx.fillText('UNSUPPORTED SPAN · NO COLUMN', (tipX + anchorX) * 0.5, voidY - 6);
      ctx.fillText('ANCHOR', anchorX + w * 0.1, h * 0.22);

      drawBadge(ctx, 'CANTILEVER · FALLINGWATER SPAN', w, h, true);
    }
    ctx.restore();
    return;
  }

  fillPaper(ctx, w, h);

  const groundY = compact ? h * 0.78 : h * 0.76;
  const anchorX = compact ? w * 0.14 : w * 0.16;
  const anchorW = compact ? w * 0.22 : Math.min(110, w * 0.21);
  const anchorTop = compact ? h * 0.24 : h * 0.22;
  const anchorH = Math.max(30, groundY - anchorTop);

  // Dynamic gentle cantilever breathing or subtle pointer load (fallback path)
  const deflectFb = deflect;
  const slabY = anchorTop + anchorH * 0.26;
  const slabT = compact ? 11 : 15;
  const spanLen = compact ? w * 0.48 : Math.min(w * 0.54, 320);
  const slabStartX = anchorX + anchorW * 0.35;
  const slabEndX = slabStartX + spanLen;

  // Clean deep architectural shadow on the ground beneath the cantilever
  const shadowGrd = ctx.createLinearGradient(anchorX + anchorW, groundY, slabEndX + 18, groundY);
  shadowGrd.addColorStop(0, 'rgba(28, 26, 23, 0.28)');
  shadowGrd.addColorStop(0.75, 'rgba(28, 26, 23, 0.14)');
  shadowGrd.addColorStop(1, 'rgba(28, 26, 23, 0.02)');
  ctx.fillStyle = shadowGrd;
  ctx.fillRect(anchorX + anchorW, groundY - 2, Math.max(0, slabEndX - (anchorX + anchorW) + 12), compact ? 7 : 10);

  // Ground datum line
  ctx.strokeStyle = PAPER_INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.06, groundY);
  ctx.lineTo(w * 0.94, groundY);
  ctx.stroke();

  // Subtle hatching under ground
  ctx.strokeStyle = 'rgba(30, 28, 25, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const hatchStep = compact ? 10 : 12;
  for (let x = w * 0.08; x < w * 0.92; x += hatchStep) {
    ctx.moveTo(x, groundY);
    ctx.lineTo(x - 5, groundY + 6);
  }
  ctx.stroke();

  // Anchor wall (heavy stone/concrete mass)
  ctx.fillStyle = '#2c2925';
  ctx.fillRect(anchorX, anchorTop, anchorW, anchorH);
  // Subtle masonry courses on anchor wall
  ctx.strokeStyle = 'rgba(244, 239, 230, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 5; i++) {
    const cy = lerp(anchorTop, groundY, i / 6);
    ctx.beginPath();
    ctx.moveTo(anchorX, cy);
    ctx.lineTo(anchorX + anchorW, cy);
    ctx.stroke();
  }

  // Cantilevered thin slab (with slight quadratic deflection curve)
  const tipY = slabY + deflect;
  ctx.fillStyle = '#1b1917';
  ctx.beginPath();
  ctx.moveTo(slabStartX, slabY);
  ctx.quadraticCurveTo(lerp(slabStartX, slabEndX, 0.55), slabY + deflect * 0.25, slabEndX, tipY);
  ctx.lineTo(slabEndX, tipY + slabT * 0.72);
  ctx.quadraticCurveTo(lerp(slabStartX, slabEndX, 0.55), slabY + slabT + deflect * 0.25, slabStartX, slabY + slabT);
  ctx.closePath();
  ctx.fill();

  // Top highlight edge on slab
  ctx.strokeStyle = 'rgba(244, 239, 230, 0.32)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(slabStartX, slabY + 0.5);
  ctx.quadraticCurveTo(lerp(slabStartX, slabEndX, 0.55), slabY + deflect * 0.25 + 0.5, slabEndX, tipY + 0.5);
  ctx.stroke();

  // Tension bar (top fiber inside slab) — Vermilion
  const barEndX = lerp(slabStartX, slabEndX, 0.86);
  ctx.strokeStyle = VERMILION_LIGHT;
  ctx.lineWidth = compact ? 1.8 : 2.2;
  ctx.beginPath();
  ctx.moveTo(anchorX + anchorW * 0.28, slabY + 3.5);
  ctx.lineTo(slabStartX, slabY + 3.5);
  ctx.quadraticCurveTo(lerp(slabStartX, slabEndX, 0.48), slabY + 3.5 + deflect * 0.16, barEndX, slabY + 3.5 + deflect * 0.65);
  ctx.stroke();

  // Vertical tension anchor arrow inside wall
  const ax = anchorX + anchorW * 0.28;
  ctx.beginPath();
  ctx.moveTo(ax, slabY + 3.5);
  ctx.lineTo(ax, groundY - 12);
  ctx.stroke();
  // Arrowhead pointing down (anchoring)
  ctx.fillStyle = VERMILION_LIGHT;
  ctx.beginPath();
  ctx.moveTo(ax, groundY - 8);
  ctx.lineTo(ax - 3.5, groundY - 15);
  ctx.lineTo(ax + 3.5, groundY - 15);
  ctx.closePath();
  ctx.fill();

  // Moment / gravity load indicator arrow at tip
  const loadX = slabEndX - spanLen * 0.14;
  const loadTopY = slabY - (compact ? 22 : 34);
  const loadTipY = slabY + deflect * 0.72 - 5;
  ctx.strokeStyle = VERMILION_LIGHT;
  ctx.lineWidth = compact ? 1.4 : 1.6;
  ctx.beginPath();
  ctx.moveTo(loadX, loadTopY);
  ctx.lineTo(loadX, loadTipY);
  ctx.stroke();
  ctx.fillStyle = VERMILION_LIGHT;
  ctx.beginPath();
  ctx.moveTo(loadX, loadTipY + 2);
  ctx.lineTo(loadX - 3.5, loadTipY - 5);
  ctx.lineTo(loadX + 3.5, loadTipY - 5);
  ctx.closePath();
  ctx.fill();

  // Open void under cantilever — subtle dimension line
  const dimY = groundY - (groundY - (slabY + slabT)) * 0.42;
  const dimLeft = anchorX + anchorW + 8;
  const dimRight = slabEndX;
  if (dimRight > dimLeft + 24) {
    ctx.strokeStyle = 'rgba(30, 28, 25, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(dimLeft, dimY);
    ctx.lineTo(dimRight, dimY);
    ctx.stroke();
    ctx.setLineDash([]);
    // End ticks
    ctx.beginPath();
    ctx.moveTo(dimLeft, dimY - 4);
    ctx.lineTo(dimLeft, dimY + 4);
    ctx.moveTo(dimRight, dimY - 4);
    ctx.lineTo(dimRight, dimY + 4);
    ctx.stroke();
  }

  // Bending moment curve above slab on detail view
  if (!compact) {
    const mBaseY = slabY - 12;
    const mHeight = 32;
    ctx.strokeStyle = 'rgba(184, 59, 42, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(anchorX + anchorW, mBaseY);
    ctx.lineTo(anchorX + anchorW, mBaseY - mHeight * lerp(0.75, 1.0, loadPhase));
    ctx.quadraticCurveTo(
      lerp(anchorX + anchorW, slabEndX, 0.45),
      mBaseY - mHeight * 0.28,
      slabEndX,
      mBaseY
    );
    ctx.stroke();

    ctx.font = MONO_SM;
    ctx.fillStyle = VERMILION_LIGHT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('TENSION · M(x)', anchorX + anchorW + 6, mBaseY - mHeight * lerp(0.75, 1.0, loadPhase) - 4);

    ctx.fillStyle = PAPER_MUTED;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('ANCHOR WALL', anchorX + anchorW / 2, anchorTop - 7);
    ctx.fillText('UNSUPPORTED SPAN', (dimLeft + dimRight) / 2, dimY - 6);

    ctx.textAlign = 'left';
    ctx.fillText('LOAD', loadX + 6, loadTopY + 8);

    drawBadge(ctx, `CANTILEVER · NO COLUMN`, w, h, false);
  }
}

// ---------------------------------------------------------------------------
// 3. Circuit Breaker — 熔断器模式
// ---------------------------------------------------------------------------
function drawCircuitBreaker(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  fillInk(ctx, w, h);

  // Cycle length 6.6s:
  // 0.0 - 2.0s : CLOSED (healthy, requests flow through)
  // 2.0 - 4.4s : OPEN (gate pops open, requests route to fallback)
  // 4.4 - 6.0s : HALF-OPEN (single probe request passes)
  // 6.0 - 6.6s : settle back to CLOSED
  const cycle = (t + 0.8) % 6.6;
  let mode = 'CLOSED';
  let gateOpenAmt = 0;
  if (cycle < 2.0) {
    mode = 'CLOSED';
    gateOpenAmt = 0;
  } else if (cycle < 4.4) {
    mode = 'OPEN';
    gateOpenAmt = easeOutBack(clamp((cycle - 2.0) / 0.35), 1.35);
  } else if (cycle < 6.0) {
    mode = 'HALF-OPEN';
    gateOpenAmt = lerp(1, 0.35, easeInOutCubic(clamp((cycle - 4.4) / 0.35)));
  } else {
    mode = 'CLOSED';
    gateOpenAmt = lerp(0.35, 0, easeOutCubic(clamp((cycle - 6.0) / 0.45)));
  }

  const stateColor = mode === 'CLOSED' ? JADE_DARK : mode === 'OPEN' ? VERMILION_DARK : '#d9a441';

  const cy = compact ? h * 0.56 : h * 0.55;
  const xClient = compact ? w * 0.14 : w * 0.16;
  const xGateL = w * 0.39;
  const xGateR = w * 0.61;
  const xSvc = compact ? w * 0.86 : w * 0.84;
  const fallbackY = cy + (compact ? h * 0.23 : h * 0.21);

  // Main pipeline rail (higher contrast on ink backdrop)
  ctx.strokeStyle = 'rgba(242, 237, 228, 0.30)';
  ctx.lineWidth = compact ? 1.8 : 2.4;
  ctx.beginPath();
  ctx.moveTo(xClient, cy);
  ctx.lineTo(xGateL, cy);
  ctx.moveTo(xGateR, cy);
  ctx.lineTo(xSvc, cy);
  ctx.stroke();

  // Fallback bypass curve
  ctx.strokeStyle = mode === 'OPEN' ? 'rgba(216, 90, 71, 0.55)' : 'rgba(242, 237, 228, 0.12)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(xGateL, cy);
  ctx.bezierCurveTo(xGateL, fallbackY, xGateL + 16, fallbackY, w * 0.5, fallbackY);
  ctx.bezierCurveTo(xGateR - 16, fallbackY, xGateR, fallbackY, xGateR, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Circuit breaker gate arm (hinged on left; capped angle so raised tip always clears top status pill)
  const gateLen = Math.max(12, xGateR - xGateL);
  const angle = -gateOpenAmt * (Math.PI * 0.24);
  const gx2 = xGateL + Math.cos(angle) * gateLen;
  const gy2 = cy + Math.sin(angle) * gateLen;

  // Glow around gate when OPEN
  if (gateOpenAmt > 0.2) {
    const gGrd = ctx.createRadialGradient(xGateL, cy, 1, xGateL, cy, Math.max(1, gateLen * 0.9));
    gGrd.addColorStop(0, mode === 'OPEN' ? 'rgba(216, 90, 71, 0.22)' : 'rgba(217, 164, 65, 0.18)');
    gGrd.addColorStop(1, 'rgba(216, 90, 71, 0)');
    ctx.fillStyle = gGrd;
    ctx.beginPath();
    ctx.arc(xGateL, cy, Math.max(1, gateLen * 0.9), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = stateColor;
  ctx.lineWidth = compact ? 2.5 : 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(xGateL, cy);
  ctx.lineTo(gx2, gy2);
  ctx.stroke();

  // Hinge & contact terminals
  for (const tx of [xGateL, xGateR]) {
    ctx.fillStyle = INK_BG;
    ctx.beginPath();
    ctx.arc(tx, cy, compact ? 4 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = stateColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Client & Service nodes (crisp elevated contrast)
  const drawNode = (nx, ny, label, accent) => {
    const nw = compact ? 28 : 58;
    const nh = compact ? 26 : 38;
    roundRect(ctx, nx - nw / 2, ny - nh / 2, nw, nh, 7);
    ctx.fillStyle = 'rgba(242, 237, 228, 0.13)';
    ctx.fill();
    ctx.strokeStyle = accent || 'rgba(242, 237, 228, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (!compact) {
      ctx.font = MONO_SM;
      ctx.fillStyle = INK_FG;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, nx, ny + 0.5);
    } else {
      ctx.fillStyle = accent || INK_FG;
      ctx.beginPath();
      ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawNode(xClient, cy, 'REQ', 'rgba(242, 237, 228, 0.25)');
  drawNode(xSvc, cy, 'SVC', mode === 'OPEN' ? 'rgba(216, 90, 71, 0.45)' : 'rgba(77, 166, 136, 0.45)');

  // Animated request dots
  const dotR = compact ? 3 : 3.8;
  if (mode === 'CLOSED') {
    for (let i = 0; i < 3; i++) {
      const p = ((t * 0.65) + i * 0.33) % 1;
      const dx = lerp(xClient + 14, xSvc - 14, p);
      ctx.fillStyle = JADE_DARK;
      ctx.beginPath();
      ctx.arc(dx, cy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mode === 'OPEN') {
    for (let i = 0; i < 2; i++) {
      const p = ((cycle - 2.0) * 0.78 + i * 0.5) % 1;
      let dx, dy;
      if (p < 0.3) {
        const u = p / 0.3;
        dx = lerp(xClient + 14, xGateL, u);
        dy = cy;
      } else {
        const u = (p - 0.3) / 0.7;
        dx = lerp(xGateL, xGateR, u);
        dy = cy + Math.sin(u * Math.PI) * (fallbackY - cy);
      }
      ctx.fillStyle = VERMILION_DARK;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Single amber probe request
    const p = clamp((cycle - 4.4) / 1.4);
    const dx = lerp(xClient + 14, xSvc - 14, easeInOutCubic(p));
    ctx.fillStyle = '#e5b34f';
    ctx.beginPath();
    ctx.arc(dx, cy, dotR + 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // State pill above gate (always clears raised gate arm cleanly)
  ctx.font = compact ? MONO_SM : MONO;
  const pillText = mode;
  const tw = ctx.measureText(pillText).width;
  const pw = tw + (compact ? 12 : 18);
  const ph = compact ? 16 : 20;
  const px = w * 0.5 - pw / 2;
  const py = compact ? 8 : 12;
  roundRect(ctx, px, py, pw, ph, ph / 2);
  ctx.fillStyle = mode === 'CLOSED'
    ? 'rgba(77, 166, 136, 0.16)'
    : mode === 'OPEN'
      ? 'rgba(216, 90, 71, 0.18)'
      : 'rgba(217, 164, 65, 0.18)';
  ctx.fill();
  ctx.strokeStyle = stateColor;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = stateColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, w * 0.5, py + ph / 2 + 0.5);

  if (!compact) {
    ctx.font = MONO_SM;
    ctx.fillStyle = mode === 'OPEN' ? VERMILION_DARK : INK_MUTED;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('FALLBACK BYPASS', w * 0.5, fallbackY + 6);

    drawBadge(ctx, `STATE: ${mode}`, w, h, true);
  }
}

// ---------------------------------------------------------------------------
// 4. Optimistic Locking — 乐观锁
// ---------------------------------------------------------------------------
function drawOptimisticLocking(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  fillPaper(ctx, w, h);

  const cycle = (t + 1.8) % 6.2;
  const padX = compact ? w * 0.08 : Math.min(44, w * 0.10);
  const xStart = padX;
  const xEnd = w - padX;
  const yA = h * 0.36;
  const yB = h * 0.66;
  const laneLen = Math.max(40, xEnd - xStart);

  // Crisp elevated lane cards for strong figure-ground contrast
  for (const ly of [yA, yB]) {
    roundRect(ctx, xStart - 8, ly - 20, laneLen + 16, 40, 8);
    ctx.fillStyle = '#fbf8f2';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 28, 25, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Top-right live DB version badge
  if (!compact) {
    const dbVer = cycle > 1.9 ? 'DB VERSION: v4' : 'DB VERSION: v3';
    ctx.font = MONO_SM;
    const dtw = ctx.measureText(dbVer).width + 14;
    roundRect(ctx, xEnd - dtw + 8, 10, dtw, 18, 5);
    ctx.fillStyle = cycle > 1.9 ? '#1d4d3b' : '#2a2622';
    ctx.fill();
    ctx.fillStyle = '#faf6ee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dbVer, xEnd - dtw / 2 + 8, 19.5);
  }

  // Horizontal timelines
  ctx.strokeStyle = PAPER_LINE;
  ctx.lineWidth = 1.5;
  for (const y of [yA, yB]) {
    ctx.beginPath();
    ctx.moveTo(xStart, y);
    ctx.lineTo(xEnd, y);
    ctx.stroke();
  }

  // Timeline labels
  ctx.font = compact ? MONO_SM : MONO;
  ctx.fillStyle = PAPER_INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('A', xStart, yA - 10);
  ctx.fillText('B', xStart, yB - 10);

  // Version events normalized x positions
  const xRead = xStart + laneLen * 0.16;
  const xCommitA = xStart + laneLen * 0.54;
  const xCommitB = xStart + laneLen * 0.80;

  // Vertical dashed guide showing version bump v3 -> v4
  const bumpVisible = smoothstep(2.0, 2.35, cycle);
  if (bumpVisible > 0.01) {
    ctx.save();
    ctx.globalAlpha = bumpVisible;
    ctx.strokeStyle = 'rgba(30, 28, 25, 0.2)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(xCommitA, yA + 12);
    ctx.lineTo(xCommitA, yB - 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Progress lines
  const pA = clamp(cycle / 2.2);
  const pB = clamp(cycle / 3.8);
  ctx.strokeStyle = '#3b6d5b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(xStart, yA);
  ctx.lineTo(lerp(xStart, xCommitA, easeOutCubic(pA)), yA);
  ctx.stroke();

  const bFailAmt = smoothstep(3.6, 3.9, cycle);
  ctx.strokeStyle = bFailAmt > 0.1 ? VERMILION_LIGHT : 'rgba(30, 28, 25, 0.45)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(xStart, yB);
  ctx.lineTo(lerp(xStart, xCommitB, easeOutCubic(pB)), yB);
  ctx.stroke();

  const drawTag = (x, y, text, fg, bg, border, scale = 1) => {
    if (scale <= 0.02) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.font = compact ? MONO_SM : MONO;
    const tw = ctx.measureText(text).width;
    const bw = tw + (compact ? 10 : 14);
    const bh = compact ? 18 : 22;
    roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 5);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
  };

  // Initial reads: both get v3
  const readScale = easeOutBack(clamp(cycle / 0.45), 1.3);
  drawTag(xRead, yA, 'v3', PAPER_INK, '#fbf8f2', 'rgba(30, 28, 25, 0.28)', readScale);
  drawTag(xRead, yB, 'v3', PAPER_INK, '#fbf8f2', 'rgba(30, 28, 25, 0.28)', readScale);

  // A commits successfully -> v4
  if (cycle > 1.9) {
    const sA = easeOutBack(clamp((cycle - 1.9) / 0.42), 1.4);
    drawTag(xCommitA, yA, compact ? 'v4' : 'v3 → v4', '#1d4d3b', '#e6f2ec', '#3b6d5b', sA);
  }

  // B attempts commit with stale v3 -> 409 Conflict
  if (cycle > 3.55) {
    const sB = easeOutBack(clamp((cycle - 3.55) / 0.42), 1.6);
    const shake = cycle < 4.15 ? Math.sin((cycle - 3.55) * 42) * 3 * (1 - (cycle - 3.55) / 0.6) : 0;
    drawTag(
      xCommitB + shake,
      yB,
      compact ? '409' : '409 CONFLICT',
      '#fffaf5',
      VERMILION_LIGHT,
      VERMILION_LIGHT,
      sB
    );
  }

  if (!compact) {
    ctx.font = MONO_SM;
    ctx.fillStyle = PAPER_MUTED;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('READ', xRead, yB + 18);
    if (cycle > 1.9) {
      ctx.fillStyle = '#2d5c4a';
      ctx.fillText('COMMIT OK', xCommitA, yA + 18);
    }
    if (cycle > 3.55) {
      ctx.fillStyle = VERMILION_LIGHT;
      ctx.fillText('STALE v3 REJECTED', xCommitB, yB + 18);
    }
    drawBadge(ctx, 'NO SILENT OVERWRITE · CAS', w, h, false);
  }
}

// ---------------------------------------------------------------------------
// 5. KV Cache Prefix Hit — 前缀缓存命中
// ---------------------------------------------------------------------------
function drawKvCachePrefix(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  fillInk(ctx, w, h);

  const cycle = t % 5.6;
  const totalCols = compact ? 10 : 12;
  const prefixCount = totalCols - 2; // last 2 blocks recomputed
  const padX = compact ? w * 0.08 : Math.min(54, w * 0.1);
  const gap = compact ? 4 : 6;
  const availW = Math.max(40, w - padX * 2);
  const cellW = Math.max(8, (availW - gap * (totalCols - 1)) / totalCols);
  const cellH = compact ? 24 : 34;

  const row1Y = h * 0.34;
  const row2Y = h * 0.62;

  // Sweep highlight cursor
  const hitSweep = easeInOutCubic(clamp(cycle / 1.8));
  const recomputeAmt = smoothstep(1.8, 2.7, cycle);

  // Draw Row 1 (baseline turn 1: all computed once)
  for (let i = 0; i < totalCols; i++) {
    const x = padX + i * (cellW + gap);
    const isPrefix = i < prefixCount;
    roundRect(ctx, x, row1Y - cellH / 2, cellW, cellH, 4);
    ctx.fillStyle = isPrefix ? 'rgba(77, 166, 136, 0.24)' : 'rgba(242, 237, 228, 0.10)';
    ctx.fill();
    ctx.strokeStyle = isPrefix ? 'rgba(77, 166, 136, 0.55)' : 'rgba(242, 237, 228, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Draw Row 2 (turn 2: prefix instant HIT, last 2 tokens recomputed)
  const hitEndIdx = Math.floor(hitSweep * prefixCount);
  for (let i = 0; i < totalCols; i++) {
    const x = padX + i * (cellW + gap);
    const isPrefix = i < prefixCount;
    roundRect(ctx, x, row2Y - cellH / 2, cellW, cellH, 4);
    if (isPrefix) {
      const lit = i <= hitEndIdx && cycle > 0.15;
      ctx.fillStyle = lit ? JADE_SOFT : 'rgba(242, 237, 228, 0.05)';
      ctx.fill();
      ctx.strokeStyle = lit ? JADE_DARK : INK_LINE;
      ctx.lineWidth = lit ? 1.4 : 1;
      ctx.stroke();
      // Subtle vertical reuse link from Row 1 to Row 2
      if (lit && !compact) {
        ctx.strokeStyle = 'rgba(77, 166, 136, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + cellW / 2, row1Y + cellH / 2 + 2);
        ctx.lineTo(x + cellW / 2, row2Y - cellH / 2 - 2);
        ctx.stroke();
      }
    } else {
      const pulse = recomputeAmt > 0 ? 0.5 + 0.5 * Math.sin(t * 7 + i) : 0;
      ctx.fillStyle = recomputeAmt > 0
        ? `rgba(216, 90, 71, ${lerp(0.28, 0.52, pulse)})`
        : 'rgba(242, 237, 228, 0.06)';
      ctx.fill();
      ctx.strokeStyle = recomputeAmt > 0 ? VERMILION_DARK : INK_LINE;
      ctx.lineWidth = recomputeAmt > 0 ? 1.5 : 1;
      ctx.stroke();
    }
  }

  // Bracket for prefix zone above row 1
  const prefixRightX = padX + prefixCount * cellW + (prefixCount - 1) * gap;
  const brY = row1Y - cellH / 2 - 12;
  ctx.strokeStyle = JADE_DARK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padX, brY + 5);
  ctx.lineTo(padX, brY);
  ctx.lineTo(prefixRightX, brY);
  ctx.lineTo(prefixRightX, brY + 5);
  ctx.stroke();

  if (!compact) {
    ctx.font = MONO_SM;
    ctx.fillStyle = JADE_DARK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('STABLE PREFIX · KV HIT', (padX + prefixRightX) / 2, brY - 4);

    const suffixLeftX = padX + prefixCount * (cellW + gap);
    const suffixRightX = padX + totalCols * cellW + (totalCols - 1) * gap;
    ctx.fillStyle = VERMILION_DARK;
    ctx.fillText('DELTA', (suffixLeftX + suffixRightX) / 2, brY - 4);

    ctx.fillStyle = INK_MUTED;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('TURN 1 · COLD PREFILL', padX, row1Y + cellH / 2 + 6);
    ctx.fillText('TURN 2 · REUSE 10/12 TOKENS', padX, row2Y + cellH / 2 + 6);

    drawBadge(ctx, 'PREFIX HIT · 83% SKIPPED', w, h, true);
  }
}

// ---------------------------------------------------------------------------
// 6. Speculative Decoding — 推测解码
// ---------------------------------------------------------------------------
function drawSpeculativeDecoding(ctx, w, h, t, state) {
  const compact = isCompact(state, w);
  fillInk(ctx, w, h);

  const cycle = (t + 2.2) % 6.0;
  const count = 5;
  const padX = compact ? w * 0.08 : Math.min(54, w * 0.12);
  const gap = compact ? 6 : 10;
  const availW = Math.max(50, w - padX * 2);
  const cellW = Math.max(12, (availW - gap * (count - 1)) / count);
  const cellH = compact ? 24 : 32;
  const yDraft = h * 0.34;
  const yTarget = h * 0.63;

  // Phase 1: 0.0 - 2.0s Draft model spits out 5 tokens fast
  // Phase 2: 2.2 - 3.6s Target model verifies all 5 in parallel (0..3 accepted, 4 rejected & resampled)
  // Phase 3: 3.6 - 5.2s Hold result cleanly
  const verifyAmt = smoothstep(2.15, 2.75, cycle);
  const fixAmt = smoothstep(2.95, 3.45, cycle);

  // Parallel verification beam sweeping across target row
  if (verifyAmt > 0 && verifyAmt < 1) {
    const beamX = lerp(padX, padX + availW, verifyAmt);
    const beamGrd = ctx.createLinearGradient(beamX - 24, yTarget, beamX + 24, yTarget);
    beamGrd.addColorStop(0, 'rgba(77, 166, 136, 0)');
    beamGrd.addColorStop(0.5, 'rgba(77, 166, 136, 0.38)');
    beamGrd.addColorStop(1, 'rgba(77, 166, 136, 0)');
    ctx.fillStyle = beamGrd;
    ctx.fillRect(beamX - 24, yTarget - cellH * 0.9, 48, cellH * 1.8);
  }

  for (let i = 0; i < count; i++) {
    const x = padX + i * (cellW + gap);
    const draftAppear = clamp((cycle - i * 0.28) / 0.26);
    const sDraft = springEval(draftAppear, 240, 18);

    // Draft token block (top)
    if (sDraft > 0.02) {
      ctx.save();
      ctx.translate(x + cellW / 2, yDraft);
      ctx.scale(sDraft, sDraft);
      roundRect(ctx, -cellW / 2, -cellH / 2, cellW, cellH, 5);
      ctx.fillStyle = 'rgba(242, 237, 228, 0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 237, 228, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      if (!compact) {
        ctx.font = MONO_SM;
        ctx.fillStyle = INK_FG;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`d${i + 1}`, 0, 0.5);
      }
      ctx.restore();
    }

    // Target parallel verify token block (bottom)
    if (verifyAmt > 0.02) {
      const accepted = i < 4;
      const isFixed = !accepted && fixAmt > 0.2;
      const sTarget = easeOutCubic(verifyAmt);
      ctx.save();
      ctx.translate(x + cellW / 2, yTarget);
      ctx.scale(sTarget, sTarget);
      roundRect(ctx, -cellW / 2, -cellH / 2, cellW, cellH, 5);

      if (accepted) {
        ctx.fillStyle = JADE_SOFT;
        ctx.strokeStyle = JADE_DARK;
      } else {
        ctx.fillStyle = isFixed ? 'rgba(216, 90, 71, 0.34)' : 'rgba(216, 90, 71, 0.18)';
        ctx.strokeStyle = VERMILION_DARK;
      }
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (!compact) {
        ctx.font = MONO_SM;
        ctx.fillStyle = accepted ? JADE_DARK : VERMILION_DARK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(accepted ? '✓ OK' : isFixed ? '↻ FIX' : '×', 0, 0.5);
      }
      ctx.restore();

      // Subtle vertical connector from draft to target
      ctx.strokeStyle = accepted ? 'rgba(77, 166, 136, 0.3)' : 'rgba(216, 90, 71, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + cellW / 2, yDraft + cellH / 2 + 3);
      ctx.lineTo(x + cellW / 2, yTarget - cellH / 2 - 3);
      ctx.stroke();
    }
  }

  if (!compact) {
    ctx.font = MONO_SM;
    ctx.fillStyle = 'rgba(244, 239, 230, 0.84)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('DRAFT MODEL (FAST · 5 TOKENS)', padX, yDraft - cellH / 2 - 7);
    ctx.fillStyle = '#86efac';
    ctx.fillText('TARGET MODEL (1× PARALLEL VERIFY)', padX, yTarget - cellH / 2 - 7);

    drawBadge(ctx, '4 ACCEPTED + 1 RESAMPLED', w, h, true);
  }
}

export const DEMOS = {
  'clerestory-light': drawClerestoryLight,
  'cantilever': drawCantilever,
  'circuit-breaker': drawCircuitBreaker,
  'optimistic-locking': drawOptimisticLocking,
  'kv-cache-prefix': drawKvCachePrefix,
  'speculative-decoding': drawSpeculativeDecoding,
};
