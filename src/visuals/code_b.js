// 60fps HTML5 Canvas live visual demos for `code` (Part B: 10 terms)
// Museum-grade Stripe/Linear engineering diagram aesthetic, responsive for card & drawer.

import {
  clamp,
  lerp,
  smoothstep,
  easeInOutCubic,
  easeOutCubic,
  easeOutBack,
  springEval,
  roundRect,
  drawBadge,
} from './engine.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", sans-serif';

const C = {
  bg: '#111615',
  bgDeep: '#0d1211',
  surface: '#18201e',
  surfaceHi: '#1f2a27',
  border: 'rgba(255, 255, 255, 0.11)',
  borderSoft: 'rgba(255, 255, 255, 0.06)',
  text: '#f3f1ea',
  muted: '#8d9b95',
  violet: '#a78bfa',
  emerald: '#34d399',
  cyan: '#38bdf8',
  amber: '#fbbf24',
  coral: '#fb7185',
};

// Shared subtle engineering dot-grid + ambient radial glow backdrop
function drawStage(ctx, w, h, glowColor = 'rgba(56, 189, 248, 0.08)', gx = 0.5, gy = 0.45) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);

  const r = Math.max(w, h) * 0.72;
  const grad = ctx.createRadialGradient(w * gx, h * gy, 0, w * gx, h * gy, r);
  grad.addColorStop(0, glowColor);
  grad.addColorStop(1, 'rgba(17, 22, 21, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural dot grid
  const step = w < 300 ? 16 : 20;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let x = step * 0.5; x < w; x += step) {
    for (let y = step * 0.5; y < h; y += step) {
      ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    }
  }
}

function drawPill(ctx, x, y, pw, ph, r, fill, stroke, lw = 1) {
  roundRect(ctx, x, y, pw, ph, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function drawArrowHead(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.55);
  ctx.lineTo(-size * 0.78, 0);
  ctx.lineTo(-size, size * 0.55);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR, filled, color) {
  ctx.save();
  ctx.beginPath();
  let rot = -Math.PI / 2;
  const step = Math.PI / spikes;
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

// ============================================================================
// 1. COMMIT — Animated Git timeline snapping staged diff into immutable SHA
// ============================================================================
function drawCommit(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(167, 139, 250, 0.11)', 0.62, 0.45);

  const dur = 4.2;
  const phase = state.pointer.inside
    ? clamp(state.pointer.x, 0.02, 0.98)
    : ((t + 1.55) % dur) / dur; // at t=1.2 => ~0.65 (snap-in moment!)

  // 0..0.42: staged diff files slide into snap gate
  // 0.42..0.72: SHA node forged & locks onto timeline with pulse
  // 0.72..1.0: settles into immutable log
  const moveT = easeInOutCubic(clamp(phase / 0.44));
  const snapRaw = clamp((phase - 0.40) / 0.32);
  const snapSpring = springEval(snapRaw * 1.15, 210, 14);
  const pulse = phase > 0.40 ? Math.exp(-(phase - 0.40) * 9) : 0;

  const pad = compact ? 12 : 20;
  const topY = compact ? 16 : 22;
  const railY = compact ? h * 0.44 : h * 0.42;

  // Left: Staged Diff Box
  const stageW = compact ? w * 0.31 : w * 0.28;
  const stageH = compact ? 52 : 70;
  const stageX = pad;
  const stageY = railY - stageH / 2;

  drawPill(ctx, stageX, stageY, stageW, stageH, 8, 'rgba(24, 32, 30, 0.92)', 'rgba(167, 139, 250, 0.26)', 1);

  ctx.font = `600 ${compact ? 8 : 10}px ${MONO}`;
  ctx.fillStyle = C.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('STAGED DIFF', stageX + (compact ? 6 : 10), stageY + (compact ? 6 : 8));

  // Diff lines inside staging card
  const diffAlpha = 1 - smoothstep(0.32, 0.45, phase);
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.65 * diffAlpha;
  ctx.font = `600 ${compact ? 8 : 10}px ${MONO}`;
  ctx.fillStyle = C.emerald;
  ctx.fillText('+ refs.js', stageX + (compact ? 6 : 10), stageY + (compact ? 21 : 28));
  ctx.fillStyle = C.cyan;
  ctx.fillText('+ terms.json', stageX + (compact ? 6 : 10), stageY + (compact ? 34 : 45));
  ctx.restore();

  // Timeline rail on right side
  const railStartX = stageX + stageW + (compact ? 18 : 30);
  const railEndX = w - pad - (compact ? 8 : 14);

  // Horizontal git branch rail
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(railStartX, railY);
  ctx.lineTo(railEndX, railY);
  ctx.stroke();

  // Existing immutable nodes matching commit.webp: 9ac65e7 -> b6313dc -> [new a3f9c1]
  const nodeR = compact ? 7 : 10;
  const x0 = railStartX + (railEndX - railStartX) * 0.14;
  const x1 = railStartX + (railEndX - railStartX) * 0.50;
  const x2 = railStartX + (railEndX - railStartX) * 0.86;

  // Solid rail up to x1, animated extension to x2
  ctx.strokeStyle = C.violet;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x0, railY);
  ctx.lineTo(lerp(x1, x2, smoothstep(0.35, 0.55, phase)), railY);
  ctx.stroke();

  const commits = [
    { x: x0, sha: '9ac65e7', msg: '8 个新词条样片通过', solid: true },
    { x: x1, sha: 'b6313dc', msg: '参考图改版', solid: true },
  ];

  for (const cm of commits) {
    ctx.beginPath();
    ctx.arc(cm.x, railY, nodeR, 0, Math.PI * 2);
    ctx.fillStyle = C.surfaceHi;
    ctx.fill();
    ctx.strokeStyle = C.violet;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cm.x, railY, nodeR * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = C.violet;
    ctx.fill();

    ctx.font = `600 ${compact ? 8 : 10}px ${MONO}`;
    ctx.fillStyle = C.violet;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(cm.sha, cm.x, railY - nodeR - 5);
  }

  // Flying diff packet from Staged Diff -> x2
  if (phase < 0.45) {
    const px = lerp(stageX + stageW - 4, x2, moveT);
    const py = railY - Math.sin(moveT * Math.PI) * (compact ? 18 : 28);
    const pw = lerp(compact ? 42 : 58, nodeR * 2, smoothstep(0.7, 1, moveT));
    const ph = lerp(compact ? 18 : 22, nodeR * 2, smoothstep(0.7, 1, moveT));

    ctx.save();
    ctx.shadowColor = 'rgba(167, 139, 250, 0.55)';
    ctx.shadowBlur = 12;
    drawPill(ctx, px - pw / 2, py - ph / 2, pw, ph, ph / 2, 'rgba(167, 139, 250, 0.25)', C.violet, 1.5);
    ctx.restore();

    if (moveT < 0.72) {
      ctx.font = `600 ${compact ? 7.5 : 9}px ${MONO}`;
      ctx.fillStyle = C.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+12 -3', px, py + 0.5);
    }
  }

  // Forged new immutable node a3f9c1
  if (phase >= 0.40) {
    const sc = clamp(snapSpring, 0, 1.25);
    if (pulse > 0.02) {
      ctx.beginPath();
      ctx.arc(x2, railY, nodeR + (1 - pulse) * (compact ? 18 : 26), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(167, 139, 250, ${pulse * 0.65})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x2, railY);
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(167, 139, 250, 0.5)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, nodeR + 1, 0, Math.PI * 2);
    ctx.fillStyle = C.violet;
    ctx.fill();
    ctx.strokeStyle = '#ede9fe';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    ctx.font = `700 ${compact ? 8.5 : 10.5}px ${MONO}`;
    ctx.fillStyle = '#ede9fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('a3f9c1', x2, railY - nodeR - 6);

    // HEAD tag
    const headW = compact ? 34 : 42;
    const headH = compact ? 13 : 16;
    drawPill(ctx, x2 - headW / 2, railY + nodeR + 5, headW, headH, 4, 'rgba(52, 211, 153, 0.18)', 'rgba(52, 211, 153, 0.55)', 1);
    ctx.font = `700 ${compact ? 7.5 : 9}px ${MONO}`;
    ctx.fillStyle = C.emerald;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HEAD', x2, railY + nodeR + 5 + headH / 2 + 0.5);
  } else {
    // Dashed placeholder for incoming commit
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(x2, railY, nodeR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // Bottom mini commit log echoing commit.webp exact rows
  const logY = compact ? h * 0.68 : h * 0.66;
  const logW = w - pad * 2;
  const rowH = compact ? 16 : 21;
  drawPill(ctx, pad, logY, logW, rowH * 2 + 4, 7, 'rgba(20, 27, 25, 0.86)', C.borderSoft, 1);

  const rows = phase >= 0.42
    ? [
        { sha: 'a3f9c1', txt: 'feat: snapshot staged diff', hi: true },
        { sha: 'b6313dc', txt: '参考图改版', hi: false },
      ]
    : [
        { sha: 'b6313dc', txt: '参考图改版', hi: false },
        { sha: '9ac65e7', txt: '8 个新词条样片通过', hi: false },
      ];

  rows.forEach((r, idx) => {
    const ry = logY + 2 + idx * rowH + rowH / 2;
    if (idx === 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad + 8, logY + 2 + rowH);
      ctx.lineTo(pad + logW - 8, logY + 2 + rowH);
      ctx.stroke();
    }
    ctx.font = `600 ${compact ? 8.5 : 10.5}px ${MONO}`;
    ctx.fillStyle = r.hi ? '#c4b5fd' : C.violet;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.sha, pad + 10, ry);

    ctx.font = `500 ${compact ? 8.5 : 10.5}px ${SANS}`;
    ctx.fillStyle = r.hi ? C.text : 'rgba(243, 241, 234, 0.74)';
    ctx.fillText(r.txt, pad + (compact ? 60 : 76), ry);
  });

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, phase >= 0.42 ? 'git commit · SHA a3f9c1 locked' : 'git add · staging diff...', w, h, true);
  }
}

