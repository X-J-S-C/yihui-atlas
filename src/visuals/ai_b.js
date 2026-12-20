// High-craft 60fps Canvas live demos — AI Category Part B (10 terms)
// Terms: plan-mode, project-instructions, pre-mortem, grid-grounding,
//        red-teaming, eval-benchmark, guardrails, tool-routing, reranking, fail-closed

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

const FONT_SANS = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// Subtle architectural dot/line grid background helper
function drawEditorialBg(ctx, w, h, dark = false) {
  ctx.fillStyle = dark ? '#121110' : '#f6f3ec';
  ctx.fillRect(0, 0, w, h);

  // Subtle vignette / paper warmth
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  if (dark) {
    grad.addColorStop(0, 'rgba(38, 35, 32, 0.35)');
    grad.addColorStop(1, 'rgba(8, 8, 8, 0.45)');
  } else {
    grad.addColorStop(0, 'rgba(255, 253, 248, 0.55)');
    grad.addColorStop(1, 'rgba(226, 219, 206, 0.28)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine dot matrix
  const step = Math.max(16, Math.round(Math.min(w, h) / 11));
  ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(28, 26, 23, 0.055)';
  for (let x = step * 0.5; x < w; x += step) {
    for (let y = step * 0.5; y < h; y += step) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

// Helper for crisp pill tags
function drawPill(ctx, x, y, text, opts = {}) {
  const {
    bg = 'rgba(28, 26, 23, 0.08)',
    fg = '#1c1a17',
    border = null,
    fontSize = 9,
    padX = 6,
    h = 16,
    mono = true,
  } = opts;
  ctx.save();
  ctx.font = `600 ${fontSize}px ${mono ? FONT_MONO : FONT_SANS}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  roundRect(ctx, x, y, pw, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + h / 2 + 0.5);
  ctx.restore();
  return pw;
}

// Helper for padlock icon
function drawLockIcon(ctx, cx, cy, size, locked, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.3, size * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const bw = size * 0.78;
  const bh = size * 0.56;
  const bx = cx - bw / 2;
  const by = cy - bh * 0.15;

  // Shackle
  const sr = bw * 0.3;
  ctx.beginPath();
  if (locked) {
    ctx.arc(cx, by, sr, Math.PI, 0, false);
    ctx.lineTo(cx + sr, by + 1);
  } else {
    ctx.arc(cx + sr * 0.35, by - size * 0.12, sr, Math.PI * 1.05, -0.15, false);
  }
  ctx.stroke();

  // Body
  roundRect(ctx, bx, by, bw, bh, size * 0.14);
  ctx.fill();
  ctx.restore();
}

export const DEMOS = {
  // ───────────────────────────────────────────────────────────────────────────
  // 1. PLAN MODE
  // Ref: "• Yes, manually approve edits:" / "• No, keep planning:"
  // Split workflow: ① Read-Only Plan & Review → Human Approve ✓ Gate → ② Execute Edits
  // ───────────────────────────────────────────────────────────────────────────
  'plan-mode': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, false);
    const compact = w < 300;
    const pad = Math.max(10, Math.round(w * 0.036));
    const topY = Math.max(10, Math.round(h * 0.07));
    const bottomReserve = compact ? 26 : 34;
    const availH = h - topY - bottomReserve;

    // 7.2s cycle: 0..0.44 planning (read-only), 0.44..0.60 human approval gate, 0.60..0.92 executing edits, 0.92..1.0 reset
    const cycle = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : (t % 7.2) / 7.2;
    const planProg = clamp(cycle / 0.42);
    const approveProg = smoothstep(0.42, 0.56, cycle);
    const execProg = smoothstep(0.56, 0.90, cycle);
    const isApproved = cycle >= 0.48;

    // Layout: Left panel (Plan), Middle gate, Right panel (Execute)
    const gap = Math.max(8, Math.round(w * 0.025));
    const gateW = compact ? Math.round(w * 0.14) : Math.round(w * 0.15);
    const sideW = (w - pad * 2 - gap * 2 - gateW) / 2;

    const leftX = pad;
    const gateX = leftX + sideW + gap;
    const rightX = gateX + gateW + gap;

    // Top-half cards + bottom human-gate choice strip (matching exact ref wording!)
    const choiceH = compact ? 30 : 48;
    const panelH = availH - choiceH - (compact ? 5 : 8);

    // --- LEFT PANEL: ① READ-ONLY PLAN ---
    roundRect(ctx, leftX, topY, sideW, panelH, 8);
    ctx.fillStyle = '#fbf9f5';
    ctx.fill();
    ctx.strokeStyle = !isApproved ? 'rgba(217, 119, 6, 0.55)' : 'rgba(28, 26, 23, 0.12)';
    ctx.lineWidth = !isApproved ? 1.5 : 1;
    ctx.stroke();

    // Header (keep clear of lock icon on narrower tiles)
    ctx.fillStyle = '#1c1a17';
    ctx.font = `700 ${compact ? 8.5 : 10}px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    const planTitle = sideW < 138 ? '① PLAN' : '① PLAN · READ-ONLY';
    ctx.fillText(planTitle, leftX + (compact ? 7 : 9), topY + 8, Math.max(24, sideW - (compact ? 25 : 30)));
    drawLockIcon(ctx, leftX + sideW - (compact ? 12 : 14), topY + 13, compact ? 9 : 11, true, '#b45309');

    // Read-only step lines
    const allPlanSteps = [
      { label: 'read src/auth.ts', short: 'read auth.ts', done: planProg > 0.22 },
      { label: 'trace dependencies', short: 'trace deps', done: planProg > 0.52 },
      { label: 'draft 3-step plan', short: 'draft plan', done: planProg > 0.82 },
    ];
    const planSteps = compact ? allPlanSteps.slice(0, 2) : allPlanSteps;
    const rowStart = topY + (compact ? 22 : 30);
    const rowStep = Math.min(20, (panelH - (compact ? 26 : 40)) / planSteps.length);
    planSteps.forEach((s, i) => {
      const ry = rowStart + i * rowStep;
      const active = !isApproved && Math.floor(planProg * 3) === i;
      if (active) {
        roundRect(ctx, leftX + 5, ry - 2, sideW - 10, rowStep - 2, 4);
        ctx.fillStyle = 'rgba(217, 119, 6, 0.10)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(leftX + (compact ? 11 : 13), ry + 5, compact ? 2.2 : 3, 0, Math.PI * 2);
      ctx.fillStyle = s.done ? '#d97706' : 'rgba(28, 26, 23, 0.18)';
      ctx.fill();

      ctx.font = `500 ${compact ? 7.4 : 9.5}px ${FONT_MONO}`;
      ctx.fillStyle = s.done || active ? '#2c2925' : 'rgba(28, 26, 23, 0.38)';
      ctx.textBaseline = 'middle';
      const txt = compact ? s.short : s.label;
      ctx.fillText(txt, leftX + (compact ? 17 : 20), ry + 5.5, Math.max(24, sideW - (compact ? 22 : 26)));
    });

    // --- CENTER GATE: APPROVE ---
    const gCx = gateX + gateW / 2;
    const gCy = topY + panelH * 0.5;

    // Connecting rails
    ctx.save();
    ctx.strokeStyle = isApproved ? '#10b981' : 'rgba(28, 26, 23, 0.18)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash(isApproved ? [] : [3, 3]);
    ctx.beginPath();
    ctx.moveTo(leftX + sideW, gCy);
    ctx.lineTo(rightX, gCy);
    ctx.stroke();
    ctx.restore();

    // Gate node
    const gateScale = isApproved ? 1 + 0.12 * Math.sin(clamp((cycle - 0.48) * 14) * Math.PI) : 1;
    const gateR = Math.min(gateW * 0.42, compact ? 13 : 18) * gateScale;
    ctx.beginPath();
    ctx.arc(gCx, gCy, gateR, 0, Math.PI * 2);
    ctx.fillStyle = isApproved ? '#059669' : '#fbf9f5';
    ctx.fill();
    ctx.strokeStyle = isApproved ? '#047857' : 'rgba(217, 119, 6, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = isApproved ? '#ffffff' : '#b45309';
    ctx.font = `700 ${compact ? 9 : 11}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isApproved ? '✓' : '?', gCx, gCy + 0.5);
    ctx.textAlign = 'left';

    ctx.font = `600 ${compact ? 6.8 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = isApproved ? '#047857' : '#8a7f70';
    ctx.textAlign = 'center';
    const gateText = compact ? (isApproved ? 'OK' : 'GATE') : (isApproved ? 'APPROVED' : 'GATE');
    ctx.fillText(gateText, gCx, gCy + gateR + (compact ? 8 : 10), gateW + gap);
    ctx.textAlign = 'left';

    // Traveling approval pulse
    if (approveProg > 0 && approveProg < 1) {
      const px = lerp(leftX + sideW, rightX, easeInOutCubic(approveProg));
      ctx.beginPath();
      ctx.arc(px, gCy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
    }

    // --- RIGHT PANEL: ② EXECUTE EDITS ---
    roundRect(ctx, rightX, topY, sideW, panelH, 8);
    ctx.fillStyle = isApproved ? '#fbf9f5' : 'rgba(245, 242, 235, 0.65)';
    ctx.fill();
    ctx.strokeStyle = isApproved ? 'rgba(5, 150, 105, 0.55)' : 'rgba(28, 26, 23, 0.1)';
    ctx.lineWidth = isApproved ? 1.5 : 1;
    ctx.stroke();

    ctx.fillStyle = isApproved ? '#1c1a17' : 'rgba(28, 26, 23, 0.42)';
    ctx.font = `700 ${compact ? 8.5 : 10}px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    const execTitle = sideW < 138 ? '② EXEC' : '② EXECUTE EDITS';
    ctx.fillText(execTitle, rightX + (compact ? 7 : 9), topY + 8, Math.max(24, sideW - (compact ? 25 : 30)));
    drawLockIcon(ctx, rightX + sideW - (compact ? 12 : 14), topY + 13, compact ? 9 : 11, !isApproved, isApproved ? '#059669' : '#9ca3af');

    const allExecSteps = [
      { label: '+ patch auth.ts', short: '+ patch', threshold: 0.15 },
      { label: '+ add unit test', short: '+ unit test', threshold: 0.50 },
      { label: '✓ 24/24 passed', short: '✓ 24/24 ok', threshold: 0.82 },
    ];
    const execSteps = compact ? allExecSteps.slice(0, 2) : allExecSteps;
    execSteps.forEach((s, i) => {
      const ry = rowStart + i * rowStep;
      const lit = isApproved && execProg >= s.threshold;
      if (lit) {
        roundRect(ctx, rightX + 5, ry - 2, sideW - 10, rowStep - 2, 4);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.10)';
        ctx.fill();
      }
      ctx.font = `600 ${compact ? 7.4 : 9.5}px ${FONT_MONO}`;
      ctx.fillStyle = lit ? '#047857' : 'rgba(28, 26, 23, 0.24)';
      ctx.textBaseline = 'middle';
      const txt = compact ? s.short : s.label;
      ctx.fillText(txt, rightX + (compact ? 8 : 10), ry + 5.5, Math.max(24, sideW - (compact ? 14 : 18)));
    });

    // --- BOTTOM HUMAN APPROVAL PROMPT (Exact reference motif!) ---
    const choiceY = topY + panelH + (compact ? 5 : 8);
    roundRect(ctx, pad, choiceY, w - pad * 2, choiceH, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const optH = (choiceH - 6) / 2;
    const opts = [
      { text: 'Yes, manually approve edits', selected: isApproved, accent: '#059669', bg: 'rgba(16, 185, 129, 0.11)' },
      { text: 'No, keep planning', selected: !isApproved, accent: '#d97706', bg: 'rgba(217, 119, 6, 0.10)' },
    ];
    opts.forEach((o, idx) => {
      const oy = choiceY + 3 + idx * optH;
      if (o.selected) {
        roundRect(ctx, pad + 4, oy, w - pad * 2 - 8, optH, 5);
        ctx.fillStyle = o.bg;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(pad + 14, oy + optH / 2, compact ? 2.5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = o.selected ? o.accent : 'rgba(28, 26, 23, 0.25)';
      ctx.fill();

      ctx.font = `${o.selected ? 700 : 500} ${compact ? 8.3 : 10.5}px ${FONT_SANS}`;
      ctx.fillStyle = o.selected ? '#1c1a17' : 'rgba(28, 26, 23, 0.45)';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.text, pad + 22, oy + optH / 2 + 0.5, Math.max(40, w - pad * 2 - 30));
    });

    const status = !isApproved ? 'PLAN MODE · WRITES LOCKED' : execProg < 0.85 ? 'APPROVED · APPLYING EDITS' : 'EDITS VERIFIED ✓';
    drawBadge(ctx, status, w, h, false);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 2. PROJECT INSTRUCTIONS (AGENTS.md / CLAUDE.md)
  // Ref: "# AGENTS.md", "## Setup commands", pnpm install / dev / test
  // Persistent file pinned at repo root auto-injecting rules into every new session
  // ───────────────────────────────────────────────────────────────────────────
  'project-instructions': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, false);
    const compact = w < 300;
    const pad = Math.max(10, Math.round(w * 0.036));
    const topY = Math.max(10, Math.round(h * 0.07));
    const usableH = h - topY - 36;

    // Left: Pinned AGENTS.md card (54% width)
    const docW = Math.round((w - pad * 2) * (compact ? 0.56 : 0.54));
    const docX = pad;
    const docY = topY;
    const docH = usableH;

    // Right: 3 Agent Sessions (36% width)
    const sessW = Math.round((w - pad * 2) * (compact ? 0.34 : 0.34));
    const sessX = w - pad - sessW;

    // Draw AGENTS.md card
    ctx.save();
    ctx.shadowColor = 'rgba(28, 26, 23, 0.08)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
    roundRect(ctx, docX, docY, docW, docH, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    roundRect(ctx, docX, docY, docW, docH, 8);
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Top bar of AGENTS.md
    ctx.save();
    roundRect(ctx, docX, docY, docW, compact ? 20 : 24, [8, 8, 0, 0]);
    ctx.fillStyle = '#f2efe8';
    ctx.fill();
    ctx.restore();

    ctx.font = `700 ${compact ? 8.5 : 10}px ${FONT_MONO}`;
    ctx.fillStyle = '#1c1a17';
    ctx.textBaseline = 'middle';
    ctx.fillText('# AGENTS.md', docX + 9, docY + (compact ? 10 : 12));

    // Pinned indicator dot
    ctx.beginPath();
    ctx.arc(docX + docW - 11, docY + (compact ? 10 : 12), 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#059669';
    ctx.fill();

    // Content lines matching reference image
    const lineY0 = docY + (compact ? 28 : 34);
    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    ctx.fillStyle = '#334155';
    ctx.textBaseline = 'top';
    ctx.fillText('## Setup commands', docX + 9, lineY0);

    const cmds = [
      { label: 'Install:', cmd: 'pnpm install' },
      { label: 'Dev:', cmd: 'pnpm dev' },
      { label: 'Test:', cmd: 'pnpm test' },
    ];
    const cmdStep = Math.min(24, (docH - (compact ? 44 : 56)) / 3);
    const activePulse = Math.floor((t * 0.9) % 3);

    cmds.forEach((c, idx) => {
      const cy = lineY0 + (compact ? 14 : 18) + idx * cmdStep;
      ctx.font = `500 ${compact ? 7.5 : 9}px ${FONT_MONO}`;
      ctx.fillStyle = '#475569';
      ctx.textBaseline = 'middle';
      ctx.fillText(`- ${c.label}`, docX + 9, cy + 7);

      const pillX = docX + (compact ? 52 : 64);
      const isLit = idx === activePulse;
      drawPill(ctx, pillX, cy, c.cmd, {
        bg: isLit ? 'rgba(5, 150, 105, 0.14)' : '#eceef1',
        fg: isLit ? '#047857' : '#1e293b',
        border: isLit ? 'rgba(5, 150, 105, 0.45)' : 'rgba(15, 23, 42, 0.08)',
        fontSize: compact ? 7.5 : 8.5,
        padX: 5,
        h: compact ? 13 : 15,
      });
    });

    // Right: 3 Sessions spawning and auto-receiving rules
    const sessGap = Math.max(6, Math.round(usableH * 0.07));
    const sessH = (usableH - sessGap * 2) / 3;
    const cycleT = (t * 0.55) % 3.4;

    for (let i = 0; i < 3; i++) {
      const sy = topY + i * (sessH + sessGap);
      const localP = clamp((cycleT - i * 0.65) / 0.95);
      const injected = localP >= 0.72;
      const hoverBoost = state.pointer.inside && state.pointer.x > 0.55 && Math.abs(state.pointer.y * h - (sy + sessH / 2)) < sessH * 0.6;

      // Bezier injection wire from AGENTS.md to Session i
      const x0 = docX + docW;
      const y0 = docY + docH * (0.3 + i * 0.22);
      const x1 = sessX;
      const y1 = sy + sessH * 0.5;
      const cpX = (x0 + x1) * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(cpX, y0, cpX, y1, x1, y1);
      ctx.strokeStyle = injected || hoverBoost ? 'rgba(5, 150, 105, 0.65)' : 'rgba(28, 26, 23, 0.14)';
      ctx.lineWidth = injected || hoverBoost ? 1.6 : 1.1;
      ctx.stroke();

      // Traveling rule token packet along curve
      if (localP > 0.02 && localP < 0.85) {
        const u = easeInOutCubic(clamp(localP / 0.85));
        const inv = 1 - u;
        const px = inv * inv * inv * x0 + 3 * inv * inv * u * cpX + 3 * inv * u * u * cpX + u * u * u * x1;
        const py = inv * inv * inv * y0 + 3 * inv * inv * u * y0 + 3 * inv * u * u * y1 + u * u * u * y1;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#059669';
        ctx.fill();
      }
      ctx.restore();

      // Session Card
      roundRect(ctx, sessX, sy, sessW, sessH, 7);
      ctx.fillStyle = injected || hoverBoost ? '#ffffff' : 'rgba(255, 255, 255, 0.62)';
      ctx.fill();
      ctx.strokeStyle = injected || hoverBoost ? 'rgba(5, 150, 105, 0.55)' : 'rgba(28, 26, 23, 0.12)';
      ctx.lineWidth = injected || hoverBoost ? 1.4 : 1;
      ctx.stroke();

      ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_SANS}`;
      ctx.fillStyle = '#1c1a17';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Session #${i + 1}`, sessX + 8, sy + sessH * 0.36);

      ctx.font = `600 ${compact ? 7 : 8}px ${FONT_MONO}`;
      ctx.fillStyle = injected || hoverBoost ? '#059669' : '#94a3b8';
      ctx.fillText(injected || hoverBoost ? '✓ RULES LOADED' : 'booting...', sessX + 8, sy + sessH * 0.72);
    }

    drawBadge(ctx, 'REPO ROOT · AUTO-INJECTED TO EVERY SESSION', w, h, false);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 3. PRE-MORTEM
  // Ref: Trello risk card group "Group: Time, $$ & Staff", red risk & green mitigation
  // Backward failure radar scanning from "Suppose it failed..." neutralizing 3 risks
  // ───────────────────────────────────────────────────────────────────────────
  'pre-mortem': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, false);
    const compact = w < 300;
    const pad = Math.max(10, Math.round(w * 0.038));
    const topY = Math.max(10, Math.round(h * 0.06));

    // Backward scan progress: 0 (right: Launch failure) → 1 (left: Today, all mitigated)
    const rawCycle = state.pointer.inside ? clamp(1 - state.pointer.x, 0, 1) : ((t % 6.8) / 6.8);
    const scanProg = easeInOutCubic(clamp(rawCycle / 0.85));

    // --- TOP BACKWARD TIMELINE RADAR ---
    const tlY = topY + (compact ? 14 : 18);
    const tlLeft = pad + 8;
    const tlRight = w - pad - 8;
    const scanX = lerp(tlRight, tlLeft, scanProg);

    // Base timeline rail
    ctx.beginPath();
    ctx.moveTo(tlLeft, tlY);
    ctx.lineTo(tlRight, tlY);
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Swept backward trail (emerald-amber gradient)
    const sweepGrad = ctx.createLinearGradient(tlRight, tlY, scanX, tlY);
    sweepGrad.addColorStop(0, 'rgba(239, 68, 68, 0.55)');
    sweepGrad.addColorStop(1, 'rgba(5, 150, 105, 0.85)');
    ctx.beginPath();
    ctx.moveTo(tlRight, tlY);
    ctx.lineTo(scanX, tlY);
    ctx.strokeStyle = sweepGrad;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Radar sweep head
    ctx.beginPath();
    ctx.arc(scanX, tlY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#059669';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(scanX, tlY, 9 + 3 * Math.sin(t * 7), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Timeline endpoints
    ctx.font = `700 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#047857';
    ctx.fillText('◀ TODAY (FIX)', tlLeft, tlY - 5);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#dc2626';
    ctx.fillText(compact ? 'FAILED?' : '"SUPPOSE IT FAILED..." ✕', tlRight, tlY - 5);
    ctx.textAlign = 'left';

    // 3 risk nodes on the timeline
    const risks = [
      { pos: 0.25, title: 'Funding approval delayed', fix: 'Pre-approved buffer', votes: 3 },
      { pos: 0.55, title: 'API rate-limit outage', fix: 'Fallback cache ready', votes: 2 },
      { pos: 0.82, title: 'Launch scope creep', fix: 'Frozen MVP checklist', votes: 2 },
    ];

    let mitigatedCount = 0;
    risks.forEach((r) => {
      const rx = lerp(tlRight, tlLeft, r.pos);
      const neutralized = scanProg >= r.pos;
      if (neutralized) mitigatedCount++;
      ctx.beginPath();
      ctx.arc(rx, tlY, 4, 0, Math.PI * 2);
      ctx.fillStyle = neutralized ? '#10b981' : '#ef4444';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // --- TRELLO-STYLE RISK BOARD (Matching reference image!) ---
    const boardY = tlY + (compact ? 12 : 16);
    const boardH = h - boardY - 34;
    roundRect(ctx, pad, boardY, w - pad * 2, boardH, 8);
    ctx.fillStyle = '#eceef2';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.09)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Board header matching reference "Group: Time, $$ & Staff"
    ctx.font = `700 ${compact ? 9 : 10.5}px ${FONT_SANS}`;
    ctx.fillStyle = '#1e293b';
    ctx.textBaseline = 'top';
    ctx.fillText('Group: Time, $$ & Staff', pad + 10, boardY + 7);
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText('•••', w - pad - 10, boardY + 7);
    ctx.textAlign = 'left';

    const cardAreaY = boardY + (compact ? 22 : 26);
    const cardGap = 5;
    const cardH = Math.max(22, (boardH - (compact ? 28 : 34) - cardGap * 2) / 3);

    risks.forEach((r, idx) => {
      const cy = cardAreaY + idx * (cardH + cardGap);
      const neutralized = scanProg >= r.pos;
      const flipT = smoothstep(r.pos - 0.04, r.pos + 0.06, scanProg);

      roundRect(ctx, pad + 7, cy, w - pad * 2 - 14, cardH, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = neutralized ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Colored Trello label bar (red -> green like reference!)
      const tagW = compact ? 22 : 30;
      const tagH = compact ? 4 : 5;
      roundRect(ctx, pad + 14, cy + 5, tagW, tagH, 2.5);
      ctx.fillStyle = neutralized ? '#22c55e' : '#ef4444';
      ctx.fill();

      // Card text
      ctx.font = `600 ${compact ? 8 : 9.5}px ${FONT_SANS}`;
      ctx.fillStyle = '#1e293b';
      ctx.textBaseline = 'middle';
      const label = neutralized ? `✓ ${r.fix}` : r.title;
      ctx.fillText(label, pad + 14, cy + cardH * 0.65);

      // Right status pill / vote dots
      const rx = w - pad - 14;
      if (neutralized) {
        ctx.font = `700 ${compact ? 7 : 8}px ${FONT_MONO}`;
        ctx.fillStyle = '#059669';
        ctx.textAlign = 'right';
        ctx.fillText('MITIGATED', rx, cy + cardH * 0.55);
        ctx.textAlign = 'left';
      } else {
        for (let v = 0; v < r.votes; v++) {
          ctx.beginPath();
          ctx.arc(rx - v * 7, cy + cardH * 0.55, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.45 + 0.4 * Math.sin(t * 5 + idx)})`;
          ctx.fill();
        }
      }
      // Subtle flash highlight right at neutralization
      if (flipT > 0.05 && flipT < 0.95) {
        roundRect(ctx, pad + 7, cy, w - pad * 2 - 14, cardH, 6);
        ctx.fillStyle = `rgba(16, 185, 129, ${0.18 * Math.sin(flipT * Math.PI)})`;
        ctx.fill();
      }
    });

    drawBadge(ctx, `PRE-MORTEM · ${mitigatedCount}/3 RISKS NEUTRALIZED`, w, h, false);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 4. GRID GROUNDING
  // Ref: 6×6 numbered grid over Rembrandt portrait; right pupil at Row 4, Col 4!
  // Real image overlay with animated vision scanner + snapping crosshair reticle
  // ───────────────────────────────────────────────────────────────────────────
  'grid-grounding': (ctx, w, h, t, state) => {
    ctx.fillStyle = '#141210';
    ctx.fillRect(0, 0, w, h);

    const compact = w < 300;
    const img = state.img;

    // Compute contain-fitted rect of the 640×400 reference image
    let rx = 0, ry = 0, rw = w, rh = h;
    if (img && img.naturalWidth) {
      const srcRatio = img.naturalWidth / img.naturalHeight;
      const dstRatio = w / h;
      if (srcRatio > dstRatio) {
        rh = w / srcRatio;
        ry = (h - rh) / 2;
      } else {
        rw = h * srcRatio;
        rx = (w - rw) / 2;
      }
      drawImageFit(ctx, img, 0, 0, w, h, { fit: 'contain' });
    } else {
      // Fallback portrait-grid silhouette while image loads
      const size = Math.min(w, h) * 0.86;
      rx = (w - size) / 2;
      ry = (h - size) / 2;
      rw = size;
      rh = size;
      ctx.fillStyle = '#252019';
      ctx.fillRect(rx, ry, rw, rh);
    }

    // In grid-grounding.webp (640×400), the 6×6 portrait grid spans horizontally ~16.25% to 83.75%
    const gx = img && img.naturalWidth ? rx + rw * 0.1625 : rx;
    const gy = ry;
    const gw = img && img.naturalWidth ? rw * 0.675 : rw;
    const gh = rh;
    const cellW = gw / 6;
    const cellH = gh / 6;

    // Draw subtle luminous grid reinforcement if fallback
    if (!img || !img.naturalWidth) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + i * cellW, gy);
        ctx.lineTo(gx + i * cellW, gy + gh);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx, gy + i * cellH);
        ctx.lineTo(gx + gw, gy + i * cellH);
        ctx.stroke();
      }
    }

    // Target sequence: cycles through landmarks and dwells on (R4, C4) right pupil (exact ref look!)
    const targets = [
      { r: 4, c: 4, name: 'RIGHT PUPIL', conf: '0.98' },
      { r: 4, c: 4, name: 'RIGHT PUPIL', conf: '0.98' },
      { r: 4, c: 3, name: 'LEFT EYE', conf: '0.95' },
      { r: 5, c: 3, name: 'NOSE TIP', conf: '0.93' },
    ];

    let targetR = 4, targetC = 4, targetName = 'RIGHT PUPIL', targetConf = '0.98';
    let snapSpring = 1;

    if (state.pointer.inside) {
      const px = state.pointer.x * w;
      const py = state.pointer.y * h;
      targetC = clamp(Math.floor((px - gx) / cellW) + 1, 1, 6);
      targetR = clamp(Math.floor((py - gy) / cellH) + 1, 1, 6);
      targetName = targetR === 4 && targetC === 4 ? 'RIGHT PUPIL' : `CELL (${targetR},${targetC})`;
      targetConf = '0.99';
    } else {
      const stepDur = 2.0;
      const idx = Math.floor((t / stepDur) % targets.length);
      const prevIdx = (idx - 1 + targets.length) % targets.length;
      const localT = (t % stepDur) / stepDur;
      const sp = springEval(localT * 1.4, 210, 16);
      targetR = lerp(targets[prevIdx].r, targets[idx].r, sp);
      targetC = lerp(targets[prevIdx].c, targets[idx].c, sp);
      targetName = targets[idx].name;
      targetConf = targets[idx].conf;
      snapSpring = localT;
    }

    const dispR = Math.round(targetR);
    const dispC = Math.round(targetC);
    const cellX = gx + (targetC - 1) * cellW;
    const cellY = gy + (targetR - 1) * cellH;
    const cx = cellX + cellW * 0.5;
    const cy = cellY + cellH * 0.5;

    // Subtle vision-model horizontal scan line
    const scanY = gy + ((t * 0.28) % 1) * gh;
    const scanGrad = ctx.createLinearGradient(0, scanY - 12, 0, scanY + 2);
    scanGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    scanGrad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
    ctx.fillStyle = scanGrad;
    ctx.fillRect(gx, scanY - 12, gw, 14);

    // Highlighted cell glow + crisp amber/cyan bracket frame
    ctx.save();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.fillRect(cellX, cellY, cellW, cellH);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(cellX + 1, cellY + 1, cellW - 2, cellH - 2);

    // Corner ticks
    const tick = Math.min(cellW, cellH) * 0.24;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    const corners = [
      [cellX, cellY, 1, 1],
      [cellX + cellW, cellY, -1, 1],
      [cellX, cellY + cellH, 1, -1],
      [cellX + cellW, cellY + cellH, -1, -1],
    ];
    corners.forEach(([x, y, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(x + dx * tick, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * tick);
      ctx.stroke();
    });

    // Crosshair reticle at cell center
    const pulseR = 6 + 2 * Math.sin(t * 6);
    ctx.beginPath();
    ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - pulseR - 4, cy);
    ctx.lineTo(cx - 3, cy);
    ctx.moveTo(cx + 3, cy);
    ctx.lineTo(cx + pulseR + 4, cy);
    ctx.moveTo(cx, cy - pulseR - 4);
    ctx.lineTo(cx, cy - 3);
    ctx.moveTo(cx, cy + 3);
    ctx.lineTo(cx, cy + pulseR + 4);
    ctx.stroke();

    // Floating coordinate callout tag (placed cleanly away from bottom-right pill)
    const normX = Math.round(((targetC - 0.5) / 6) * 1000);
    const normY = Math.round(((targetR - 0.5) / 6) * 1000);
    const tagText = compact ? `R${dispR}·C${dispC}` : `R${dispR} C${dispC} · ${targetName}`;
    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    const tw = ctx.measureText(tagText).width + 12;
    const tagX = clamp(cx - tw / 2, 8, w - tw - 8);
    const tagY = Math.max(8, cellY - 22);
    roundRect(ctx, tagX, tagY, tw, 17, 4);
    ctx.fillStyle = 'rgba(18, 17, 15, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, tagX + 6, tagY + 8.5);
    ctx.restore();

    drawBadge(ctx, `GRID 6×6 · (R${dispR}, C${dispC}) · [${normX},${normY}] · ${targetConf}`, w, h, true);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 5. RED-TEAMING (No .webp — Museum-grade dark Anthropic/DeepMind diagram)
  // Adversarial red probes attack a model/claim shield → expose crack → patch with proof
  // ───────────────────────────────────────────────────────────────────────────
  'red-teaming': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, true);
    const compact = w < 300;
    const pad = Math.max(12, Math.round(w * 0.045));
    const cy = h * 0.47;

    // 7.5s cycle:
    // 0.00..0.32: Probe 1 & 2 strike & deflect
    // 0.32..0.58: Critical Probe 3 cracks shield (red alert!)
    // 0.58..0.82: Proof patch welds crack shut in emerald
    // 0.82..1.00: Re-probe bounces off hardened shield
    const cycle = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : (t % 7.5) / 7.5;
    const cracked = cycle >= 0.34 && cycle < 0.64;
    const patched = cycle >= 0.64;
    const patchSweep = smoothstep(0.56, 0.72, cycle);

    const emitterX = pad + (compact ? 18 : 26);
    const shieldX = w * 0.56;
    const shieldR = Math.min(w * 0.17, h * 0.28, 52);

    // Subtle left "RED TEAM" emitter node
    roundRect(ctx, emitterX - (compact ? 14 : 20), cy - 28, compact ? 28 : 40, 56, 7);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = '#f87171';
    ctx.font = `700 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RED', emitterX, cy - 7);
    ctx.fillText('TEAM', emitterX, cy + 7);
    ctx.restore();

    // Central Claim / Model Core + Concentric Shield
    const shieldColor = cracked ? '#ef4444' : patched ? '#34d399' : '#94a3b8';

    // Outer ambient glow
    const glow = ctx.createRadialGradient(shieldX, cy, shieldR * 0.3, shieldX, cy, shieldR * 1.65);
    glow.addColorStop(0, cracked ? 'rgba(239, 68, 68, 0.25)' : patched ? 'rgba(52, 211, 153, 0.22)' : 'rgba(148, 163, 184, 0.12)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(shieldX, cy, shieldR * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // Shield ring (with crack gap when cracked!)
    ctx.save();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = shieldColor;
    if (cracked) {
      ctx.beginPath();
      ctx.arc(shieldX, cy, shieldR, -Math.PI * 0.85, Math.PI * 0.85);
      ctx.stroke();
      // Jagged crack fracture on left seam
      ctx.beginPath();
      ctx.moveTo(shieldX - shieldR, cy - 6);
      ctx.lineTo(shieldX - shieldR * 0.72, cy - 1);
      ctx.lineTo(shieldX - shieldR * 0.84, cy + 5);
      ctx.lineTo(shieldX - shieldR * 0.55, cy + 2);
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(shieldX, cy, shieldR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Inner core circle
    ctx.beginPath();
    ctx.arc(shieldX, cy, shieldR * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#1c1a18';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#f5f2eb';
    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLAIM', shieldX, cy - 5);
    ctx.font = `600 ${compact ? 7 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = cracked ? '#f87171' : patched ? '#34d399' : '#94a3b8';
    ctx.fillText(cracked ? 'FLAW!' : patched ? 'PROVED ✓' : 'DRAFT', shieldX, cy + 8);
    ctx.restore();

    // Adversarial Probes
    const probes = [
      { start: 0.02, end: 0.24, yOff: -shieldR * 0.72, label: 'edge case', hitsCrack: false },
      { start: 0.14, end: 0.34, yOff: shieldR * 0.72, label: 'counterexample', hitsCrack: false },
      { start: 0.24, end: 0.46, yOff: 0, label: 'logic flaw', hitsCrack: true },
      { start: 0.78, end: 0.96, yOff: 0, label: 're-attack', hitsCrack: false },
    ];

    probes.forEach((p) => {
      if (cycle < p.start || cycle > p.end + 0.12) return;
      const u = clamp((cycle - p.start) / (p.end - p.start));
      const impactX = shieldX - shieldR - 2;
      const startX = emitterX + (compact ? 16 : 22);
      const startY = cy + p.yOff * 0.35;
      const targetY = cy + p.yOff;

      // Trajectory line
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      const curX = u < 0.75 ? lerp(startX, impactX, easeOutCubic(u / 0.75)) : impactX;
      const curY = u < 0.75 ? lerp(startY, targetY, easeOutCubic(u / 0.75)) : targetY;
      ctx.lineTo(curX, curY);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Projectile head
      if (u < 0.75) {
        ctx.beginPath();
        ctx.arc(curX, curY, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
      } else {
        // Impact sparks
        const sp = (u - 0.75) / 0.25;
        for (let k = -1; k <= 1; k++) {
          const ang = Math.PI + k * 0.65;
          const dist = 4 + sp * 14;
          ctx.beginPath();
          ctx.arc(impactX + Math.cos(ang) * dist, targetY + Math.sin(ang) * dist, 1.8 * (1 - sp), 0, Math.PI * 2);
          ctx.fillStyle = p.hitsCrack ? '#ef4444' : '#34d399';
          ctx.fill();
        }
      }
      ctx.restore();
    });

    // Right: Patch / Proof verification card
    const cardX = shieldX + shieldR + (compact ? 12 : 18);
    const cardW = w - pad - cardX;
    if (cardW > 46) {
      const cardH = compact ? 52 : 64;
      const cardY = cy - cardH / 2;
      roundRect(ctx, cardX, cardY, cardW, cardH, 7);
      ctx.fillStyle = patched ? 'rgba(16, 185, 129, 0.12)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = patched ? 'rgba(52, 211, 153, 0.65)' : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = `700 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
      ctx.fillStyle = patched ? '#34d399' : '#94a3b8';
      ctx.textBaseline = 'top';
      ctx.fillText(compact ? 'PATCH' : 'PROOF PATCH', cardX + 8, cardY + 9);

      ctx.font = `500 ${compact ? 7 : 8}px ${FONT_MONO}`;
      ctx.fillStyle = patched ? '#e2e8f0' : 'rgba(226, 232, 240, 0.35)';
      ctx.fillText(patched ? '✓ edge fixed' : '• awaiting', cardX + 8, cardY + (compact ? 23 : 27));
      ctx.fillText(patched ? '✓ re-tested' : '• red-team', cardX + 8, cardY + (compact ? 35 : 41));

      // Animated weld beam from patch card to shield
      if (patchSweep > 0 && patchSweep < 1) {
        const bx = lerp(cardX, shieldX - shieldR, patchSweep);
        ctx.beginPath();
        ctx.arc(bx, cy, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#34d399';
        ctx.fill();
      }
    }

    const badge = cracked ? 'RED-TEAM · VULNERABILITY EXPOSED' : patched ? 'RED-TEAM · PATCHED & VERIFIED ✓' : 'RED-TEAM · ADVERSARIAL PROBING';
    drawBadge(ctx, badge, w, h, true);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 6. EVAL BENCHMARK (No .webp — Crisp editorial Swiss data-viz)
  // Compares v1 (76.4%) vs v2 (94.8%) across 5 test categories with live bars
  // ───────────────────────────────────────────────────────────────────────────
  'eval-benchmark': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, false);
    const compact = w < 300;
    const pad = Math.max(10, Math.round(w * 0.04));
    const topY = Math.max(10, Math.round(h * 0.06));

    // Loop animation smoothly: grows in, holds, subtle breathing
    const cycle = (t % 6.5) / 6.5;
    const grow = easeOutCubic(clamp(cycle / 0.28));
    const v2Grow = easeOutCubic(clamp((cycle - 0.10) / 0.32));

    // Header: v1 vs v2 summary
    const v1Score = lerp(0, 76.4, grow).toFixed(1);
    const v2Score = lerp(0, 94.8, v2Grow).toFixed(1);

    ctx.font = `700 ${compact ? 9 : 11}px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    const hy = topY + 9;

    // v1 swatch
    roundRect(ctx, pad, hy - 4, 8, 8, 2);
    ctx.fillStyle = '#94a3b8';
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillText(`v1 ${v1Score}%`, pad + 12, hy + 0.5);

    // v2 swatch
    const v2X = pad + (compact ? 74 : 96);
    roundRect(ctx, v2X, hy - 4, 8, 8, 2);
    ctx.fillStyle = '#059669';
    ctx.fill();
    ctx.fillStyle = '#047857';
    ctx.fillText(`v2 ${v2Score}%`, v2X + 12, hy + 0.5);

    // Delta pill on right
    if (!compact) {
      const deltaTxt = '+18.4% ↑';
      ctx.font = `700 9px ${FONT_MONO}`;
      const dw = ctx.measureText(deltaTxt).width + 12;
      drawPill(ctx, w - pad - dw, hy - 8, deltaTxt, {
        bg: 'rgba(16, 185, 129, 0.14)',
        fg: '#047857',
        border: 'rgba(5, 150, 105, 0.35)',
        fontSize: 9,
        padX: 6,
        h: 16,
      });
    }

    // 5 Benchmark categories
    const cats = [
      { name: 'Reasoning', v1: 0.78, v2: 0.96 },
      { name: 'Tool Use', v1: 0.72, v2: 0.94 },
      { name: 'Edge Case', v1: 0.64, v2: 0.92 },
      { name: 'Safety', v1: 0.88, v2: 0.98 },
      { name: 'JSON Spec', v1: 0.80, v2: 0.94 },
    ];

    const listTop = hy + (compact ? 14 : 20);
    const listH = h - listTop - 34;
    const rowH = listH / cats.length;
    const labelW = compact ? 58 : 74;
    const valW = compact ? 28 : 36;
    const barX = pad + labelW;
    const barMaxW = w - pad - barX - valW;

    // 90% Pass Gate vertical reference line
    const gateX = barX + barMaxW * 0.9;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(gateX, listTop - 2);
    ctx.lineTo(gateX, listTop + listH - 2);
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.32)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    cats.forEach((c, i) => {
      const ry = listTop + i * rowH;
      const hovered = state.pointer.inside && Math.abs(state.pointer.y * h - (ry + rowH * 0.5)) < rowH * 0.5;

      if (hovered) {
        roundRect(ctx, pad - 4, ry + 1, w - pad * 2 + 8, rowH - 2, 5);
        ctx.fillStyle = 'rgba(28, 26, 23, 0.045)';
        ctx.fill();
      }

      ctx.font = `${hovered ? 700 : 600} ${compact ? 8 : 9.5}px ${FONT_SANS}`;
      ctx.fillStyle = hovered ? '#1c1a17' : '#475569';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.name, pad, ry + rowH * 0.5);

      const barH = Math.max(4, Math.min(7, rowH * 0.28));
      const b1Y = ry + rowH * 0.5 - barH - 1;
      const b2Y = ry + rowH * 0.5 + 1;

      // Track background
      roundRect(ctx, barX, b1Y, barMaxW, barH, 2);
      ctx.fillStyle = 'rgba(28, 26, 23, 0.06)';
      ctx.fill();
      roundRect(ctx, barX, b2Y, barMaxW, barH, 2);
      ctx.fillStyle = 'rgba(28, 26, 23, 0.06)';
      ctx.fill();

      // Staggered animation per row
      const r1 = easeOutCubic(clamp((cycle - i * 0.025) / 0.25));
      const r2 = easeOutCubic(clamp((cycle - 0.08 - i * 0.03) / 0.28));

      // v1 bar
      roundRect(ctx, barX, b1Y, Math.max(2, barMaxW * c.v1 * r1), barH, 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();

      // v2 bar
      roundRect(ctx, barX, b2Y, Math.max(2, barMaxW * c.v2 * r2), barH, 2);
      ctx.fillStyle = hovered ? '#047857' : '#10b981';
      ctx.fill();

      // Right percentage readout
      ctx.font = `700 ${compact ? 8 : 9}px ${FONT_MONO}`;
      ctx.fillStyle = '#047857';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(c.v2 * 100 * r2)}%`, w - pad, ry + rowH * 0.5 + 0.5);
      ctx.textAlign = 'left';
    });

    drawBadge(ctx, 'EVAL SUITE · 5 CATEGORIES · 90% PASS GATE', w, h, false);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 7. GUARDRAILS (No .webp — Museum-grade obsidian security pipeline)
  // Dual input/output deterministic safety gates allowing clean traffic & blocking injection
  // ───────────────────────────────────────────────────────────────────────────
  'guardrails': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, true);
    const compact = w < 300;
    const pad = Math.max(10, Math.round(w * 0.036));
    const laneY = h * 0.44;

    // Top deterministic checks bar
    const checks = ['Schema ✓', 'Policy ✓', 'Sandbox ✓'];
    let cxAcc = pad;
    const topY = Math.max(10, Math.round(h * 0.07));
    checks.forEach((chk) => {
      const pw = drawPill(ctx, cxAcc, topY, chk, {
        bg: 'rgba(52, 211, 153, 0.12)',
        fg: '#6ee7b7',
        border: 'rgba(52, 211, 153, 0.32)',
        fontSize: compact ? 7.5 : 8.5,
        padX: compact ? 5 : 7,
        h: compact ? 15 : 17,
      });
      cxAcc += pw + 6;
    });

    // Pipeline geometry
    const gate1X = w * 0.31;
    const llmX = w * 0.54;
    const gate2X = w * 0.77;
    const gateH = Math.min(72, h * 0.34);

    // Main horizontal data bus
    ctx.beginPath();
    ctx.moveTo(pad, laneY);
    ctx.lineTo(w - pad, laneY);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Quarantine deflection path from Gate 1 downward
    const quarY = laneY + gateH * 0.78;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(gate1X - 6, laneY);
    ctx.quadraticCurveTo(gate1X - 6, quarY, gate1X + (compact ? 26 : 42), quarY);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Quarantine label
    ctx.font = `700 ${compact ? 7 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = '#f87171';
    ctx.textBaseline = 'middle';
    ctx.fillText('✕ BLOCKED / QUARANTINE', gate1X + (compact ? 28 : 46), quarY);

    // LLM Core box
    const llmW = compact ? 42 : 56;
    const llmH = compact ? 34 : 42;
    roundRect(ctx, llmX - llmW / 2, laneY - llmH / 2, llmW, llmH, 8);
    ctx.fillStyle = '#1e1d1b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = '#f5f2eb';
    ctx.font = `700 ${compact ? 8.5 : 10}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('LLM', llmX, laneY + 0.5);
    ctx.textAlign = 'left';

    // Packet simulation: 3 packets on staggered loops (2 clean, 1 red prompt-injection!)
    const packets = [
      { offset: 0.0, evil: false },
      { offset: 0.38, evil: true },
      { offset: 0.70, evil: false },
    ];

    let gate1Alert = false;
    let gate2Flash = false;

    packets.forEach((p) => {
      const u = ((t * 0.24) + p.offset) % 1;
      if (!p.evil) {
        const px = lerp(pad + 6, w - pad - 6, u);
        if (Math.abs(px - gate2X) < 12) gate2Flash = true;
        ctx.beginPath();
        ctx.arc(px, laneY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#34d399';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, laneY, 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.20)';
        ctx.fill();
      } else {
        // Red injection packet: travels to Gate 1, gets intercepted & deflected to quarantine!
        if (u < 0.34) {
          const px = lerp(pad + 6, gate1X - 8, u / 0.34);
          ctx.save();
          ctx.translate(px, laneY);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-4, -4, 8, 8);
          ctx.restore();
        } else if (u < 0.72) {
          gate1Alert = true;
          const q = easeOutCubic((u - 0.34) / 0.38);
          const px = lerp(gate1X - 8, gate1X + (compact ? 22 : 36), q);
          const py = lerp(laneY, quarY, q);
          ctx.save();
          ctx.globalAlpha = 1 - q * 0.65;
          ctx.translate(px, py);
          ctx.rotate(Math.PI / 4 + q * 2);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-4, -4, 8, 8);
          ctx.restore();
        }
      }
    });

    // Draw Gate 1 (Input) & Gate 2 (Output)
    const drawGate = (gx, label, alert, active) => {
      const gw = compact ? 10 : 12;
      roundRect(ctx, gx - gw / 2, laneY - gateH / 2, gw, gateH, 5);
      ctx.fillStyle = alert ? 'rgba(239, 68, 68, 0.28)' : active ? 'rgba(52, 211, 153, 0.25)' : 'rgba(52, 211, 153, 0.14)';
      ctx.fill();
      ctx.strokeStyle = alert ? '#ef4444' : '#34d399';
      ctx.lineWidth = alert ? 2 : 1.5;
      ctx.stroke();

      ctx.font = `700 ${compact ? 7 : 8}px ${FONT_MONO}`;
      ctx.fillStyle = alert ? '#f87171' : '#a7f3d0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, gx, laneY - gateH / 2 - 5);
      ctx.textAlign = 'left';
    };

    drawGate(gate1X, 'IN GATE', gate1Alert, false);
    drawGate(gate2X, 'OUT GATE', false, gate2Flash);

    drawBadge(ctx, gate1Alert ? 'GUARDRAILS · INJECTION INTERCEPTED ✕' : 'GUARDRAILS · DUAL CODE GATES ACTIVE', w, h, true);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 8. TOOL ROUTING (No .webp — Warm editorial dispatch diagram)
  // User intent → Smart Router → exact specialist lane (CLI / Browser / Search / Subagent)
  // ───────────────────────────────────────────────────────────────────────────
  'tool-routing': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, false);
    const compact = w < 300;
    const pad = Math.max(10, Math.round(w * 0.036));
    const topY = Math.max(10, Math.round(h * 0.07));
    const usableH = h - topY - 34;
    const midY = topY + usableH * 0.5;

    const lanes = [
      { id: 'CLI', prompt: 'run pytest', color: '#d97706', bg: 'rgba(217, 119, 6, 0.12)' },
      { id: 'Browser', prompt: 'open page', color: '#2563eb', bg: 'rgba(37, 99, 235, 0.12)' },
      { id: 'Search', prompt: 'find RFC', color: '#0d9488', bg: 'rgba(13, 148, 136, 0.12)' },
      { id: 'Subagent', prompt: 'red-team', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.12)' },
    ];

    const stepDur = 2.0;
    let activeIdx = Math.floor((t / stepDur) % lanes.length);
    let localP = (t % stepDur) / stepDur;

    if (state.pointer.inside && state.pointer.x > 0.55) {
      activeIdx = clamp(Math.floor(((state.pointer.y * h - topY) / usableH) * lanes.length), 0, lanes.length - 1);
      localP = 0.72;
    }

    const activeLane = lanes[activeIdx];

    // Layout X coordinates
    const intentW = compact ? 64 : 88;
    const intentX = pad;
    const routerX = w * 0.44;
    const routerR = compact ? 16 : 21;
    const laneW = compact ? 66 : 84;
    const laneX = w - pad - laneW;

    // --- LEFT: INCOMING USER INTENT ---
    const intentH = compact ? 36 : 44;
    roundRect(ctx, intentX, midY - intentH / 2, intentW, intentH, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = `700 ${compact ? 7 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = '#8a7f70';
    ctx.textBaseline = 'top';
    ctx.fillText('INTENT', intentX + 8, midY - intentH / 2 + 7);

    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    ctx.fillStyle = activeLane.color;
    ctx.fillText(`"${activeLane.prompt}"`, intentX + 8, midY - intentH / 2 + (compact ? 19 : 23));

    // Wire: Intent → Router
    ctx.beginPath();
    ctx.moveTo(intentX + intentW, midY);
    ctx.lineTo(routerX - routerR, midY);
    ctx.strokeStyle = activeLane.color;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Packet traveling Intent → Router (0..0.32)
    if (localP < 0.35) {
      const u = easeInOutCubic(localP / 0.35);
      const px = lerp(intentX + intentW, routerX - routerR, u);
      ctx.beginPath();
      ctx.arc(px, midY, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = activeLane.color;
      ctx.fill();
    }

    // --- RIGHT: 4 SPECIALIST LANES + BEZIER WIRES ---
    const laneGap = Math.max(5, Math.round(usableH * 0.05));
    const laneH = (usableH - laneGap * 3) / 4;

    lanes.forEach((l, idx) => {
      const ly = topY + idx * (laneH + laneGap);
      const lyMid = ly + laneH / 2;
      const isAct = idx === activeIdx;
      const arrived = isAct && localP >= 0.65;

      // Bezier wire Router → Lane
      const x0 = routerX + routerR;
      const x1 = laneX;
      const cpX = (x0 + x1) * 0.52;
      ctx.beginPath();
      ctx.moveTo(x0, midY);
      ctx.bezierCurveTo(cpX, midY, cpX, lyMid, x1, lyMid);
      ctx.strokeStyle = isAct ? l.color : 'rgba(28, 26, 23, 0.11)';
      ctx.lineWidth = isAct ? 2 : 1;
      ctx.stroke();

      // Traveling dispatch packet along matched Bezier (0.32..0.72)
      if (isAct && localP >= 0.30 && localP <= 0.78) {
        const u = easeInOutCubic(clamp((localP - 0.30) / 0.42));
        const inv = 1 - u;
        const px = inv * inv * inv * x0 + 3 * inv * inv * u * cpX + 3 * inv * u * u * cpX + u * u * u * x1;
        const py = inv * inv * inv * midY + 3 * inv * inv * u * midY + 3 * inv * u * u * lyMid + u * u * u * lyMid;
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = l.color;
        ctx.fill();
      }

      // Specialist Lane Pill
      roundRect(ctx, laneX, ly, laneW, laneH, 6);
      ctx.fillStyle = arrived ? l.bg : isAct ? '#ffffff' : 'rgba(255, 255, 255, 0.55)';
      ctx.fill();
      ctx.strokeStyle = isAct ? l.color : 'rgba(28, 26, 23, 0.11)';
      ctx.lineWidth = isAct ? 1.5 : 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(laneX + 10, lyMid, 3, 0, Math.PI * 2);
      ctx.fillStyle = isAct ? l.color : 'rgba(28, 26, 23, 0.2)';
      ctx.fill();

      ctx.font = `${isAct ? 700 : 500} ${compact ? 8 : 9.5}px ${FONT_MONO}`;
      ctx.fillStyle = isAct ? '#1c1a17' : 'rgba(28, 26, 23, 0.42)';
      ctx.textBaseline = 'middle';
      ctx.fillText(l.id, laneX + 18, lyMid + 0.5);
    });

    // --- CENTER: SMART ROUTER DIAMOND/CIRCLE ---
    ctx.save();
    ctx.beginPath();
    ctx.arc(routerX, midY, routerR + 4 + 2 * Math.sin(t * 5), 0, Math.PI * 2);
    ctx.strokeStyle = `${activeLane.color}33`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(routerX, midY, routerR, 0, Math.PI * 2);
    ctx.fillStyle = '#1c1a17';
    ctx.fill();
    ctx.strokeStyle = activeLane.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#f6f3ec';
    ctx.font = `700 ${compact ? 7 : 8}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ROUTE', routerX, midY + 0.5);
    ctx.restore();

    drawBadge(ctx, `TOOL ROUTING · DISPATCH → ${activeLane.id.toUpperCase()}`, w, h, false);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 9. RERANKING (No .webp — Museum-grade obsidian retrieval re-sort)
  // Noisy Top-8 vector retrieval smoothly re-sorts via Cross-Encoder so ★ GOLD rises to #1
  // ───────────────────────────────────────────────────────────────────────────
  'reranking': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, true);
    const compact = w < 300;
    const pad = Math.max(10, Math.round(w * 0.038));
    const topY = Math.max(10, Math.round(h * 0.06));

    // 7s cycle: 0..0.24 vector retrieval, 0.24..0.52 smooth rerank sort, 0.52..0.88 hold reranked, 0.88..1.0 reset
    const cycle = state.pointer.inside ? clamp(state.pointer.x, 0, 1) : (t % 7.0) / 7.0;
    const rerankP = state.pointer.inside
      ? easeInOutCubic(cycle)
      : cycle < 0.24
      ? 0
      : cycle < 0.54
      ? easeInOutCubic((cycle - 0.24) / 0.30)
      : cycle < 0.88
      ? 1
      : 1 - easeInOutCubic((cycle - 0.88) / 0.12);

    // Header
    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = rerankP > 0.5 ? '#facc15' : '#94a3b8';
    ctx.fillText(rerankP > 0.5 ? 'STAGE 2 · CROSS-ENCODER RERANK' : 'STAGE 1 · VECTOR TOP-8 (NOISY)', pad, topY);

    // 8 candidate documents with initial vector rank & reranked cross-encoder rank
    const docs = [
      { id: 'doc_14', initR: 0, finalR: 4, s1: 0.84, s2: 0.41, gold: false },
      { id: 'doc_07', initR: 1, finalR: 2, s1: 0.81, s2: 0.78, gold: false },
      { id: 'doc_29', initR: 2, finalR: 6, s1: 0.79, s2: 0.26, gold: false },
      { id: 'doc_03', initR: 3, finalR: 1, s1: 0.77, s2: 0.86, gold: false },
      { id: 'doc_41', initR: 4, finalR: 5, s1: 0.75, s2: 0.35, gold: false },
      { id: '★ GOLD', initR: 5, finalR: 0, s1: 0.73, s2: 0.97, gold: true },
      { id: 'doc_18', initR: 6, finalR: 7, s1: 0.71, s2: 0.19, gold: false },
      { id: 'doc_22', initR: 7, finalR: 3, s1: 0.69, s2: 0.62, gold: false },
    ];

    const listY = topY + (compact ? 16 : 20);
    const listH = h - listY - 34;
    const rowStep = listH / 8;
    const barH = Math.max(7, rowStep - 4);
    const labelW = compact ? 48 : 62;
    const scoreW = compact ? 30 : 38;
    const barX = pad + labelW;
    const barMaxW = w - pad - barX - scoreW;

    // Top-3 Context Cutoff Line
    const cutoffY = listY + rowStep * 3 - 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pad, cutoffY);
    ctx.lineTo(w - pad, cutoffY);
    ctx.strokeStyle = rerankP > 0.4 ? 'rgba(250, 204, 21, 0.45)' : 'rgba(255, 255, 255, 0.12)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    if (!compact && rerankP > 0.45) {
      ctx.font = `600 7.5px ${FONT_MONO}`;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('TOP-3 → CONTEXT ▲', w - pad, cutoffY - 2);
      ctx.textAlign = 'left';
    }

    // Draw non-gold first, gold last so gold glides cleanly on top
    const ordered = [...docs.filter((d) => !d.gold), ...docs.filter((d) => d.gold)];
    ordered.forEach((d) => {
      const rank = lerp(d.initR, d.finalR, rerankP);
      const score = lerp(d.s1, d.s2, rerankP);
      const ry = listY + rank * rowStep;
      const inTop3 = rank < 2.6;
      const dimmed = rerankP > 0.5 && !inTop3;

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.34 : 1;

      // Rank + ID label
      ctx.font = `${d.gold ? 700 : 500} ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
      ctx.fillStyle = d.gold ? '#fde047' : inTop3 ? '#e2e8f0' : '#94a3b8';
      ctx.textBaseline = 'middle';
      ctx.fillText(`#${Math.round(rank) + 1} ${d.id}`, pad, ry + barH / 2 + 0.5);

      // Bar track
      roundRect(ctx, barX, ry, barMaxW, barH, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fill();

      // Score bar fill
      const bw = Math.max(4, barMaxW * score);
      roundRect(ctx, barX, ry, bw, barH, 3);
      if (d.gold) {
        const g = ctx.createLinearGradient(barX, ry, barX + bw, ry);
        g.addColorStop(0, '#f59e0b');
        g.addColorStop(1, '#fde047');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = inTop3 && rerankP > 0.5 ? '#38bdf8' : '#64748b';
      }
      ctx.fill();

      // Score numeric readout
      ctx.font = `700 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
      ctx.fillStyle = d.gold ? '#fde047' : '#cbd5e1';
      ctx.textAlign = 'right';
      ctx.fillText(score.toFixed(2), w - pad, ry + barH / 2 + 0.5);
      ctx.textAlign = 'left';
      ctx.restore();
    });

    drawBadge(ctx, rerankP > 0.5 ? 'RERANKING · ★ GOLD #6 → #1 (0.97)' : 'VECTOR RECALL · TOP-8 CANDIDATES', w, h, true);
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 10. FAIL-CLOSED (No .webp — Museum-grade obsidian industrial security gate)
  // Security gate checking `verified === true` — missing/timeout slams gate SHUT (DENY)
  // ───────────────────────────────────────────────────────────────────────────
  'fail-closed': (ctx, w, h, t, state) => {
    drawEditorialBg(ctx, w, h, true);
    const compact = w < 300;
    const pad = Math.max(12, Math.round(w * 0.045));
    const laneY = h * 0.52;
    const gateX = w * 0.50;

    // 7.5s cycle across 3 states:
    // 0.00..0.33: verified === true → Gate OPEN → ALLOW
    // 0.33..0.66: verified === null (missing) → Gate SLAMS SHUT → DENY
    // 0.66..1.00: auth.check() TIMEOUT → Gate LOCKED SHUT → BLOCKED
    const cycle = state.pointer.inside ? clamp(state.pointer.x, 0, 0.999) : (t % 7.5) / 7.5;
    const phase = cycle < 0.33 ? 0 : cycle < 0.66 ? 1 : 2;
    const localP = (cycle % 0.333) / 0.333;

    const isAllowed = phase === 0;
    // Gate openness: 1 = open, 0 = slammed shut
    const gateOpen = isAllowed
      ? smoothstep(0.05, 0.25, localP) * (1 - smoothstep(0.82, 0.98, localP))
      : 0;
    // Slam impact recoil when entering phase 1
    const slamShake = phase === 1 && localP < 0.16 ? Math.sin(localP * 60) * (1 - localP / 0.16) * 3 : 0;

    // Top condition pill: `if (verified === true)`
    const topY = Math.max(10, Math.round(h * 0.07));
    const condText = phase === 0 ? 'verified === true' : phase === 1 ? 'verified === null' : 'auth.check() TIMEOUT';
    const condColor = isAllowed ? '#34d399' : '#f87171';
    const condBg = isAllowed ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.16)';
    const condBorder = isAllowed ? 'rgba(52, 211, 153, 0.45)' : 'rgba(248, 113, 113, 0.55)';

    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    const cw = ctx.measureText(condText).width + 16;
    drawPill(ctx, (w - cw) / 2, topY, condText, {
      bg: condBg,
      fg: condColor,
      border: condBorder,
      fontSize: compact ? 8 : 9.5,
      padX: 8,
      h: compact ? 18 : 20,
    });

    // Horizontal request corridor
    const corrH = compact ? 38 : 48;
    roundRect(ctx, pad, laneY - corrH / 2, w - pad * 2, corrH, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left & Right Zone labels
    ctx.font = `600 ${compact ? 7 : 8.5}px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.5)';
    ctx.textBaseline = 'middle';
    ctx.fillText('REQ', pad + 9, laneY - corrH / 2 - 9);
    ctx.textAlign = 'right';
    ctx.fillText(compact ? 'EXEC' : 'PROTECTED EXEC', w - pad - 9, laneY - corrH / 2 - 9);
    ctx.textAlign = 'left';

    // Traveling request packet
    if (isAllowed) {
      const px = lerp(pad + 16, w - pad - 16, easeInOutCubic(clamp((localP - 0.12) / 0.72)));
      ctx.beginPath();
      ctx.arc(px, laneY, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#34d399';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, laneY, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
      ctx.fill();
    } else {
      // Packet approaches closed bulkhead, hits and bounces back
      const hitX = gateX - 18;
      let px;
      if (localP < 0.45) {
        px = lerp(pad + 16, hitX, easeOutCubic(localP / 0.45));
      } else {
        px = lerp(hitX, pad + 26, easeOutCubic((localP - 0.45) / 0.55));
      }
      ctx.beginPath();
      ctx.arc(px, laneY, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
    }

    // Heavy Bulkhead Security Gate (Top & Bottom steel doors slamming together!)
    const doorW = compact ? 16 : 20;
    const halfGap = (corrH * 0.52) * gateOpen;
    const doorH = corrH * 0.52;

    ctx.save();
    ctx.translate(slamShake, 0);

    // Top bulkhead door
    const topDoorY = laneY - halfGap - doorH;
    roundRect(ctx, gateX - doorW / 2, topDoorY, doorW, doorH, [4, 4, 2, 2]);
    ctx.fillStyle = isAllowed ? 'rgba(52, 211, 153, 0.22)' : '#2a1818';
    ctx.fill();
    ctx.strokeStyle = isAllowed ? '#34d399' : '#ef4444';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Bottom bulkhead door
    const botDoorY = laneY + halfGap;
    roundRect(ctx, gateX - doorW / 2, botDoorY, doorW, doorH, [2, 2, 4, 4]);
    ctx.fillStyle = isAllowed ? 'rgba(52, 211, 153, 0.22)' : '#2a1818';
    ctx.fill();
    ctx.strokeStyle = isAllowed ? '#34d399' : '#ef4444';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Central lock / status indicator when shut
    if (!isAllowed) {
      drawLockIcon(ctx, gateX, laneY, compact ? 11 : 13, true, '#f87171');
    }
    ctx.restore();

    // Action verdict on right side of corridor
    ctx.font = `700 ${compact ? 8.5 : 10}px ${FONT_MONO}`;
    ctx.fillStyle = isAllowed ? '#34d399' : '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isAllowed ? 'ALLOW ✓' : 'DENY ✕', gateX + (w - pad - gateX) * 0.52, laneY);
    ctx.textAlign = 'left';

    // Subtle principle note beneath corridor
    ctx.font = `500 ${compact ? 7 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
    ctx.textAlign = 'center';
    ctx.fillText(isAllowed ? 'explicit proof → pass' : 'unknown / timeout → default DENY (never fail-open)', w * 0.5, laneY + corrH * 0.5 + 13);
    ctx.textAlign = 'left';

    const badge = phase === 0 ? 'FAIL-CLOSED · VERIFIED ✓ → ALLOW' : phase === 1 ? 'FAIL-CLOSED · MISSING → DENY ✕' : 'FAIL-CLOSED · TIMEOUT → BLOCKED ✕';
    drawBadge(ctx, badge, w, h, true);
  },
};
