// Wave 2 Slice 4: 17 Animation + 20 Composition (37 total) 60fps Art-Grade Canvas Demos.
// Pure Canvas 2D, deterministic, zero external assets, interactive pointer/click support.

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
  mulberry32,
  hash2D,
  valueNoise2D,
  fbm2D,
  drawPaperGrain,
  drawHalftone,
  drawWoodcutHatch,
  drawFilmGrain,
  drawVolumetricRays,
  drawBokehLayer,
  drawSpherePBR,
  createCamera3D,
  project3D,
  drawPerspectiveGrid,
  drawEditorialLabel,
} from '../engine.js';

const TWO_PI = Math.PI * 2;

function getPtr(state) {
  const p = state && state.pointer ? state.pointer : null;
  return {
    x: p && Number.isFinite(p.x) ? clamp(p.x, 0, 1) : 0.5,
    y: p && Number.isFinite(p.y) ? clamp(p.y, 0, 1) : 0.5,
    inside: Boolean(p && p.inside),
    down: Boolean(p && p.down),
    clicks: state && Number.isFinite(state.clickCount) ? state.clickCount : 0,
    isCard: Boolean(state && state.isCard),
  };
}

function getCustom(state, key, initFn) {
  if (!state) return initFn();
  if (!state.custom) state.custom = {};
  if (!state.custom[key]) state.custom[key] = initFn();
  return state.custom[key];
}

function mixRGB(a, b, t) {
  const k = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function rgbCss(c, a = 1) {
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(a, 0, 1).toFixed(3)})`;
}

// Bounded offscreen scratch canvas cache for silky 60fps blur / composite effects
const scratchMap = new Map();
function getScratch(key, cw, ch) {
  if (typeof document === 'undefined') return null;
  const w = Math.max(2, Math.round(cw));
  const h = Math.max(2, Math.round(ch));
  const hit = scratchMap.get(key);
  if (hit && hit.width === w && hit.height === h) return hit;
  if (scratchMap.size >= 16) {
    const oldest = scratchMap.keys().next().value;
    scratchMap.delete(oldest);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  scratchMap.set(key, c);
  return c;
}

// Analytic 2-bone IK solver in 2D
function solveIK2Bone(rx, ry, tx, ty, L1, L2, bendDir = 1) {
  const dx = tx - rx;
  const dy = ty - ry;
  const maxR = Math.max(0.001, L1 + L2 - 0.5);
  const minR = Math.abs(L1 - L2) + 0.5;
  const dist = clamp(Math.hypot(dx, dy), minR, maxR);
  const baseAng = Math.atan2(dy, dx);
  const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const angA = Math.acos(cosA);
  const jointAng = baseAng + bendDir * angA;
  const jx = rx + Math.cos(jointAng) * L1;
  const jy = ry + Math.sin(jointAng) * L1;
  const ex = rx + (dx / (Math.hypot(dx, dy) || 1)) * dist;
  const ey = ry + (dy / (Math.hypot(dx, dy) || 1)) * dist;
  return { jx, jy, ex, ey, jointAng, baseAng };
}

function rot3D(v, rx, ry, rz) {
  let { x, y, z } = v;
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const y1 = y * cx - z * sx;
  const z1 = y * sx + z * cx;
  y = y1; z = z1;
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const x2 = x * cy + z * sy;
  const z2 = -x * sy + z * cy;
  x = x2; z = z2;
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return { x: x * cz - y * sz, y: x * sz + y * cz, z };
}

// ═══════════════════════════════════════════════════════════════════════════
// PART A · ANIMATION (17 terms)
// ═══════════════════════════════════════════════════════════════════════════

// 1. sakuga-impact-cubes — 作画方块碎裂特效 (Yutapon Cubes)
function drawSakugaImpactCubes(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const mem = getCustom(state, 'sakuga', () => ({
    lastClick: 0,
    blastT: -10,
    ox: 0.5,
    oy: 0.72,
    seed: 1,
  }));
  if (ptr.clicks !== mem.lastClick) {
    mem.lastClick = ptr.clicks;
    mem.blastT = t;
    mem.ox = ptr.x;
    mem.oy = clamp(ptr.y, 0.25, 0.86);
    mem.seed = ptr.clicks + 1;
  }

  const cycle = 2.35;
  const useManual = mem.blastT >= 0 && t >= mem.blastT && (t - mem.blastT) < cycle;
  const localT = useManual ? (t - mem.blastT) : (t % cycle);
  const cycleSeed = useManual ? mem.seed * 31 : (Math.floor(t / cycle) + 1) * 17;
  const ox = (useManual ? mem.ox : 0.5 + Math.sin(cycleSeed) * 0.06) * w;
  const oy = (useManual ? mem.oy : 0.72) * h;

  // Dramatic anime dusk sky + battlefield ground
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#101424');
  sky.addColorStop(0.55, '#2b243b');
  sky.addColorStop(0.75, '#7a3540');
  sky.addColorStop(1, '#1d1820');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Impact flash on first 0.14s (impact frame punch)
  const flash = Math.max(0, 1 - localT / 0.14);
  if (flash > 0.02) {
    ctx.fillStyle = `rgba(255, 244, 214, ${(flash * 0.55).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Ground plane & jagged crater cracks
  const groundY = Math.max(oy, h * 0.66);
  const gGrad = ctx.createLinearGradient(0, groundY - 12, 0, h);
  gGrad.addColorStop(0, '#362d38');
  gGrad.addColorStop(1, '#141016');
  ctx.fillStyle = gGrad;
  ctx.fillRect(0, groundY - 6, w, h - groundY + 6);

  // Expanding anime shockwave ellipse
  const waveP = clamp(localT / 0.65, 0, 1);
  if (waveP < 1) {
    const rw = lerp(12, w * 0.68, easeOutCubic(waveP));
    const rh = rw * 0.24;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 224, 152, ${((1 - waveP) * 0.92).toFixed(3)})`;
    ctx.lineWidth = lerp(5.5, 1, waveP);
    ctx.beginPath();
    ctx.ellipse(ox, oy + 4, rw, rh, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  // Radial crater fracture lines
  ctx.save();
  ctx.strokeStyle = '#09070b';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const ang = -0.15 + (i / 8) * Math.PI * 1.15;
    const len = (24 + hash2D(i, cycleSeed, 3) * 62) * smoothstep(0, 0.15, localT);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(ang) * len * 0.5, oy + Math.sin(ang) * len * 0.18 + 3);
    ctx.lineTo(ox + Math.cos(ang) * len, oy + Math.sin(ang) * len * 0.28);
    ctx.stroke();
  }
  ctx.restore();

  // Cel smoke billows rising behind debris
  const stepT = Math.floor(localT * 15) / 15; // crisp 15fps sakuga feel
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI + (i / 7) * Math.PI;
    const dist = (18 + hash2D(i, cycleSeed, 9) * 58) * easeOutCubic(clamp(stepT / 1.1, 0, 1));
    const sx = ox + Math.cos(a) * dist * 1.3;
    const sy = oy + Math.sin(a) * dist * 0.55 - stepT * 18;
    const sr = (10 + hash2D(i, cycleSeed, 14) * 16) * (1 - clamp(stepT / 1.9, 0, 1) * 0.55);
    const alpha = clamp(1 - stepT / 1.95, 0, 1) * 0.72;
    if (sr > 2 && alpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#4e4154';
      ctx.beginPath();
      ctx.arc(sx, sy + 2, sr, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#e6d8cc';
      ctx.beginPath();
      ctx.arc(sx - sr * 0.16, sy - sr * 0.16, sr * 0.76, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  // 26 3D geometric Yutapon Cubes blasting outward & toward camera
  const cubes = [];
  const rng = mulberry32(cycleSeed + 101);
  for (let i = 0; i < 26; i++) {
    const ang = -Math.PI * 0.94 + rng() * Math.PI * 0.88;
    const spd = 75 + rng() * 195;
    const vz = 1.6 + rng() * 3.4; // flying toward camera!
    const sz = 7 + rng() * 14;
    const sx = 0.7 + rng() * 0.85;
    const sy = 0.6 + rng() * 0.75;
    const szScale = 0.65 + rng() * 0.75;
    const grav = 165 + rng() * 90;
    const spinX = (rng() - 0.5) * 8;
    const spinY = (rng() - 0.5) * 8;
    const spinZ = (rng() - 0.5) * 7;
    const zPos = Math.max(0.35, 3.8 - vz * localT * 0.68);
    const persp = 2.6 / zPos;
    const px = ox + Math.cos(ang) * spd * localT * (0.55 + persp * 0.35);
    const py = oy + Math.sin(ang) * spd * localT * 0.92 + 0.5 * grav * localT * localT;
    cubes.push({
      px, py, zPos, persp,
      size: sz * persp,
      sx, sy, szScale,
      rx: rng() * 6 + spinX * localT,
      ry: rng() * 6 + spinY * localT,
      rz: rng() * 6 + spinZ * localT,
      warm: i % 3 === 0,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd + grav * localT,
    });
  }
  // Painter's algorithm: farthest cubes first
  cubes.sort((a, b) => b.zPos - a.zPos);

  const verts = [
    { x: -1, y: -1, z: -1 }, { x: 1, y: -1, z: -1 },
    { x: 1, y: 1, z: -1 }, { x: -1, y: 1, z: -1 },
    { x: -1, y: -1, z: 1 }, { x: 1, y: -1, z: 1 },
    { x: 1, y: 1, z: 1 }, { x: -1, y: 1, z: 1 },
  ];
  const faces = [
    [0, 1, 2, 3], [4, 5, 6, 7],
    [0, 1, 5, 4], [2, 3, 7, 6],
    [0, 3, 7, 4], [1, 2, 6, 5],
  ];

  for (const cb of cubes) {
    if (cb.px < -60 || cb.px > w + 60 || cb.py < -60 || cb.py > h + 70) continue;
    const rVerts = verts.map((v) => {
      const scaled = { x: v.x * cb.sx, y: v.y * cb.sy, z: v.z * cb.szScale };
      return rot3D(scaled, cb.rx, cb.ry, cb.rz);
    });

    // Sakuga motion streak behind fast cubes
    if (localT > 0.04 && localT < 1.2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 200, 128, 0.35)';
      ctx.lineWidth = clamp(cb.size * 0.14, 1, 3.2);
      ctx.beginPath();
      ctx.moveTo(cb.px, cb.py);
      ctx.lineTo(cb.px - cb.vx * 0.055, cb.py - cb.vy * 0.055);
      ctx.stroke();
      ctx.restore();
    }

    const faceList = faces.map((idx) => {
      const p0 = rVerts[idx[0]], p1 = rVerts[idx[1]], p2 = rVerts[idx[2]], p3 = rVerts[idx[3]];
      const cz = (p0.z + p1.z + p2.z + p3.z) * 0.25;
      const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z;
      const vx = p2.x - p0.x, vy = p2.y - p0.y, vz = p2.z - p0.z;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const light = (-nx * 0.45 - ny * 0.72 + nz * 0.52) / nl;
      return { pts: [p0, p1, p2, p3], cz, light };
    });
    faceList.sort((a, b) => a.cz - b.cz);

    const drawFaces = faceList.slice(3); // front-most 3 faces
    for (const f of drawFaces) {
      ctx.beginPath();
      f.pts.forEach((p, k) => {
        const sx = cb.px + p.x * cb.size * 0.5;
        const sy = cb.py + p.y * cb.size * 0.5;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      // Bold 3-tone anime cel shading
      if (f.light > 0.35) {
        ctx.fillStyle = cb.warm ? '#f7c588' : '#d8cfc6';
      } else if (f.light > -0.15) {
        ctx.fillStyle = cb.warm ? '#9b5849' : '#6f6573';
      } else {
        ctx.fillStyle = '#1b1621';
      }
      ctx.fill();
      ctx.strokeStyle = '#070609';
      ctx.lineWidth = clamp(cb.size * 0.1, 1.3, 3.0);
      ctx.lineJoin = 'miter';
      ctx.stroke();

      // Bold black ink hatch line on shadowed faces
      if (f.light <= -0.15 && cb.size > 11) {
        const p0 = f.pts[0], p2 = f.pts[2];
        ctx.strokeStyle = 'rgba(255, 224, 180, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cb.px + p0.x * cb.size * 0.42, cb.py + p0.y * cb.size * 0.42);
        ctx.lineTo(cb.px + p2.x * cb.size * 0.42, cb.py + p2.y * cb.size * 0.42);
        ctx.stroke();
      }
    }
  }

  // Impact sparks
  for (let i = 0; i < 14; i++) {
    const a = hash2D(i, cycleSeed, 41) * TWO_PI;
    const d = (25 + hash2D(i, cycleSeed, 53) * 140) * easeOutCubic(clamp(localT / 0.85, 0, 1));
    const al = clamp(1 - localT / 0.9, 0, 1);
    if (al > 0.05) {
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,212,102,${al.toFixed(2)})` : `rgba(255,112,77,${al.toFixed(2)})`;
      ctx.fillRect(ox + Math.cos(a) * d, oy + Math.sin(a) * d * 0.7 - localT * 22, 3, 3);
    }
  }

  if (!ptr.isCard) {
    drawBadge(ctx, 'YUTAPON CUBES · CLICK TO DETONATE', w, h, true);
  }
}