// ============================================================================
// 2. REVERT — Buggy red commit c3 safely undone by inverse commit c4 (34 -> 26)
// ============================================================================
function drawRevert(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(251, 113, 133, 0.09)', 0.55, 0.42);

  const dur = 4.6;
  const phase = state.pointer.inside
    ? clamp(state.pointer.x, 0.02, 0.98)
    : ((t + 1.4) % dur) / dur; // at t=1.2 => ~0.56 (c4 just landing!)

  const pad = compact ? 14 : 24;
  const railY = compact ? h * 0.46 : h * 0.43;
  const nodeR = compact ? 8 : 11;

  const xs = [
    pad + (w - pad * 2) * 0.10,
    pad + (w - pad * 2) * 0.35,
    pad + (w - pad * 2) * 0.60,
    pad + (w - pad * 2) * 0.86,
  ];

  const c4Appear = smoothstep(0.28, 0.52, phase);
  const c4Spring = springEval(clamp((phase - 0.30) / 0.35) * 1.1, 190, 13);
  const arcT = easeInOutCubic(clamp((phase - 0.36) / 0.34));

  // Base history rail c1 -> c2 -> c3
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(xs[0], railY);
  ctx.lineTo(xs[2], railY);
  ctx.stroke();

  // Extension rail c3 -> c4
  if (c4Appear > 0.01) {
    ctx.strokeStyle = C.emerald;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(xs[2], railY);
    ctx.lineTo(lerp(xs[2], xs[3], c4Appear), railY);
    ctx.stroke();
  }

  // Inverse patch curved arc from c4 back to c3
  if (arcT > 0.02) {
    const midX = (xs[2] + xs[3]) / 2;
    const arcY = railY - (compact ? 30 : 44);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.85 * arcT})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(xs[3], railY - nodeR - 2);
    ctx.quadraticCurveTo(midX, arcY, lerp(xs[3], xs[2], arcT), lerp(railY - nodeR - 2, railY - nodeR - 2, arcT));
    ctx.stroke();
    ctx.restore();

    if (arcT > 0.85) {
      drawArrowHead(ctx, xs[2] + 3, railY - nodeR - 4, Math.PI * 0.72, compact ? 5.5 : 7, C.amber);
    }

    ctx.font = `600 ${compact ? 7.5 : 9.5}px ${MONO}`;
    ctx.fillStyle = `rgba(251, 191, 36, ${arcT})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('inverse -c3', midX, arcY + (compact ? 8 : 11));
  }

  // Draw c1, c2, c3 (c3 stays intact in history!)
  const nodes = [
    { x: xs[0], id: 'c1', col: C.emerald, sub: 'base' },
    { x: xs[1], id: 'c2', col: C.emerald, sub: '26 词' },
    { x: xs[2], id: 'c3', col: C.coral, sub: '+8 bug', bug: true },
  ];

  for (const n of nodes) {
    if (n.bug) {
      const bugPulse = 0.5 + 0.5 * Math.sin(t * 5);
      ctx.beginPath();
      ctx.arc(n.x, railY, nodeR + 4 + bugPulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 113, 133, ${0.35 * (1 - c4Appear * 0.5)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(n.x, railY, nodeR, 0, Math.PI * 2);
    ctx.fillStyle = n.bug ? 'rgba(251, 113, 133, 0.22)' : C.surfaceHi;
    ctx.fill();
    ctx.strokeStyle = n.col;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.font = `700 ${compact ? 8 : 10}px ${MONO}`;
    ctx.fillStyle = n.bug ? '#fecdd3' : C.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.id, n.x, railY + 0.5);

    ctx.font = `500 ${compact ? 7.5 : 9}px ${MONO}`;
    ctx.fillStyle = n.bug ? C.coral : C.muted;
    ctx.textBaseline = 'top';
    ctx.fillText(n.sub, n.x, railY + nodeR + 5);
  }

  // Draw c4 (revert c3)
  if (phase >= 0.30) {
    const sc = clamp(c4Spring, 0, 1.25);
    ctx.save();
    ctx.translate(xs[3], railY);
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(52, 211, 153, 0.45)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, nodeR + 1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
    ctx.fill();
    ctx.strokeStyle = C.emerald;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.font = `700 ${compact ? 8 : 10}px ${MONO}`;
    ctx.fillStyle = '#d1fae5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('c4', 0, 0.5);
    ctx.restore();

    ctx.font = `600 ${compact ? 7.5 : 9}px ${MONO}`;
    ctx.fillStyle = C.emerald;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('revert c3', xs[3], railY + nodeR + 5);
  }

  // Bottom counter strip echoing revert.webp (34 -> 26, c3 kept)
  const cardY = compact ? h * 0.72 : h * 0.69;
  const cardH = compact ? 26 : 34;
  drawPill(ctx, pad, cardY, w - pad * 2, cardH, 7, 'rgba(20, 27, 25, 0.88)', C.borderSoft, 1);

  const countVal = Math.round(lerp(34, 26, smoothstep(0.42, 0.66, phase)));
  const cy = cardY + cardH / 2;

  ctx.font = `500 ${compact ? 8.5 : 10.5}px ${SANS}`;
  ctx.fillStyle = '#e6c29b';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(phase >= 0.48 ? '预演撤销后 · c3 保留' : '副本原有词条 · c3 异常', pad + 10, cy);

  ctx.font = `700 ${compact ? 12 : 15}px ${MONO}`;
  ctx.fillStyle = countVal === 26 ? C.emerald : C.coral;
  ctx.textAlign = 'right';
  ctx.fillText(`${countVal}`, w - pad - 10, cy + 0.5);

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, phase >= 0.48 ? 'git revert c3 · 34 → 26 (history intact)' : 'HEAD at c3 · bug detected', w, h, true);
  }
}

// ============================================================================
// 3. DEPLOY — CI/CD pipeline (Build -> Test ✓ -> Edge CDN Live + HTTP 200)
// ============================================================================
function drawDeploy(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(52, 211, 153, 0.10)', 0.78, 0.45);

  const dur = 4.2;
  const phase = state.pointer.inside
    ? clamp(state.pointer.x, 0.02, 0.98)
    : ((t + 1.45) % dur) / dur; // at t=1.2 => ~0.63 (crossing into LIVE!)

  const pad = compact ? 12 : 22;
  const cy = compact ? h * 0.44 : h * 0.44;
  const boxW = compact ? (w - pad * 2 - 24) / 3 : Math.min(112, (w - pad * 2 - 56) / 3);
  const boxH = compact ? 52 : 68;
  const gap = (w - pad * 2 - boxW * 3) / 2;

  const stages = [
    { x: pad, label: 'BUILD', sub: 'dist/', col: C.cyan, start: 0.0, done: 0.28 },
    { x: pad + boxW + gap, label: 'TEST', sub: '156/156 ✓', col: C.violet, start: 0.30, done: 0.56 },
    { x: pad + (boxW + gap) * 2, label: 'EDGE CDN', sub: 'LIVE · 200', col: C.emerald, start: 0.60, done: 0.76 },
  ];

  // Pipeline conduits
  for (let i = 0; i < 2; i++) {
    const x1 = stages[i].x + boxW;
    const x2 = stages[i + 1].x;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x1, cy);
    ctx.lineTo(x2, cy);
    ctx.stroke();

    const segStart = stages[i].done - 0.02;
    const segEnd = stages[i + 1].start + 0.02;
    const segP = clamp((phase - segStart) / (segEnd - segStart));
    if (segP > 0) {
      ctx.strokeStyle = stages[i + 1].col;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, cy);
      ctx.lineTo(lerp(x1, x2, segP), cy);
      ctx.stroke();

      // Glowing packet travelling along conduit
      if (segP < 1) {
        const px = lerp(x1, x2, segP);
        ctx.save();
        ctx.shadowColor = stages[i + 1].col;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(px, cy, compact ? 3.5 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Draw 3 stage cards
  stages.forEach((st, idx) => {
    const prog = clamp((phase - st.start) / (st.done - st.start));
    const isDone = phase >= st.done;
    const isActive = phase >= st.start && !isDone;
    const bx = st.x;
    const by = cy - boxH / 2;

    ctx.save();
    if (idx === 2 && isDone) {
      ctx.shadowColor = 'rgba(52, 211, 153, 0.35)';
      ctx.shadowBlur = 16;
    }
    drawPill(
      ctx,
      bx,
      by,
      boxW,
      boxH,
      9,
      isDone ? 'rgba(26, 38, 34, 0.95)' : 'rgba(21, 28, 26, 0.92)',
      isDone || isActive ? st.col : C.border,
      isDone || isActive ? 1.5 : 1
    );
    ctx.restore();

    // Status LED dot top-right
    const ledX = bx + boxW - (compact ? 8 : 11);
    const ledY = by + (compact ? 9 : 12);
    if (idx === 2 && isDone) {
      const p = (t * 2.2) % 1;
      ctx.beginPath();
      ctx.arc(ledX, ledY, 3 + p * 7, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - p) * 0.7})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(ledX, ledY, 3, 0, Math.PI * 2);
    ctx.fillStyle = isDone ? C.emerald : isActive ? st.col : 'rgba(255,255,255,0.18)';
    ctx.fill();

    // Stage Title
    ctx.font = `700 ${compact ? 8 : 10}px ${MONO}`;
    ctx.fillStyle = isDone || isActive ? C.text : C.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(st.label, bx + (compact ? 7 : 10), by + (compact ? 7 : 10));

    // Sub label
    ctx.font = `600 ${compact ? 7.5 : 9.5}px ${MONO}`;
    ctx.fillStyle = isDone ? st.col : C.muted;
    ctx.fillText(isDone ? st.sub : isActive ? 'running...' : 'queued', bx + (compact ? 7 : 10), by + (compact ? 22 : 28));

    // Progress bar at bottom of card
    const barX = bx + (compact ? 7 : 10);
    const barW = boxW - (compact ? 14 : 20);
    const barY = by + boxH - (compact ? 10 : 14);
    drawPill(ctx, barX, barY, barW, 4, 2, 'rgba(255,255,255,0.08)', null);
    if (prog > 0) {
      drawPill(ctx, barX, barY, Math.max(4, barW * prog), 4, 2, isDone ? C.emerald : st.col, null);
    }
  });

  // Bottom HTTP probe bar echoing deploy.webp (GET / -> HTTP 200)
  const liveReady = phase >= 0.72;
  const probeY = compact ? h * 0.73 : h * 0.71;
  const probeH = compact ? 24 : 30;
  drawPill(
    ctx,
    pad,
    probeY,
    w - pad * 2,
    probeH,
    7,
    'rgba(18, 25, 23, 0.90)',
    liveReady ? 'rgba(56, 189, 248, 0.35)' : C.borderSoft,
    1
  );

  const py = probeY + probeH / 2;
  ctx.font = `600 ${compact ? 8.5 : 10.5}px ${MONO}`;
  ctx.fillStyle = '#bae6fd';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GET /', pad + 10, py);

  ctx.textAlign = 'right';
  ctx.fillStyle = liveReady ? C.emerald : C.muted;
  ctx.fillText(liveReady ? 'HTTP 200 OK · LIVE' : 'DEPLOYING...', w - pad - 10, py);

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, liveReady ? 'EDGE LIVE · HTTP 200' : 'CI/CD Pipeline · pushing...', w, h, true);
  }
}

// ============================================================================
// 4. OPTIMISTIC UI — 0ms instant gold star + async server confirm / rollback
// ============================================================================
function drawOptimisticUI(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(251, 191, 36, 0.09)', 0.25, 0.45);

  // 8-second full story:
  // 0..4s: Cycle A (Success: 0ms gold star -> POST /star -> 200 OK -> stays gold ✓)
  // 4..8s: Cycle B (Failure: 0ms gold star -> POST /star -> 500 ERR -> rolls back to hollow ☆)
  const totalDur = 8.0;
  const lt = state.pointer.inside ? state.pointer.x * totalDur : (t + 0.3) % totalDur;
  const isFailCycle = lt >= 4.0;
  const p = (lt % 4.0) / 4.0; // 0..1 within cycle
  // At t=1.2 -> lt=1.5 -> Cycle A, p=0.375 (Star is instantly GOLD while packet flies to server!)

  const clickAt = 0.10;
  const reqArrive = 0.46;
  const resArrive = 0.76;

  const clicked = p >= clickAt;
  const settled = p >= resArrive;
  const rolledBack = isFailCycle && settled;
  const starLit = clicked && !rolledBack;

  // Shake offset on rollback
  const shake = rolledBack
    ? Math.sin((p - resArrive) * 75) * Math.exp(-(p - resArrive) * 14) * (compact ? 5 : 7)
    : 0;

  const pad = compact ? 12 : 22;
  const cy = compact ? h * 0.44 : h * 0.44;
  const uiW = compact ? w * 0.43 : w * 0.38;
  const uiH = compact ? 64 : 84;
  const srvW = compact ? w * 0.24 : w * 0.22;
  const srvH = compact ? 52 : 66;

  const uiX = pad + shake;
  const uiY = cy - uiH / 2;
  const srvX = w - pad - srvW;
  const srvY = cy - srvH / 2;

  // Left: UI Card (matches optimistic-ui.webp ★ 已收藏 / ☆ 未收藏)
  drawPill(
    ctx,
    uiX,
    uiY,
    uiW,
    uiH,
    10,
    'rgba(22, 30, 28, 0.95)',
    rolledBack ? 'rgba(251, 113, 133, 0.55)' : starLit ? 'rgba(251, 191, 36, 0.45)' : C.border,
    1.5
  );

  ctx.font = `600 ${compact ? 7.5 : 9}px ${MONO}`;
  ctx.fillStyle = starLit ? C.amber : rolledBack ? C.coral : C.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    rolledBack ? 'ROLLBACK' : clicked ? '0ms INSTANT UI' : 'CLIENT UI',
    uiX + (compact ? 8 : 12),
    uiY + (compact ? 7 : 10)
  );

  // Star button inside UI card
  const starX = uiX + (compact ? 22 : 30);
  const starY = uiY + uiH * 0.62;
  const popScale = clicked ? springEval(clamp((p - clickAt) / 0.22) * 1.15, 260, 14) : 1;

  ctx.save();
  ctx.translate(starX, starY);
  ctx.scale(starLit ? popScale : 1, starLit ? popScale : 1);
  if (starLit) {
    ctx.shadowColor = 'rgba(251, 191, 36, 0.6)';
    ctx.shadowBlur = 12;
  }
  drawStar(ctx, 0, 0, 5, compact ? 10 : 13, compact ? 4.5 : 6, starLit, starLit ? C.amber : C.muted);
  ctx.restore();

  ctx.font = `700 ${compact ? 11 : 14}px ${SANS}`;
  ctx.fillStyle = starLit ? '#fde68a' : '#cbd5e1';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(starLit ? '已收藏' : '未收藏', starX + (compact ? 16 : 22), starY);

  // Right: Server Card
  const srvHit = p >= reqArrive && p <= reqArrive + 0.14;
  drawPill(
    ctx,
    srvX,
    srvY,
    srvW,
    srvH,
    10,
    'rgba(22, 30, 28, 0.92)',
    srvHit ? (isFailCycle ? C.coral : C.emerald) : C.border,
    srvHit ? 1.8 : 1
  );

  ctx.font = `700 ${compact ? 8 : 10}px ${MONO}`;
  ctx.fillStyle = C.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SERVER', srvX + srvW / 2, srvY + srvH * 0.36);

  ctx.font = `600 ${compact ? 7.5 : 9}px ${MONO}`;
  const srvStatus = p < reqArrive
    ? 'idle'
    : isFailCycle
      ? '500 ERR'
      : '200 OK';
  ctx.fillStyle = p < reqArrive ? C.muted : isFailCycle ? C.coral : C.emerald;
  ctx.fillText(srvStatus, srvX + srvW / 2, srvY + srvH * 0.68);

  // Network conduits (top: POST /star, bottom: Response)
  const lx1 = uiX + uiW + 4;
  const lx2 = srvX - 4;
  const topLineY = cy - (compact ? 11 : 15);
  const botLineY = cy + (compact ? 11 : 15);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(lx1, topLineY);
  ctx.lineTo(lx2, topLineY);
  ctx.moveTo(lx1, botLineY);
  ctx.lineTo(lx2, botLineY);
  ctx.stroke();

  // Outbound request packet
  if (p >= clickAt && p <= reqArrive) {
    const rp = easeInOutCubic((p - clickAt) / (reqArrive - clickAt));
    const px = lerp(lx1, lx2, rp);
    ctx.save();
    ctx.shadowColor = C.cyan;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(px, topLineY, compact ? 3.5 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = C.cyan;
    ctx.fill();
    ctx.restore();

    ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
    ctx.fillStyle = C.cyan;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('POST', (lx1 + lx2) / 2, topLineY - 5);
  }

  // Inbound response packet
  if (p >= reqArrive + 0.04 && p <= resArrive) {
    const rp = easeInOutCubic((p - (reqArrive + 0.04)) / (resArrive - (reqArrive + 0.04)));
    const px = lerp(lx2, lx1, rp);
    const col = isFailCycle ? C.coral : C.emerald;
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(px, botLineY, compact ? 3.5 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();

    ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(isFailCycle ? '500 FAIL' : '200 OK', (lx1 + lx2) / 2, botLineY + 5);
  }

  // Bottom status bar echoing optimistic-ui.webp
  const barY = compact ? h * 0.74 : h * 0.72;
  const barH = compact ? 22 : 28;
  drawPill(ctx, pad, barY, w - pad * 2, barH, 6, 'rgba(18, 25, 23, 0.88)', C.borderSoft, 1);
  ctx.font = `500 ${compact ? 8 : 10}px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = rolledBack ? C.coral : '#e6c29b';
  const statusMsg = !clicked
    ? '点击收藏 → 立即点亮'
    : !settled
      ? '等待回复 · 星已提前亮起 ★'
      : isFailCycle
        ? '失败恢复 · 自动回退未收藏 ☆'
        : '确认成功 · 状态已同步 ✓';
  ctx.fillText(statusMsg, pad + 10, barY + barH / 2);

  if (!compact && !state.isCleanThumb) {
    drawBadge(
      ctx,
      !settled ? '0ms UI update · awaiting server' : isFailCycle ? '500 ERR → rolled back ☆' : '200 OK · optimistic confirmed ✓',
      w,
      h,
      true
    );
  }
}

// ============================================================================
// 5. IDEMPOTENCY — 3 duplicate retries with Key: k_89 -> dedup gate -> charge ONCE
// ============================================================================
function drawIdempotency(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(167, 139, 250, 0.10)', 0.50, 0.45);

  const dur = 5.0;
  const phase = state.pointer.inside
    ? clamp(state.pointer.x, 0.02, 0.98)
    : ((t + 1.55) % dur) / dur; // at t=1.2 => ~0.55 (Req #1 done, Retry #2 hitting dedup gate!)

  const pad = compact ? 10 : 20;
  const cy = compact ? h * 0.47 : h * 0.46;

  const gateW = compact ? 64 : 94;
  const gateH = compact ? 74 : 98;
  const gateX = w * 0.48 - gateW / 2;
  const gateY = cy - gateH / 2;

  const ledW = compact ? 70 : 108;
  const ledH = compact ? 74 : 98;
  const ledX = w - pad - ledW;
  const ledY = cy - ledH / 2;

  const srcX = pad + (compact ? 10 : 14);

  // Horizontal rail: Client -> Gate -> Ledger
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(srcX, cy);
  ctx.lineTo(ledX, cy);
  ctx.stroke();

  // 3 requests: #1 executes, #2 & #3 deduplicated at gate
  const reqs = [
    { id: '#1', start: 0.02, hitGate: 0.24, hitLedger: 0.40, isDup: false, laneY: cy - (compact ? 22 : 28) },
    { id: '#2', start: 0.32, hitGate: 0.54, hitLedger: 0.70, isDup: true, laneY: cy },
    { id: '#3', start: 0.58, hitGate: 0.80, hitLedger: 0.95, isDup: true, laneY: cy + (compact ? 22 : 28) },
  ];

  let charged = false;
  let dedupCount = 0;
  let gateFlash = 0;

  // Draw request lanes & animated packets
  reqs.forEach((rq) => {
    // Faint lane line from left to gate
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(srcX, rq.laneY);
    ctx.lineTo(gateX, rq.laneY);
    ctx.stroke();

    if (!rq.isDup && phase >= rq.hitLedger) charged = true;
    if (rq.isDup && phase >= rq.hitGate) dedupCount++;

    if (phase >= rq.start) {
      if (!rq.isDup) {
        // Req #1 passes through gate into Ledger
        if (phase < rq.hitLedger) {
          const p = (phase - rq.start) / (rq.hitLedger - rq.start);
          const px = lerp(srcX, ledX, easeInOutCubic(p));
          const py = lerp(rq.laneY, cy, smoothstep(0.45, 0.75, p));
          drawPacketPill(ctx, px, py, 'k_89', C.emerald, compact);
        }
      } else {
        // Retries #2 & #3 approach gate, then bounce with DEDUP badge
        if (phase < rq.hitGate) {
          const p = (phase - rq.start) / (rq.hitGate - rq.start);
          const px = lerp(srcX, gateX - 6, easeOutCubic(p));
          drawPacketPill(ctx, px, rq.laneY, 'k_89', C.violet, compact);
        } else {
          const dt = phase - rq.hitGate;
          if (dt < 0.22) {
            gateFlash = Math.max(gateFlash, 1 - dt / 0.22);
            const bounceX = gateX - 8 - easeOutCubic(dt / 0.22) * (compact ? 26 : 42);
            const alpha = 1 - smoothstep(0.08, 0.22, dt);
            ctx.save();
            ctx.globalAlpha = alpha;
            drawPacketPill(ctx, bounceX, rq.laneY, 'CACHED', C.cyan, compact);
            ctx.restore();
          }
        }
      }
    }
  });

  // Center: Deduplication Gate
  ctx.save();
  if (gateFlash > 0.05) {
    ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
    ctx.shadowBlur = 14 * gateFlash;
  }
  drawPill(
    ctx,
    gateX,
    gateY,
    gateW,
    gateH,
    10,
    'rgba(22, 31, 29, 0.96)',
    gateFlash > 0.05 ? C.cyan : 'rgba(167, 139, 250, 0.45)',
    1.6
  );
  ctx.restore();

  ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
  ctx.fillStyle = C.violet;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('DEDUP GATE', gateX + gateW / 2, gateY + (compact ? 7 : 10));

  // Key table row inside gate
  const hasKey = phase >= 0.24;
  drawPill(
    ctx,
    gateX + (compact ? 5 : 8),
    gateY + (compact ? 24 : 32),
    gateW - (compact ? 10 : 16),
    compact ? 22 : 28,
    5,
    hasKey ? 'rgba(167, 139, 250, 0.16)' : 'rgba(255,255,255,0.04)',
    hasKey ? 'rgba(167, 139, 250, 0.5)' : C.borderSoft,
    1
  );
  ctx.font = `600 ${compact ? 7.5 : 9}px ${MONO}`;
  ctx.fillStyle = hasKey ? '#ddd6fe' : C.muted;
  ctx.textBaseline = 'middle';
  ctx.fillText(hasKey ? 'k_89 ✓' : 'empty', gateX + gateW / 2, gateY + (compact ? 35 : 46));

  ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = dedupCount > 0 ? C.cyan : C.muted;
  ctx.fillText(`skip: ${dedupCount}×`, gateX + gateW / 2, gateY + gateH - (compact ? 12 : 16));

  // Right: Ledger / charge() Card
  const chargePulse = charged ? Math.exp(-Math.max(0, phase - 0.40) * 10) : 0;
  ctx.save();
  if (chargePulse > 0.02) {
    ctx.shadowColor = 'rgba(52, 211, 153, 0.55)';
    ctx.shadowBlur = 16;
  }
  drawPill(
    ctx,
    ledX,
    ledY,
    ledW,
    ledH,
    10,
    'rgba(20, 29, 27, 0.96)',
    charged ? 'rgba(52, 211, 153, 0.55)' : C.border,
    1.5
  );
  ctx.restore();

  ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
  ctx.fillStyle = C.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('charge()', ledX + ledW / 2, ledY + (compact ? 7 : 10));

  ctx.font = `700 ${compact ? 14 : 20}px ${MONO}`;
  ctx.fillStyle = charged ? C.emerald : C.text;
  ctx.textBaseline = 'middle';
  ctx.fillText(charged ? '-$10' : '$0', ledX + ledW / 2, ledY + ledH * 0.48);

  // Struck-through -$30 showing duplicate charges prevented
  ctx.font = `600 ${compact ? 7.5 : 9.5}px ${MONO}`;
  ctx.fillStyle = 'rgba(251, 113, 133, 0.65)';
  const badText = 'never -$30';
  const badY = ledY + ledH - (compact ? 13 : 17);
  ctx.fillText(badText, ledX + ledW / 2, badY);

  // Header label top-left
  ctx.font = `600 ${compact ? 7.5 : 9.5}px ${MONO}`;
  ctx.fillStyle = C.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('3× RETRIES · Idempotency-Key: k_89', pad, compact ? 7 : 10);

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, `Key: k_89 · ${charged ? 'exec 1× (-$10)' : 'pending'} · dedup ${dedupCount}×`, w, h, true);
  }
}