// 2. speedlines-focus-burst — 放射集中线速度感 (Manga Speedlines)
function drawSpeedlinesFocusBurst(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const mem = getCustom(state, 'speedBurst', () => ({ lastClick: 0, burstAt: -10 }));
  if (ptr.clicks !== mem.lastClick) {
    mem.lastClick = ptr.clicks;
    mem.burstAt = t;
  }
  const burst = (mem.burstAt >= 0 && t >= mem.burstAt) ? Math.max(0, 1 - (t - mem.burstAt) / 0.45) : 0;
  const fx = (ptr.inside ? ptr.x : 0.5 + Math.sin(t * 1.15) * 0.14) * w;
  const fy = (ptr.inside ? ptr.y : 0.48 + Math.cos(t * 0.85) * 0.08) * h;

  // Crisp warm comic paper background
  const bg = ctx.createRadialGradient(fx, fy, 8, fx, fy, Math.hypot(w, h) * 0.78);
  bg.addColorStop(0, burst > 0.1 ? '#ffffff' : '#fffcf5');
  bg.addColorStop(0.45, '#f4ede0');
  bg.addColorStop(1, '#d8cebe');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'watercolor', tone: 'warm', alpha: 0.14, seed: 7 });

  // High-frequency stepped manga frame flicker (16fps)
  const frame = Math.floor(t * (16 + burst * 12));
  const maxR = Math.hypot(w, h) * 1.15;
  const coreR = Math.min(w, h) * (0.21 - burst * 0.045);

  // Outer halftone vignette ring
  drawHalftone(ctx, 0, 0, w, h, {
    spacing: 9,
    minRadius: 0.3,
    maxRadius: 2.0,
    color: 'rgba(18, 16, 20, 0.16)',
    intensityFn: (nx, ny) => {
      const d = Math.hypot((nx * w - fx) / w, (ny * h - fy) / h);
      return smoothstep(0.28, 0.72, d);
    },
  });

  // 136 tapered black & white ink speedline wedges radiating from focal point
  const count = 136;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const baseA = (i / count) * TWO_PI;
    const jitter = (hash2D(i, frame, 11) - 0.5) * 0.022;
    const ang = baseA + jitter;
    const thick = (0.004 + Math.pow(hash2D(i, frame, 23), 2.4) * 0.022);
    const innerMul = 0.88 + hash2D(i, frame, 37) * 0.78;
    const r0 = coreR * innerMul;
    const r1 = maxR;

    ctx.beginPath();
    ctx.moveTo(fx + Math.cos(ang) * r0, fy + Math.sin(ang) * r0);
    ctx.lineTo(fx + Math.cos(ang - thick) * r1, fy + Math.sin(ang - thick) * r1);
    ctx.lineTo(fx + Math.cos(ang + thick) * r1, fy + Math.sin(ang + thick) * r1);
    ctx.closePath();
    ctx.fillStyle = i % 9 === 0 ? '#c92a2a' : '#121116';
    ctx.globalAlpha = i % 9 === 0 ? 0.28 : (0.72 + hash2D(i, frame, 49) * 0.28);
    ctx.fill();
  }
  ctx.restore();

  // Secondary razor-thin white flash needles slicing across
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 253, 248, 0.85)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * TWO_PI + hash2D(i, frame, 71) * 0.2;
    const r0 = coreR * (0.75 + hash2D(i, frame, 83) * 0.5);
    ctx.beginPath();
    ctx.moveTo(fx + Math.cos(ang) * r0, fy + Math.sin(ang) * r0);
    ctx.lineTo(fx + Math.cos(ang) * maxR, fy + Math.sin(ang) * maxR);
    ctx.stroke();
  }
  ctx.restore();

  // Static protagonist silhouette / manga runner bust in the focal eye — still yet charging!
  const s = Math.min(w, h) * 0.0042;
  const microShakeX = (hash2D(frame, 1, 9) - 0.5) * 2.2;
  const microShakeY = (hash2D(frame, 2, 9) - 0.5) * 2.2;
  ctx.save();
  ctx.translate(fx + microShakeX, fy + microShakeY);
  ctx.scale(s, s);

  // Flowing crimson action scarf streaming dramatically
  ctx.fillStyle = '#d62828';
  ctx.strokeStyle = '#111014';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-8, 12);
  ctx.quadraticCurveTo(-36, 4 + Math.sin(t * 22) * 5, -62, -6 + Math.cos(t * 20) * 6);
  ctx.lineTo(-54, 14 + Math.sin(t * 18) * 4);
  ctx.quadraticCurveTo(-28, 22, -4, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Shoulders & jacket collar
  ctx.fillStyle = '#1e2230';
  ctx.beginPath();
  ctx.moveTo(-26, 44);
  ctx.lineTo(-18, 14);
  ctx.lineTo(18, 14);
  ctx.lineTo(28, 44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Face & sharp anime jaw
  ctx.fillStyle = '#fdf3e7';
  ctx.beginPath();
  ctx.moveTo(-13, -12);
  ctx.lineTo(13, -12);
  ctx.lineTo(11, 6);
  ctx.lineTo(0, 15);
  ctx.lineTo(-11, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fierce manga eyes + glints
  ctx.fillStyle = '#111014';
  ctx.fillRect(-9, -4, 6, 3.2);
  ctx.fillRect(3, -4, 6, 3.2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-7, -3.5, 2, 1.5);
  ctx.fillRect(5, -3.5, 2, 1.5);

  // Spiky wind-swept hair spikes
  ctx.fillStyle = '#15161f';
  ctx.beginPath();
  ctx.moveTo(-16, -6);
  ctx.lineTo(-28, -16);
  ctx.lineTo(-13, -16);
  ctx.lineTo(-18, -32);
  ctx.lineTo(-3, -22);
  ctx.lineTo(8, -34);
  ctx.lineTo(11, -20);
  ctx.lineTo(26, -24);
  ctx.lineTo(16, -8);
  ctx.lineTo(12, -13);
  ctx.lineTo(-12, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (!ptr.isCard) {
    drawBadge(ctx, 'MANGA SPEEDLINES · MOVE FOCAL EYE', w, h, true);
  }
}

// 3. limited-animation-bank — 有限动画省帧表演 (Limited Animation & Held Cel)
function drawLimitedAnimationBank(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Slow Tezuka / Satoshi Kon dramatic push-in camera pan over a rich painted static plate
  const push = ptr.inside ? ptr.x : (Math.sin(t * 0.45) * 0.5 + 0.5);
  const camZoom = lerp(1.0, 1.14, push);
  const camPanX = lerp(-w * 0.04, w * 0.04, push);

  // 3-frame cel bank stepping at 5fps (click toggles full-frame smooth 24fps comparison!)
  const fullMode = (ptr.clicks % 2) === 1;
  const celIdx = Math.floor(t * 5) % 3;
  const smoothWave = Math.sin(t * 5.2) * 13;

  ctx.save();
  ctx.translate(w * 0.5 + camPanX, h * 0.5);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // Rich painted static sunset Tokyo rooftop sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#141736');
  sky.addColorStop(0.38, '#4a2852');
  sky.addColorStop(0.72, '#c85a46');
  sky.addColorStop(1, '#f4b266');
  ctx.fillStyle = sky;
  ctx.fillRect(-30, -30, w + 60, h + 60);

  // Distant sunset clouds (held painting)
  ctx.fillStyle = 'rgba(255, 206, 148, 0.25)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(w * (0.18 + i * 0.24), h * (0.28 + (i % 2) * 0.09), w * 0.16, h * 0.035, 0, 0, TWO_PI);
    ctx.fill();
  }

  // City skyline silhouette (held matte painting)
  ctx.fillStyle = '#1b1629';
  const bldgs = [0.06, 0.12, 0.2, 0.29, 0.38, 0.48, 0.57, 0.68, 0.78, 0.88];
  bldgs.forEach((bx, i) => {
    const bw = w * (0.07 + hash2D(i, 3, 5) * 0.05);
    const bh = h * (0.18 + hash2D(i, 7, 11) * 0.26);
    ctx.fillRect(bx * w - bw * 0.5, h * 0.84 - bh, bw, bh + 40);
    // Warm tiny windows
    ctx.fillStyle = 'rgba(255, 214, 128, 0.55)';
    for (let r = 0; r < 3; r++) {
      if (hash2D(i, r, 19) > 0.35) {
        ctx.fillRect(bx * w - bw * 0.28 + r * 5, h * 0.84 - bh + 8 + r * 7, 2.5, 4);
      }
    }
    ctx.fillStyle = '#1b1629';
  });

  // Rooftop chain-link fence & railing
  ctx.strokeStyle = 'rgba(18, 14, 26, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-20, h * 0.78);
  ctx.lineTo(w + 20, h * 0.78);
  ctx.stroke();

  // Held foreground character bust (zero torso movement — pure held cel!)
  const cx = w * 0.52;
  const cy = h * 0.55;
  const sc = Math.min(w, h) * 0.0052;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sc, sc);

  // Coat shoulders (100% static held cel)
  ctx.fillStyle = '#1d2236';
  ctx.strokeStyle = '#0b0c14';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-62, 95);
  ctx.quadraticCurveTo(-48, 30, -24, 20);
  ctx.lineTo(24, 20);
  ctx.quadraticCurveTo(50, 32, 66, 95);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm golden rim light on held shoulder
  ctx.strokeStyle = '#ffbe76';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(24, 21);
  ctx.quadraticCurveTo(49, 32, 62, 82);
  ctx.stroke();

  // Static neck & calm dramatic face profile
  ctx.fillStyle = '#f5dac4';
  ctx.strokeStyle = '#1a121b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(-10, 4, 20, 22);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -14, 22, 27, 0, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();

  // Cheek shadow plane
  ctx.fillStyle = 'rgba(130, 62, 82, 0.28)';
  ctx.beginPath();
  ctx.arc(-6, -12, 18, Math.PI * 0.45, Math.PI * 1.45);
  ctx.fill();

  // ANIMATED BANK LAYER 1: 3-frame blinking / glinting eyes
  const eyeOpen = celIdx === 2 ? 0.25 : 1.0;
  [-9, 9].forEach((ex) => {
    ctx.fillStyle = '#15121f';
    ctx.beginPath();
    ctx.ellipse(ex, -15, 5.5, 4.2 * eyeOpen, 0, 0, TWO_PI);
    ctx.fill();
    if (eyeOpen > 0.5) {
      // Shimmering glint shifts subtly between frame 0 & 1
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.arc(ex + (celIdx === 0 ? 1.5 : 2.2), -16.5, celIdx === 1 ? 2.1 : 1.5, 0, TWO_PI);
      ctx.fill();
    }
  });

  // Held head hair crown
  ctx.fillStyle = '#181829';
  ctx.beginPath();
  ctx.arc(0, -20, 25, Math.PI * 0.92, Math.PI * 2.08);
  ctx.lineTo(24, -8);
  ctx.lineTo(-24, -8);
  ctx.closePath();
  ctx.fill();

  // ANIMATED BANK LAYER 2: 3-frame fluttering hair strands & scarf tail!
  const waveOffsets = [-10, 4, 14];
  const wy = fullMode ? smoothWave : waveOffsets[celIdx];
  ctx.fillStyle = '#181829';
  ctx.strokeStyle = '#ffaa64';
  ctx.lineWidth = 1.4;
  for (let s = 0; s < 3; s++) {
    const sy = -18 + s * 10;
    ctx.beginPath();
    ctx.moveTo(-22, sy);
    ctx.quadraticCurveTo(-48, sy - 6 + wy * (0.6 + s * 0.25), -74 - s * 7, sy + 6 - wy * 0.8);
    ctx.quadraticCurveTo(-48, sy + 8 + wy * 0.4, -22, sy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Crimson scarf edge cycling 3 frames
  ctx.fillStyle = '#d64545';
  ctx.strokeStyle = '#120f18';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-22, 20);
  ctx.quadraticCurveTo(-55, 18 + wy * 0.9, -82, 26 - wy * 0.6);
  ctx.lineTo(-76, 38 - wy * 0.5);
  ctx.quadraticCurveTo(-48, 30 + wy * 0.8, -18, 32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  ctx.restore();

  drawFilmGrain(ctx, w, h, t, 0.07, { fps: 12 });

  // 3-Frame Cel Bank Strip HUD (detail mode only)
  if (!ptr.isCard) {
    const bw = 34, bh = 18, gap = 5;
    const sx = w - (bw * 3 + gap * 2) - 12;
    const sy = 12;
    for (let i = 0; i < 3; i++) {
      const active = i === celIdx;
      roundRect(ctx, sx + i * (bw + gap), sy, bw, bh, 4);
      ctx.fillStyle = active ? 'rgba(255, 190, 118, 0.92)' : 'rgba(18, 16, 26, 0.72)';
      ctx.fill();
      ctx.strokeStyle = active ? '#fff4d6' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = active ? '#15121d' : '#e2ddd5';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`C${i + 1}`, sx + i * (bw + gap) + bw * 0.5, sy + bh * 0.5 + 0.5);
    }
    drawBadge(ctx, fullMode ? 'FULL 24FPS · CLICK FOR 3-CEL BANK' : 'LIMITED CEL · 3 FRAMES · CLICK TOGGLE', w, h, true);
  }
}

// 4. multiplane-camera-layers — 多平面赛璐璐纵深台 (Multiplane Camera Parallax)
function drawMultiplaneCameraLayers(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Dolly zoom pushes forward along Z through 5 glass cel layers toward the full moon
  const dolly = ptr.inside ? ptr.y : (Math.sin(t * 0.72 - 0.5) * 0.5 + 0.5);
  const pan = ptr.inside ? (ptr.x - 0.5) * 2 : Math.sin(t * 0.55) * 0.7;

  // Plane 5 (Z = 5.0): Indigo night sky + luminous full moon + stars
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a1228');
  sky.addColorStop(0.55, '#192b52');
  sky.addColorStop(1, '#2b3e63');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const zScale = (depth) => 1 + dolly * (0.95 / depth);
  const zShiftX = (depth) => -pan * (w * 0.16) / depth;

  // Plane 5: Stars & Moon
  ctx.save();
  ctx.translate(w * 0.5 + zShiftX(4.8), h * 0.36);
  ctx.scale(zScale(4.8), zScale(4.8));
  for (let i = 0; i < 32; i++) {
    const sx = (hash2D(i, 1, 7) - 0.5) * w * 1.1;
    const sy = (hash2D(i, 2, 7) - 0.5) * h * 0.7;
    const tw = 0.4 + 0.6 * Math.sin(t * 2.5 + i);
    ctx.fillStyle = `rgba(255, 248, 224, ${(tw * 0.75).toFixed(2)})`;
    ctx.fillRect(sx, sy, 1.8, 1.8);
  }
  const moonR = Math.min(w, h) * 0.13;
  const mGlow = ctx.createRadialGradient(0, 0, moonR * 0.3, 0, 0, moonR * 3.1);
  mGlow.addColorStop(0, 'rgba(255, 245, 210, 0.52)');
  mGlow.addColorStop(0.45, 'rgba(176, 212, 255, 0.16)');
  mGlow.addColorStop(1, 'rgba(176, 212, 255, 0)');
  ctx.fillStyle = mGlow;
  ctx.beginPath();
  ctx.arc(0, 0, moonR * 3.1, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#fff7db';
  ctx.beginPath();
  ctx.arc(0, 0, moonR, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Plane 4 (Z = 3.2): Distant misty blue mountains
  ctx.save();
  ctx.translate(w * 0.5 + zShiftX(3.0), h * 0.56);
  ctx.scale(zScale(3.0), zScale(3.0));
  ctx.fillStyle = '#1f3358';
  ctx.beginPath();
  ctx.moveTo(-w * 0.7, h * 0.5);
  ctx.lineTo(-w * 0.55, -h * 0.08);
  ctx.lineTo(-w * 0.28, -h * 0.22);
  ctx.lineTo(-w * 0.04, -h * 0.04);
  ctx.lineTo(w * 0.24, -h * 0.24);
  ctx.lineTo(w * 0.52, -h * 0.05);
  ctx.lineTo(w * 0.7, h * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Plane 3 (Z = 2.0): Storybook village cottages on hillside with warm amber windows
  ctx.save();
  ctx.translate(w * 0.5 + zShiftX(1.9), h * 0.66);
  ctx.scale(zScale(1.9), zScale(1.9));
  ctx.fillStyle = '#182840';
  ctx.beginPath();
  ctx.moveTo(-w * 0.7, h * 0.5);
  ctx.quadraticCurveTo(-w * 0.2, -h * 0.08, w * 0.05, h * 0.02);
  ctx.quadraticCurveTo(w * 0.35, -h * 0.12, w * 0.7, h * 0.5);
  ctx.closePath();
  ctx.fill();

  const houses = [
    { x: -w * 0.22, y: -h * 0.04, s: 1.0 },
    { x: w * 0.22, y: -h * 0.05, s: 1.1 },
    { x: -w * 0.06, y: 0, s: 0.78 },
  ];
  houses.forEach((hs) => {
    ctx.fillStyle = '#131d30';
    ctx.fillRect(hs.x - 12 * hs.s, hs.y - 12 * hs.s, 24 * hs.s, 18 * hs.s);
    ctx.beginPath();
    ctx.moveTo(hs.x - 16 * hs.s, hs.y - 11 * hs.s);
    ctx.lineTo(hs.x, hs.y - 24 * hs.s);
    ctx.lineTo(hs.x + 16 * hs.s, hs.y - 11 * hs.s);
    ctx.closePath();
    ctx.fill();
    // Warm cottage lantern window
    ctx.fillStyle = '#ffcf70';
    ctx.fillRect(hs.x - 4 * hs.s, hs.y - 7 * hs.s, 8 * hs.s, 8 * hs.s);
  });
  ctx.restore();

  // Plane 2 (Z = 1.2): Midground forest pine trunks & drifting fireflies
  ctx.save();
  ctx.translate(w * 0.5 + zShiftX(1.15), h * 0.55);
  ctx.scale(zScale(1.15), zScale(1.15));
  [-0.36, -0.25, 0.27, 0.39].forEach((tx, idx) => {
    const x = tx * w;
    ctx.fillStyle = '#0e1726';
    ctx.fillRect(x - 6, -h * 0.55, 12, h * 1.1);
    // Stylized pine foliage clusters
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(x - 28 + k * 4, -h * 0.14 - k * 24);
      ctx.lineTo(x, -h * 0.32 - k * 24);
      ctx.lineTo(x + 28 - k * 4, -h * 0.14 - k * 24);
      ctx.closePath();
      ctx.fill();
    }
    // Glowing firefly drifting on plane 2
    const fx = x + Math.sin(t * 2.1 + idx * 2) * 18;
    const fy = Math.cos(t * 1.7 + idx) * 18;
    ctx.fillStyle = '#ffe58f';
    ctx.beginPath();
    ctx.arc(fx, fy, 2.2, 0, TWO_PI);
    ctx.fill();
  });
  ctx.restore();

  // Plane 1 (Z = 0.65, closest glass sheet): Dark foreground tree arch & overhanging leaves
  ctx.save();
  ctx.translate(w * 0.5 + zShiftX(0.65), h * 0.5);
  ctx.scale(zScale(0.65), zScale(0.65));
  ctx.fillStyle = '#060a14';
  // Left trunk & bough
  ctx.beginPath();
  ctx.moveTo(-w * 0.56, h * 0.55);
  ctx.lineTo(-w * 0.39, h * 0.55);
  ctx.quadraticCurveTo(-w * 0.42, 0, -w * 0.32, -h * 0.48);
  ctx.lineTo(-w * 0.12, -h * 0.38);
  ctx.lineTo(-w * 0.56, -h * 0.55);
  ctx.closePath();
  ctx.fill();
  // Right trunk & bough
  ctx.beginPath();
  ctx.moveTo(w * 0.56, h * 0.55);
  ctx.lineTo(w * 0.39, h * 0.55);
  ctx.quadraticCurveTo(w * 0.43, 0, w * 0.32, -h * 0.48);
  ctx.lineTo(w * 0.1, -h * 0.36);
  ctx.lineTo(w * 0.56, -h * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle vertical glass-plate depth indicator on right edge (non-card)
  if (!ptr.isCard) {
    const gx = w - 24;
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const gy = 26 + i * 14;
      ctx.strokeStyle = `rgba(186, 220, 255, ${(0.25 + (4 - i) * 0.15).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx - 8, gy);
      ctx.lineTo(gx + 8, gy - 4);
      ctx.stroke();
    }
    // Camera lens arrow pushing through plates
    const ay = 26 + dolly * 56;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(gx, ay, 3.2, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    drawBadge(ctx, `MULTIPLANE · 5 PLANES · Z ${(1 + dolly * 2.4).toFixed(1)}x`, w, h, true);
  }
}

// 5. rotoscoping-live-trace — 真人实拍转描动画 (Rotoscoping)
function drawRotoscopingLiveTrace(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Slider: 0 = tight faithful film trace, 1 = loose dreamy painterly boil
  const looseness = ptr.inside ? ptr.x : (Math.sin(t * 0.8) * 0.5 + 0.5);

  // Warm nostalgic film backdrop transitioning to painterly parchment
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, rgbCss(mixRGB([26, 24, 30], [238, 228, 210], looseness)));
  bg.addColorStop(1, rgbCss(mixRGB([42, 34, 40], [216, 198, 174], looseness)));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'watercolor', tone: looseness > 0.5 ? 'warm' : 'dark', alpha: 0.18, seed: 33 });

  // Dancer pose kinematics (continuous fluid contemporary dance motion)
  const cx = w * 0.5;
  const baseY = h * 0.78;
  const sc = Math.min(w, h) * 0.0046;
  const sway = Math.sin(t * 2.1) * 16;
  const hipX = cx + sway * sc;
  const hipY = baseY - 46 * sc + Math.abs(Math.sin(t * 2.1)) * 6 * sc;
  const shX = hipX + Math.sin(t * 2.1 + 0.5) * 14 * sc;
  const shY = hipY - 38 * sc;
  const headX = shX + Math.sin(t * 2.1 + 0.9) * 8 * sc;
  const headY = shY - 16 * sc;

  const lArmX = shX - (36 + Math.cos(t * 2.1) * 16) * sc;
  const lArmY = shY - (18 + Math.sin(t * 2.1) * 22) * sc;
  const rArmX = shX + (38 + Math.sin(t * 2.1) * 18) * sc;
  const rArmY = shY - (12 - Math.cos(t * 2.1) * 24) * sc;
  const lFootX = cx - 20 * sc + Math.sin(t * 2.1) * 10 * sc;
  const lFootY = baseY;
  const rFootX = cx + 22 * sc + Math.cos(t * 2.1) * 18 * sc;
  const rFootY = baseY - Math.max(0, Math.sin(t * 2.1)) * 26 * sc;

  // Stage spotlight & live-action film plate silhouette (fades as looseness increases)
  const filmAlpha = lerp(0.88, 0.16, looseness);
  ctx.save();
  ctx.globalAlpha = filmAlpha;
  const spot = ctx.createRadialGradient(cx, h * 0.52, 8, cx, h * 0.52, Math.min(w, h) * 0.45);
  spot.addColorStop(0, 'rgba(255, 224, 178, 0.34)');
  spot.addColorStop(1, 'rgba(255, 224, 178, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  // Smooth live-action figure silhouette
  ctx.strokeStyle = '#d4b89c';
  ctx.fillStyle = '#c89e7c';
  ctx.lineCap = 'round';
  ctx.lineWidth = 7 * sc;
  ctx.beginPath();
  ctx.moveTo(shX, shY); ctx.quadraticCurveTo((shX + lArmX) * 0.5, shY - 12 * sc, lArmX, lArmY);
  ctx.moveTo(shX, shY); ctx.quadraticCurveTo((shX + rArmX) * 0.5, shY - 10 * sc, rArmX, rArmY);
  ctx.moveTo(hipX, hipY); ctx.lineTo(lFootX, lFootY);
  ctx.moveTo(hipX, hipY); ctx.lineTo(rFootX, rFootY);
  ctx.stroke();

  // Flowing skirt fill
  ctx.fillStyle = '#b45348';
  ctx.beginPath();
  ctx.moveTo(shX - 8 * sc, shY + 4 * sc);
  ctx.lineTo(shX + 8 * sc, shY + 4 * sc);
  ctx.lineTo(hipX + 26 * sc + Math.cos(t * 2.1) * 12 * sc, hipY + 26 * sc);
  ctx.quadraticCurveTo(hipX, hipY + 34 * sc, hipX - 28 * sc + Math.sin(t * 2.1) * 10 * sc, hipY + 24 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(headX, headY, 9.5 * sc, 0, TWO_PI);
  ctx.fillStyle = '#e2c5ab';
  ctx.fill();
  ctx.restore();

  // ROTOSCOPED LIVE-TRACE LAYER: 12fps hand-traced charcoal & oil-paint contours
  const traceFrame = Math.floor(t * 12);
  const jitterAmp = lerp(1.1, 8.5, looseness) * sc;
  const jPt = (x, y, id) => ({
    x: x + (hash2D(id, traceFrame, 13) - 0.5) * 2 * jitterAmp,
    y: y + (hash2D(id, traceFrame, 29) - 0.5) * 2 * jitterAmp,
  });

  // Painterly oil-paint color strokes (stronger when dreamlike)
  const paintPasses = looseness > 0.25 ? 2 : 1;
  for (let p = 0; p < paintPasses; p++) {
    const off = p * 17;
    const s0 = jPt(shX, shY, 1 + off);
    const s1 = jPt(hipX + 28 * sc + Math.cos(t * 2.1) * 12 * sc, hipY + 26 * sc, 2 + off);
    const s2 = jPt(hipX - 28 * sc + Math.sin(t * 2.1) * 10 * sc, hipY + 24 * sc, 3 + off);
    ctx.save();
    ctx.globalAlpha = lerp(0.32, 0.72, looseness);
    ctx.fillStyle = p === 0 ? '#d9534f' : '#f0ad4e';
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.lineTo(s2.x, s2.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Boiling charcoal trace strokes (multiple sketchy passes)
  const strokes = [
    [shX, shY, lArmX, lArmY],
    [shX, shY, rArmX, rArmY],
    [shX, shY, hipX, hipY],
    [hipX, hipY, lFootX, lFootY],
    [hipX, hipY, rFootX, rFootY],
    [shX - 9 * sc, shY, hipX - 28 * sc + Math.sin(t * 2.1) * 10 * sc, hipY + 24 * sc],
    [shX + 9 * sc, shY, hipX + 26 * sc + Math.cos(t * 2.1) * 12 * sc, hipY + 26 * sc],
  ];

  ctx.save();
  ctx.lineCap = 'round';
  const traceCount = looseness > 0.4 ? 3 : 2;
  for (let pass = 0; pass < traceCount; pass++) {
    ctx.strokeStyle = pass === 0
      ? (looseness > 0.5 ? '#1c1816' : '#fff4de')
      : (pass === 1 ? 'rgba(42, 92, 138, 0.72)' : 'rgba(204, 72, 54, 0.55)');
    ctx.lineWidth = (pass === 0 ? 2.2 : 1.4) * (1 + looseness * 0.45);
    strokes.forEach((seg, idx) => {
      const a = jPt(seg[0], seg[1], idx * 5 + pass * 40);
      const b = jPt(seg[2], seg[3], idx * 5 + 1 + pass * 40);
      const mid = jPt((seg[0] + seg[2]) * 0.5, (seg[1] + seg[3]) * 0.5, idx * 5 + 2 + pass * 40);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mid.x, mid.y, b.x, b.y);
      ctx.stroke();
    });
    // Traced head ellipse
    const hc = jPt(headX, headY, 90 + pass * 7);
    ctx.beginPath();
    ctx.arc(hc.x, hc.y, 10 * sc, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();

  drawFilmGrain(ctx, w, h, t, 0.08, { fps: 12 });

  if (!ptr.isCard) {
    const modeLabel = looseness < 0.35 ? 'TIGHT REALISM' : (looseness < 0.7 ? 'HYBRID TRACE' : 'DREAMLIKE BOIL');
    drawBadge(ctx, `ROTOSCOPE · ${modeLabel} ${Math.round(looseness * 100)}%`, w, h, looseness <= 0.5);
  }
}

// 6. cutout-paper-rig — 剪纸关节铰链动画 (Cutout / Paper-Hinge Animation)
function drawCutoutPaperRig(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Stepped 10fps stop-motion clock for charming paper-cut rhythm
  const stepT = Math.floor(t * 10) / 10;

  // Warm backlit Xuan paper / shadow-puppet stage
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 12, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.7);
  bg.addColorStop(0, '#f7eedb');
  bg.addColorStop(0.65, '#e8d7b8');
  bg.addColorStop(1, '#c9b08a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.22, seed: 51 });

  // Subtle decorative cut-paper clouds in background
  ctx.save();
  ctx.fillStyle = 'rgba(138, 114, 88, 0.16)';
  for (let i = 0; i < 3; i++) {
    const cx = ((w * (0.2 + i * 0.34) + stepT * 12) % (w + 80)) - 40;
    const cy = h * (0.2 + (i % 2) * 0.12);
    roundRect(ctx, cx - 28, cy - 8, 56, 16, 8);
    ctx.fill();
  }
  ctx.restore();

  const cx = w * 0.5;
  const cy = h * 0.52;
  const sc = Math.min(w, h) * 0.0048;

  // Interactive pose targeting: pointer pulls the puppet's right arm & head tilt
  const targetAng = ptr.inside
    ? Math.atan2(ptr.y * h - (cy - 12 * sc), ptr.x * w - (cx + 12 * sc))
    : -0.4 + Math.sin(stepT * 2.8) * 0.65;

  const torsoTilt = Math.sin(stepT * 2.4) * 0.08 + (ptr.inside ? (ptr.x - 0.5) * 0.25 : 0);
  const lArmAng = Math.PI * 0.75 + Math.cos(stepT * 2.8) * 0.45;
  const lForeAng = 0.55 + Math.sin(stepT * 2.8 + 0.8) * 0.4;
  const rArmAng = targetAng;
  const rForeAng = -0.45 + Math.cos(stepT * 3.1) * 0.35;
  const lLegAng = Math.PI * 0.5 + Math.sin(stepT * 2.8) * 0.28;
  const rLegAng = Math.PI * 0.5 - Math.sin(stepT * 2.8) * 0.28;

  // Helper to draw a torn-edge cut-paper limb with lifted page shadow + brass hinge rivet
  function drawPaperPiece(len, width, color, accent, lift) {
    ctx.save();
    // Lifted page-turn shadow
    ctx.shadowColor = 'rgba(38, 26, 16, 0.32)';
    ctx.shadowBlur = 4 + lift * 6;
    ctx.shadowOffsetX = 3 + lift * 4;
    ctx.shadowOffsetY = 4 + lift * 5;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-width * 0.45, -width * 0.4);
    ctx.lineTo(len * 0.35, -width * 0.52);
    ctx.lineTo(len * 0.72, -width * 0.44);
    ctx.lineTo(len + width * 0.35, -width * 0.28);
    ctx.lineTo(len + width * 0.45, 0);
    ctx.lineTo(len + width * 0.3, width * 0.32);
    ctx.lineTo(len * 0.55, width * 0.5);
    ctx.lineTo(-width * 0.42, width * 0.42);
    ctx.closePath();
    ctx.fill();

    // Torn white paper fibrous edge highlight
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Folk ink-cut pattern stripe
    if (accent) {
      ctx.fillStyle = accent;
      ctx.fillRect(len * 0.28, -width * 0.2, len * 0.36, width * 0.4);
    }

    // Brass split-pin paper hinge rivet at origin (0,0)
    ctx.fillStyle = '#d4a348';
    ctx.strokeStyle = '#3b2912';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 3.3, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy + Math.abs(Math.sin(stepT * 2.8)) * -6 * sc);
  ctx.scale(sc, sc);
  ctx.rotate(torsoTilt);

  // Back leg
  ctx.save();
  ctx.translate(-10, 26);
  ctx.rotate(lLegAng);
  drawPaperPiece(34, 15, '#2b3a4a', '#e8d7b8', 0.3);
  ctx.translate(32, 0);
  ctx.rotate(0.25 + Math.cos(stepT * 2.8) * 0.25);
  drawPaperPiece(28, 12, '#1f2937', null, 0.4);
  ctx.restore();

  // Front leg
  ctx.save();
  ctx.translate(10, 26);
  ctx.rotate(rLegAng);
  drawPaperPiece(34, 15, '#35495e', '#f4d35e', 0.6);
  ctx.translate(32, 0);
  ctx.rotate(-0.2 + Math.sin(stepT * 2.8) * 0.25);
  drawPaperPiece(28, 12, '#1f2937', null, 0.7);
  ctx.restore();

  // Back arm
  ctx.save();
  ctx.translate(-16, -16);
  ctx.rotate(lArmAng);
  drawPaperPiece(30, 13, '#b83b3b', '#f7eedb', 0.5);
  ctx.translate(28, 0);
  ctx.rotate(lForeAng);
  drawPaperPiece(26, 11, '#d95d39', null, 0.8);
  ctx.restore();

  // Cutout torso robe (ink crimson + paper cutout motif)
  ctx.save();
  ctx.shadowColor = 'rgba(38, 26, 16, 0.34)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#9e2a2b';
  ctx.beginPath();
  ctx.moveTo(-20, -24);
  ctx.lineTo(20, -24);
  ctx.lineTo(26, 30);
  ctx.lineTo(-26, 30);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255, 248, 234, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Cutout diamond folk ornament
  ctx.fillStyle = '#f4d35e';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(9, 4); ctx.lineTo(0, 18); ctx.lineTo(-9, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Head on neck hinge
  ctx.save();
  ctx.translate(0, -28);
  ctx.rotate(Math.sin(stepT * 2.4 + 0.5) * 0.14);
  ctx.shadowColor = 'rgba(38, 26, 16, 0.3)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#f3dfbe';
  ctx.beginPath();
  ctx.arc(0, -16, 17, 0, TWO_PI);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // Shadow-puppet ink hair cap
  ctx.fillStyle = '#1b1d24';
  ctx.beginPath();
  ctx.arc(0, -19, 17.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.closePath();
  ctx.fill();
  // Expressive cut-paper eyes
  ctx.fillStyle = '#1b1d24';
  ctx.beginPath();
  ctx.arc(-5, -14, 2.2, 0, TWO_PI);
  ctx.arc(6, -14, 2.2, 0, TWO_PI);
  ctx.fill();
  // Neck rivet
  ctx.fillStyle = '#d4a348';
  ctx.strokeStyle = '#3b2912';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Front interactive arm (controlled by pointer!)
  ctx.save();
  ctx.translate(16, -16);
  ctx.rotate(rArmAng - torsoTilt);
  drawPaperPiece(31, 13, '#c94238', '#f4d35e', 0.95);
  ctx.translate(29, 0);
  ctx.rotate(rForeAng);
  drawPaperPiece(27, 11, '#e07a5f', null, 1.15);
  ctx.restore();

  ctx.restore();

  if (!ptr.isCard) {
    drawBadge(ctx, 'CUTOUT PAPER RIG · MOVE TO POSE HINGE', w, h, false);
  }
}

// 7. claymation-thumbprint — 黏土定格指痕肌理 (Stop-Motion Claymation Craft)
function drawClaymationThumbprint(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Authentic 12fps stop-motion clock!
  const frame = Math.floor(t * 12);
  const stepT = frame / 12;

  // Cozy miniature studio stage with warm tungsten key light
  const bg = ctx.createRadialGradient(w * 0.36, h * 0.28, 12, w * 0.5, h * 0.55, Math.hypot(w, h) * 0.72);
  bg.addColorStop(0, '#504239');
  bg.addColorStop(0.55, '#2f2722');
  bg.addColorStop(1, '#1a1513');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Miniature tabletop horizon
  const tableY = h * 0.76;
  const tbl = ctx.createLinearGradient(0, tableY, 0, h);
  tbl.addColorStop(0, '#6a584a');
  tbl.addColorStop(1, '#3b3028');
  ctx.fillStyle = tbl;
  ctx.fillRect(0, tableY, w, h - tableY);

  // Soft studio contact shadow
  const cx = w * 0.5;
  const bounce = Math.abs(Math.sin(stepT * 3.1)) * 10;
  ctx.fillStyle = 'rgba(18, 12, 8, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, tableY + 6, 46 - bounce * 0.6, 11, 0, 0, TWO_PI);
  ctx.fill();

  const sc = Math.min(w, h) * 0.0048;
  const lx = ptr.inside ? (ptr.x - 0.5) * 2 : -0.55;
  const ly = ptr.inside ? (ptr.y - 0.5) * 2 : -0.65;

  // Helper: draw hand-sculpted plasticine clay blob with per-frame thumbprint ridges
  function drawClayPart(x, y, rx, ry, baseHex, darkHex, hiHex, partSeed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    const segs = 28;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TWO_PI;
      // Subtle per-frame organic hand-molded boil
      const wob = 1 + (hash2D(i, frame, partSeed) - 0.5) * 0.065;
      const px = Math.cos(a) * rx * wob;
      const py = Math.sin(a) * ry * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    // Matte-waxy clay lighting gradient
    const g = ctx.createRadialGradient(
      rx * lx * 0.45, ry * ly * 0.45, rx * 0.1,
      0, 0, Math.max(rx, ry) * 1.25
    );
    g.addColorStop(0, hiHex);
    g.addColorStop(0.55, baseHex);
    g.addColorStop(1, darkHex);
    ctx.fillStyle = g;
    ctx.fill();

    // Clip and stamp shifting handmade thumbprint concentric ridges!
    ctx.clip();
    const tx = (hash2D(frame, partSeed, 7) - 0.5) * rx * 0.65;
    const ty = (hash2D(frame, partSeed, 19) - 0.5) * ry * 0.65;
    const rot = (hash2D(frame, partSeed, 31) - 0.5) * Math.PI;
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    for (let r = 3; r < Math.max(rx, ry) * 1.15; r += 3.2) {
      ctx.strokeStyle = 'rgba(255, 245, 232, 0.14)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.18, r * 0.72, 0, -1.2, 2.2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(32, 16, 10, 0.18)';
      ctx.beginPath();
      ctx.ellipse(0.9, 0.9, r * 1.18, r * 0.72, 0, -1.2, 2.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, tableY - 40 * sc - bounce * sc);
  ctx.scale(sc, sc);

  // Stubby clay boots
  const stepL = Math.sin(stepT * 3.1) * 7;
  drawClayPart(-14, 34 - Math.max(0, stepL) * 0.5, 11, 8, '#3d5a80', '#1d2d44', '#6d8db8', 11);
  drawClayPart(14, 34 - Math.max(0, -stepL) * 0.5, 11, 8, '#3d5a80', '#1d2d44', '#6d8db8', 17);

  // Sculpted teal clay sweater torso
  drawClayPart(0, 10, 24, 27, '#457b9d', '#1d3557', '#7db0ce', 23);

  // Waving clay arms
  const wave = Math.sin(stepT * 4.2) * 0.45;
  ctx.save();
  ctx.translate(-22, 0);
  ctx.rotate(-0.4 + wave * 0.4);
  drawClayPart(-10, 4, 15, 7.5, '#e07a5f', '#9c432c', '#f4a892', 29);
  ctx.restore();

  ctx.save();
  ctx.translate(22, -2);
  ctx.rotate(-0.7 - wave);
  drawClayPart(11, -3, 15, 7.5, '#e07a5f', '#9c432c', '#f4a892', 37);
  ctx.restore();

  // Warm terracotta sculpted clay head
  drawClayPart(0, -28, 22, 21, '#e8986b', '#a85932', '#ffd1b3', 43);

  // Sculpted clay nose & cheek dimples
  drawClayPart(2, -26, 6, 4.5, '#df7c52', '#9e4725', '#ffbe99', 53);

  // Glossy black bead eyes (classic Aardman claymation look)
  [-7.5, 8.5].forEach((ex) => {
    ctx.fillStyle = '#f8f4ee';
    ctx.beginPath();
    ctx.arc(ex, -33, 5.2, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#141212';
    ctx.beginPath();
    ctx.arc(ex + lx * 1.4, -33 + ly * 1.2, 2.6, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1, -34.2, 1.0, 0, TWO_PI);
    ctx.fill();
  });

  // Cheerful hand-carved mouth crease
  ctx.strokeStyle = '#5c2c16';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(1, -21, 8, 0.2, Math.PI - 0.25);
  ctx.stroke();

  // Sculpted mustard clay beret
  drawClayPart(-2, -48, 20, 8, '#e9c46a', '#a67c2e', '#fae29c', 61);

  ctx.restore();
  drawFilmGrain(ctx, w, h, t, 0.06, { fps: 12 });

  if (!ptr.isCard) {
    drawBadge(ctx, `CLAYMATION · 12 FPS · FRAME #${(frame % 24) + 1}`, w, h, true);
  }
}

// 8. pixilation-human-stopmotion — 真人定格滑行错觉 (Pixilation Stop-Motion)
function drawPixilationHumanStopmotion(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Click toggles step stride (1x, 2x, 3x skip frames) for surreal stop-motion comedy
  const strideModes = [
    { fps: 8, jump: 14, label: 'STEP 1x (8 FPS)' },
    { fps: 5, jump: 28, label: 'STEP 2x (5 FPS)' },
    { fps: 3.2, jump: 46, label: 'STEP 3x (3 FPS)' },
  ];
  const modeIdx = ptr.clicks > 0 ? (ptr.clicks % 3) : (ptr.inside ? Math.floor(ptr.x * 2.99) : 1);
  const mode = strideModes[modeIdx];
  const stepIdx = Math.floor(t * mode.fps);

  // Retro sunlit European city street backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, '#5a87a8');
  sky.addColorStop(0.7, '#b5cfe0');
  sky.addColorStop(1, '#efe1c6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Scrolling city facades moving in stepped jumps (pure pixilation cadence!)
  const scroll = (stepIdx * mode.jump) % 240;
  const facadePalette = ['#d8b998', '#c9937a', '#9ab0b8', '#d6c7a4'];
  for (let i = -1; i < 6; i++) {
    const bx = i * 92 - (scroll % 92);
    const col = facadePalette[((i + Math.floor(scroll / 92)) % 4 + 4) % 4];
    const bh = h * (0.44 + (Math.abs(i + 2) % 3) * 0.07);
    ctx.fillStyle = col;
    ctx.fillRect(bx, h * 0.74 - bh, 88, bh);
    ctx.strokeStyle = 'rgba(42, 34, 28, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, h * 0.74 - bh, 88, bh);

    // Classic European tall windows
    ctx.fillStyle = '#334254';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillRect(bx + 16 + c * 36, h * 0.74 - bh + 18 + r * 28, 18, 20);
      }
    }
    // Striped cafe awning
    if (i % 2 === 0) {
      ctx.fillStyle = '#b9382c';
      ctx.fillRect(bx + 8, h * 0.6, 72, 10);
      ctx.fillStyle = '#f8f2e6';
      for (let s = 0; s < 5; s++) ctx.fillRect(bx + 12 + s * 14, h * 0.6, 6, 10);
    }
  }

  // Cobblestone sidewalk & road
  ctx.fillStyle = '#736d66';
  ctx.fillRect(0, h * 0.74, w, h * 0.26);
  ctx.fillStyle = '#534f4a';
  ctx.fillRect(0, h * 0.84, w, h * 0.16);
  // Stepped sidewalk tile seams
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  for (let i = -1; i < 12; i++) {
    const sx = i * 44 - (scroll % 44);
    ctx.beginPath();
    ctx.moveTo(sx, h * 0.74);
    ctx.lineTo(sx - 12, h * 0.84);
    ctx.stroke();
  }

  // Character x position hops forward across frame in discrete pixilation jumps
  const charX = ((stepIdx * mode.jump * 0.75 + w * 0.2) % (w * 0.74)) + w * 0.13;
  const groundY = h * 0.82;
  const sc = Math.min(w, h) * 0.0044;

  // Motion echo silhouette of previous frame (emphasizes impossible teleport glide!)
  const drawSeatedHuman = (x, y, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    // Ground contact shadow
    ctx.fillStyle = 'rgba(20, 18, 16, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 24, 6, 0, 0, TWO_PI);
    ctx.fill();

    // Deadpan seated legs stretched forward horizontally (gliding along pavement!)
    ctx.fillStyle = '#253242';
    ctx.strokeStyle = '#12161c';
    ctx.lineWidth = 2;
    roundRect(ctx, -6, -12, 34, 12, 5);
    ctx.fill();
    ctx.stroke();
    // Leather shoes pointing straight up
    ctx.fillStyle = '#3b2416';
    roundRect(ctx, 24, -18, 10, 18, 4);
    ctx.fill();

    // Rigid upright torso in tweed coat (completely frozen posture!)
    ctx.fillStyle = '#5d4a3a';
    roundRect(ctx, -16, -54, 24, 46, 6);
    ctx.fill();
    ctx.stroke();

    // Folded arms resting calmly on lap
    ctx.fillStyle = '#6f5a47';
    roundRect(ctx, -8, -32, 24, 10, 4);
    ctx.fill();
    ctx.stroke();

    // Stoic profile head + bowler hat
    ctx.fillStyle = '#f0cba8';
    ctx.beginPath();
    ctx.arc(-3, -64, 11, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#1b1b1e';
    ctx.fillRect(-17, -73, 28, 3.5);
    ctx.beginPath();
    ctx.arc(-3, -73, 10, Math.PI, TWO_PI);
    ctx.fill();
    // Deadpan dot eye
    ctx.fillStyle = '#141212';
    ctx.beginPath();
    ctx.arc(3, -65, 1.6, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  };

  // Previous stop-motion ghost + little puff
  drawSeatedHuman(charX - mode.jump * 0.55, groundY, 0.24);
  ctx.fillStyle = 'rgba(246, 238, 224, 0.48)';
  ctx.beginPath();
  ctx.arc(charX - 24 * sc, groundY - 4 * sc, 5 * sc, 0, TWO_PI);
  ctx.arc(charX - 34 * sc, groundY - 8 * sc, 3.5 * sc, 0, TWO_PI);
  ctx.fill();

  // Main deadpan seated figure sliding magically
  drawSeatedHuman(charX, groundY, 1.0);

  drawFilmGrain(ctx, w, h, t, 0.08, { fps: mode.fps });

  if (!ptr.isCard) {
    drawBadge(ctx, `PIXILATION · ${mode.label} · CLICK`, w, h, true);
  }
}

// 9. inverse-kinematics-ik — 反向运动学脚掌锚定 (Inverse Kinematics)
function drawInverseKinematicsIK(ctx, w, h, t, state) {
  const ptr = getPtr(state);

  // Technical animation studio drafting backdrop
  ctx.fillStyle = '#111622';
  ctx.fillRect(0, 0, w, h);

  // Subtle millimeter rig grid
  ctx.strokeStyle = 'rgba(100, 140, 190, 0.1)';
  ctx.lineWidth = 1;
  const gStep = 22;
  for (let x = 0; x < w; x += gStep) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += gStep) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const floorY = h * 0.8;
  // Solid ground plane
  ctx.fillStyle = '#1b2436';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  const sc = Math.min(w, h) * 0.0046;
  const L1 = 44 * sc; // thigh
  const L2 = 44 * sc; // shin

  // Interactive pelvis position (dragged by pointer or smooth squat/sway loop)
  const hipX = ptr.inside
    ? clamp(ptr.x * w, w * 0.24, w * 0.72)
    : w * 0.42 + Math.sin(t * 1.8) * 32 * sc;
  const hipY = ptr.inside
    ? clamp(ptr.y * h, floorY - (L1 + L2) * 0.96, floorY - 26 * sc)
    : floorY - (64 + Math.cos(t * 2.4) * 20) * sc;

  // Two magnetically anchored feet on ground plane (NEVER slide or clip!)
  const footLX = w * 0.34;
  const footRX = w * 0.50;

  // Right-side ghost FK comparison (rotating hip without IK causes foot to penetrate/float off ground!)
  const fkHipX = w * 0.78;
  const fkHipY = hipY;
  const fkAng = Math.PI * 0.52 + Math.sin(t * 1.8) * 0.24;
  const fkKneeX = fkHipX + Math.cos(fkAng) * L1;
  const fkKneeY = fkHipY + Math.sin(fkAng) * L1;
  const fkFootX = fkKneeX + Math.cos(fkAng + 0.12) * L2;
  const fkFootY = fkKneeY + Math.sin(fkAng + 0.12) * L2;

  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 4 * sc;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fkHipX, fkHipY);
  ctx.lineTo(fkKneeX, fkKneeY);
  ctx.lineTo(fkFootX, fkFootY);
  ctx.stroke();
  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.arc(fkFootX, fkFootY, 4.5 * sc, 0, TWO_PI);
  ctx.fill();
  if (!ptr.isCard) {
    ctx.font = '600 9px ui-monospace, monospace';
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'center';
    ctx.fillText(fkFootY > floorY ? 'FK CLIP!' : 'FK SLIP', fkHipX, floorY + 14);
  }
  ctx.restore();

  // Solve analytic 2-bone IK for both anchored legs
  const legL = solveIK2Bone(hipX - 9 * sc, hipY, footLX, floorY, L1, L2, -1);
  const legR = solveIK2Bone(hipX + 9 * sc, hipY, footRX, floorY, L1, L2, -1);

  const drawBone = (x1, y1, x2, y2, color) => {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -3.5 * sc);
    ctx.lineTo(len * 0.25, -6 * sc);
    ctx.lineTo(len, -2.5 * sc);
    ctx.lineTo(len, 2.5 * sc);
    ctx.lineTo(len * 0.25, 6 * sc);
    ctx.lineTo(0, 3.5 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  // Draw left & right IK legs
  drawBone(hipX - 9 * sc, hipY, legL.jx, legL.jy, '#0284c7');
  drawBone(legL.jx, legL.jy, legL.ex, legL.ey, '#0ea5e9');
  drawBone(hipX + 9 * sc, hipY, legR.jx, legR.jy, '#0369a1');
  drawBone(legR.jx, legR.jy, legR.ex, legR.ey, '#38bdf8');

  // Pelvis controller diamond + spine hint
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(hipX, hipY - 26 * sc);
  ctx.stroke();

  roundRect(ctx, hipX - 16 * sc, hipY - 7 * sc, 32 * sc, 14 * sc, 6 * sc);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Knee joint rings
  [legL, legR].forEach((lg) => {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lg.jx, lg.jy, 5 * sc, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
  });

  // Magnetically locked foot pins with emerald glow
  [legL, legR].forEach((lg) => {
    const glow = ctx.createRadialGradient(lg.ex, floorY, 2, lg.ex, floorY, 18 * sc);
    glow.addColorStop(0, 'rgba(52, 211, 153, 0.72)');
    glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lg.ex, floorY, 18 * sc, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = '#d1fae5';
    ctx.lineWidth = 1.6;
    roundRect(ctx, lg.ex - 7 * sc, floorY - 5 * sc, 19 * sc, 5 * sc, 2.5);
    ctx.fill();
    ctx.stroke();
  });

  if (!ptr.isCard) {
    drawEditorialLabel(ctx, 'IK ANCHORED FEET', 12, 16, { fontSize: 8.5, dark: true, accent: '#10b981' });
    drawBadge(ctx, 'IK RIG · MOVE PELVIS · FEET LOCKED', w, h, true);
  }
}

// 10. forward-kinematics-fk — 正向运动学逐级旋转 (Forward Kinematics)
function drawForwardKinematicsFK(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  ctx.fillStyle = '#10141f';
  ctx.fillRect(0, 0, w, h);

  // Subtle concentric angle blueprint grid
  const rootX = w * 0.25;
  const rootY = h * 0.56;
  const sc = Math.min(w, h) * 0.0046;
  const L1 = 48 * sc;
  const L2 = 40 * sc;
  const L3 = 24 * sc;

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 1;
  [L1, L1 + L2, L1 + L2 + L3].forEach((r) => {
    ctx.beginPath();
    ctx.arc(rootX, rootY, r, -Math.PI * 0.75, Math.PI * 0.5);
    ctx.stroke();
  });

  // Hierarchical joint angles: θ1 -> θ2 -> θ3 cascade!
  const a1 = (ptr.inside ? lerp(-1.25, 0.55, ptr.y) : -0.38 + Math.sin(t * 1.45) * 0.55);
  const a2 = (ptr.inside ? lerp(-1.1, 1.25, ptr.x) : 0.35 + Math.sin(t * 1.45 - 0.8) * 0.75);
  const a3 = 0.22 + Math.sin(t * 1.45 - 1.6) * 0.62;

  const evalChain = (tOff) => {
    const _a1 = ptr.inside ? a1 : -0.38 + Math.sin((t - tOff) * 1.45) * 0.55;
    const _a2 = ptr.inside ? a2 - tOff * 0.65 : 0.35 + Math.sin((t - tOff) * 1.45 - 0.8) * 0.75;
    const _a3 = 0.22 + Math.sin((t - tOff) * 1.45 - 1.6) * 0.62;
    const x1 = rootX + Math.cos(_a1) * L1;
    const y1 = rootY + Math.sin(_a1) * L1;
    const x2 = x1 + Math.cos(_a1 + _a2) * L2;
    const y2 = y1 + Math.sin(_a1 + _a2) * L2;
    const x3 = x2 + Math.cos(_a1 + _a2 + _a3) * L3;
    const y3 = y2 + Math.sin(_a1 + _a2 + _a3) * L3;
    return { x1, y1, x2, y2, x3, y3, _a1, _a2, _a3 };
  };

  // Sweeping FK circular arc trails for elbow, wrist, and fingertip!
  const drawTrail = (keyX, keyY, color) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 28; i++) {
      const pt = evalChain(i * 0.045);
      if (i === 0) ctx.moveTo(pt[keyX], pt[keyY]);
      else ctx.lineTo(pt[keyX], pt[keyY]);
    }
    ctx.stroke();
    ctx.restore();
  };
  drawTrail('x1', 'y1', 'rgba(56, 189, 248, 0.32)');
  drawTrail('x2', 'y2', 'rgba(251, 191, 36, 0.42)');
  drawTrail('x3', 'y3', 'rgba(244, 114, 182, 0.78)');

  const cur = evalChain(0);

  // Angle protractor arcs at each parent joint
  const drawProtractor = (jx, jy, startA, deltaA, r, col) => {
    ctx.save();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(jx, jy);
    ctx.arc(jx, jy, r, startA, startA + deltaA, deltaA < 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawProtractor(rootX, rootY, 0, cur._a1, 18 * sc, 'rgba(56, 189, 248, 0.25)');
  drawProtractor(cur.x1, cur.y1, cur._a1, cur._a2, 15 * sc, 'rgba(251, 191, 36, 0.28)');
  drawProtractor(cur.x2, cur.y2, cur._a1 + cur._a2, cur._a3, 12 * sc, 'rgba(244, 114, 182, 0.32)');

  // 3 tapered FK bones
  const drawLink = (ax, ay, bx, by, w0, w1, col) => {
    const ang = Math.atan2(by - ay, bx - ax);
    const len = Math.hypot(bx - ax, by - ay);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -w0);
    ctx.lineTo(len, -w1);
    ctx.lineTo(len, w1);
    ctx.lineTo(0, w0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawLink(rootX, rootY, cur.x1, cur.y1, 7 * sc, 5 * sc, '#0284c7');
  drawLink(cur.x1, cur.y1, cur.x2, cur.y2, 5.5 * sc, 4 * sc, '#d97706');
  drawLink(cur.x2, cur.y2, cur.x3, cur.y3, 4.2 * sc, 2.5 * sc, '#db2777');

  // Joint nodes (Root -> Elbow -> Wrist -> Tip)
  const joints = [
    { x: rootX, y: rootY, r: 7 * sc, c: '#38bdf8' },
    { x: cur.x1, y: cur.y1, r: 5.5 * sc, c: '#fbbf24' },
    { x: cur.x2, y: cur.y2, r: 4.5 * sc, c: '#f472b6' },
    { x: cur.x3, y: cur.y3, r: 4 * sc, c: '#ffffff' },
  ];
  joints.forEach((j) => {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = j.c;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(j.x, j.y, j.r, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
  });

  if (!ptr.isCard) {
    const d1 = Math.round((cur._a1 * 180) / Math.PI);
    const d2 = Math.round((cur._a2 * 180) / Math.PI);
    const d3 = Math.round((cur._a3 * 180) / Math.PI);
    drawBadge(ctx, `FK · θ1 ${d1}° → θ2 ${d2}° → θ3 ${d3}°`, w, h, true);
  }
}

// 11. procedural-walk-rig — 程序化地形自适应步态 (Procedural Foot-Placement Rig)
function drawProceduralWalkRig(ctx, w, h, t, state) {
  const ptr = getPtr(state);

  // Twilight rocky canyon backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.55, '#1e293b');
  sky.addColorStop(1, '#334155');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Dynamic rugged terrain height function (pointer raises a live rocky mound!)
  const scrollX = t * 44;
  const moundX = ptr.inside ? ptr.x * w : w * (0.52 + Math.sin(t * 0.7) * 0.22);
  const moundH = ptr.inside ? lerp(42, 4, ptr.y) : 24 + Math.sin(t * 1.1) * 10;

  const terrainY = (sx) => {
    const wx = sx + scrollX;
    const base = h * 0.75
      + Math.sin(wx * 0.014) * 14
      + Math.sin(wx * 0.037 + 1.2) * 7
      + Math.cos(wx * 0.072) * 3;
    const d = (sx - moundX) / (w * 0.16);
    const bump = Math.exp(-d * d) * moundH;
    return clamp(base - bump, h * 0.42, h * 0.88);
  };

  // Draw rocky terrain silhouette + strata highlight
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) {
    ctx.lineTo(x, terrainY(x));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  const tGrad = ctx.createLinearGradient(0, h * 0.5, 0, h);
  tGrad.addColorStop(0, '#475569');
  tGrad.addColorStop(0.35, '#27303f');
  tGrad.addColorStop(1, '#0f141e');
  ctx.fillStyle = tGrad;
  ctx.fill();

  // Terrain top rim light
  ctx.strokeStyle = 'rgba(148, 197, 255, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 4) {
    const y = terrainY(x);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 6-legged mechanical spider positioning itself adaptively over the slope
  const bodyX = w * 0.5;
  const sampleL = terrainY(bodyX - 46);
  const sampleC = terrainY(bodyX);
  const sampleR = terrainY(bodyX + 46);
  const avgGround = (sampleL + sampleC * 2 + sampleR) * 0.25;
  const slopeAng = Math.atan2(sampleR - sampleL, 92) * 0.65;
  const bodyY = avgGround - Math.min(w, h) * 0.22 + Math.sin(t * 7.2) * 2.5;
  const sc = Math.min(w, h) * 0.0045;
  const L1 = 34 * sc;
  const L2 = 40 * sc;

  // 6 legs in alternating tripod gait (3 back legs darker, 3 front legs bright)
  const legSpecs = [
    { offX: -54, phase: 0.0, front: false },
    { offX: -12, phase: 0.5, front: false },
    { offX: 46, phase: 0.0, front: false },
    { offX: -42, phase: 0.5, front: true },
    { offX: 8, phase: 0.0, front: true },
    { offX: 58, phase: 0.5, front: true },
  ];

  const gaitSpeed = 1.55;
  const strideLen = 34 * sc;

  const drawLeg = (spec) => {
    const cycle = (t * gaitSpeed + spec.phase) % 1;
    const isSwing = cycle < 0.42;
    let footX, footY;
    if (isSwing) {
      const p = cycle / 0.42;
      footX = bodyX + spec.offX * sc + lerp(-strideLen * 0.5, strideLen * 0.5, easeInOutCubic(p));
      const lift = Math.sin(p * Math.PI) * 18 * sc;
      footY = terrainY(footX) - lift;
    } else {
      const p = (cycle - 0.42) / 0.58;
      footX = bodyX + spec.offX * sc + lerp(strideLen * 0.5, -strideLen * 0.5, p);
      footY = terrainY(footX);
    }

    const hipX = bodyX + Math.cos(slopeAng) * (spec.offX * 0.32 * sc);
    const hipY = bodyY + Math.sin(slopeAng) * (spec.offX * 0.32 * sc) + 4 * sc;
    const bendDir = spec.offX < 0 ? 1 : -1;
    const ik = solveIK2Bone(hipX, hipY, footX, footY, L1, L2, bendDir);

    ctx.save();
    ctx.strokeStyle = spec.front ? '#e2e8f0' : '#64748b';
    ctx.lineWidth = (spec.front ? 3.2 : 2.3) * sc;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(ik.jx, ik.jy);
    ctx.lineTo(ik.ex, ik.ey);
    ctx.stroke();

    // Knee servo dot
    ctx.fillStyle = spec.front ? '#38bdf8' : '#475569';
    ctx.beginPath();
    ctx.arc(ik.jx, ik.jy, 2.8 * sc, 0, TWO_PI);
    ctx.fill();

    // Raycast ground-probe ring on planted feet
    if (!isSwing && spec.front) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(footX, footY, 4 * sc, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Back tripod legs
  legSpecs.filter((l) => !l.front).forEach(drawLeg);

  // Armored mechanical spider chassis
  ctx.save();
  ctx.translate(bodyX, bodyY);
  ctx.rotate(slopeAng);
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26 * sc, 13 * sc, 0, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();
  // Glowing cyan sensor eye
  const eyeGlow = ctx.createRadialGradient(16 * sc, -2 * sc, 1, 16 * sc, -2 * sc, 14 * sc);
  eyeGlow.addColorStop(0, '#7dd3fc');
  eyeGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = eyeGlow;
  ctx.beginPath();
  ctx.arc(16 * sc, -2 * sc, 14 * sc, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(16 * sc, -2 * sc, 3.6 * sc, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Front tripod legs
  legSpecs.filter((l) => l.front).forEach(drawLeg);

  if (!ptr.isCard) {
    drawBadge(ctx, 'PROCEDURAL WALK · MOVE TO SCULPT HILL', w, h, true);
  }
}

// 12. ragdoll-physical-blend — 布娃娃物理过渡接管 (Active Ragdoll Physics Blend)
function drawRagdollPhysicalBlend(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const mem = getCustom(state, 'ragdoll', () => ({ lastClick: 0, hitAt: -10 }));
  if (ptr.clicks !== mem.lastClick) {
    mem.lastClick = ptr.clicks;
    mem.hitAt = t;
  }

  const cycle = 3.4;
  const useManual = mem.hitAt >= 0 && t >= mem.hitAt && (t - mem.hitAt) < cycle;
  // Local timeline: 0..0.75 walk -> 0.75 ball impact -> 0.75..2.3 ragdoll tumble -> 2.3..3.4 active stand-up blend!
  const lt = useManual ? (t - mem.hitAt + 0.65) % cycle : (t % cycle);

  // Clean physics sandbox backdrop
  ctx.fillStyle = '#151923';
  ctx.fillRect(0, 0, w, h);
  const floorY = h * 0.78;
  ctx.fillStyle = '#222838';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  const sc = Math.min(w, h) * 0.0044;
  const hitTime = 0.75;
  const recoverStart = 2.35;

  // Compute physical ragdoll blend weight (0 = animated walk, 1 = pure physics ragdoll)
  let physW = 0;
  let phaseLabel = 'ANIMATED WALK';
  if (lt < hitTime) {
    physW = 0;
    phaseLabel = 'ANIMATED WALK';
  } else if (lt < recoverStart) {
    physW = smoothstep(hitTime, hitTime + 0.14, lt);
    phaseLabel = 'RAGDOLL PHYSICS';
  } else {
    physW = 1 - easeInOutCubic(clamp((lt - recoverStart) / (cycle - recoverStart), 0, 1));
    phaseLabel = 'ACTIVE RECOVERY';
  }

  // Incoming projectile sphere
  const ballDt = lt - hitTime;
  const ballX = w * 0.36 + ballDt * w * 0.85;
  const ballY = ballDt < 0
    ? floorY - 46 * sc
    : floorY - 46 * sc + Math.min(46 * sc - 11 * sc, 0.5 * 220 * ballDt * ballDt);
  if (ballX > -30 && ballX < w + 30) {
    drawSpherePBR(ctx, ballX, ballY, 11 * sc, {
      baseColor: '#ef4444',
      lightDir: [-0.5, -0.7, 0.6],
      roughness: 0.25,
      metallic: 0.15,
    });
  }

  // Impact spark burst right at hitTime
  if (ballDt >= 0 && ballDt < 0.28) {
    const p = ballDt / 0.28;
    ctx.save();
    ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - p).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TWO_PI + 0.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.42 + Math.cos(a) * (6 + p * 12), floorY - 46 * sc + Math.sin(a) * (6 + p * 12));
      ctx.lineTo(w * 0.42 + Math.cos(a) * (14 + p * 32), floorY - 46 * sc + Math.sin(a) * (14 + p * 32));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Puppet pose: smooth interpolation between crisp walking rig & bouncing ragdoll tumble!
  const walkX = w * 0.38 + (lt < hitTime ? lt * 18 : 13.5);
  const walkPelvisY = floorY - 42 * sc + Math.abs(Math.sin(t * 6.5)) * 3 * sc;

  const ragDt = Math.max(0, lt - hitTime);
  const ragSlide = easeOutCubic(clamp(ragDt / 1.45, 0, 1)) * w * 0.28;
  const bounce1 = Math.abs(Math.sin(clamp(ragDt * 4.2, 0, Math.PI * 2))) * Math.exp(-ragDt * 1.9) * 28 * sc;
  const ragPelvisX = walkX + ragSlide;
  const ragPelvisY = floorY - 10 * sc - bounce1;
  const ragAngle = clamp(ragDt * 3.1, 0, Math.PI * 0.48) + Math.sin(ragDt * 8) * Math.exp(-ragDt * 2.2) * 0.35;

  const px = lerp(walkX + (lt >= recoverStart ? w * 0.28 : 0), ragPelvisX, physW);
  const py = lerp(walkPelvisY, ragPelvisY, physW);
  const torsoA = lerp(0.06 * Math.sin(t * 6.5), ragAngle, physW);

  const flail = Math.sin(ragDt * 11) * Math.exp(-ragDt * 1.3);
  const legLA = lerp(Math.sin(t * 6.5) * 0.5, 0.35 + flail * 0.7, physW);
  const legRA = lerp(-Math.sin(t * 6.5) * 0.5, -0.25 - flail * 0.8, physW);
  const armLA = lerp(-Math.sin(t * 6.5) * 0.45, -1.35 + flail * 1.1, physW);
  const armRA = lerp(Math.sin(t * 6.5) * 0.45, -0.85 - flail * 1.2, physW);

  const bodyCol = rgbCss(mixRGB([56, 189, 248], [251, 146, 60], physW));

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(torsoA);

  const drawLimb = (ox, oy, ang, len, col) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    ctx.strokeStyle = col;
    ctx.lineWidth = 5.5 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, len);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5 * sc, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  };

  // Legs
  drawLimb(-4 * sc, 2 * sc, legLA, 36 * sc, bodyCol);
  drawLimb(4 * sc, 2 * sc, legRA, 36 * sc, bodyCol);
  // Spine / Torso
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7.5 * sc;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2 * sc);
  ctx.lineTo(0, -28 * sc);
  ctx.stroke();
  // Arms
  drawLimb(-3 * sc, -24 * sc, armLA, 26 * sc, bodyCol);
  drawLimb(3 * sc, -24 * sc, armRA, 26 * sc, bodyCol);
  // Head
  ctx.fillStyle = bodyCol;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(Math.sin(flail) * 3 * sc * physW, -38 * sc, 9.5 * sc, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Blend Weight telemetry bar at top-left (detail mode)
  if (!ptr.isCard) {
    const bx = 12, by = 14, bw = 126, bh = 8;
    roundRect(ctx, bx, by, bw, bh, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    roundRect(ctx, bx, by, Math.max(4, bw * physW), bh, 4);
    ctx.fillStyle = bodyCol;
    ctx.fill();
    drawEditorialLabel(ctx, `PHYSICS WEIGHT ${Math.round(physW * 100)}%`, bx, by + 20, {
      fontSize: 8.5, dark: true, accent: bodyCol,
    });
    drawBadge(ctx, `RAGDOLL · ${phaseLabel} · CLICK HIT`, w, h, true);
  }
}

// 13. cel-fx-smoke-poof — 手绘赛璐璐烟云消散 (2D Hand-Drawn FX Smoke & Puff)
function drawCelFxSmokePoof(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const mem = getCustom(state, 'celSmoke', () => ({
    lastClick: 0,
    startT: -10,
    ox: 0.5,
    oy: 0.54,
    seed: 1,
  }));
  if (ptr.clicks !== mem.lastClick) {
    mem.lastClick = ptr.clicks;
    mem.startT = t;
    mem.ox = ptr.x;
    mem.oy = ptr.y;
    mem.seed = ptr.clicks + 1;
  }

  const cycle = 2.2;
  const useManual = mem.startT >= 0 && t >= mem.startT && (t - mem.startT) < cycle;
  const rawT = useManual ? (t - mem.startT) : (t % cycle);
  // Crisp 12fps anime FX timing!
  const localT = Math.floor(rawT * 12) / 12;
  const p = clamp(localT / cycle, 0, 1);
  const seed = useManual ? mem.seed * 19 : (Math.floor(t / cycle) + 1) * 13;

  // Anime FX animation light-table dark indigo backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.65);
  bg.addColorStop(0, '#262b42');
  bg.addColorStop(1, '#141724');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const ox = (useManual ? mem.ox : 0.5) * w;
  const oy = (useManual ? mem.oy : 0.54) * h;
  const sc = Math.min(w, h) * 0.0046;

  // Build 14 overlapping billow puffs on an offscreen scratch canvas so we can carve clean negative-space holes!
  const buf = getScratch('cel_smoke', w, h);
  const bctx = buf ? buf.getContext('2d') : ctx;
  if (buf) bctx.clearRect(0, 0, w, h);

  const expand = easeOutCubic(clamp(p / 0.35, 0, 1));
  const drift = p * 28 * sc;
  const fadeSize = 1 - smoothstep(0.55, 1.0, p) * 0.68;

  const puffs = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TWO_PI + (hash2D(i, seed, 3) - 0.5) * 0.35;
    const dist = (14 + hash2D(i, seed, 7) * 44) * sc * expand + p * 14 * sc;
    const rad = (16 + hash2D(i, seed, 11) * 20) * sc * smoothstep(0, 0.14, p) * fadeSize;
    puffs.push({
      x: ox + Math.cos(a) * dist * 1.15,
      y: oy + Math.sin(a) * dist * 0.85 - drift * (0.4 + hash2D(i, seed, 15) * 0.8),
      r: Math.max(0, rad),
    });
  }

  // Layer 1: Bold ink silhouette outline
  bctx.fillStyle = '#0d0e18';
  puffs.forEach((pf) => {
    if (pf.r <= 0.5) return;
    bctx.beginPath();
    bctx.arc(pf.x, pf.y, pf.r + 3.2 * sc, 0, TWO_PI);
    bctx.fill();
  });

  // Layer 2: Cool cel shadow tone
  bctx.fillStyle = '#8b95c9';
  puffs.forEach((pf) => {
    if (pf.r <= 0.5) return;
    bctx.beginPath();
    bctx.arc(pf.x, pf.y, pf.r, 0, TWO_PI);
    bctx.fill();
  });

  // Layer 3: Bright warm cream lit crown offset toward top-left key light
  bctx.fillStyle = '#fff9f0';
  puffs.forEach((pf) => {
    if (pf.r <= 1) return;
    bctx.beginPath();
    bctx.arc(pf.x - pf.r * 0.16, pf.y - pf.r * 0.18, pf.r * 0.82, 0, TWO_PI);
    bctx.fill();
  });

  // Layer 4: Signature 2D anime FX dissipation — carving organic negative-space holes inside the smoke!
  const erode = smoothstep(0.32, 0.96, p);
  if (erode > 0.01 && buf) {
    bctx.save();
    bctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TWO_PI + seed;
      const d = (8 + hash2D(i, seed, 29) * 34) * sc * (0.4 + erode * 0.8);
      const hr = (8 + hash2D(i, seed, 37) * 20) * sc * erode;
      bctx.beginPath();
      bctx.arc(ox + Math.cos(a) * d, oy + Math.sin(a) * d - drift * 0.5, hr, 0, TWO_PI);
      bctx.fill();
    }
    bctx.restore();
  }

  if (buf) {
    ctx.drawImage(buf, 0, 0);
  }

  // Initial comic pop-starburst lines in the first 0.25s
  if (p < 0.24) {
    const sp = 1 - p / 0.24;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 226, 138, ${sp.toFixed(2)})`;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TWO_PI + 0.3;
      ctx.beginPath();
      ctx.moveTo(ox + Math.cos(a) * (20 + p * 90), oy + Math.sin(a) * (20 + p * 90));
      ctx.lineTo(ox + Math.cos(a) * (34 + p * 130), oy + Math.sin(a) * (34 + p * 130));
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!ptr.isCard) {
    drawBadge(ctx, '2D CEL FX SMOKE · CLICK TO POOF', w, h, true);
  }
}

// 14. liquid-morph-splash — 液态流体弹性飞溅 (2D Fluid & Splash Animation)
function drawLiquidMorphSplash(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Viscosity slider: 0 = crisp cyan water splash, 1 = thick golden honey filaments!
  const visc = ptr.inside ? ptr.x : (Math.sin(t * 0.65) * 0.5 + 0.5);

  // Clean backlit studio backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, rgbCss(mixRGB([13, 25, 38], [33, 22, 14], visc)));
  bg.addColorStop(1, rgbCss(mixRGB([20, 42, 60], [52, 33, 16], visc)));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const liqMain = rgbCss(mixRGB([56, 189, 248], [245, 166, 35], visc));
  const liqDeep = rgbCss(mixRGB([14, 116, 144], [180, 83, 9], visc));
  const liqHi = rgbCss(mixRGB([224, 247, 255], [254, 243, 199], visc));

  const mem = getCustom(state, 'liqSplash', () => ({ lastClick: 0, startAt: -10 }));
  if (ptr.clicks !== mem.lastClick) {
    mem.lastClick = ptr.clicks;
    mem.startAt = t;
  }
  const cycle = lerp(1.75, 2.5, visc);
  const effT = (mem.startAt >= 0 && t >= mem.startAt) ? (t - mem.startAt) : t;
  const lt = (effT % cycle) / cycle; // 0..0.28 drop fall, 0.28..1.0 crown splash & settle
  const surfY = h * 0.72;
  const cx = w * 0.5;
  const sc = Math.min(w, h) * 0.0048;

  // Surface pool wave
  ctx.fillStyle = liqDeep;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const splashT = Math.max(0, (lt - 0.26) / 0.74);
  for (let x = 0; x <= w; x += 6) {
    const d = Math.abs(x - cx) / (w * 0.5);
    const wave = splashT > 0
      ? Math.sin(d * 14 - splashT * 12) * Math.exp(-d * 2.4) * Math.sin(splashT * Math.PI) * lerp(9, 4.5, visc) * sc
      : 0;
    ctx.lineTo(x, surfY + wave);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Falling droplet (0..0.28)
  if (lt < 0.28) {
    const p = lt / 0.28;
    const dropY = lerp(h * 0.12, surfY + 4, easeInCubic(p));
    const stretch = 1 + p * lerp(0.95, 1.85, visc);
    ctx.save();
    ctx.translate(cx, dropY);
    ctx.fillStyle = liqMain;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9 * sc / Math.sqrt(stretch), 11 * sc * stretch, 0, 0, TWO_PI);
    ctx.fill();
    // Trailing honey thread when viscous
    if (visc > 0.35) {
      ctx.strokeStyle = liqMain;
      ctx.lineWidth = lerp(1, 3.8, visc) * sc;
      ctx.beginPath();
      ctx.moveTo(0, -10 * sc * stretch);
      ctx.lineTo(0, -10 * sc * stretch - lerp(0, 38, visc) * sc * p);
      ctx.stroke();
    }
    ctx.fillStyle = liqHi;
    ctx.beginPath();
    ctx.ellipse(-2.5 * sc, -2 * sc, 2.2 * sc, 4.5 * sc, -0.2, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  } else {
    // Crown splash eruption + stretching filaments + floating satellite beads
    const sp = splashT;
    const rise = Math.sin(clamp(sp * 1.35, 0, 1) * Math.PI);
    const spreadW = lerp(16, lerp(68, 46, visc), easeOutCubic(sp)) * sc;
    const crownH = lerp(62, 42, visc) * sc * rise;

    // Crown body with curved spikes
    ctx.save();
    ctx.fillStyle = liqMain;
    ctx.strokeStyle = liqDeep;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - spreadW * 1.15, surfY + 4);
    const spikes = 7;
    for (let i = 0; i < spikes; i++) {
      const f = i / (spikes - 1);
      const sx = cx + lerp(-spreadW, spreadW, f);
      const edgeBoost = 0.65 + Math.abs(f - 0.5) * 0.9;
      const tipY = surfY - crownH * edgeBoost;
      const nextX = cx + lerp(-spreadW, spreadW, (i + 0.5) / (spikes - 1));
      ctx.quadraticCurveTo(sx, tipY - 6 * sc * rise, sx, tipY);
      if (i < spikes - 1) {
        ctx.quadraticCurveTo(nextX, surfY - crownH * 0.28, nextX, surfY - crownH * 0.32);
      }
    }
    ctx.lineTo(cx + spreadW * 1.15, surfY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central Worthington rebound jet
    const jetP = clamp((sp - 0.25) / 0.65, 0, 1);
    if (jetP > 0 && jetP < 1) {
      const jH = Math.sin(jetP * Math.PI) * lerp(58, 44, visc) * sc;
      const jW = lerp(4.5, 8.5, visc) * sc;
      ctx.fillStyle = liqMain;
      ctx.beginPath();
      ctx.moveTo(cx - jW, surfY + 2);
      ctx.quadraticCurveTo(cx - jW * 0.4, surfY - jH * 0.6, cx, surfY - jH);
      ctx.quadraticCurveTo(cx + jW * 0.4, surfY - jH * 0.6, cx + jW, surfY + 2);
      ctx.closePath();
      ctx.fill();
      // Pinch-off bead at jet apex
      const detach = smoothstep(0.32, 0.72, jetP) * lerp(22, 6, visc) * sc;
      ctx.beginPath();
      ctx.arc(cx, surfY - jH - detach, lerp(4.2, 6.2, visc) * sc, 0, TWO_PI);
      ctx.fill();
    }

    // Satellite flying droplets + viscous taffy filaments
    for (let i = 0; i < 8; i++) {
      const side = (i - 3.5) / 3.5;
      const dx = side * lerp(86, 52, visc) * sc * easeOutCubic(sp);
      const dy = -Math.sin(clamp(sp * 1.25, 0, 1) * Math.PI) * (36 + (i % 3) * 18) * sc + sp * sp * 34 * sc;
      const bx = cx + dx;
      const by = surfY - 12 * sc + dy;
      const br = (2.6 + (i % 3) * 1.4) * sc * (1 - sp * 0.45);
      if (br > 0.8 && by < surfY + 4) {
        // Elastic filament connecting back to crown when viscous!
        if (visc > 0.3 && sp < 0.72) {
          ctx.strokeStyle = liqMain;
          ctx.lineWidth = lerp(0.8, 2.8, visc) * sc * (1 - sp);
          ctx.beginPath();
          ctx.moveTo(cx + side * spreadW * 0.75, surfY - crownH * 0.6);
          ctx.quadraticCurveTo(cx + dx * 0.6, by + 10 * sc, bx, by);
          ctx.stroke();
        }
        ctx.fillStyle = liqMain;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = liqHi;
        ctx.beginPath();
        ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.36, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Glossy liquid surface highlight line
  ctx.strokeStyle = liqHi;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.14, surfY + 5);
  ctx.lineTo(w * 0.86, surfY + 5);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (!ptr.isCard) {
    const txt = visc < 0.35 ? 'CRISP WATER' : (visc < 0.7 ? 'SYRUP FLOW' : 'VISCOUS HONEY');
    drawBadge(ctx, `FLUID · ${txt} · VISC ${Math.round(visc * 100)}%`, w, h, true);
  }
}

// 15. camera-shake-impact — 撞击镜头衰减震颤 (Impact Camera Shake Decay)
function drawCameraShakeImpact(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Click toggles between Directional Exponential Decay vs Naive Random Jitter!
  const naiveMode = (ptr.clicks % 2) === 1;
  const cycle = 2.1;
  const lt = t % cycle;
  const hitAt = 0.42;
  const dt = lt - hitAt;

  // Outer cinema matte frame (black bezel so you literally see the camera frame shake!)
  ctx.fillStyle = '#07080c';
  ctx.fillRect(0, 0, w, h);

  let shakeX = 0;
  let shakeY = 0;
  if (dt >= 0 && dt < 1.3) {
    if (!naiveMode) {
      // Directional downward impulse with crisp exponential damped oscillation!
      const env = Math.exp(-dt * 5.6);
      shakeY = Math.sin(dt * 44) * env * 13 + Math.exp(-dt * 14) * 7;
      shakeX = Math.cos(dt * 31) * env * 2.4;
    } else {
      // Naive un-damped horizontal jitter (feels cheap/jittery)
      const env = dt < 0.75 ? 1 : Math.max(0, 1 - (dt - 0.75) / 0.3);
      const f = Math.floor(t * 36);
      shakeX = (hash2D(f, 1, 7) - 0.5) * 20 * env;
      shakeY = (hash2D(f, 2, 7) - 0.5) * 4 * env;
    }
  }

  const pad = 12;
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.clip();
  ctx.translate(shakeX, shakeY);

  // Dramatic canyon arena background
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1f2336');
  sky.addColorStop(0.6, '#4c3849');
  sky.addColorStop(1, '#261e26');
  ctx.fillStyle = sky;
  ctx.fillRect(-24, -24, w + 48, h + 48);

  const floorY = h * 0.74;
  ctx.fillStyle = '#332930';
  ctx.fillRect(-24, floorY, w + 48, h - floorY + 30);

  // Falling heavy monolith boulder
  const cx = w * 0.5;
  const sc = Math.min(w, h) * 0.0046;
  const boulderY = dt < 0
    ? lerp(h * 0.08, floorY - 22 * sc, easeInCubic(lt / hitAt))
    : floorY - 22 * sc;

  // Impact dust plume & floor cracks
  if (dt >= 0) {
    const dp = clamp(dt / 0.9, 0, 1);
    ctx.strokeStyle = '#120e14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 28 * sc, floorY);
    ctx.lineTo(cx - 56 * sc, floorY + 12 * sc);
    ctx.moveTo(cx + 26 * sc, floorY);
    ctx.lineTo(cx + 62 * sc, floorY + 10 * sc);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const idx = i % 3;
      const dx = side * (24 + idx * 18 + dp * 46) * sc;
      const dr = (10 + idx * 4) * sc * (1 - dp * 0.4);
      ctx.fillStyle = `rgba(222, 198, 178, ${((1 - dp) * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx + dx, floorY - 6 * sc - dp * 16 * sc, dr, 0, TWO_PI);
      ctx.fill();
    }
  }

  // Faceted stone boulder
  ctx.save();
  ctx.translate(cx, boulderY);
  ctx.fillStyle = '#6c6876';
  ctx.strokeStyle = '#14121a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-24 * sc, -18 * sc);
  ctx.lineTo(6 * sc, -26 * sc);
  ctx.lineTo(28 * sc, -10 * sc);
  ctx.lineTo(24 * sc, 20 * sc);
  ctx.lineTo(-22 * sc, 22 * sc);
  ctx.lineTo(-30 * sc, 4 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Highlight facet
  ctx.fillStyle = '#a29cae';
  ctx.beginPath();
  ctx.moveTo(-24 * sc, -18 * sc);
  ctx.lineTo(6 * sc, -26 * sc);
  ctx.lineTo(10 * sc, -4 * sc);
  ctx.lineTo(-16 * sc, -2 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Live seismograph decay curve in upper right
  if (!ptr.isCard) {
    const gx = w - 122, gy = 22, gw = 98, gh = 30;
    roundRect(ctx, gx - 6, gy - 4, gw + 12, gh + 8, 5);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
    ctx.fill();
    ctx.strokeStyle = naiveMode ? '#f87171' : '#34d399';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const f = i / 48;
      const sx = gx + f * gw;
      const val = !naiveMode
        ? Math.sin(f * 28) * Math.exp(-f * 4.5)
        : (hash2D(i, 9, 3) - 0.5) * 1.4 * (f < 0.7 ? 1 : 0.2);
      const sy = gy + gh * 0.5 + val * gh * 0.42;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Viewfinder crop corners
  ctx.strokeStyle = naiveMode ? 'rgba(248, 113, 113, 0.75)' : 'rgba(52, 211, 153, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(pad + shakeX * 0.3, pad + shakeY * 0.3, w - pad * 2, h - pad * 2);

  if (!ptr.isCard) {
    drawBadge(
      ctx,
      naiveMode ? 'RANDOM JITTER · CLICK FOR DAMPED' : 'DAMPED SHAKE · CLICK TO COMPARE',
      w, h, true
    );
  }
}

// 16. morph-cut-match-anim — 跨物形变无缝转场 (Animated Shape-Shift Transition)
function drawMorphCutMatchAnim(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Continuous 3-stage match-motion cycle: Bird Dive -> Crashing Wave -> Express Train!
  const cycle = 4.2;
  const u = ptr.inside ? ptr.x : ((t % cycle) / cycle);
  const stage = u * 3; // 0..1 Bird->Wave, 1..2 Wave->Train, 2..3 Train->Bird

  // Sky / backdrop transitions seamlessly with the active world
  const cSky0 = [25, 42, 74];
  const cSky1 = [14, 58, 76];
  const cSky2 = [48, 28, 52];
  let topCol, botCol;
  if (stage < 1) {
    const k = smoothstep(0.3, 0.85, stage);
    topCol = mixRGB(cSky0, cSky1, k);
    botCol = mixRGB([236, 152, 102], [86, 178, 186], k);
  } else if (stage < 2) {
    const k = smoothstep(0.3, 0.85, stage - 1);
    topCol = mixRGB(cSky1, cSky2, k);
    botCol = mixRGB([86, 178, 186], [224, 116, 86], k);
  } else {
    const k = smoothstep(0.3, 0.85, stage - 2);
    topCol = mixRGB(cSky2, cSky0, k);
    botCol = mixRGB([224, 116, 86], [236, 152, 102], k);
  }
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, rgbCss(topCol));
  bg.addColorStop(1, rgbCss(botCol));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Sweeping golden match-motion guide arc uniting all 3 forms!
  const arcY = (nx) => h * (0.54 + Math.sin(nx * Math.PI * 1.4 - 0.5) * 0.22);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const nx = i / 40;
    const px = nx * w;
    const py = arcY(nx);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const sc = Math.min(w, h) * 0.0048;

  // Stage 0..1: Diving Bird morphing into curling Ocean Wave
  // Stage 1..2: Ocean Wave morphing into speeding Express Train
  // Stage 2..3: Express Train morphing back into soaring Bird
  const phase = stage % 1;
  const sIdx = Math.floor(stage) % 3;
  const xPos = lerp(w * 0.22, w * 0.78, easeInOutCubic(phase));
  const yPos = arcY(xPos / w);

  // High-speed smear ribbons around the morph seam (phase 0.35..0.68)
  const smear = Math.sin(clamp((phase - 0.25) / 0.5, 0, 1) * Math.PI);
  if (smear > 0.05) {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i % 2 === 0
        ? `rgba(255, 248, 232, ${(smear * 0.7).toFixed(2)})`
        : `rgba(56, 189, 248, ${(smear * 0.55).toFixed(2)})`;
      ctx.lineWidth = (3 + i * 1.2) * smear;
      ctx.beginPath();
      ctx.moveTo(xPos - (45 + i * 12) * sc, yPos - (i - 2.5) * 8 * sc);
      ctx.quadraticCurveTo(xPos, yPos - (i - 2.5) * 5 * sc, xPos + (34 + i * 8) * sc, yPos + (i - 2.5) * 4 * sc);
      ctx.stroke();
    }
    ctx.restore();
  }

  const drawBird = (x, y, a, alpha) => {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.scale(sc, sc);
    const flap = Math.sin(t * 14) * 14;
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.quadraticCurveTo(6, -12, -28, -4);
    ctx.lineTo(-14, 4);
    ctx.quadraticCurveTo(8, 10, 32, 0);
    ctx.fill();
    ctx.stroke();
    // Swept wings
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.moveTo(6, -4);
    ctx.quadraticCurveTo(-10, -44 + flap, -34, -22 + flap * 0.5);
    ctx.quadraticCurveTo(-12, -10, -8, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Golden beak
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(28, -3); ctx.lineTo(42, 0); ctx.lineTo(28, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const drawWave = (x, y, alpha) => {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = '#0e7490';
    ctx.beginPath();
    ctx.moveTo(-64, 34);
    ctx.quadraticCurveTo(-24, -44, 24, -30);
    ctx.quadraticCurveTo(50, -22, 34, 2);
    ctx.quadraticCurveTo(18, -14, 0, -4);
    ctx.quadraticCurveTo(18, 22, 56, 34);
    ctx.closePath();
    ctx.fill();
    // Crisp Hokusai foam crest claws
    ctx.strokeStyle = '#f0fdfa';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-26, -22);
    ctx.quadraticCurveTo(12, -40, 38, -22);
    ctx.quadraticCurveTo(44, -10, 32, 2);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#f0fdfa';
      ctx.beginPath();
      ctx.arc(28 + i * 7, -18 + i * 4, 3.2 - i * 0.3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  };

  const drawTrain = (x, y, alpha) => {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    // Viaduct line
    ctx.fillStyle = 'rgba(20, 16, 28, 0.55)';
    ctx.fillRect(-95, 16, 190, 8);
    // Aerodynamic Shinkansen bullet nose
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-68, 16);
    ctx.lineTo(-68, -16);
    ctx.lineTo(14, -16);
    ctx.quadraticCurveTo(48, -14, 62, 6);
    ctx.quadraticCurveTo(64, 16, 48, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Express crimson stripe & cockpit glass
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-66, 2, 118, 6);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(16, -12); ctx.lineTo(38, -4); ctx.lineTo(16, -4);
    ctx.closePath();
    ctx.fill();
    // Headlight beam
    const beam = ctx.createLinearGradient(58, 10, 128, 10);
    beam.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
    beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(58, 7); ctx.lineTo(128, -8); ctx.lineTo(128, 24); ctx.lineTo(58, 13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const fadeOut = 1 - smoothstep(0.32, 0.62, phase);
  const fadeIn = smoothstep(0.38, 0.68, phase);
  let label = 'BIRD → WAVE';
  if (sIdx === 0) {
    drawBird(xPos, yPos, 0.25 + phase * 0.4, fadeOut);
    drawWave(xPos, yPos, fadeIn);
    label = 'BIRD → WAVE';
  } else if (sIdx === 1) {
    drawWave(xPos, yPos, fadeOut);
    drawTrain(xPos, yPos, fadeIn);
    label = 'WAVE → TRAIN';
  } else {
    drawTrain(xPos, yPos, fadeOut);
    drawBird(xPos, yPos, -0.25, fadeIn);
    label = 'TRAIN → BIRD';
  }

  if (!ptr.isCard) {
    drawBadge(ctx, `MORPH CUT · ${label} · SCRUB`, w, h, true);
  }
}

// 17. flipbook-persistence — 手翻书视觉暂留律 (Flipbook Persistence of Vision)
function drawFlipbookPersistence(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Flip rate sweeps from 2 FPS (isolated stills) across the 12 FPS magic threshold to 24 FPS!
  const speedNorm = ptr.inside ? ptr.x : (Math.sin(t * 0.65 - 0.8) * 0.5 + 0.5);
  const fps = lerp(2, 24, speedNorm);
  const illusionAlive = fps >= 12;

  // Warm wooden animator desk
  const desk = ctx.createLinearGradient(0, 0, w, h);
  desk.addColorStop(0, '#3a2b20');
  desk.addColorStop(1, '#231912');
  ctx.fillStyle = desk;
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'linen', tone: 'dark', alpha: 0.14, seed: 88 });

  const sc = Math.min(w, h) * 0.0046;
  const bx = w * 0.52;
  const by = h * 0.58;
  const pw = 112 * sc;
  const ph = 74 * sc;

  // Compute deterministic page index cleanly from t & fps
  const totalFlips = t * fps;
  const pageIdx = Math.floor(totalFlips) % 8;
  const flipFrac = totalFlips - Math.floor(totalFlips);

  // Thick stack of cream sticky-notes underneath (3/4 angled perspective)
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#c8b89b';
  roundRect(ctx, bx - pw * 0.5, by - ph * 0.45 + 14 * sc, pw, ph, 4);
  ctx.fill();
  ctx.restore();

  // Visible stacked page edges
  for (let i = 7; i >= 1; i--) {
    ctx.fillStyle = i % 2 === 0 ? '#e8dec8' : '#dfd2b8';
    ctx.strokeStyle = 'rgba(92, 74, 52, 0.25)';
    ctx.lineWidth = 0.8;
    roundRect(ctx, bx - pw * 0.5, by - ph * 0.45 + i * 1.9 * sc, pw, ph, 3);
    ctx.fill();
    ctx.stroke();
  }

  // Metal binder clip on the left spine
  ctx.fillStyle = '#2b2d36';
  roundRect(ctx, bx - pw * 0.5 - 8 * sc, by - 14 * sc, 16 * sc, 30 * sc, 3);
  ctx.fill();

  // Helper: draw the 8-frame bouncing/leaping ink sketch on a given page
  const drawSketchFrame = (frameI, alpha = 1) => {
    const f = ((frameI % 8) + 8) % 8;
    const phase = (f / 8) * TWO_PI;
    const hop = Math.abs(Math.sin(phase)) * 22 * sc;
    const sq = hop < 3 * sc ? 1.24 : 0.9;
    const sx = bx + 6 * sc;
    const sy = by + 16 * sc - hop;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Sketch baseline
    ctx.strokeStyle = 'rgba(72, 62, 52, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx - 34 * sc, by + 24 * sc);
    ctx.lineTo(bx + 44 * sc, by + 24 * sc);
    ctx.stroke();

    // Cute hand-drawn bouncing ink ball-creature with little ears & tail!
    ctx.translate(sx, sy);
    ctx.scale(sq, 1 / sq);
    ctx.fillStyle = '#2563eb';
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 11 * sc, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    // Little ears
    ctx.beginPath();
    ctx.ellipse(-5 * sc, -12 * sc, 3 * sc, 6 * sc, -0.25, 0, TWO_PI);
    ctx.ellipse(5 * sc, -12 * sc, 3 * sc, 6 * sc, 0.25, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-3.5 * sc, -1 * sc, 2.2 * sc, 0, TWO_PI);
    ctx.arc(3.5 * sc, -1 * sc, 2.2 * sc, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(-3.8 * sc, -1.5 * sc, 1.8 * sc, 1.8 * sc);
    ctx.fillRect(3.2 * sc, -1.5 * sc, 1.8 * sc, 1.8 * sc);
    ctx.restore();
  };

  // Active top page
  ctx.fillStyle = '#fbf5e6';
  ctx.strokeStyle = '#a89678';
  ctx.lineWidth = 1.2;
  roundRect(ctx, bx - pw * 0.5, by - ph * 0.45, pw, ph, 3);
  ctx.fill();
  ctx.stroke();

  // Persistence of Vision retinal ghost when >= 12 FPS!
  if (illusionAlive) {
    drawSketchFrame(pageIdx - 1, 0.24);
  }
  drawSketchFrame(pageIdx, 1.0);

  // Flipping curling page sweeping upward along right thumb edge
  const curl = easeOutCubic(flipFrac);
  ctx.save();
  ctx.translate(bx - pw * 0.5, by - ph * 0.45);
  ctx.fillStyle = `rgba(250, 244, 228, ${(0.92 - curl * 0.55).toFixed(2)})`;
  ctx.strokeStyle = 'rgba(130, 112, 86, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(pw * 0.55, -curl * 46 * sc, pw * (1 - curl * 0.22), -curl * 58 * sc);
  ctx.lineTo(pw * (1 - curl * 0.22), ph - curl * 58 * sc);
  ctx.quadraticCurveTo(pw * 0.55, ph - curl * 44 * sc, 0, ph);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Stylized animator thumb flicking the right corner
  const thumbX = bx + pw * 0.5 + 4 * sc;
  const thumbY = by + ph * 0.14 - Math.sin(flipFrac * Math.PI) * 5 * sc;
  ctx.fillStyle = '#e6b89c';
  ctx.strokeStyle = '#6b422a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(thumbX + 12 * sc, thumbY, 18 * sc, 9 * sc, -0.3, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();

  // Threshold meter bar at top (non-card)
  if (!ptr.isCard) {
    const mx = 14, my = 16, mw = 132, mh = 8;
    roundRect(ctx, mx, my, mw, mh, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, mx, my, mw * speedNorm, mh, 4);
    ctx.fillStyle = illusionAlive ? '#34d399' : '#f59e0b';
    ctx.fill();
    // 12fps magic threshold tick
    const tx = mx + mw * ((12 - 2) / 22);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx, my - 3);
    ctx.lineTo(tx, my + mh + 3);
    ctx.stroke();

    drawBadge(
      ctx,
      `FLIPBOOK · ${fps.toFixed(1)} FPS · ${illusionAlive ? 'ALIVE (>=12)' : 'STILLS (<12)'}`,
      w, h, true
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// PART B · COMPOSITION (20 terms)
// ═══════════════════════════════════════════════════════════════════════════

// 18. gestalt-proximity — 格式塔接近分组 (Gestalt Law of Proximity)
function drawGestaltProximity(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // ratio < 0.5 => rows (dx small, dy large); ratio > 0.5 => columns (dx large, dy small)
  const ratio = ptr.inside ? ptr.x : (Math.sin(t * 0.95) * 0.5 + 0.5);

  // Warm museum gallery slate backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 16, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.68);
  bg.addColorStop(0, '#222632');
  bg.addColorStop(1, '#12151d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cols = 6;
  const rows = 4;
  const baseUnit = Math.min(w * 0.72 / cols, h * 0.66 / rows);
  const dx = lerp(baseUnit * 0.62, baseUnit * 1.48, ratio);
  const dy = lerp(baseUnit * 1.48, baseUnit * 0.62, ratio);
  const r = clamp(Math.min(w, h) * 0.032, 4.5, 11);

  const gridW = (cols - 1) * dx;
  const gridH = (rows - 1) * dy;
  const startX = (w - gridW) * 0.5;
  const startY = (h - gridH) * 0.5;

  // Subtle perceptual field whisper (never a hard box — just gentle ambient glow confirming grouping!)
  const rowBias = clamp((0.42 - ratio) / 0.42, 0, 1);
  const colBias = clamp((ratio - 0.58) / 0.42, 0, 1);

  if (rowBias > 0.05) {
    ctx.save();
    for (let j = 0; j < rows; j++) {
      const cy = startY + j * dy;
      roundRect(ctx, startX - r * 1.8, cy - r * 1.5, gridW + r * 3.6, r * 3.0, r * 1.5);
      ctx.fillStyle = `rgba(56, 189, 248, ${(rowBias * 0.1).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }
  if (colBias > 0.05) {
    ctx.save();
    for (let i = 0; i < cols; i++) {
      const cx = startX + i * dx;
      roundRect(ctx, cx - r * 1.5, startY - r * 1.8, r * 3.0, gridH + r * 3.6, r * 1.5);
      ctx.fillStyle = `rgba(251, 191, 36, ${(colBias * 0.1).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw 24 crisp tactile ceramic dots (identical color & size — ONLY spacing creates groups!)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = startX + i * dx;
      const y = startY + j * dy;
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, '#fff9ed');
      g.addColorStop(0.65, '#e8dcc8');
      g.addColorStop(1, '#9c8f7e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.fill();
    }
  }

  if (!ptr.isCard) {
    const perceived = rowBias > 0.2 ? '4 ROWS' : (colBias > 0.2 ? '6 COLUMNS' : 'UNIFIED GRID');
    drawBadge(ctx, `PROXIMITY · GROUPED AS ${perceived}`, w, h, true);
  }
}

// 19. gestalt-closure — 格式塔完形补全 (Gestalt Law of Closure — Kanizsa Square)
function drawGestaltClosure(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Alignment angle offset: 0 => perfect Kanizsa illusory white square!
  const misalign = ptr.inside
    ? (ptr.x - 0.5) * Math.PI * 1.2
    : Math.sin(t * 0.95) * Math.sin(t * 0.95) * Math.sin(t * 0.95) * 1.15;
  const alignment = clamp(1 - Math.abs(misalign) / 0.65, 0, 1);

  // Subtle warm archival paper surface
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.72);
  bg.addColorStop(0, '#f7f3eb');
  bg.addColorStop(1, '#dfd6c7');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'watercolor', tone: 'warm', alpha: 0.16, seed: 24 });

  const cx = w * 0.5;
  const cy = h * 0.5;
  const sqHalf = Math.min(w, h) * 0.24;
  const discR = sqHalf * 0.56;

  // 4 corner Kanizsa Pac-Man inducers
  const corners = [
    { x: cx - sqHalf, y: cy - sqHalf, targetA: 0 },
    { x: cx + sqHalf, y: cy - sqHalf, targetA: Math.PI * 0.5 },
    { x: cx + sqHalf, y: cy + sqHalf, targetA: Math.PI },
    { x: cx - sqHalf, y: cy + sqHalf, targetA: Math.PI * 1.5 },
  ];

  // Subtle perceptual lift glow right where the brain hallucinates a brighter white square!
  if (alignment > 0.35) {
    const lift = smoothstep(0.35, 1.0, alignment);
    ctx.save();
    ctx.shadowColor = `rgba(30, 38, 56, ${(lift * 0.11).toFixed(3)})`;
    ctx.shadowBlur = 16;
    ctx.fillStyle = `rgba(255, 254, 251, ${(lift * 0.55).toFixed(3)})`;
    ctx.fillRect(cx - sqHalf, cy - sqHalf, sqHalf * 2, sqHalf * 2);
    ctx.restore();
  }

  // Draw the 4 rotating deep-indigo notched discs
  corners.forEach((c, idx) => {
    const dir = idx % 2 === 0 ? 1 : -1;
    const rot = c.targetA + misalign * dir;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(rot);

    // Rich dark navy disc with subtle radial ink tone
    const g = ctx.createRadialGradient(-discR * 0.25, -discR * 0.25, 2, 0, 0, discR);
    g.addColorStop(0, '#2a344d');
    g.addColorStop(1, '#121826');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, discR, Math.PI * 0.5, TWO_PI);
    ctx.closePath();
    ctx.fill();

    // Subtle brass center pivot dot
    ctx.fillStyle = '#d4a359';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  });

  // Faint dashed mental-contour echo when nearly aligned
  if (alignment > 0.72) {
    const a = smoothstep(0.72, 1.0, alignment) * 0.35;
    ctx.save();
    ctx.strokeStyle = `rgba(217, 119, 6, ${a.toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(cx - sqHalf, cy - sqHalf, sqHalf * 2, sqHalf * 2);
    ctx.restore();
  }

  if (!ptr.isCard) {
    drawBadge(
      ctx,
      `CLOSURE · ILLUSORY SQUARE ${Math.round(alignment * 100)}%`,
      w, h, false
    );
  }
}

// 20. gestalt-continuation — 格式塔连续贯通 (Gestalt Law of Continuation)
function drawGestaltContinuation(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const pillarShift = ptr.inside ? (ptr.x - 0.5) * 44 : Math.sin(t * 0.85) * 26;
  const curvAmp = ptr.inside ? lerp(0.08, 0.32, ptr.y) : 0.22 + Math.sin(t * 0.65) * 0.06;

  // Architectural gallery cream/slate studio
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#181c26');
  bg.addColorStop(1, '#262b38');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Smooth continuous sweeping S-ribbon curve behind colonnade pillars
  const curveY = (x) => {
    const u = x / w;
    return h * (0.5 + Math.sin(u * Math.PI * 1.85 - 0.35) * curvAmp);
  };

  // Draw the glowing vermilion-amber ribbon
  ctx.save();
  ctx.lineCap = 'round';
  // Outer glow
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.28)';
  ctx.lineWidth = Math.min(w, h) * 0.085;
  ctx.beginPath();
  for (let x = w * 0.06; x <= w * 0.94; x += 4) {
    const y = curveY(x);
    if (x === w * 0.06) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Crisp core ribbon
  const rGrad = ctx.createLinearGradient(0, 0, w, 0);
  rGrad.addColorStop(0, '#fbbf24');
  rGrad.addColorStop(0.5, '#f97316');
  rGrad.addColorStop(1, '#e11d48');
  ctx.strokeStyle = rGrad;
  ctx.lineWidth = Math.min(w, h) * 0.042;
  ctx.stroke();

  // Animated traveling light bead gliding smoothly along the occluded path!
  const beadX = lerp(w * 0.08, w * 0.92, (t * 0.36) % 1);
  const beadY = curveY(beadX);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(beadX, beadY, Math.min(w, h) * 0.025, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // 4 foreground architectural stone pillars cleanly interrupting the arc
  const pillarW = w * 0.072;
  const bases = [0.22, 0.42, 0.62, 0.80];
  bases.forEach((b, i) => {
    const px = b * w + pillarShift * (0.65 + (i % 2) * 0.35);
    const pg = ctx.createLinearGradient(px - pillarW * 0.5, 0, px + pillarW * 0.5, 0);
    pg.addColorStop(0, '#0f121a');
    pg.addColorStop(0.32, '#3a4254');
    pg.addColorStop(0.68, '#232836');
    pg.addColorStop(1, '#0b0d14');

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 4;
    ctx.fillStyle = pg;
    ctx.fillRect(px - pillarW * 0.5, 0, pillarW, h);
    ctx.restore();

    // Subtle fluted stone highlight groove
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px - pillarW * 0.16, 0);
    ctx.lineTo(px - pillarW * 0.16, h);
    ctx.stroke();

    // Faint dotted X-ray continuation line across pillar (shows brain's effortless interpolation)
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 186, 116, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px - pillarW * 0.5, curveY(px - pillarW * 0.5));
    ctx.lineTo(px + pillarW * 0.5, curveY(px + pillarW * 0.5));
    ctx.stroke();
    ctx.restore();
  });

  if (!ptr.isCard) {
    drawBadge(ctx, 'CONTINUATION · MOVE PILLARS & CURVE', w, h, true);
  }
}

// 21. gestalt-similarity — 格式塔相似归类 (Gestalt Law of Similarity)
function drawGestaltSimilarity(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Click or auto-cycle every 2.0s across 3 similarity dimensions: COLOR -> SHAPE -> SIZE
  const modeIdx = ptr.clicks > 0 ? (ptr.clicks % 3) : (Math.floor(t / 2.0) % 3);
  const modeNames = ['COLOR SIMILARITY', 'SHAPE SIMILARITY', 'SIZE SIMILARITY'];

  ctx.fillStyle = '#141720';
  ctx.fillRect(0, 0, w, h);

  const cols = 9;
  const rows = 5;
  const padX = w * 0.12;
  const padY = h * 0.18;
  const stepX = (w - padX * 2) / (cols - 1);
  const stepY = (h - padY * 2) / (rows - 1);
  const baseR = clamp(Math.min(stepX, stepY) * 0.3, 4.5, 11);

  // Hidden diamond-arrow pattern encoded inside the 9x5 field
  const isPattern = (c, r) => {
    const dc = Math.abs(c - 4);
    const dr = Math.abs(r - 2);
    return (dc + dr === 2) || (dc === 0 && dr === 0);
  };

  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padX + c * stepX + Math.sin(t * 1.4 + c + r) * 1.4;
      const y = padY + r * stepY + Math.cos(t * 1.2 + c * 2) * 1.4;
      const hit = isPattern(c, r);

      let shape = (c + r) % 3; // 0 circle, 1 square, 2 triangle
      let col = '#64748b';
      let rad = baseR;

      if (modeIdx === 0) {
        // COLOR grouping: mixed shapes, identical size, ONLY vermilion coral color unifies the diamond!
        col = hit ? '#f97316' : '#475569';
        rad = baseR;
      } else if (modeIdx === 1) {
        // SHAPE grouping: uniform cool teal color, uniform size, ONLY circles form the diamond!
        col = '#67b7d1';
        shape = hit ? 0 : (((c * 3 + r) % 2) + 1);
        rad = baseR;
      } else {
        // SIZE grouping: uniform lavender color & circles, ONLY enlarged discs form the diamond!
        col = '#a78bfa';
        shape = 0;
        rad = hit ? baseR * (1.42 + pulse * 0.14) : baseR * 0.62;
      }

      ctx.save();
      ctx.translate(x, y);
      if (hit) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 8 + pulse * 6;
      }
      ctx.fillStyle = col;
      if (shape === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, TWO_PI);
        ctx.fill();
      } else if (shape === 1) {
        ctx.rotate(Math.PI * 0.25);
        roundRect(ctx, -rad * 0.85, -rad * 0.85, rad * 1.7, rad * 1.7, 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -rad * 1.15);
        ctx.lineTo(rad * 1.05, rad * 0.9);
        ctx.lineTo(-rad * 1.05, rad * 0.9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  if (!ptr.isCard) {
    drawBadge(ctx, `SIMILARITY · ${modeNames[modeIdx]} · CLICK`, w, h, true);
  }
}

// 22. gestalt-common-fate — 格式塔共同命运 (Gestalt Law of Common Fate)
function drawGestaltCommonFate(ctx, w, h, t, state) {
  const ptr = getPtr(state);

  // Deep nocturnal starfield sky
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.72);
  bg.addColorStop(0, '#10182e');
  bg.addColorStop(0.65, '#090e1c');
  bg.addColorStop(1, '#04060d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Synchronized drift velocity vector shared by the 30 "flock" stars!
  const driftPhase = t * 1.15;
  const flockOffX = ptr.inside
    ? (ptr.x - 0.5) * w * 0.42
    : Math.sin(driftPhase) * w * 0.22;
  const flockOffY = ptr.inside
    ? (ptr.y - 0.5) * h * 0.34
    : Math.sin(driftPhase * 2) * h * 0.11;
  const vx = ptr.inside ? Math.cos(t * 2.5) * 14 : Math.cos(driftPhase) * 26;
  const vy = ptr.inside ? Math.sin(t * 2.5) * 10 : Math.cos(driftPhase * 2) * 14;

  // 80 stationary ambient stars (twinkling softly in place)
  for (let i = 0; i < 80; i++) {
    const sx = hash2D(i, 1, 17) * w;
    const sy = hash2D(i, 2, 17) * h;
    const sr = 1.3 + hash2D(i, 3, 17) * 1.9;
    const tw = 0.52 + 0.48 * Math.sin(t * 2.4 + i * 1.7);
    ctx.fillStyle = `rgba(226, 234, 248, ${(tw * 0.75).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, TWO_PI);
    ctx.fill();
  }

  // 32 stars sharing IDENTICAL velocity & direction -> instantly crystallize as a unified bird/crescent flock!
  for (let i = 0; i < 32; i++) {
    const u = (i / 31) * Math.PI - Math.PI * 0.5;
    // Organic scattered crescent cluster (indistinguishable from random noise when static!)
    const baseR = Math.min(w, h) * (0.14 + hash2D(i, 5, 41) * 0.14);
    const localX = Math.cos(u) * baseR * 1.35 + (hash2D(i, 7, 41) - 0.5) * 26;
    const localY = Math.sin(u) * baseR * 0.95 + (hash2D(i, 9, 41) - 0.5) * 24;
    const sx = w * 0.5 + localX + flockOffX;
    const sy = h * 0.5 + localY + flockOffY;
    const sr = 1.8 + hash2D(i, 11, 41) * 1.8;

    // Subtle motion comet tail along shared vector
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.32)';
    ctx.lineWidth = sr * 0.85;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - vx * 0.42, sy - vy * 0.42);
    ctx.stroke();

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, TWO_PI);
    ctx.fill();
  }

  if (!ptr.isCard) {
    drawBadge(ctx, 'COMMON FATE · 32 STARS · MOVE STEER', w, h, true);
  }
}

// 23. three-depth-planes — 前中后三景纵深 (Foreground-Midground-Background Planes)
function drawThreeDepthPlanes(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Click toggles planes so you feel the immediate flatness when FG or BG disappears!
  const mode = ptr.clicks % 4; // 0: ALL 3, 1: NO FG, 2: NO BG, 3: MG ONLY
  const showFG = mode === 0 || mode === 2;
  const showBG = mode === 0 || mode === 1;
  const modeLabels = ['ALL 3 PLANES', 'NO FOREGROUND', 'NO BACKGROUND', 'MIDGROUND ONLY'];

  const pan = ptr.inside ? (ptr.x - 0.5) * 2 : Math.sin(t * 0.85) * 0.9;

  // Sky backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#d8e4ed');
  sky.addColorStop(0.55, '#f2e4d0');
  sky.addColorStop(1, '#dfc5a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // PLANE 3 · BACKGROUND: Rising sun, misty alpine snow peaks (0.16x parallax)
  if (showBG) {
    const bgX = -pan * w * 0.04;
    ctx.save();
    ctx.translate(bgX, 0);
    // Warm rising sun
    const sunG = ctx.createRadialGradient(w * 0.62, h * 0.34, 4, w * 0.62, h * 0.34, h * 0.32);
    sunG.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
    sunG.addColorStop(0.45, 'rgba(252, 200, 146, 0.35)');
    sunG.addColorStop(1, 'rgba(252, 200, 146, 0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(-30, 0, w + 60, h);

    // Distant snow-capped peaks
    ctx.fillStyle = '#8fa4b8';
    ctx.beginPath();
    ctx.moveTo(-40, h * 0.72);
    ctx.lineTo(w * 0.22, h * 0.36);
    ctx.lineTo(w * 0.42, h * 0.5);
    ctx.lineTo(w * 0.68, h * 0.26);
    ctx.lineTo(w * 0.95, h * 0.48);
    ctx.lineTo(w + 40, h * 0.72);
    ctx.closePath();
    ctx.fill();
    // Snow caps
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(w * 0.68, h * 0.26);
    ctx.lineTo(w * 0.60, h * 0.38);
    ctx.lineTo(w * 0.66, h * 0.35);
    ctx.lineTo(w * 0.74, h * 0.39);
    ctx.closePath();
    ctx.fill();
    // Atmospheric valley mist
    const mist = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.72);
    mist.addColorStop(0, 'rgba(245, 236, 224, 0)');
    mist.addColorStop(1, 'rgba(245, 236, 224, 0.78)');
    ctx.fillStyle = mist;
    ctx.fillRect(-40, h * 0.48, w + 80, h * 0.26);
    ctx.restore();
  }

  // PLANE 2 · MIDGROUND: Warm Japanese teahouse wooden veranda, low table & steaming matcha cup (0.5x parallax)
  {
    const mgX = -pan * w * 0.11;
    ctx.save();
    ctx.translate(mgX, 0);
    // Tatami / wooden deck floor
    const deck = ctx.createLinearGradient(0, h * 0.65, 0, h);
    deck.addColorStop(0, '#8a6646');
    deck.addColorStop(1, '#543b27');
    ctx.fillStyle = deck;
    ctx.fillRect(-50, h * 0.66, w + 100, h * 0.36);

    // Veranda wooden rail
    ctx.fillStyle = '#4e3624';
    ctx.fillRect(-50, h * 0.63, w + 100, 6);

    // Low chabudai tea table + ceramic teacup
    const tx = w * 0.52;
    const ty = h * 0.73;
    ctx.fillStyle = '#3c2718';
    roundRect(ctx, tx - 46, ty, 92, 9, 3);
    ctx.fill();
    ctx.fillRect(tx - 38, ty + 8, 7, 22);
    ctx.fillRect(tx + 31, ty + 8, 7, 22);

    // Ceramic teacup + animated rising steam wisps
    ctx.fillStyle = '#d9c6a5';
    roundRect(ctx, tx - 9, ty - 14, 18, 14, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.72)';
    ctx.lineWidth = 1.6;
    for (let s = 0; s < 2; s++) {
      ctx.beginPath();
      const sx = tx - 3 + s * 6;
      ctx.moveTo(sx, ty - 16);
      ctx.quadraticCurveTo(sx + Math.sin(t * 3 + s) * 5, ty - 28, sx - Math.cos(t * 2.5 + s) * 4, ty - 40);
      ctx.stroke();
    }
    ctx.restore();
  }

  // PLANE 1 · FOREGROUND: Dark silhouette wooden lattice window frame & hanging maple bough (1.0x parallax)
  if (showFG) {
    const fgX = -pan * w * 0.22;
    ctx.save();
    ctx.translate(fgX, 0);
    ctx.fillStyle = '#15100d';
    // Left & right sliding kumiko lattice columns
    ctx.fillRect(-60, 0, w * 0.2, h);
    ctx.fillRect(w * 0.84, 0, w * 0.26, h);
    ctx.fillRect(-60, 0, w + 120, h * 0.12);
    // Lattice mullions on left window panel
    ctx.strokeStyle = '#241b16';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.14, h * 0.12, w * 0.08, h * 0.88);
    for (let r = 1; r <= 5; r++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * (0.12 + r * 0.16));
      ctx.lineTo(w * 0.22, h * (0.12 + r * 0.16));
      ctx.stroke();
    }
    // Overhanging silhouetted maple branch in upper-right corner
    ctx.strokeStyle = '#120d0a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.86, h * 0.12);
    ctx.quadraticCurveTo(w * 0.74, h * 0.22, w * 0.64, h * 0.19);
    ctx.stroke();
    ctx.fillStyle = '#7c241c';
    [[0.74, 0.22], [0.69, 0.19], [0.64, 0.21], [0.78, 0.17]].forEach(([lx, ly]) => {
      ctx.beginPath();
      ctx.ellipse(w * lx, h * ly, 10, 5, -0.4, 0, TWO_PI);
      ctx.fill();
    });
    ctx.restore();
  }

  if (!ptr.isCard) {
    drawBadge(ctx, `3 PLANES · ${modeLabels[mode]} · CLICK`, w, h, true);
  }
}

// 24. overlap-occlusion-depth — 遮挡叠压造纵深 (Overlapping Occlusion Depth)
function drawOverlapOcclusionDepth(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // 0 = separated side-by-side (flat 2D paper); 1 = staggered overlapping cards (unmistakable 3D Z-order!)
  const overlap = ptr.inside
    ? clamp(ptr.x, 0, 1)
    : easeInOutCubic((Math.sin(t * 0.95 - 0.5) + 1) * 0.5);

  // Tactile drafting desk mat
  ctx.fillStyle = '#ede7dc';
  ctx.fillRect(0, 0, w, h);
  drawPaperGrain(ctx, w, h, { style: 'xuan', tone: 'warm', alpha: 0.2, seed: 64 });

  const cw = Math.min(w * 0.25, 110);
  const ch = Math.min(h * 0.54, 130);
  const cy = h * 0.5;

  // Compute centers transitioning smoothly from wide gap (flat) to overlapping cascade (3D depth!)
  const sepSpan = cw * 1.24;
  const ovSpan = cw * 0.58;
  const span = lerp(sepSpan, ovSpan, overlap);
  const vertStep = lerp(0, ch * 0.14, overlap);

  const cards = [
    { x: w * 0.5 - span, y: cy - vertStep, col: '#1e3a5f', accent: '#60a5fa', tag: 'Z1 · BACK' },
    { x: w * 0.5, y: cy, col: '#d97706', accent: '#fde68a', tag: 'Z2 · MID' },
    { x: w * 0.5 + span, y: cy + vertStep, col: '#be2d2d', accent: '#fca5a5', tag: 'Z3 · FRONT' },
  ];

  cards.forEach((c, idx) => {
    ctx.save();
    // Cast occlusion shadow grows stronger as overlap creates physical elevation!
    ctx.shadowColor = `rgba(24, 20, 16, ${(lerp(0.08, 0.28 + idx * 0.06, overlap)).toFixed(3)})`;
    ctx.shadowBlur = lerp(4, 14 + idx * 5, overlap);
    ctx.shadowOffsetX = lerp(0, -6 - idx * 2, overlap);
    ctx.shadowOffsetY = lerp(2, 6 + idx * 2, overlap);

    roundRect(ctx, c.x - cw * 0.5, c.y - ch * 0.5, cw, ch, 8);
    ctx.fillStyle = c.col;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // Crisp Swiss card border & geometric print motif
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = c.accent;
    ctx.beginPath();
    if (idx === 0) ctx.arc(c.x, c.y - ch * 0.08, cw * 0.2, 0, TWO_PI);
    else if (idx === 1) ctx.rect(c.x - cw * 0.18, c.y - ch * 0.2, cw * 0.36, cw * 0.36);
    else {
      ctx.moveTo(c.x, c.y - ch * 0.24);
      ctx.lineTo(c.x + cw * 0.2, c.y + ch * 0.06);
      ctx.lineTo(c.x - cw * 0.2, c.y + ch * 0.06);
      ctx.closePath();
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(255,250,242,0.88)';
    ctx.font = '700 8.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(overlap > 0.35 ? c.tag : `CARD ${idx + 1}`, c.x, c.y + ch * 0.34);
    ctx.restore();
  });

  if (!ptr.isCard) {
    drawBadge(
      ctx,
      overlap > 0.35 ? 'OCCLUSION · Z1 → Z2 → Z3 DEPTH' : 'NO OVERLAP · FLAT 2D · DRAG',
      w, h, false
    );
  }
}

// 25. linear-one-point-perspective — 一点透视长廊纵深 (One-Point Perspective)
function drawLinearOnePointPerspective(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Kubrick symmetrical corridor VP (drags smoothly from solemn dead-center to vertiginous off-axis!)
  const vpX = (ptr.inside ? clamp(ptr.x, 0.15, 0.85) : 0.5 + Math.sin(t * 0.72) * 0.16) * w;
  const vpY = (ptr.inside ? clamp(ptr.y, 0.22, 0.76) : 0.48 + Math.cos(t * 0.58) * 0.07) * h;

  ctx.fillStyle = '#0e1017';
  ctx.fillRect(0, 0, w, h);

  // Far back portal opening around VP
  const bw = w * 0.16;
  const bh = h * 0.24;
  const bx0 = vpX - bw * 0.5;
  const by0 = vpY - bh * 0.5;

  // Ceiling, Floor, Left & Right walls radiating strictly from the 4 corners of the far portal to canvas corners!
  // Ceiling
  const ceilG = ctx.createLinearGradient(0, 0, 0, by0);
  ceilG.addColorStop(0, '#1c202e');
  ceilG.addColorStop(1, '#31384c');
  ctx.fillStyle = ceilG;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(bx0 + bw, by0); ctx.lineTo(bx0, by0);
  ctx.closePath();
  ctx.fill();

  // Floor
  const flrG = ctx.createLinearGradient(0, by0 + bh, 0, h);
  flrG.addColorStop(0, '#3e2e24');
  flrG.addColorStop(1, '#191310');
  ctx.fillStyle = flrG;
  ctx.beginPath();
  ctx.moveTo(bx0, by0 + bh); ctx.lineTo(bx0 + bw, by0 + bh); ctx.lineTo(w, h); ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Left Wall
  const lwG = ctx.createLinearGradient(0, 0, bx0, 0);
  lwG.addColorStop(0, '#232838');
  lwG.addColorStop(1, '#4a3d3b');
  ctx.fillStyle = lwG;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(bx0, by0); ctx.lineTo(bx0, by0 + bh); ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Right Wall
  const rwG = ctx.createLinearGradient(w, 0, bx0 + bw, 0);
  rwG.addColorStop(0, '#1a1f2d');
  rwG.addColorStop(1, '#3d3332');
  ctx.fillStyle = rwG;
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(bx0 + bw, by0); ctx.lineTo(bx0 + bw, by0 + bh); ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Receding Kubrick architectural ribs & glowing ceiling light strips marching toward VP!
  const travel = (t * 0.45) % 1;
  const ribCount = 9;
  for (let i = 0; i < ribCount; i++) {
    const z = ((i + travel) / ribCount);
    const k = Math.pow(z, 1.85); // exponential perspective spacing!
    const rx0 = lerp(bx0, 0, k);
    const ry0 = lerp(by0, 0, k);
    const rx1 = lerp(bx0 + bw, w, k);
    const ry1 = lerp(by0 + bh, h, k);

    ctx.strokeStyle = `rgba(218, 198, 172, ${(0.18 + k * 0.45).toFixed(2)})`;
    ctx.lineWidth = 1 + k * 2.4;
    ctx.strokeRect(rx0, ry0, rx1 - rx0, ry1 - ry0);

    // Overhead glowing fluorescent ceiling bar
    const barL = lerp(rx0, rx1, 0.28);
    const barR = lerp(rx0, rx1, 0.72);
    ctx.strokeStyle = `rgba(255, 236, 184, ${(0.35 + k * 0.6).toFixed(2)})`;
    ctx.lineWidth = 1.6 + k * 3.2;
    ctx.beginPath();
    ctx.moveTo(barL, ry0 + 2);
    ctx.lineTo(barR, ry0 + 2);
    ctx.stroke();
  }

  // Orthogonal perspective rays converging straight to VP
  drawPerspectiveGrid(ctx, w, h, vpX, vpY, {
    horizonY: vpY,
    divisions: 8,
    depthSteps: 0,
    color: 'rgba(251, 191, 36, 0.24)',
    accentColor: 'rgba(251, 191, 36, 0.45)',
    showHorizon: true,
    showVP: true,
    ceiling: true,
  });

  // Glowing far threshold + lone small silhouette figure anchoring the solemn gaze
  const doorGlow = ctx.createRadialGradient(vpX, vpY, 2, vpX, vpY, bw * 0.9);
  doorGlow.addColorStop(0, '#fff7d6');
  doorGlow.addColorStop(0.55, '#f59e0b');
  doorGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = doorGlow;
  ctx.fillRect(bx0, by0, bw, bh);

  // Tiny lone silhouette standing at threshold
  ctx.fillStyle = '#121015';
  const fh = bh * 0.46;
  ctx.beginPath();
  ctx.arc(vpX, by0 + bh - fh * 0.85, fh * 0.14, 0, TWO_PI);
  ctx.fill();
  ctx.fillRect(vpX - fh * 0.14, by0 + bh - fh * 0.7, fh * 0.28, fh * 0.7);

  if (!ptr.isCard) {
    const centered = Math.abs(vpX / w - 0.5) < 0.06;
    drawBadge(
      ctx,
      `1-POINT · ${centered ? 'KUBRICK SYMMETRY' : 'OFF-AXIS'} · MOVE VP`,
      w, h, true
    );
  }
}

// 26. two-point-corner-perspective — 两点透视转角体量 (Two-Point Perspective)
function drawTwoPointCornerPerspective(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Control distance between VP-Left and VP-Right: narrow = dramatic wide-angle thrust, wide = calm telephoto mass!
  const spread = ptr.inside ? clamp(ptr.x, 0.05, 0.95) : (Math.sin(t * 0.82) * 0.5 + 0.5);
  const horizonY = (ptr.inside ? clamp(ptr.y, 0.35, 0.78) : 0.62) * h;

  // Twilight architectural sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#131d33');
  sky.addColorStop(0.62, '#3a4a6b');
  sky.addColorStop(0.63, '#222530');
  sky.addColorStop(1, '#12141c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const vpDist = lerp(w * 0.42, w * 1.15, spread);
  const cx = w * 0.5;
  const vpL = { x: cx - vpDist, y: horizonY };
  const vpR = { x: cx + vpDist, y: horizonY };

  // Corner building vertical spine right at cx
  const topY = horizonY - h * 0.42;
  const botY = horizonY + h * 0.22;

  // Helper: interpolate along perspective ray from (cx, y) toward VP
  const ptAlong = (vp, yAtCorner, frac) => ({
    x: lerp(cx, vp.x, frac),
    y: lerp(yAtCorner, vp.y, frac),
  });

  const leftFrac = lerp(0.56, 0.26, spread);
  const rightFrac = lerp(0.52, 0.24, spread);

  const lt = ptAlong(vpL, topY, leftFrac);
  const lb = ptAlong(vpL, botY, leftFrac);
  const rt = ptAlong(vpR, topY, rightFrac);
  const rb = ptAlong(vpR, botY, rightFrac);

  // Subtle gold perspective rays converging to VP-L and VP-R
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.26)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  // Horizon line
  ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(w, horizonY); ctx.stroke();
  // Convergence rays
  [[cx, topY], [cx, botY]].forEach(([sx, sy]) => {
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(vpL.x, vpL.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(vpR.x, vpR.y); ctx.stroke();
  });
  ctx.restore();

  // Left sunlit architectural facade
  const lGrad = ctx.createLinearGradient(lt.x, 0, cx, 0);
  lGrad.addColorStop(0, '#9a6d52');
  lGrad.addColorStop(1, '#e6b88a');
  ctx.fillStyle = lGrad;
  ctx.beginPath();
  ctx.moveTo(cx, topY); ctx.lineTo(lt.x, lt.y); ctx.lineTo(lb.x, lb.y); ctx.lineTo(cx, botY);
  ctx.closePath();
  ctx.fill();

  // Right cool shadowed facade
  const rGrad = ctx.createLinearGradient(cx, 0, rt.x, 0);
  rGrad.addColorStop(0, '#364663');
  rGrad.addColorStop(1, '#1e283b');
  ctx.fillStyle = rGrad;
  ctx.beginPath();
  ctx.moveTo(cx, topY); ctx.lineTo(rt.x, rt.y); ctx.lineTo(rb.x, rb.y); ctx.lineTo(cx, botY);
  ctx.closePath();
  ctx.fill();

  // Perspective-correct glowing window grids on both facades!
  const drawFacadeWindows = (vp, fracMax, isLeft) => {
    const floors = 5;
    const cols = 4;
    for (let fl = 0; fl < floors; fl++) {
      const y0 = lerp(topY + 10, botY - 18, fl / floors);
      const y1 = lerp(topY + 10, botY - 18, (fl + 0.62) / floors);
      for (let cl = 0; cl < cols; cl++) {
        const f0 = lerp(0.08, fracMax * 0.88, cl / cols);
        const f1 = lerp(0.08, fracMax * 0.88, (cl + 0.62) / cols);
        const p00 = ptAlong(vp, y0, f0);
        const p10 = ptAlong(vp, y0, f1);
        const p11 = ptAlong(vp, y1, f1);
        const p01 = ptAlong(vp, y1, f0);
        const lit = hash2D(fl, cl, isLeft ? 7 : 19) > 0.35;
        ctx.fillStyle = lit ? (isLeft ? '#fff3c4' : '#fbbf24') : '#172033';
        ctx.beginPath();
        ctx.moveTo(p00.x, p00.y); ctx.lineTo(p10.x, p10.y);
        ctx.lineTo(p11.x, p11.y); ctx.lineTo(p01.x, p01.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  };
  drawFacadeWindows(vpL, leftFrac, true);
  drawFacadeWindows(vpR, rightFrac, false);

  // Crisp bright vertical corner edge (the defining spine of 2-point perspective!)
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx, botY);
  ctx.stroke();

  // Draw VP-L and VP-R beacons when within view
  [vpL, vpR].forEach((vp) => {
    if (vp.x >= 4 && vp.x <= w - 4) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(vp.x, vp.y, 4.5, 0, TWO_PI);
      ctx.fill();
    }
  });

  if (!ptr.isCard) {
    const lensTxt = spread < 0.35 ? 'WIDE THRUST' : (spread > 0.7 ? 'TELEPHOTO MASS' : 'BALANCED');
    drawBadge(ctx, `2-POINT · ${lensTxt} · DRAG VP`, w, h, true);
  }
}

// 27. three-point-vertigo — 三点透视仰俯眩晕 (Three-Point Perspective)
function drawThreePointVertigo(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // pitch: 0 = Worm's-Eye looking straight up at zenith VP3; 1 = Bird's-Eye looking straight down into nadir canyon VP3!
  const pitch = ptr.inside ? clamp(ptr.y, 0, 1) : easeInOutCubic((Math.sin(t * 0.78) + 1) * 0.5);

  const isWormsEye = pitch < 0.5;
  // Sky / abyss gradient flips dramatically with pitch!
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (isWormsEye) {
    bg.addColorStop(0, '#071024');
    bg.addColorStop(0.55, '#19355c');
    bg.addColorStop(1, '#3b577a');
  } else {
    bg.addColorStop(0, '#1e2c42');
    bg.addColorStop(0.55, '#121826');
    bg.addColorStop(1, '#06080f');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 3rd Vanishing Point (zenith above or nadir below)
  const vp3X = w * 0.5 + (ptr.inside ? (ptr.x - 0.5) * w * 0.2 : Math.sin(t * 0.6) * w * 0.06);
  const vp3Y = isWormsEye
    ? lerp(h * 0.16, -h * 0.8, pitch * 2)
    : lerp(h * 1.8, h * 0.84, (pitch - 0.5) * 2);

  // 5 towering metropolis skyscrapers whose verticals converge dramatically into VP3!
  const towers = [
    { bx: 0.12, wRatio: 0.18, hFrac: 0.72, colA: '#1e293b', colB: '#334155', win: '#fbbf24' },
    { bx: 0.88, wRatio: 0.18, hFrac: 0.76, colA: '#1e293b', colB: '#2d3b52', win: '#38bdf8' },
    { bx: 0.28, wRatio: 0.20, hFrac: 0.84, colA: '#263449', colB: '#475569', win: '#fde68a' },
    { bx: 0.72, wRatio: 0.20, hFrac: 0.82, colA: '#243146', colB: '#3f4f68', win: '#7dd3fc' },
    { bx: 0.50, wRatio: 0.22, hFrac: 0.88, colA: '#334155', colB: '#64748b', win: '#fef08a' },
  ];

  towers.forEach((tw, idx) => {
    const baseEdgeY = isWormsEye ? h + 20 : -20;
    const baseCx = tw.bx * w;
    const halfW = tw.wRatio * w * 0.5;
    const pBL = { x: baseCx - halfW, y: baseEdgeY };
    const pBR = { x: baseCx + halfW, y: baseEdgeY };
    const pBM = { x: baseCx, y: baseEdgeY + (isWormsEye ? 14 : -14) };

    const reach = tw.hFrac * (isWormsEye ? lerp(0.84, 0.56, pitch * 2) : lerp(0.56, 0.84, (pitch - 0.5) * 2));
    const pTL = { x: lerp(pBL.x, vp3X, reach), y: lerp(pBL.y, vp3Y, reach) };
    const pTR = { x: lerp(pBR.x, vp3X, reach), y: lerp(pBR.y, vp3Y, reach) };
    const pTM = { x: lerp(pBM.x, vp3X, reach), y: lerp(pBM.y, vp3Y, reach) };

    // Left facade
    ctx.fillStyle = tw.colA;
    ctx.beginPath();
    ctx.moveTo(pBL.x, pBL.y); ctx.lineTo(pBM.x, pBM.y); ctx.lineTo(pTM.x, pTM.y); ctx.lineTo(pTL.x, pTL.y);
    ctx.closePath();
    ctx.fill();

    // Right facade
    ctx.fillStyle = tw.colB;
    ctx.beginPath();
    ctx.moveTo(pBM.x, pBM.y); ctx.lineTo(pBR.x, pBR.y); ctx.lineTo(pTR.x, pTR.y); ctx.lineTo(pTM.x, pTM.y);
    ctx.closePath();
    ctx.fill();

    // Converging glowing window ribs
    ctx.strokeStyle = tw.win;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 1.2;
    for (let fl = 1; fl <= 8; fl++) {
      const f = (fl / 9) * reach;
      const al = { x: lerp(pBL.x, vp3X, f), y: lerp(pBL.y, vp3Y, f) };
      const am = { x: lerp(pBM.x, vp3X, f), y: lerp(pBM.y, vp3Y, f) };
      const ar = { x: lerp(pBR.x, vp3X, f), y: lerp(pBR.y, vp3Y, f) };
      ctx.beginPath();
      ctx.moveTo(al.x, al.y); ctx.lineTo(am.x, am.y); ctx.lineTo(ar.x, ar.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Converging vertical outline rays to VP3
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.32)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pBM.x, pBM.y);
    ctx.lineTo(pTM.x, pTM.y);
    ctx.stroke();

    // Red aviation rooftop beacon on center tower
    if (idx === 4 && isWormsEye) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      ctx.fillStyle = `rgba(248, 113, 113, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(pTM.x, pTM.y, 3.2, 0, TWO_PI);
      ctx.fill();
    }
  });

  // Glowing 3rd Vanishing Point reticle
  const clampedVpY = clamp(vp3Y, 16, h - 16);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(vp3X, clampedVpY, 8, 0, TWO_PI);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(vp3X, clampedVpY, 2.5, 0, TWO_PI);
  ctx.fill();

  if (!ptr.isCard) {
    drawBadge(
      ctx,
      isWormsEye ? '3-POINT · WORM-EYE ZENITH · MOVE Y' : '3-POINT · BIRD-EYE NADIR · MOVE Y',
      w, h, true
    );
  }
}

// 28. foreshortening-depth — 透视缩短冲击力 (Foreshortening)
function drawForeshorteningDepth(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // yaw sweeps from 0 (profile side view showing full sword length) to ~1.35 rad (pointing straight at camera lens!)
  const thrust = ptr.inside ? clamp(ptr.x, 0, 1) : easeInOutCubic((Math.sin(t * 0.9 - 0.5) + 1) * 0.5);
  const pitch = ptr.inside ? (ptr.y - 0.5) * 0.55 : Math.sin(t * 0.65) * 0.14;

  // Dynamic dramatic action studio backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.72);
  bg.addColorStop(0, '#2a2034');
  bg.addColorStop(0.55, '#171320');
  bg.addColorStop(1, '#0a0810');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle radial thrust action lines intensifying as sword points toward lens!
  if (thrust > 0.25) {
    const al = smoothstep(0.25, 1.0, thrust) * 0.35;
    ctx.save();
    ctx.strokeStyle = `rgba(251, 191, 36, ${al.toFixed(3)})`;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TWO_PI + t * 0.15;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + Math.cos(a) * 28, h * 0.5 + Math.sin(a) * 28);
      ctx.lineTo(w * 0.5 + Math.cos(a) * Math.hypot(w, h) * 0.6, h * 0.5 + Math.sin(a) * Math.hypot(w, h) * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3D Camera projecting a forged longsword pointing toward the camera!
  const cam = createCamera3D({ fov: 62, pos: [0, 0, 5.2], target: [0, 0, 0] });
  const yaw = lerp(0.05, Math.PI * 0.46, thrust); // 0 = broadside, PI/2 = dead-on foreshortened!

  // Project a 3D point on the sword (local X along blade from -2.1 pommel to +2.4 tip)
  const proj = (lx, ly, lz) => {
    const p = rot3D({ x: lx, y: ly, z: lz }, pitch, -yaw, 0);
    return project3D([p.x, p.y, p.z], cam, w, h);
  };

  // Build segmented sword from pommel (back) to needle point (closest to camera!)
  const segs = 16;
  const rings = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const lx = lerp(-1.8, 2.55, f);
    // Blade cross-section profile (pommel -> grip -> guard -> tapered steel blade -> sharp tip)
    let halfW = 0.24;
    let halfH = 0.08;
    let kind = 'blade';
    if (f < 0.1) { halfW = 0.16; halfH = 0.16; kind = 'pommel'; }
    else if (f < 0.24) { halfW = 0.09; halfH = 0.09; kind = 'grip'; }
    else if (f < 0.30) { halfW = 0.56; halfH = 0.12; kind = 'guard'; }
    else {
      const bf = (f - 0.30) / 0.70;
      halfW = lerp(0.24, 0.015, Math.pow(bf, 1.35));
      halfH = lerp(0.075, 0.01, bf);
      kind = 'blade';
    }
    rings.push({
      f, lx, kind,
      c: proj(lx, 0, 0),
      top: proj(lx, -halfW, 0),
      bot: proj(lx, halfW, 0),
      front: proj(lx, 0, halfH),
      back: proj(lx, 0, -halfH),
    });
  }

  // Draw from back-to-front (pommel -> tip, since tip approaches camera as yaw increases!)
  for (let i = 0; i < segs; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    const colTop = r0.kind === 'guard' || r0.kind === 'pommel'
      ? '#f59e0b'
      : (r0.kind === 'grip' ? '#7f1d1d' : '#f1f5f9');
    const colBot = r0.kind === 'guard' || r0.kind === 'pommel'
      ? '#92400e'
      : (r0.kind === 'grip' ? '#450a0a' : '#64748b');

    // Upper bevel facet
    ctx.fillStyle = colTop;
    ctx.beginPath();
    ctx.moveTo(r0.top.x, r0.top.y);
    ctx.lineTo(r1.top.x, r1.top.y);
    ctx.lineTo(r1.front.x, r1.front.y);
    ctx.lineTo(r0.front.x, r0.front.y);
    ctx.closePath();
    ctx.fill();

    // Lower shadowed bevel facet
    ctx.fillStyle = colBot;
    ctx.beginPath();
    ctx.moveTo(r0.front.x, r0.front.y);
    ctx.lineTo(r1.front.x, r1.front.y);
    ctx.lineTo(r1.bot.x, r1.bot.y);
    ctx.lineTo(r0.bot.x, r0.bot.y);
    ctx.closePath();
    ctx.fill();

    // Depth contour ring showing dramatic foreshortening compression along the blade!
    if (i > 4 && i % 2 === 0) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(r0.top.x, r0.top.y);
      ctx.lineTo(r0.front.x, r0.front.y);
      ctx.lineTo(r0.bot.x, r0.bot.y);
      ctx.stroke();
    }
  }

  // Blinding metallic gleam right on the huge foreground sword tip!
  const tip = rings[segs].c;
  const gleamR = lerp(8, 28, thrust);
  const gl = ctx.createRadialGradient(tip.x, tip.y, 1, tip.x, tip.y, gleamR);
  gl.addColorStop(0, '#ffffff');
  gl.addColorStop(0.35, 'rgba(186, 230, 253, 0.72)');
  gl.addColorStop(1, 'rgba(186, 230, 253, 0)');
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, gleamR, 0, TWO_PI);
  ctx.fill();

  if (!ptr.isCard) {
    const pct = Math.round(thrust * 100);
    drawBadge(ctx, `FORESHORTENING · THRUST ${pct}% · DRAG`, w, h, true);
  }
}

// 29. telephoto-compression — 长焦空间压缩 (Telephoto Spatial Compression)
function drawTelephotoCompression(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Seamless focal length sweep from 24mm (wide) to 400mm (super-telephoto)!
  // Subject stays CONSTANT height while distant sun & mountains swell massively right behind shoulders!
  const u = ptr.inside ? clamp(ptr.x, 0, 1) : easeInOutCubic((Math.sin(t * 0.75 - 0.6) + 1) * 0.5);
  const focalMm = Math.round(lerp(24, 400, u));
  const bgScale = lerp(0.58, 3.65, Math.pow(u, 1.18));

  // Warm dusk desert-mountain gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.76);
  sky.addColorStop(0, '#1d2238');
  sky.addColorStop(0.42, '#733848');
  sky.addColorStop(0.82, '#df744a');
  sky.addColorStop(1, '#f7c27c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const horizonY = h * 0.72;
  const cx = w * 0.5;

  // Distant Crimson Sun (scales directly with focal length!)
  const sunR = Math.min(w, h) * 0.115 * bgScale;
  const sunY = horizonY - Math.min(w, h) * 0.14 * lerp(1.0, 0.65, u);
  const sunGlow = ctx.createRadialGradient(cx, sunY, sunR * 0.2, cx, sunY, sunR * 1.8);
  sunGlow.addColorStop(0, 'rgba(255, 224, 150, 0.75)');
  sunGlow.addColorStop(0.55, 'rgba(230, 68, 56, 0.35)');
  sunGlow.addColorStop(1, 'rgba(230, 68, 56, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(cx, sunY, sunR * 1.8, 0, TWO_PI);
  ctx.fill();

  const sunDisk = ctx.createLinearGradient(cx, sunY - sunR, cx, sunY + sunR);
  sunDisk.addColorStop(0, '#ffdf80');
  sunDisk.addColorStop(0.55, '#ef5340');
  sunDisk.addColorStop(1, '#b91c1c');
  ctx.fillStyle = sunDisk;
  ctx.beginPath();
  ctx.arc(cx, sunY, sunR, 0, TWO_PI);
  ctx.fill();

  // Distant mountain range (scales massively & looms directly behind the traveler!)
  ctx.save();
  ctx.translate(cx, horizonY);
  ctx.scale(bgScale, bgScale);
  ctx.fillStyle = '#332436';
  ctx.beginPath();
  ctx.moveTo(-w, 12);
  ctx.lineTo(-w * 0.32, -h * 0.09);
  ctx.lineTo(-w * 0.15, -h * 0.17);
  ctx.lineTo(-w * 0.03, -h * 0.08);
  ctx.lineTo(w * 0.11, -h * 0.20);
  ctx.lineTo(w * 0.25, -h * 0.10);
  ctx.lineTo(w, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Foreground hilltop road & ridge (constant screen framing)
  ctx.fillStyle = '#18141c';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, horizonY + 8);
  ctx.quadraticCurveTo(w * 0.5, horizonY - 8, w, horizonY + 12);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // CONSTANT-SIZE HERO SILHOUETTE TRAVELER standing on hilltop (unchanged height across 24mm–400mm!)
  const sc = Math.min(w, h) * 0.0045;
  const footY = horizonY + 6;
  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(sc, sc);
  ctx.fillStyle = '#0c0a10';
  // Legs
  ctx.fillRect(-7, -34, 5, 34);
  ctx.fillRect(2, -34, 5, 34);
  // Cloak & torso
  ctx.beginPath();
  ctx.moveTo(-12, -32);
  ctx.lineTo(-9, -62);
  ctx.lineTo(9, -62);
  ctx.lineTo(13, -32);
  ctx.closePath();
  ctx.fill();
  // Scarf fluttering gently in breeze
  ctx.beginPath();
  ctx.moveTo(5, -60);
  ctx.quadraticCurveTo(18, -58 + Math.sin(t * 4) * 3, 28, -52 + Math.cos(t * 3.5) * 4);
  ctx.lineTo(24, -47);
  ctx.quadraticCurveTo(14, -52, 4, -53);
  ctx.closePath();
  ctx.fill();
  // Head
  ctx.beginPath();
  ctx.arc(0, -71, 7.5, 0, TWO_PI);
  ctx.fill();
  // Warm rim highlight from the giant sun behind!
  ctx.strokeStyle = 'rgba(255, 224, 152, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -71, 7.8, -Math.PI * 0.85, Math.PI * 0.15);
  ctx.stroke();
  ctx.restore();

  // Focal-length ruler bar at top-right (non-card)
  if (!ptr.isCard) {
    drawEditorialLabel(ctx, `${focalMm}mm LENS`, w - 14, 16, {
      align: 'right', fontSize: 9.5, dark: true, accent: '#f59e0b',
    });
    drawBadge(ctx, `TELEPHOTO · ${focalMm}mm · BG COMPRESSED`, w, h, true);
  }
}

// 30. wide-angle-expansion — 广角近大远小扩张 (Wide-Angle Spatial Expansion)
function drawWideAngleExpansion(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // u = 0 => 50mm natural; u = 1 => 14mm ultra-wide spatial inflation!
  const u = ptr.inside ? clamp(ptr.x, 0, 1) : easeInOutCubic((Math.sin(t * 0.8 - 0.5) + 1) * 0.5);
  const mm = Math.round(lerp(50, 14, u));
  const fov = lerp(38, 108, u);

  // Mediterranean sunlit stone archway sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, '#2a5a8c');
  sky.addColorStop(0.7, '#7cb0d8');
  sky.addColorStop(1, '#f3dfc0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Use true 3D perspective camera where FOV widens AND camera steps closer to keep archway framed!
  const camZ = lerp(8.8, 3.3, u);
  const cam = createCamera3D({ fov, pos: [0, 1.35, camZ], target: [0, 0.9, -4] });
  const P = (x, y, z) => project3D([x, y, z], cam, w, h);

  // Side colonnade courtyard walls converging dramatically at 14mm
  const drawQuad = (pts, col, stroke = null) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  // Left & Right sunlit plaster walls
  drawQuad([P(-3.6, 0, 5.5), P(-3.6, 0, -9), P(-3.6, 4.2, -9), P(-3.6, 4.2, 5.5)], '#d4b896', 'rgba(84,62,42,0.3)');
  drawQuad([P(3.6, 0, 5.5), P(3.6, 0, -9), P(3.6, 4.2, -9), P(3.6, 4.2, 5.5)], '#a88766', 'rgba(64,46,32,0.3)');

  // Far courtyard archway wall (shrinks far away as focal length widens to 14mm!)
  drawQuad([P(-3.6, 0, -9), P(3.6, 0, -9), P(3.6, 4.2, -9), P(-3.6, 4.2, -9)], '#e2c9a6');
  // Sunlit arched portal in far wall
  const aL = P(-1.25, 0, -8.98);
  const aR = P(1.25, 0, -8.98);
  const aTop = P(0, 2.8, -8.98);
  ctx.fillStyle = '#fff5d6';
  ctx.beginPath();
  ctx.moveTo(aL.x, aL.y);
  ctx.lineTo(aL.x, aTop.y + (aL.y - aTop.y) * 0.35);
  ctx.quadraticCurveTo(aTop.x, aTop.y - (aL.y - aTop.y) * 0.18, aR.x, aTop.y + (aR.y - aTop.y) * 0.35);
  ctx.lineTo(aR.x, aR.y);
  ctx.closePath();
  ctx.fill();

  // Ascending stone steps & giant foreground flagstones that balloon explosively at 14mm!
  const stepCount = 9;
  for (let i = stepCount - 1; i >= 0; i--) {
    const zNear = lerp(2.6, -7.8, i / stepCount);
    const zFar = lerp(2.6, -7.8, (i + 1) / stepCount);
    const yBase = (i / stepCount) * 0.9;
    const yTop = ((i + 1) / stepCount) * 0.9;
    const stepCol = i % 2 === 0 ? '#c9b396' : '#baa182';
    const riserCol = '#7a634c';

    // Tread top face
    drawQuad(
      [P(-3.6, yTop, zNear), P(3.6, yTop, zNear), P(3.6, yTop, zFar), P(-3.6, yTop, zFar)],
      stepCol,
      'rgba(60, 44, 30, 0.32)'
    );
    // Vertical stone riser
    drawQuad(
      [P(-3.6, yBase, zNear), P(3.6, yBase, zNear), P(3.6, yTop, zNear), P(-3.6, yTop, zNear)],
      riserCol,
      'rgba(40, 28, 18, 0.35)'
    );
  }

  // Stone columns lining left/right sides emphasizing perspective rush
  for (let i = 0; i < 4; i++) {
    const cz = 1.4 - i * 2.9;
    [-3.1, 3.1].forEach((cx3) => {
      const p0 = P(cx3 - 0.22, 0.2, cz);
      const p1 = P(cx3 + 0.22, 0.2, cz);
      const p2 = P(cx3 + 0.22, 3.9, cz);
      const p3 = P(cx3 - 0.22, 3.9, cz);
      drawQuad([p0, p1, p2, p3], cx3 < 0 ? '#efe1cb' : '#c0a282');
    });
  }

  if (!ptr.isCard) {
    drawBadge(ctx, `WIDE-ANGLE · ${mm}mm (FOV ${Math.round(fov)}°) · DRAG`, w, h, true);
  }
}

// 31. l-shaped-composition — L 形围合构图 (L-Shaped Composition)
function drawLShapedComposition(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Click cycles the L-bracket across all 4 quadrants!
  const quad = ptr.clicks % 4; // 0: BL, 1: BR, 2: TR, 3: TL
  const flipX = quad === 1 || quad === 2;
  const flipY = quad === 2 || quad === 3;
  const quadNames = ['LEFT-BOTTOM L', 'RIGHT-BOTTOM L', 'RIGHT-TOP L', 'LEFT-TOP L'];

  // Serene misty lake & warm sunset horizon
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  sky.addColorStop(0, '#2c4a6b');
  sky.addColorStop(0.55, '#8faec2');
  sky.addColorStop(0.85, '#f0d7b4');
  sky.addColorStop(1, '#e8be8c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Open lake water stretching into serene distance
  const waterY = h * 0.58;
  const water = ctx.createLinearGradient(0, waterY, 0, h);
  water.addColorStop(0, '#c8b69e');
  water.addColorStop(0.45, '#59748a');
  water.addColorStop(1, '#26394a');
  ctx.fillStyle = water;
  ctx.fillRect(0, waterY, w, h - waterY);

  // Soft distant misty island hills
  ctx.fillStyle = 'rgba(72, 96, 118, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, waterY);
  ctx.quadraticCurveTo(w * 0.25, waterY - h * 0.09, w * 0.48, waterY);
  ctx.quadraticCurveTo(w * 0.72, waterY - h * 0.12, w, waterY);
  ctx.closePath();
  ctx.fill();

  // Gentle water ripples
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.28)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const ry = waterY + 10 + i * 11;
    const rx = (w * (0.28 + i * 0.1) + Math.sin(t * 1.4 + i) * 14) % w;
    ctx.beginPath();
    ctx.moveTo(rx - 18, ry);
    ctx.lineTo(rx + 18, ry);
    ctx.stroke();
  }

  // Cradled focal lone sailboat floating gently in the OPEN quadrant!
  const openX = (flipX ? 0.34 : 0.66) * w + Math.sin(t * 0.85) * 10;
  const boatY = waterY + h * (flipY ? 0.18 : 0.11) + Math.sin(t * 2.2) * 2.2;
  const sc = Math.min(w, h) * 0.0046;
  ctx.save();
  ctx.translate(openX, boatY);
  ctx.scale(sc, sc);
  // Warm golden reflection on lake
  ctx.fillStyle = 'rgba(255, 224, 150, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 4, 0, 0, TWO_PI);
  ctx.fill();
  // Boat hull
  ctx.fillStyle = '#1e2530';
  ctx.beginPath();
  ctx.moveTo(-22, 0); ctx.lineTo(24, 0); ctx.lineTo(15, 7); ctx.lineTo(-14, 7);
  ctx.closePath();
  ctx.fill();
  // Luminous cream sail
  ctx.fillStyle = '#fdf6e3';
  ctx.beginPath();
  ctx.moveTo(0, -2); ctx.lineTo(0, -34); ctx.lineTo(18, -6);
  ctx.closePath();
  ctx.fill();
  // Glowing bow lantern
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(-15, -3, 2.8, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  // FOREGROUND L-SHAPED NATURAL FRAME: sturdy dark pine trunk + low stone quay wall!
  ctx.save();
  if (flipX || flipY) {
    ctx.translate(flipX ? w : 0, flipY ? h : 0);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  }
  // Low stone seawall forming the horizontal base bar of the "L"
  const wallY = h * 0.80;
  const wallG = ctx.createLinearGradient(0, wallY, 0, h);
  wallG.addColorStop(0, '#3a3532');
  wallG.addColorStop(1, '#1b1817');
  ctx.fillStyle = wallG;
  ctx.fillRect(0, wallY, w, h - wallY);
  ctx.fillStyle = '#5c544d';
  ctx.fillRect(0, wallY, w, 4);

  // Sturdy gnarled pine trunk forming the vertical spine of the "L" on the left edge
  ctx.fillStyle = '#1b1614';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.16, 0);
  ctx.quadraticCurveTo(w * 0.13, h * 0.42, w * 0.19, wallY + 4);
  ctx.lineTo(0, wallY + 4);
  ctx.closePath();
  ctx.fill();
  // Pine branch reaching subtly into upper corner
  ctx.strokeStyle = '#1b1614';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(w * 0.13, h * 0.16);
  ctx.quadraticCurveTo(w * 0.25, h * 0.12, w * 0.35, h * 0.17);
  ctx.stroke();
  ctx.fillStyle = '#1e2c26';
  [[0.22, 0.12, 26], [0.30, 0.15, 22], [0.37, 0.17, 16]].forEach(([bx, by, br]) => {
    ctx.beginPath();
    ctx.ellipse(w * bx, h * by, br, br * 0.42, -0.1, 0, TWO_PI);
    ctx.fill();
  });

  // Subtle golden L-frame structural overlay highlighting the cradling balance!
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(w * 0.18, h * 0.08);
  ctx.lineTo(w * 0.18, wallY - 3);
  ctx.lineTo(w * 0.92, wallY - 3);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  if (!ptr.isCard) {
    drawBadge(ctx, `L-FRAME · ${quadNames[quad]} · CLICK`, w, h, true);
  }
}

// 32. c-curve-embrace — C 形环抱收束 (C-Curve Enclosure)
function drawCCurveEmbrace(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Pointer controls the embracing C-curve tightness / aperture arc!
  const tightness = ptr.inside ? clamp(ptr.x, 0.1, 0.95) : (Math.sin(t * 0.85) * 0.5 + 0.5);

  // Warm twilight botanical garden & stone arch backdrop
  const bg = ctx.createRadialGradient(w * 0.56, h * 0.5, 10, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.72);
  bg.addColorStop(0, '#3e2d35');
  bg.addColorStop(0.55, '#1d1c2b');
  bg.addColorStop(1, '#0e101a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.56;
  const cy = h * 0.50;
  const arcR = Math.min(w, h) * lerp(0.46, 0.34, tightness);
  const openGap = lerp(0.58, 0.22, tightness); // C opening on right side

  // Glowing golden focal heart cradled snugly inside the C-embrace!
  const heartGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, arcR * 0.95);
  heartGlow.addColorStop(0, 'rgba(255, 224, 140, 0.78)');
  heartGlow.addColorStop(0.42, 'rgba(245, 158, 11, 0.24)');
  heartGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = heartGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR * 0.95, 0, TWO_PI);
  ctx.fill();

  // Serene luminous lantern pavilion at the focal heart
  const sc = Math.min(w, h) * 0.0044;
  ctx.save();
  ctx.translate(cx, cy + 4 * sc);
  ctx.scale(sc, sc);
  ctx.fillStyle = '#fff5d6';
  roundRect(ctx, -12, -16, 24, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-16, -20, 32, 5);
  ctx.fillRect(-14, 14, 28, 5);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(0, 14);
  ctx.stroke();
  ctx.restore();

  // Sculpted stone arch & sweeping botanical boughs curving into a protective C-embrace!
  const startA = openGap * Math.PI;
  const endA = (2 - openGap) * Math.PI;

  ctx.save();
  // Outer deep stone arch C
  ctx.strokeStyle = '#18242e';
  ctx.lineWidth = Math.min(w, h) * 0.14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, arcR + 10, startA, endA);
  ctx.stroke();

  // Inner carved warm sandstone rim lit by the focal lantern
  ctx.strokeStyle = '#8c6d56';
  ctx.lineWidth = Math.min(w, h) * 0.036;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR - 6, startA + 0.05, endA - 0.05);
  ctx.stroke();

  // Organic foliage leaves hugging the C-curve arc
  const leafCount = 16;
  for (let i = 0; i < leafCount; i++) {
    const f = i / (leafCount - 1);
    const a = lerp(startA, endA, f);
    const sway = Math.sin(t * 2.2 + i) * 0.04;
    const lx = cx + Math.cos(a + sway) * (arcR - 14);
    const ly = cy + Math.sin(a + sway) * (arcR - 14);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(a + Math.PI * 0.5);
    ctx.fillStyle = i % 2 === 0 ? '#2f5d50' : '#4a7c66';
    ctx.beginPath();
    ctx.ellipse(0, 0, 11 * sc, 4.5 * sc, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // Luminous gaze particles flowing along the C-curve and curving back inward toward the focal lantern!
  for (let i = 0; i < 6; i++) {
    const p = ((t * 0.42 + i / 6) % 1);
    const a = lerp(endA, startA, p);
    const rr = arcR - 18 - Math.sin(p * Math.PI) * 8;
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, TWO_PI);
    ctx.fill();
  }

  // Subtle golden C-guide arc showing visual containment
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, arcR - 18, startA, endA);
  ctx.stroke();
  ctx.restore();

  if (!ptr.isCard) {
    drawBadge(ctx, `C-CURVE · EMBRACE ${Math.round(tightness * 100)}% · DRAG`, w, h, true);
  }
}

// 33. dynamic-symmetry-armature — 动态对称巴洛克对角网 (Dynamic Symmetry Armature)
function drawDynamicSymmetryArmature(ctx, w, h, t, state) {
  const ptr = getPtr(state);

  // Rich museum Baroque chiaroscuro canvas painting backdrop
  const bg = ctx.createRadialGradient(w * 0.38, h * 0.35, 10, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.72);
  bg.addColorStop(0, '#4f3829');
  bg.addColorStop(0.55, '#261b16');
  bg.addColorStop(1, '#120d0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Compute exact Jay Hambidge Dynamic Symmetry diagonals & perpendicular reciprocals!
  // Baroque diagonal (BL->TR): (0, h) -> (w, 0)
  // Sinister diagonal (TL->BR): (0, 0) -> (w, h)
  // Reciprocal from TL perpendicular to BL->TR: hits bottom/right cleanly!
  const k = (h * h) / (w * w + h * h);
  // Exact 4 "eyes of the rectangle" (orthogonal intersections of main diagonals and reciprocals!)
  const anchors = [
    { x: w * k, y: h * (1 - k), name: 'EYE TL', diag: 'sinister' },
    { x: w * (1 - k), y: h * k, name: 'EYE BR', diag: 'sinister' },
    { x: w * k, y: h * k, name: 'EYE TR-R', diag: 'baroque' },
    { x: w * (1 - k), y: h * (1 - k), name: 'EYE BL-R', diag: 'baroque' },
  ];

  // Baroque still-life painting explicitly composed onto the Dynamic Symmetry diagonals!
  // Sweeping crimson velvet drape along Sinister diagonal
  ctx.fillStyle = '#7c1d24';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.45, 0);
  ctx.quadraticCurveTo(w * 0.25, h * 0.48, 0, h * 0.72);
  ctx.closePath();
  ctx.fill();

  // Warm wooden tabletop plane
  ctx.fillStyle = '#3b2619';
  ctx.fillRect(0, h * (1 - k * 0.85), w, h);

  // Sculpted classical golden pitcher / alabaster vase centered directly on Anchor 0/3!
  const vaseX = w * (1 - k);
  const vaseY = h * (1 - k);
  const sc = Math.min(w, h) * 0.0046;
  ctx.save();
  ctx.translate(vaseX, vaseY);
  ctx.scale(sc, sc);
  const vg = ctx.createLinearGradient(-22, 0, 22, 0);
  vg.addColorStop(0, '#854d0e');
  vg.addColorStop(0.38, '#fef08a');
  vg.addColorStop(0.7, '#ca8a04');
  vg.addColorStop(1, '#422006');
  ctx.fillStyle = vg;
  ctx.beginPath();
  ctx.moveTo(-10, -40);
  ctx.bezierCurveTo(-28, -16, -26, 22, -14, 34);
  ctx.lineTo(14, 34);
  ctx.bezierCurveTo(26, 22, 28, -16, 10, -40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Tilted lute/floral stem strictly aligned with the Baroque diagonal!
  ctx.strokeStyle = '#e5c17d';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.88);
  ctx.lineTo(w * 0.82, h * 0.18);
  ctx.stroke();

  // Glowing citrus orb resting on left reciprocal eye!
  drawSpherePBR(ctx, anchors[0].x, anchors[0].y + 8 * sc, 15 * sc, {
    baseColor: '#ea580c',
    lightDir: [-0.6, -0.7, 0.6],
    roughness: 0.35,
  });

  // Determine active illuminated anchor (nearest to pointer, or smooth sequential showcase!)
  let activeIdx = Math.floor(t * 0.85) % 4;
  if (ptr.inside) {
    let bestD = Infinity;
    anchors.forEach((a, i) => {
      const d = Math.hypot(a.x - ptr.x * w, a.y - ptr.y * h);
      if (d < bestD) { bestD = d; activeIdx = i; }
    });
  }

  // Draw Jay Hambidge Dynamic Symmetry Armature overlay
  const drawLine = (x1, y1, x2, y2, hot) => {
    ctx.strokeStyle = hot ? 'rgba(253, 224, 71, 0.92)' : 'rgba(253, 224, 71, 0.26)';
    ctx.lineWidth = hot ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  // Main Baroque & Sinister diagonals
  drawLine(0, h, w, 0, activeIdx >= 2);
  drawLine(0, 0, w, h, activeIdx < 2);

  // 4 Perpendicular Reciprocal diagonals (exact 90° orthogonality!)
  const rx = (h * h) / w;
  drawLine(0, 0, rx, h, activeIdx === 0 || activeIdx === 2);
  drawLine(w, h, w - rx, 0, activeIdx === 1 || activeIdx === 3);
  drawLine(0, h, rx, 0, activeIdx === 2 || activeIdx === 0);
  drawLine(w, 0, w - rx, h, activeIdx === 3 || activeIdx === 1);

  // Highlight the 4 golden orthogonal anchor eyes
  const pulse = 0.55 + 0.45 * Math.sin(t * 5);
  anchors.forEach((a, i) => {
    const hot = i === activeIdx;
    if (hot) {
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.5 + pulse * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 12 + pulse * 4, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.fillStyle = hot ? '#fef08a' : 'rgba(253, 224, 71, 0.55)';
    ctx.beginPath();
    ctx.arc(a.x, a.y, hot ? 4.5 : 3.0, 0, TWO_PI);
    ctx.fill();
  });

  if (!ptr.isCard) {
    drawBadge(ctx, `DYNAMIC SYMMETRY · ${anchors[activeIdx].name} · HOVER`, w, h, true);
  }
}

// 34. rhythm-and-pattern-break — 秩序重复与破格 (Pattern Rhythm & Break)
function drawRhythmAndPatternBreak(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  const count = 7;

  // Click or hover chooses which column breaks the visual pattern!
  const mem = getCustom(state, 'patternBreak', () => ({ lastClick: 0, breakIdx: 4 }));
  if (ptr.clicks !== mem.lastClick) {
    mem.lastClick = ptr.clicks;
    mem.breakIdx = clamp(Math.floor(ptr.x * count), 0, count - 1);
  }
  const activeBreak = ptr.clicks > 0
    ? mem.breakIdx
    : (ptr.inside ? clamp(Math.floor(ptr.x * count), 0, count - 1) : (Math.floor(t * 0.65) % count));

  // Rainy twilight promenade backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#182232');
  bg.addColorStop(0.68, '#2d3c52');
  bg.addColorStop(1, '#151c28');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Wet reflective sidewalk
  const floorY = h * 0.78;
  ctx.fillStyle = '#141b26';
  ctx.fillRect(0, floorY, w, h - floorY);

  // Diagonal wind-blown rain streaks (establishing uniform wind direction!)
  ctx.save();
  ctx.strokeStyle = 'rgba(186, 214, 245, 0.24)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 42; i++) {
    const rx = ((hash2D(i, 1, 13) * w + t * 95) % (w + 40)) - 20;
    const ry = ((hash2D(i, 2, 13) * h + t * 230) % (h + 40)) - 20;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 7, ry + 16);
    ctx.stroke();
  }
  ctx.restore();

  // Neat repeating row of 7 umbrellas: 6 conform to the wind, 1 rebellious focal umbrella breaks rank!
  const padX = w * 0.12;
  const spanX = w - padX * 2;
  const sc = Math.min(w, h) * 0.0044;

  for (let i = 0; i < count; i++) {
    const ux = padX + (i / (count - 1)) * spanX;
    const uy = floorY - 26 * sc;
    const isRebel = i === activeBreak;

    const tilt = isRebel
      ? -0.22 + Math.sin(t * 3.8) * 0.05 // Boldly defiant against the wind!
      : 0.34 + Math.sin(t * 2.5 + i * 0.4) * 0.025; // Uniform rhythm tilted into wind

    const lift = isRebel ? -12 * sc : 0;

    // Wet ground reflection
    ctx.fillStyle = isRebel ? 'rgba(239, 68, 68, 0.24)' : 'rgba(100, 116, 139, 0.14)';
    ctx.beginPath();
    ctx.ellipse(ux, floorY + 9 * sc, 16 * sc, 4 * sc, 0, 0, TWO_PI);
    ctx.fill();

    ctx.save();
    ctx.translate(ux, uy + lift);
    ctx.rotate(tilt);

    // Umbrella handle shaft
    ctx.strokeStyle = isRebel ? '#fef3c7' : '#94a3b8';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.moveTo(0, -18 * sc);
    ctx.lineTo(0, 26 * sc);
    ctx.arc(3.5 * sc, 26 * sc, 3.5 * sc, Math.PI, 0, true);
    ctx.stroke();

    // Umbrella dome canopy
    const r = (isRebel ? 22 : 19) * sc;
    const cg = ctx.createRadialGradient(-r * 0.25, -r * 0.4, 2, 0, -4 * sc, r * 1.1);
    if (isRebel) {
      cg.addColorStop(0, '#fb923c');
      cg.addColorStop(0.55, '#dc2626');
      cg.addColorStop(1, '#7f1d1d');
    } else {
      cg.addColorStop(0, '#64748b');
      cg.addColorStop(0.6, '#334155');
      cg.addColorStop(1, '#1e293b');
    }
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, -6 * sc, r, Math.PI, TWO_PI);
    ctx.quadraticCurveTo(r * 0.5, -10 * sc, 0, -6 * sc);
    ctx.quadraticCurveTo(-r * 0.5, -10 * sc, -r, -6 * sc);
    ctx.closePath();
    ctx.fill();

    // Bright rim highlight on rebel umbrella
    if (isRebel) {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -6 * sc, r, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!ptr.isCard) {
    drawBadge(ctx, `PATTERN BREAK · #${activeBreak + 1}/${count} · CLICK`, w, h, true);
  }
}

// 35. scale-reference-anchor — 尺度参照物锚点 (Scale Reference Anchor)
function drawScaleReferenceAnchor(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Click toggles the tiny crimson traveler on/off (or pointer X dials the traveler's size to multiply epic scale!)
  const showAnchor = ptr.clicks === 0 ? true : ((ptr.clicks % 2) === 1);
  const scaleSlider = ptr.inside
    ? clamp(ptr.x, 0.08, 1)
    : (0.28 + (Math.sin(t * 0.85) * 0.5 + 0.5) * 0.55);

  // Epic misty alpine canyon sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1e2d3d');
  sky.addColorStop(0.48, '#536c82');
  sky.addColorStop(0.82, '#c5b8a8');
  sky.addColorStop(1, '#292524');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Dramatic volumetric god rays slicing past the monolith
  drawVolumetricRays(ctx, w * 0.22, -h * 0.1, w, h, {
    rayCount: 6,
    spread: 0.72,
    baseAngle: Math.PI * 0.36,
    color: '#ffebd2',
    alpha: 0.22,
    t,
    dustCount: 10,
  });

  // Colossal basalt monolith peak (ambiguous size until human anchor appears!)
  const peakG = ctx.createLinearGradient(w * 0.3, h * 0.08, w * 0.78, h * 0.85);
  peakG.addColorStop(0, '#4f5a66');
  peakG.addColorStop(0.45, '#2b323b');
  peakG.addColorStop(1, '#161a20');
  ctx.fillStyle = peakG;
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.86);
  ctx.lineTo(w * 0.32, h * 0.32);
  ctx.lineTo(w * 0.48, h * 0.12);
  ctx.lineTo(w * 0.62, h * 0.16);
  ctx.lineTo(w * 0.74, h * 0.44);
  ctx.lineTo(w * 0.90, h * 0.86);
  ctx.closePath();
  ctx.fill();

  // Lit cliff edge ridge
  ctx.fillStyle = 'rgba(245, 226, 198, 0.24)';
  ctx.beginPath();
  ctx.moveTo(w * 0.48, h * 0.12);
  ctx.lineTo(w * 0.32, h * 0.32);
  ctx.lineTo(w * 0.46, h * 0.56);
  ctx.lineTo(w * 0.52, h * 0.28);
  ctx.closePath();
  ctx.fill();

  // Drifting mountain mist bands
  const mistDrift = Math.sin(t * 0.6) * 24;
  ctx.fillStyle = 'rgba(235, 228, 218, 0.26)';
  ctx.beginPath();
  ctx.ellipse(w * 0.42 + mistDrift, h * 0.58, w * 0.34, h * 0.055, 0, 0, TWO_PI);
  ctx.ellipse(w * 0.68 - mistDrift * 0.7, h * 0.42, w * 0.24, h * 0.04, 0, 0, TWO_PI);
  ctx.fill();

  // Foreground rocky valley floor
  const floorY = h * 0.82;
  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, floorY + 6);
  ctx.quadraticCurveTo(w * 0.5, floorY - 8, w, floorY + 8);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // TINY VIVID CRIMSON-CLOAKED TRAVELER ANCHOR at the foot of the cliff!
  const personH = lerp(8, 30, scaleSlider) * (Math.min(w, h) / 220);
  const impliedMeters = Math.round((h * 0.72 / Math.max(4, personH)) * 1.75);

  if (showAnchor) {
    const px = w * 0.54;
    const py = floorY - 1;
    // Soft lantern glow halo drawing eye immediately to the tiny red anchor!
    const lg = ctx.createRadialGradient(px, py - personH * 0.5, 1, px, py - personH * 0.5, personH * 1.8);
    lg.addColorStop(0, 'rgba(255, 220, 120, 0.65)');
    lg.addColorStop(1, 'rgba(255, 220, 120, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(px, py - personH * 0.5, personH * 1.8, 0, TWO_PI);
    ctx.fill();

    // Vivid crimson traveler cloak
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(px - personH * 0.24, py);
    ctx.lineTo(px - personH * 0.14, py - personH * 0.72);
    ctx.lineTo(px + personH * 0.16, py - personH * 0.72);
    ctx.lineTo(px + personH * 0.30, py);
    ctx.closePath();
    ctx.fill();
    // Head
    ctx.fillStyle = '#fef2f2';
    ctx.beginPath();
    ctx.arc(px, py - personH * 0.86, Math.max(1.5, personH * 0.14), 0, TWO_PI);
    ctx.fill();

    // Delicate architectural scale callout bracket
    if (!ptr.isCard) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + personH * 0.8, py);
      ctx.lineTo(px + personH * 0.8 + 8, py);
      ctx.moveTo(px + personH * 0.8, py - personH);
      ctx.lineTo(px + personH * 0.8 + 8, py - personH);
      ctx.moveTo(px + personH * 0.8 + 4, py);
      ctx.lineTo(px + personH * 0.8 + 4, py - personH);
      ctx.stroke();
    }
  }

  if (!ptr.isCard) {
    drawBadge(
      ctx,
      showAnchor
        ? `SCALE ANCHOR · ~${impliedMeters}m · CLICK HIDE`
        : 'NO ANCHOR · CLICK TO ADD TRAVELER',
      w, h, true
    );
  }
}

// 36. tilt-shift-miniature — 移轴微缩景观焦带 (Tilt-Shift Miniature Plane)
function drawTiltShiftMiniature(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Pointer controls focus strip vertical center & tilt angle!
  const focusY = (ptr.inside ? clamp(ptr.y, 0.22, 0.78) : 0.5 + Math.sin(t * 0.75) * 0.14) * h;
  const tiltAng = ptr.inside ? (ptr.x - 0.5) * 0.42 : Math.sin(t * 0.55) * 0.16;

  // Render bustling miniature sunlit city avenue onto sharp scratch buffer
  const sharpBuf = getScratch('ts_sharp', w, h);
  const blurBuf = getScratch('ts_blur', Math.max(32, Math.round(w * 0.25)), Math.max(20, Math.round(h * 0.25)));

  const drawCityScene = (c, cw, ch) => {
    // High-angle sunlit avenue asphalt & vibrant toy-saturated sidewalks
    c.fillStyle = '#4a5568';
    c.fillRect(0, 0, cw, ch);

    // Warm sunlit plaza blocks on left & right of boulevard
    c.fillStyle = '#e2d9c8';
    c.fillRect(0, 0, cw * 0.24, ch);
    c.fillRect(cw * 0.76, 0, cw * 0.24, ch);

    // Colorful architectural rooftops (saturated toy diorama palette!)
    const roofs = [
      { x: 0.03, y: 0.06, rw: 0.18, rh: 0.22, col: '#e07a5f', sh: '#9b3d28' },
      { x: 0.04, y: 0.34, rw: 0.17, rh: 0.26, col: '#3d85c6', sh: '#205180' },
      { x: 0.03, y: 0.67, rw: 0.18, rh: 0.25, col: '#e9c46a', sh: '#a6822d' },
      { x: 0.79, y: 0.08, rw: 0.18, rh: 0.24, col: '#2a9d8f', sh: '#18635a' },
      { x: 0.80, y: 0.38, rw: 0.17, rh: 0.25, col: '#d9534f', sh: '#8c2825' },
      { x: 0.79, y: 0.69, rw: 0.18, rh: 0.24, col: '#6d597a', sh: '#43344d' },
    ];
    roofs.forEach((rf) => {
      // Cast sun shadow
      c.fillStyle = 'rgba(20, 24, 34, 0.32)';
      c.fillRect(rf.x * cw + 6, rf.y * ch + 7, rf.rw * cw, rf.rh * ch);
      // Roof block
      c.fillStyle = rf.col;
      c.fillRect(rf.x * cw, rf.y * ch, rf.rw * cw, rf.rh * ch);
      c.fillStyle = rf.sh;
      c.fillRect(rf.x * cw + 4, rf.y * ch + 4, rf.rw * cw * 0.4, rf.rh * ch * 0.35);
    });

    // Crisp white crosswalk zebra stripes
    c.fillStyle = '#f8fafc';
    for (let i = 0; i < 7; i++) {
      c.fillRect(cw * (0.28 + i * 0.068), ch * 0.46, cw * 0.036, ch * 0.075);
    }
    // Center dashed boulevard divider
    c.strokeStyle = '#fbbf24';
    c.lineWidth = 2;
    c.setLineDash([8, 8]);
    c.beginPath();
    c.moveTo(cw * 0.5, 0);
    c.lineTo(cw * 0.5, ch);
    c.stroke();
    c.setLineDash([]);

    // Miniature bright toy cars & red buses gliding smoothly up and down lanes!
    const carColors = ['#ef4444', '#facc15', '#38bdf8', '#f8fafc', '#fb923c', '#22c55e'];
    for (let i = 0; i < 12; i++) {
      const lane = i % 4; // 0,1 go down; 2,3 go up
      const dir = lane < 2 ? 1 : -1;
      const lx = cw * (0.31 + lane * 0.125);
      const spd = 28 + (i % 3) * 14;
      const ly = (((hash2D(i, 7, 19) * (ch + 40)) + dir * t * spd) % (ch + 40) + (ch + 40)) % (ch + 40) - 20;
      const isBus = i % 5 === 0;
      const vw = cw * 0.044;
      const vh = isBus ? ch * 0.11 : ch * 0.068;

      c.fillStyle = 'rgba(15, 23, 42, 0.35)';
      roundRect(c, lx - vw * 0.5 + 3, ly - vh * 0.5 + 3, vw, vh, 3);
      c.fill();

      c.fillStyle = isBus ? '#dc2626' : carColors[i % carColors.length];
      roundRect(c, lx - vw * 0.5, ly - vh * 0.5, vw, vh, 3);
      c.fill();
      // Tiny dark windshield
      c.fillStyle = '#1e293b';
      c.fillRect(lx - vw * 0.36, ly + (dir > 0 ? vh * 0.08 : -vh * 0.28), vw * 0.72, vh * 0.2);
    }

    // Lush tiny round toy trees lining the curb
    for (let i = 0; i < 6; i++) {
      const ty = ch * (0.12 + i * 0.155);
      [0.24, 0.76].forEach((tx) => {
        c.fillStyle = 'rgba(15, 23, 42, 0.25)';
        c.beginPath(); c.arc(tx * cw + 3, ty + 3, 7, 0, TWO_PI); c.fill();
        c.fillStyle = '#15803d';
        c.beginPath(); c.arc(tx * cw, ty, 7, 0, TWO_PI); c.fill();
        c.fillStyle = '#4ade80';
        c.beginPath(); c.arc(tx * cw - 2, ty - 2, 3.5, 0, TWO_PI); c.fill();
      });
    }
  };

  if (sharpBuf && blurBuf) {
    const sctx = sharpBuf.getContext('2d');
    sctx.clearRect(0, 0, w, h);
    drawCityScene(sctx, w, h);

    // Fast smooth optical blur via downsampled buffer + multi-tap smooth upscale
    const bctx = blurBuf.getContext('2d');
    bctx.clearRect(0, 0, blurBuf.width, blurBuf.height);
    bctx.drawImage(sharpBuf, 0, 0, blurBuf.width, blurBuf.height);

    // Base layer: blurred dreamy miniature out-of-focus bokeh field!
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(blurBuf, 0, 0, w, h);
    // Slight extra dreamy softening passes
    ctx.globalAlpha = 0.45;
    ctx.drawImage(blurBuf, -3, -2, w + 6, h + 4);
    ctx.drawImage(blurBuf, 3, 2, w - 6, h - 4);
    ctx.restore();

    // Composite razor-sharp tilted focal slice right through the Scheimpflug plane!
    const bandHalf = h * 0.16;
    ctx.save();
    ctx.translate(w * 0.5, focusY);
    ctx.rotate(tiltAng);
    ctx.beginPath();
    ctx.rect(-w, -bandHalf, w * 2, bandHalf * 2);
    ctx.clip();
    ctx.rotate(-tiltAng);
    ctx.translate(-w * 0.5, -focusY);
    ctx.drawImage(sharpBuf, 0, 0);
    ctx.restore();

    // Soft feathering blur vignette bands above & below the tilted focal plane
    ctx.save();
    ctx.translate(w * 0.5, focusY);
    ctx.rotate(tiltAng);
    const topV = ctx.createLinearGradient(0, -bandHalf * 1.45, 0, -bandHalf * 0.72);
    topV.addColorStop(0, 'rgba(255, 248, 238, 0.16)');
    topV.addColorStop(1, 'rgba(255, 248, 238, 0)');
    ctx.fillStyle = topV;
    ctx.fillRect(-w, -h, w * 2, h - bandHalf * 0.72);

    // Subtle Scheimpflug focal-plane boundary guide hairlines
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(-w, -bandHalf); ctx.lineTo(w, -bandHalf);
    ctx.moveTo(-w, bandHalf); ctx.lineTo(w, bandHalf);
    ctx.stroke();
    ctx.restore();
  } else {
    drawCityScene(ctx, w, h);
  }

  if (!ptr.isCard) {
    const deg = Math.round((tiltAng * 180) / Math.PI);
    drawBadge(ctx, `TILT-SHIFT · TILT ${deg}° · MOVE BAND`, w, h, true);
  }
}

// 37. split-diopter-dual-focus — 双焦距分镜片景深 (Split-Diopter Dual Focus)
function drawSplitDiopterDualFocus(ctx, w, h, t, state) {
  const ptr = getPtr(state);
  // Drag the Hitchcock split-diopter optical seam across the suspense noir frame!
  const seamX = (ptr.inside ? clamp(ptr.x, 0.25, 0.75) : 0.48 + Math.sin(t * 0.72) * 0.09) * w;

  // Teal-and-amber Hitchcock / De Palma thriller noir room
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0c1b24');
  bg.addColorStop(0.55, '#132a36');
  bg.addColorStop(1, '#1c1816');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle noir venetian-blind shadow stripes on back wall
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(0, h * (0.1 + i * 0.14), w, h * 0.05);
  }

  // RIGHT HALF (FAR FOCUS PLANE): Razor-sharp distant doorway & ominous silhouetted figure!
  const doorX = w * 0.75;
  const doorW = w * 0.24;
  const doorH = h * 0.66;
  const doorY = h * 0.16;

  // Warm amber hallway light spilling through open door
  const hallG = ctx.createLinearGradient(doorX - doorW * 0.5, doorY, doorX + doorW * 0.5, doorY + doorH);
  hallG.addColorStop(0, '#fde68a');
  hallG.addColorStop(0.6, '#d97706');
  hallG.addColorStop(1, '#78350f');
  ctx.fillStyle = hallG;
  ctx.fillRect(doorX - doorW * 0.5, doorY, doorW, doorH);
  ctx.strokeStyle = '#090d12';
  ctx.lineWidth = 3;
  ctx.strokeRect(doorX - doorW * 0.5, doorY, doorW, doorH);

  // Crisp sharp distant detective / suspect silhouette standing in doorway (breathing/turning subtly!)
  const sc = Math.min(w, h) * 0.0046;
  const figX = doorX + Math.sin(t * 1.1) * 4 * sc;
  const figY = doorY + doorH;
  ctx.save();
  ctx.translate(figX, figY);
  ctx.scale(sc, sc);
  ctx.fillStyle = '#0d0f14';
  // Trenchcoat silhouette
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-14, -68);
  ctx.lineTo(14, -68);
  ctx.lineTo(19, 0);
  ctx.closePath();
  ctx.fill();
  // Fedora hat & head (razor sharp at 8m distance!)
  ctx.beginPath();
  ctx.arc(0, -78, 9.5, 0, TWO_PI);
  ctx.fill();
  ctx.fillRect(-16, -86, 32, 3.2);
  ctx.beginPath();
  ctx.arc(0, -86, 8.5, Math.PI, TWO_PI);
  ctx.fill();
  ctx.restore();

  // Foreground dark wooden table on left
  ctx.fillStyle = '#1d1410';
  ctx.fillRect(0, h * 0.78, w * 0.58, h * 0.22);

  // LEFT HALF (EXTREME CLOSE-UP FOCUS PLANE): Razor-sharp emerald glass poison phial right in front of lens!
  const btlX = w * 0.24;
  const btlY = h * 0.56;
  ctx.save();
  ctx.translate(btlX, btlY);
  ctx.scale(sc, sc);

  // Emerald glass glow
  const pGlow = ctx.createRadialGradient(0, 8, 4, 0, 8, 52);
  pGlow.addColorStop(0, 'rgba(16, 185, 129, 0.45)');
  pGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = pGlow;
  ctx.beginPath();
  ctx.arc(0, 8, 52, 0, TWO_PI);
  ctx.fill();

  // Cork stopper
  ctx.fillStyle = '#b07d4f';
  roundRect(ctx, -9, -56, 18, 16, 3);
  ctx.fill();
  // Bottle neck & faceted glass body (razor-sharp macro detail!)
  const bgGlass = ctx.createLinearGradient(-26, 0, 26, 0);
  bgGlass.addColorStop(0, '#064e3b');
  bgGlass.addColorStop(0.32, '#34d399');
  bgGlass.addColorStop(0.68, '#059669');
  bgGlass.addColorStop(1, '#022c22');
  ctx.fillStyle = bgGlass;
  ctx.strokeStyle = '#a7f3d0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-11, -42);
  ctx.lineTo(11, -42);
  ctx.lineTo(11, -24);
  ctx.quadraticCurveTo(28, -16, 26, 10);
  ctx.lineTo(24, 46);
  ctx.quadraticCurveTo(0, 52, -24, 46);
  ctx.lineTo(-26, 10);
  ctx.quadraticCurveTo(-28, -16, -11, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Animated sloshing luminous liquid level inside phial
  const slosh = Math.sin(t * 2.2) * 2.2;
  ctx.fillStyle = 'rgba(110, 231, 183, 0.55)';
  ctx.beginPath();
  ctx.moveTo(-22, 6 + slosh);
  ctx.lineTo(22, 6 - slosh);
  ctx.lineTo(20, 42);
  ctx.lineTo(-20, 42);
  ctx.closePath();
  ctx.fill();

  // Parchment warning label with crisp skull/cross mark
  ctx.fillStyle = '#f5ebd6';
  roundRect(ctx, -15, -4, 30, 24, 2);
  ctx.fill();
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7, 2); ctx.lineTo(7, 14);
  ctx.moveTo(7, 2); ctx.lineTo(-7, 14);
  ctx.stroke();

  // Crisp glass specular streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  roundRect(ctx, -18, -12, 4, 46, 2);
  ctx.fill();
  ctx.restore();

  // TELLTALE SPLIT-DIOPTER HALF-LENS SOFT BLUR SEAM running vertically at seamX!
  const seamW = Math.max(16, w * 0.065);
  const seamG = ctx.createLinearGradient(seamX - seamW, 0, seamX + seamW, 0);
  seamG.addColorStop(0, 'rgba(18, 32, 42, 0)');
  seamG.addColorStop(0.42, 'rgba(160, 210, 224, 0.24)');
  seamG.addColorStop(0.5, 'rgba(230, 248, 255, 0.44)');
  seamG.addColorStop(0.58, 'rgba(160, 210, 224, 0.24)');
  seamG.addColorStop(1, 'rgba(18, 32, 42, 0)');
  ctx.fillStyle = seamG;
  ctx.fillRect(seamX - seamW, 0, seamW * 2, h);

  // Subtle optical glass edge line
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(seamX, 0);
  ctx.lineTo(seamX, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp focus brackets on BOTH near & far focal planes simultaneously!
  if (!ptr.isCard) {
    drawEditorialLabel(ctx, 'NEAR 0.3m · SHARP', 12, 16, { fontSize: 8.5, dark: true, accent: '#34d399' });
    drawEditorialLabel(ctx, 'FAR 8.0m · SHARP', w - 12, 16, { align: 'right', fontSize: 8.5, dark: true, accent: '#fbbf24' });
    drawBadge(ctx, 'SPLIT-DIOPTER · DUAL FOCUS · DRAG', w, h, true);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

export const DEMOS = {
  // Animation — 后 17 词
  'sakuga-impact-cubes': drawSakugaImpactCubes,
  'speedlines-focus-burst': drawSpeedlinesFocusBurst,
  'limited-animation-bank': drawLimitedAnimationBank,
  'multiplane-camera-layers': drawMultiplaneCameraLayers,
  'rotoscoping-live-trace': drawRotoscopingLiveTrace,
  'cutout-paper-rig': drawCutoutPaperRig,
  'claymation-thumbprint': drawClaymationThumbprint,
  'pixilation-human-stopmotion': drawPixilationHumanStopmotion,
  'inverse-kinematics-ik': drawInverseKinematicsIK,
  'forward-kinematics-fk': drawForwardKinematicsFK,
  'procedural-walk-rig': drawProceduralWalkRig,
  'ragdoll-physical-blend': drawRagdollPhysicalBlend,
  'cel-fx-smoke-poof': drawCelFxSmokePoof,
  'liquid-morph-splash': drawLiquidMorphSplash,
  'camera-shake-impact': drawCameraShakeImpact,
  'morph-cut-match-anim': drawMorphCutMatchAnim,
  'flipbook-persistence': drawFlipbookPersistence,

  // Composition — 20 词
  'gestalt-proximity': drawGestaltProximity,
  'gestalt-closure': drawGestaltClosure,
  'gestalt-continuation': drawGestaltContinuation,
  'gestalt-similarity': drawGestaltSimilarity,
  'gestalt-common-fate': drawGestaltCommonFate,
  'three-depth-planes': drawThreeDepthPlanes,
  'overlap-occlusion-depth': drawOverlapOcclusionDepth,
  'linear-one-point-perspective': drawLinearOnePointPerspective,
  'two-point-corner-perspective': drawTwoPointCornerPerspective,
  'three-point-vertigo': drawThreePointVertigo,
  'foreshortening-depth': drawForeshorteningDepth,
  'telephoto-compression': drawTelephotoCompression,
  'wide-angle-expansion': drawWideAngleExpansion,
  'l-shaped-composition': drawLShapedComposition,
  'c-curve-embrace': drawCCurveEmbrace,
  'dynamic-symmetry-armature': drawDynamicSymmetryArmature,
  'rhythm-and-pattern-break': drawRhythmAndPatternBreak,
  'scale-reference-anchor': drawScaleReferenceAnchor,
  'tilt-shift-miniature': drawTiltShiftMiniature,
  'split-diopter-dual-focus': drawSplitDiopterDualFocus,
};

export const META = {
  // Animation — 后 17 词
  'sakuga-impact-cubes': { goldenTime: 0.65 },
  'speedlines-focus-burst': { goldenTime: 1.15 },
  'limited-animation-bank': { goldenTime: 1.45 },
  'multiplane-camera-layers': { goldenTime: 1.5 },
  'rotoscoping-live-trace': { goldenTime: 1.35 },
  'cutout-paper-rig': { goldenTime: 1.25 },
  'claymation-thumbprint': { goldenTime: 1.4 },
  'pixilation-human-stopmotion': { goldenTime: 1.3 },
  'inverse-kinematics-ik': { goldenTime: 1.45 },
  'forward-kinematics-fk': { goldenTime: 1.55 },
  'procedural-walk-rig': { goldenTime: 1.6 },
  'ragdoll-physical-blend': { goldenTime: 1.15 },
  'cel-fx-smoke-poof': { goldenTime: 0.95 },
  'liquid-morph-splash': { goldenTime: 1.05 },
  'camera-shake-impact': { goldenTime: 0.52 },
  'morph-cut-match-anim': { goldenTime: 1.55 },
  'flipbook-persistence': { goldenTime: 1.85 },

  // Composition — 20 词
  'gestalt-proximity': { goldenTime: 1.65 },
  'gestalt-closure': { goldenTime: 0.05 },
  'gestalt-continuation': { goldenTime: 1.45 },
  'gestalt-similarity': { goldenTime: 0.85 },
  'gestalt-common-fate': { goldenTime: 1.35 },
  'three-depth-planes': { goldenTime: 1.4 },
  'overlap-occlusion-depth': { goldenTime: 1.85 },
  'linear-one-point-perspective': { goldenTime: 0.95 },
  'two-point-corner-perspective': { goldenTime: 1.25 },
  'three-point-vertigo': { goldenTime: 0.65 },
  'foreshortening-depth': { goldenTime: 1.85 },
  'telephoto-compression': { goldenTime: 1.9 },
  'wide-angle-expansion': { goldenTime: 1.8 },
  'l-shaped-composition': { goldenTime: 1.3 },
  'c-curve-embrace': { goldenTime: 1.5 },
  'dynamic-symmetry-armature': { goldenTime: 1.2 },
  'rhythm-and-pattern-break': { goldenTime: 1.45 },
  'scale-reference-anchor': { goldenTime: 1.55 },
  'tilt-shift-miniature': { goldenTime: 1.35 },
  'split-diopter-dual-focus': { goldenTime: 1.25 },
};

export default DEMOS;