function drawPacketPill(ctx, cx, cy, label, color, compact) {
  const pw = compact ? 34 : 46;
  const ph = compact ? 14 : 18;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  drawPill(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2, 'rgba(17, 22, 21, 0.92)', color, 1.4);
  ctx.font = `700 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 0.5);
  ctx.restore();
}

// ============================================================================
// 6. DEBOUNCE & THROTTLE — 3-track oscilloscope: Raw Burst vs Debounce vs Throttle
// ============================================================================
function drawDebounceThrottle(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(56, 189, 248, 0.08)', 0.5, 0.5);

  const dur = 4.6;
  const playX = state.pointer.inside
    ? clamp((state.pointer.x - 0.18) / 0.78, 0.02, 0.99)
    : ((t + 1.8) % dur) / dur; // at t=1.2 => ~0.65 (mid-timeline, both results clearly visible!)

  const pad = compact ? 10 : 18;
  const labelW = compact ? 54 : 84;
  const trackX = pad + labelW;
  const trackW = w - trackX - pad;

  const lanes = [
    { name: 'INPUT', sub: 'burst', y: h * 0.22, col: C.muted },
    { name: 'DEBOUNCE', sub: 'wait 180ms', y: h * 0.49, col: C.emerald },
    { name: 'THROTTLE', sub: 'every 200ms', y: h * 0.76, col: C.cyan },
  ];

  // Normalized event times (0..1)
  const rawEvents = [0.06, 0.11, 0.16, 0.21, 0.26, 0.31, 0.36, 0.62, 0.67, 0.72, 0.77];
  const debounceWait = 0.13;
  // Debounce fires only after quiet window following burst 1 (0.36 + 0.13 = 0.49) and burst 2 (0.77 + 0.13 = 0.90)
  const debounceFires = [0.49, 0.90];
  // Throttle fires at leading edge + every 0.15 interval during bursts
  const throttleFires = [0.06, 0.21, 0.36, 0.62, 0.77];

  const laneH = compact ? 24 : 32;

  lanes.forEach((ln) => {
    // Lane label
    ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
    ctx.fillStyle = ln.col === C.muted ? C.text : ln.col;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(ln.name, pad, ln.y - (compact ? 4 : 6));

    ctx.font = `500 ${compact ? 6.5 : 8}px ${MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(ln.sub, pad, ln.y + (compact ? 6 : 8));

    // Track rail background
    drawPill(ctx, trackX, ln.y - laneH / 2, trackW, laneH, 6, 'rgba(20, 27, 25, 0.85)', C.borderSoft, 1);

    // Center baseline
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(trackX + 6, ln.y);
    ctx.lineTo(trackX + trackW - 6, ln.y);
    ctx.stroke();
  });

  // Draw Debounce quiet-window waiting bars
  const waitWindows = [
    { start: 0.36, end: 0.49 },
    { start: 0.77, end: 0.90 },
  ];
  waitWindows.forEach((win) => {
    if (playX > win.start) {
      const x1 = trackX + win.start * trackW;
      const x2 = trackX + Math.min(playX, win.end) * trackW;
      drawPill(ctx, x1, lanes[1].y - 5, Math.max(2, x2 - x1), 10, 3, 'rgba(52, 211, 153, 0.16)', 'rgba(52, 211, 153, 0.35)', 1);
    }
  });

  // Draw Throttle cooldown brackets
  throttleFires.forEach((tf) => {
    if (playX > tf) {
      const x1 = trackX + tf * trackW;
      const x2 = trackX + Math.min(playX, tf + 0.14) * trackW;
      drawPill(ctx, x1, lanes[2].y - 4, Math.max(2, x2 - x1), 8, 2, 'rgba(56, 189, 248, 0.13)', null);
    }
  });

  // Draw Raw Input spikes
  rawEvents.forEach((ev) => {
    const x = trackX + ev * trackW;
    const active = playX >= ev;
    ctx.strokeStyle = active ? 'rgba(243, 241, 234, 0.85)' : 'rgba(243, 241, 234, 0.16)';
    ctx.lineWidth = compact ? 1.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(x, lanes[0].y - laneH * 0.34);
    ctx.lineTo(x, lanes[0].y + laneH * 0.34);
    ctx.stroke();
  });

  // Draw Debounce output pulses
  let debCount = 0;
  debounceFires.forEach((ev) => {
    const x = trackX + ev * trackW;
    const active = playX >= ev;
    if (active) debCount++;
    const recent = active ? Math.exp(-(playX - ev) * 14) : 0;
    ctx.save();
    if (active) {
      ctx.shadowColor = C.emerald;
      ctx.shadowBlur = 8 + recent * 10;
    }
    ctx.beginPath();
    ctx.arc(x, lanes[1].y, (compact ? 4 : 5.5) + recent * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = active ? C.emerald : 'rgba(52, 211, 153, 0.18)';
    ctx.fill();
    ctx.restore();
  });

  // Draw Throttle output ticks
  let thrCount = 0;
  throttleFires.forEach((ev) => {
    const x = trackX + ev * trackW;
    const active = playX >= ev;
    if (active) thrCount++;
    const recent = active ? Math.exp(-(playX - ev) * 14) : 0;
    ctx.save();
    if (active) {
      ctx.shadowColor = C.cyan;
      ctx.shadowBlur = 8 + recent * 8;
    }
    ctx.beginPath();
    ctx.arc(x, lanes[2].y, (compact ? 3.8 : 5) + recent * 2, 0, Math.PI * 2);
    ctx.fillStyle = active ? C.cyan : 'rgba(56, 189, 248, 0.18)';
    ctx.fill();
    ctx.restore();
  });

  // Vertical glowing playhead
  const phX = trackX + playX * trackW;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(phX, lanes[0].y - laneH / 2 - 4);
  ctx.lineTo(phX, lanes[2].y + laneH / 2 + 4);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(phX, lanes[0].y - laneH / 2 - 4, 3, 0, Math.PI * 2);
  ctx.fillStyle = C.amber;
  ctx.fill();

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, `Debounce: ${debCount} call | Throttle: ${thrCount} ticks`, w, h, true);
  }
}

// ============================================================================
// 7. FINITE STATE MACHINE — 4-node directed graph with glowing guarded token
// ============================================================================
function drawFSM(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(167, 139, 250, 0.09)', 0.5, 0.45);

  const cx = w * 0.5;
  const cy = compact ? h * 0.49 : h * 0.46;
  const dx = compact ? w * 0.29 : w * 0.27;
  const dy = compact ? h * 0.25 : h * 0.24;

  const nodes = {
    IDLE: { x: cx - dx, y: cy, col: C.violet, label: 'IDLE' },
    LOADING: { x: cx, y: cy - dy, col: C.amber, label: 'LOADING' },
    READY: { x: cx + dx, y: cy, col: C.emerald, label: 'READY' },
    ERROR: { x: cx, y: cy + dy, col: C.coral, label: 'ERROR' },
  };

  const edges = [
    { from: 'IDLE', to: 'LOADING', label: 'fetch', curve: -24, lx: -10, ly: -8 },
    { from: 'LOADING', to: 'READY', label: 'ok', curve: -24, lx: 10, ly: -8 },
    { from: 'LOADING', to: 'ERROR', label: 'fail', curve: 34, lx: 14, ly: 0 },
    { from: 'ERROR', to: 'LOADING', label: 'retry', curve: -34, lx: -16, ly: 0 },
    { from: 'READY', to: 'IDLE', label: 'reset', curve: 18, lx: 0, ly: 10 },
  ];

  // Deterministic state tour: IDLE -> LOADING -> READY -> IDLE -> LOADING -> ERROR -> LOADING
  const tour = [
    { from: 'IDLE', to: 'LOADING', edgeIdx: 0 },
    { from: 'LOADING', to: 'READY', edgeIdx: 1 },
    { from: 'READY', to: 'IDLE', edgeIdx: 4 },
    { from: 'IDLE', to: 'LOADING', edgeIdx: 0 },
    { from: 'LOADING', to: 'ERROR', edgeIdx: 2 },
    { from: 'ERROR', to: 'LOADING', edgeIdx: 3 },
  ];

  const stepDur = 1.15;
  const totalDur = tour.length * stepDur;
  const lt = state.pointer.inside ? state.pointer.x * totalDur : (t + 0.6) % totalDur;
  // At t=1.2 => lt=1.8 => step 1 (LOADING -> READY, mid-flight!)
  const stepIdx = Math.floor(lt / stepDur) % tour.length;
  const stepP = (lt % stepDur) / stepDur;
  const curStep = tour[stepIdx];

  // 0..0.35 dwell on `from`, 0.35..0.90 glide along edge, 0.90..1.0 settle on `to`
  const moveT = easeInOutCubic(clamp((stepP - 0.30) / 0.58));
  const activeStateName = moveT < 0.5 ? curStep.from : curStep.to;

  const nw = compact ? 58 : 78;
  const nh = compact ? 24 : 30;

  function evalEdge(e, u) {
    const a = nodes[e.from];
    const b = nodes[e.to];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len = Math.hypot(vx, vy) || 1;
    const nx = -vy / len;
    const ny = vx / len;
    const cpx = mx + nx * e.curve * (compact ? 0.72 : 1);
    const cpy = my + ny * e.curve * (compact ? 0.72 : 1);
    const inv = 1 - u;
    const x = inv * inv * a.x + 2 * inv * u * cpx + u * u * b.x;
    const y = inv * inv * a.y + 2 * inv * u * cpy + u * u * b.y;
    return { x, y, cpx, cpy };
  }

  // Draw all directed edges
  edges.forEach((e, idx) => {
    const isAct = idx === curStep.edgeIdx && stepP >= 0.25;
    const a = nodes[e.from];
    const b = nodes[e.to];
    const mid = evalEdge(e, 0.5);

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mid.cpx, mid.cpy, b.x, b.y);
    ctx.strokeStyle = isAct ? nodes[e.to].col : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = isAct ? 2.2 : 1.2;
    ctx.stroke();

    // Arrowhead at u=0.68
    const p1 = evalEdge(e, 0.64);
    const p2 = evalEdge(e, 0.70);
    const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    drawArrowHead(ctx, p2.x, p2.y, ang, compact ? 5 : 6.5, isAct ? nodes[e.to].col : 'rgba(255,255,255,0.28)');

    if (!compact) {
      const tx = mid.x + (e.lx || 0);
      const ty = mid.y + (e.ly || 0);
      ctx.font = `600 8.5px ${MONO}`;
      const tw = ctx.measureText(e.label).width;
      roundRect(ctx, tx - tw / 2 - 4, ty - 6, tw + 8, 12, 3);
      ctx.fillStyle = 'rgba(13, 18, 17, 0.86)';
      ctx.fill();
      ctx.fillStyle = isAct ? C.text : C.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(e.label, tx, ty + 0.5);
    }
  });

  // Glowing state token gliding ONLY along the active edge (fades cleanly at node borders so labels stay 100% legible)
  const activeEdge = edges[curStep.edgeIdx];
  const tokAlpha = smoothstep(0.08, 0.22, moveT) * (1 - smoothstep(0.78, 0.92, moveT));
  if (tokAlpha > 0.02) {
    const tok = evalEdge(activeEdge, moveT);
    const tokCol = nodes[curStep.to].col;
    ctx.save();
    ctx.globalAlpha = tokAlpha;
    ctx.shadowColor = tokCol;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(tok.x, tok.y, compact ? 3.8 : 5.0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = tokCol;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Draw 4 state nodes (always on top of edge/token so state labels remain crisp)
  Object.values(nodes).forEach((nd) => {
    const isCurrent = nd.label === activeStateName;
    ctx.save();
    if (isCurrent) {
      ctx.shadowColor = nd.col;
      ctx.shadowBlur = 14;
    }
    drawPill(
      ctx,
      nd.x - nw / 2,
      nd.y - nh / 2,
      nw,
      nh,
      nh / 2,
      isCurrent ? 'rgba(26, 36, 33, 0.98)' : 'rgba(19, 25, 24, 0.94)',
      isCurrent ? nd.col : C.border,
      isCurrent ? 2 : 1
    );
    ctx.restore();

    ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
    ctx.fillStyle = isCurrent ? nd.col : 'rgba(243, 241, 234, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nd.label, nd.x, nd.y + 0.5);
  });

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, `FSM · ${curStep.from} → ${curStep.to} (${activeEdge.label})`, w, h, true);
  }
}

// ============================================================================
// 8. BACKPRESSURE — Fast Producer -> Bounded Queue [■■■□] -> PAUSE ◀── signal
// ============================================================================
function drawBackpressure(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(251, 113, 133, 0.08)', 0.5, 0.45);

  const dur = 5.2;
  const phase = state.pointer.inside
    ? clamp(state.pointer.x, 0.02, 0.98)
    : ((t + 1.45) % dur) / dur; // at t=1.2 => ~0.51 (Queue 4/4 FULL, PAUSE ◀── glowing!)

  // Queue fill level over cycle:
  // 0.00..0.40: fills 1 -> 2 -> 3 -> 4 (fast producer)
  // 0.40..0.72: FULL (4/4) -> PAUSE ◀── backpressure signal active! Producer throttled, consumer drains 4 -> 3 -> 2
  // 0.72..1.00: RESUME -> fills 2 -> 1 -> 2
  let fillFloat;
  let paused = false;
  if (phase < 0.38) {
    fillFloat = lerp(1.0, 4.0, easeOutCubic(phase / 0.38));
  } else if (phase < 0.66) {
    paused = true;
    fillFloat = lerp(4.0, 2.0, smoothstep(0.46, 0.66, phase));
  } else {
    fillFloat = lerp(2.0, 1.0, smoothstep(0.66, 0.95, phase));
  }
  const filledSlots = Math.min(4, Math.max(1, Math.round(fillFloat)));

  const pad = compact ? 10 : 20;
  const cy = compact ? h * 0.54 : h * 0.52;
  const nodeW = compact ? 58 : 86;
  const nodeH = compact ? 48 : 64;
  const qW = compact ? 76 : 114;
  const qH = compact ? 48 : 64;

  const prodX = pad;
  const qX = w * 0.5 - qW / 2;
  const consX = w - pad - nodeW;

  // Forward conduits
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(prodX + nodeW, cy);
  ctx.lineTo(qX, cy);
  ctx.moveTo(qX + qW, cy);
  ctx.lineTo(consX, cy);
  ctx.stroke();

  // Animated forward packets (fast on left unless paused, steady slow on right)
  if (!paused) {
    for (let i = 0; i < 2; i++) {
      const u = ((t * 2.2 + i * 0.5) % 1);
      const px = lerp(prodX + nodeW + 4, qX - 4, u);
      ctx.beginPath();
      ctx.arc(px, cy, compact ? 3 : 4, 0, Math.PI * 2);
      ctx.fillStyle = C.cyan;
      ctx.fill();
    }
  }
  {
    const u = (t * 0.95) % 1;
    const px = lerp(qX + qW + 4, consX - 4, u);
    ctx.beginPath();
    ctx.arc(px, cy, compact ? 3 : 4, 0, Math.PI * 2);
    ctx.fillStyle = C.emerald;
    ctx.fill();
  }

  // Top Backpressure Feedback Conduit (Queue -> Producer)
  const bpY = cy - qH / 2 - (compact ? 18 : 26);
  const bpStartX = qX + qW * 0.35;
  const bpEndX = prodX + nodeW * 0.55;

  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = paused ? C.coral : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = paused ? 2 : 1.2;
  ctx.beginPath();
  ctx.moveTo(bpStartX, cy - qH / 2);
  ctx.lineTo(bpStartX, bpY);
  ctx.lineTo(bpEndX, bpY);
  ctx.lineTo(bpEndX, cy - nodeH / 2 - 2);
  ctx.stroke();
  ctx.restore();

  if (paused) {
    drawArrowHead(ctx, bpEndX, cy - nodeH / 2 - 1, Math.PI / 2, compact ? 5.5 : 7, C.coral);
    // Glowing signal pulse travelling right-to-left along top bar
    const su = (t * 2.4) % 1;
    const sx = lerp(bpStartX, bpEndX, su);
    ctx.save();
    ctx.shadowColor = C.coral;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(sx, bpY, compact ? 3.2 : 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fecdd3';
    ctx.fill();
    ctx.restore();

    ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
    ctx.fillStyle = C.coral;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('◀── PAUSE (BACKPRESSURE)', (bpStartX + bpEndX) / 2 + (compact ? 14 : 18), bpY - 4);
  } else {
    ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('feedback channel', (bpStartX + bpEndX) / 2 + (compact ? 10 : 14), bpY - 4);
  }

  // Producer Node
  drawPill(
    ctx,
    prodX,
    cy - nodeH / 2,
    nodeW,
    nodeH,
    8,
    'rgba(21, 29, 27, 0.95)',
    paused ? C.amber : C.cyan,
    1.5
  );
  ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
  ctx.fillStyle = C.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PRODUCER', prodX + nodeW / 2, cy - (compact ? 7 : 10));
  ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = paused ? C.amber : C.cyan;
  ctx.fillText(paused ? 'PAUSED' : '1000/s', prodX + nodeW / 2, cy + (compact ? 9 : 12));

  // Center: Bounded Queue [■ ■ ■ □]
  drawPill(
    ctx,
    qX,
    cy - qH / 2,
    qW,
    qH,
    8,
    'rgba(21, 29, 27, 0.96)',
    filledSlots >= 4 ? C.coral : filledSlots === 3 ? C.amber : C.border,
    1.6
  );
  ctx.font = `700 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = filledSlots >= 4 ? C.coral : C.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`QUEUE ${filledSlots}/4`, qX + qW / 2, cy - qH / 2 + (compact ? 5 : 7));

  const slotGap = compact ? 4 : 6;
  const slotPad = compact ? 7 : 10;
  const slotW = (qW - slotPad * 2 - slotGap * 3) / 4;
  const slotH = compact ? 18 : 24;
  const slotY = cy - qH / 2 + (compact ? 21 : 28);

  for (let i = 0; i < 4; i++) {
    const sx = qX + slotPad + i * (slotW + slotGap);
    const isFilled = i < filledSlots;
    const slotCol = filledSlots >= 4 ? C.coral : filledSlots === 3 ? C.amber : C.cyan;
    drawPill(
      ctx,
      sx,
      slotY,
      slotW,
      slotH,
      3,
      isFilled ? slotCol : 'rgba(255,255,255,0.06)',
      isFilled ? null : C.borderSoft,
      1
    );
  }

  // Consumer Node
  drawPill(ctx, consX, cy - nodeH / 2, nodeW, nodeH, 8, 'rgba(21, 29, 27, 0.95)', C.emerald, 1.5);
  ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
  ctx.fillStyle = C.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CONSUMER', consX + nodeW / 2, cy - (compact ? 7 : 10));
  ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = C.emerald;
  ctx.fillText('200/s · OK', consX + nodeW / 2, cy + (compact ? 9 : 12));

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, `Queue ${filledSlots}/4 · ${paused ? 'PAUSE' : 'steady flow'}`, w, h, true);
  }
}

// ============================================================================
// 9. ATOMIC WRITE — write(state.tmp) [100%] -> atomic rename() -> state.json
// ============================================================================
function drawAtomicWrite(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(52, 211, 153, 0.09)', 0.55, 0.45);

  const dur = 4.6;
  const phase = state.pointer.inside
    ? clamp(state.pointer.x, 0.02, 0.98)
    : ((t + 1.75) % dur) / dur; // at t=1.2 => ~0.64 (atomic rename() snap firing!)

  // 0.00..0.52: write(state.tmp) 0% -> 100% + fsync
  // 0.52..0.72: single atomic rename() pointer swap!
  // 0.72..1.00: state.json now v2 (clean valid JSON)
  const writeP = clamp(phase / 0.50);
  const swapped = phase >= 0.58;
  const swapFlash = swapped ? Math.exp(-(phase - 0.58) * 11) : 0;

  const pad = compact ? 10 : Math.min(20, Math.round(w * 0.045));
  const cardW = compact ? w * 0.38 : w * 0.355;
  const cardH = compact ? 68 : 88;
  const topY = compact ? 18 : 26;

  const tmpX = pad;
  const dstX = w - pad - cardW;
  const midY = topY + cardH / 2;

  // Left Card: state.tmp (staging write buffer)
  drawPill(
    ctx,
    tmpX,
    topY,
    cardW,
    cardH,
    9,
    'rgba(21, 29, 27, 0.94)',
    writeP >= 1 ? C.emerald : C.amber,
    1.4
  );

  ctx.font = `700 ${compact ? 8 : 10}px ${MONO}`;
  ctx.fillStyle = writeP >= 1 ? C.emerald : C.amber;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('state.tmp', tmpX + (compact ? 8 : 12), topY + (compact ? 7 : 10));

  ctx.font = `600 ${compact ? 7.5 : 9}px ${MONO}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(
    writeP >= 1 ? '100% · fsync ✓' : `writing ${Math.round(writeP * 100)}%`,
    tmpX + (compact ? 8 : 12),
    topY + (compact ? 22 : 28)
  );

  // Progress bar inside state.tmp
  const pbX = tmpX + (compact ? 8 : 12);
  const pbW = cardW - (compact ? 16 : 24);
  const pbY = topY + (compact ? 39 : 49);
  drawPill(ctx, pbX, pbY, pbW, compact ? 7 : 9, 4, 'rgba(255,255,255,0.08)', null);
  if (writeP > 0.01) {
    drawPill(ctx, pbX, pbY, Math.max(6, pbW * writeP), compact ? 7 : 9, 4, writeP >= 1 ? C.emerald : C.amber, null);
  }

  ctx.font = `500 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = 'rgba(243, 241, 234, 0.65)';
  ctx.fillText('inode #43 (v2)', pbX, pbY + (compact ? 13 : 18));

  // Center: Atomic rename() Arrow
  const arrX1 = tmpX + cardW + 4;
  const arrX2 = dstX - 4;
  const arrActive = phase >= 0.50;
  ctx.strokeStyle = arrActive ? C.emerald : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = arrActive ? 2.4 : 1.4;
  ctx.beginPath();
  ctx.moveTo(arrX1, midY);
  ctx.lineTo(arrX2 - 4, midY);
  ctx.stroke();
  drawArrowHead(ctx, arrX2, midY, 0, compact ? 6 : 8, arrActive ? C.emerald : 'rgba(255,255,255,0.25)');

  const gapW = Math.max(24, arrX2 - arrX1 - 4);
  ctx.font = `700 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = arrActive ? C.emerald : C.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('rename()', (arrX1 + arrX2) / 2, midY - 6, gapW);

  if (!compact) {
    ctx.font = `600 7.5px ${MONO}`;
    ctx.fillStyle = arrActive ? '#a7f3d0' : C.muted;
    ctx.textBaseline = 'top';
    ctx.fillText(gapW < 56 ? 'atomic op' : '1 atomic op', (arrX1 + arrX2) / 2, midY + 6, gapW);
  }

  // Right Card: state.json (live pointer target)
  ctx.save();
  if (swapFlash > 0.02) {
    ctx.shadowColor = 'rgba(52, 211, 153, 0.65)';
    ctx.shadowBlur = 18 * swapFlash;
  }
  drawPill(
    ctx,
    dstX,
    topY,
    cardW,
    cardH,
    9,
    'rgba(21, 29, 27, 0.96)',
    swapped ? C.emerald : C.cyan,
    swapped ? 1.8 : 1.4
  );
  ctx.restore();

  ctx.font = `700 ${compact ? 8 : 10}px ${MONO}`;
  ctx.fillStyle = swapped ? C.emerald : C.cyan;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('state.json', dstX + (compact ? 8 : 12), topY + (compact ? 7 : 10));

  ctx.font = `700 ${compact ? 10 : 13}px ${MONO}`;
  ctx.fillStyle = C.text;
  ctx.fillText(swapped ? '{ ver: 2 }' : '{ ver: 1 }', dstX + (compact ? 8 : 12), topY + (compact ? 25 : 32));

  ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = C.emerald;
  ctx.fillText(swapped ? 'inode #43 · VALID ✓' : 'inode #42 · VALID ✓', dstX + (compact ? 8 : 12), topY + cardH - (compact ? 17 : 21));

  // Bottom Reader Bar: continuously reads valid JSON, never corrupt
  const rdY = compact ? h * 0.74 : h * 0.72;
  const rdH = compact ? 22 : 28;
  drawPill(ctx, pad, rdY, w - pad * 2, rdH, 6, 'rgba(18, 25, 23, 0.90)', C.borderSoft, 1);

  ctx.font = `600 ${compact ? 7.5 : 9.5}px ${MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('READER →', pad + 10, rdY + rdH / 2);

  ctx.fillStyle = C.emerald;
  ctx.textAlign = 'right';
  ctx.fillText(
    swapped ? 'reads v2 · 0% corrupt ✓' : 'reads v1 · 0% corrupt ✓',
    w - pad - 10,
    rdY + rdH / 2
  );

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, swapped ? 'atomic rename() · inode #42 → #43' : 'staging write(state.tmp)...', w, h, true);
  }
}

// ============================================================================
// 10. UNIDIRECTIONAL ISOLATION — 3 concentric rings: Outer->Inner ✓ | Reverse ✕
// ============================================================================
function drawUnidirectionalIsolation(ctx, w, h, t, state) {
  const compact = w < 300 || h < 180;
  drawStage(ctx, w, h, 'rgba(56, 189, 248, 0.09)', 0.44, 0.50);

  const cx = compact ? w * 0.44 : w * 0.42;
  const cy = compact ? h * 0.50 : h * 0.48;
  const maxR = Math.min(w * 0.34, h * 0.41);

  const rings = [
    { r: maxR, label: 'R3 UI', col: C.cyan, fill: 'rgba(56, 189, 248, 0.08)' },
    { r: maxR * 0.67, label: 'R2 Domain', col: C.violet, fill: 'rgba(167, 139, 250, 0.10)' },
    { r: maxR * 0.36, label: 'R1 Core', col: C.emerald, fill: 'rgba(52, 211, 153, 0.16)' },
  ];

  // Draw 3 concentric rings
  rings.forEach((rg) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rg.r, 0, Math.PI * 2);
    ctx.fillStyle = rg.fill;
    ctx.fill();
    ctx.strokeStyle = rg.col;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });

  // Ring labels at top of each ring
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${compact ? 7 : 8.5}px ${MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText('R3 UI', cx, cy - maxR * 0.84);
  ctx.fillStyle = C.violet;
  ctx.fillText('R2 Domain', cx, cy - maxR * 0.52);
  ctx.fillStyle = '#d1fae5';
  ctx.fillText('R1 Core', cx, cy + 0.5);

  // LEFT SIDE: Allowed inward dependency flow (R3 -> R2 -> R1 ✓)
  const inStartX = cx - maxR * 0.94;
  const inEndX = cx - maxR * 0.38;
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(inStartX, cy);
  ctx.lineTo(inEndX, cy);
  ctx.stroke();
  drawArrowHead(ctx, inEndX + 2, cy, 0, compact ? 5.5 : 7, C.emerald);

  // Animated inward particles
  for (let i = 0; i < 2; i++) {
    const u = (t * 0.75 + i * 0.5) % 1;
    const px = lerp(inStartX, inEndX, u);
    ctx.save();
    ctx.shadowColor = C.emerald;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(px, cy, compact ? 2.8 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = C.emerald;
    ctx.fill();
    ctx.restore();
  }

  // RIGHT SIDE: Blocked reverse upward/outward import (R1 -> R3 ✕ BLOCKED)
  const blkCycle = ((t + 0.55) % 2.0) / 2.0; // at t=1.2 => ~0.87 (bouncing off shield!)
  const wallX = cx + maxR * 0.67;
  const revStartX = cx + maxR * 0.36;
  const hitT = blkCycle < 0.5 ? blkCycle / 0.5 : 1 - (blkCycle - 0.5) / 0.5;
  const probeX = lerp(revStartX, wallX - 4, easeOutCubic(hitT));
  const shieldFlash = Math.exp(-Math.abs(blkCycle - 0.5) * 14);

  // Blocked dashed reverse arrow
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.75)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(revStartX, cy);
  ctx.lineTo(probeX, cy);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(probeX, cy, compact ? 3 : 3.8, 0, Math.PI * 2);
  ctx.fillStyle = C.coral;
  ctx.fill();

  // Glowing firewall arc on R2 boundary
  ctx.save();
  ctx.shadowColor = C.coral;
  ctx.shadowBlur = 12 * (0.35 + shieldFlash * 0.65);
  ctx.strokeStyle = C.coral;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR * 0.67, -0.35, 0.35);
  ctx.stroke();
  ctx.restore();

  // Right-side legend pills (safe from bottom-right .visual-tabs)
  const legX = cx + maxR + (compact ? 10 : 18);
  const legW = w - legX - (compact ? 8 : 14);
  if (legW > 46) {
    // Allowed pill
    drawPill(ctx, legX, cy - (compact ? 26 : 34), legW, compact ? 20 : 26, 6, 'rgba(52, 211, 153, 0.14)', 'rgba(52, 211, 153, 0.45)', 1);
    ctx.font = `700 ${compact ? 7.5 : 9.5}px ${MONO}`;
    ctx.fillStyle = C.emerald;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓ R3→R2→R1', legX + legW / 2, cy - (compact ? 16 : 21));

    // Blocked pill
    drawPill(
      ctx,
      legX,
      cy + (compact ? 6 : 8),
      legW,
      compact ? 20 : 26,
      6,
      `rgba(251, 113, 133, ${0.14 + shieldFlash * 0.18})`,
      'rgba(251, 113, 133, 0.55)',
      1
    );
    ctx.fillStyle = C.coral;
    ctx.fillText('✕ BLOCKED', legX + legW / 2, cy + (compact ? 16 : 21));
  }

  if (!compact && !state.isCleanThumb) {
    drawBadge(ctx, 'Outer → Inner ✓ | Reverse Import ✕', w, h, true);
  }
}

export const DEMOS = {
  commit: drawCommit,
  revert: drawRevert,
  deploy: drawDeploy,
  'optimistic-ui': drawOptimisticUI,
  idempotency: drawIdempotency,
  'debounce-throttle': drawDebounceThrottle,
  'finite-state-machine': drawFSM,
  backpressure: drawBackpressure,
  'atomic-write': drawAtomicWrite,
  'unidirectional-isolation': drawUnidirectionalIsolation,
};
