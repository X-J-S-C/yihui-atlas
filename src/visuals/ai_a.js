// 60fps Editorial Canvas Live Demos — AI Part A (10 terms)
// Crisp Anthropic / DeepMind diagram aesthetics, 1-to-1 with each term's reference image & look.
// Terms: ablation, context-window, context-engineering, system-prompt, few-shot-examples,
//        structured-output, hallucination, agent, skill, mcp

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

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const PAL = {
  bg: '#faf8f4',
  bgWarm: '#f4f0e8',
  card: '#ffffff',
  ink: '#1c1a17',
  muted: '#6e675d',
  faint: 'rgba(28, 26, 23, 0.10)',
  hairline: 'rgba(28, 26, 23, 0.14)',
  coral: '#d97757',
  coralFill: '#f7dfd4',
  coralSoft: '#fdf2ec',
  amber: '#c87d1a',
  amberFill: '#f9e7c2',
  sage: '#2d7a52',
  sageFill: '#d9f0e2',
  sageSoft: '#edf8f1',
  blue: '#2766a8',
  blueFill: '#d8e8fa',
  blueSoft: '#eef5fd',
  purple: '#6756a3',
  purpleFill: '#eae5fa',
  purpleSoft: '#f4f1fc',
  red: '#c53030',
  redFill: '#fde4e4',
};

function drawPaperBg(ctx, w, h, dotted = true) {
  ctx.fillStyle = PAL.bg;
  ctx.fillRect(0, 0, w, h);
  if (dotted && w >= 200) {
    ctx.fillStyle = 'rgba(28, 26, 23, 0.055)';
    const step = w < 300 ? 16 : 20;
    for (let x = step * 0.6; x < w; x += step) {
      for (let y = step * 0.6; y < h; y += step) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

function drawArrowHead(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.52);
  ctx.lineTo(-size * 0.78, 0);
  ctx.lineTo(-size, size * 0.52);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawPulseDot(ctx, x, y, r, color) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
  ctx.fillStyle = color + '28';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// 1. ABLATION — Transformer Table 3 live ablation & BLEU delta bars
// Ref: Table 3 (base=25.8, A:h=1 -> 24.9, B:dk=16 -> 25.1, C:N=2 -> 23.7,
//               D:P_drop=0.0 -> 24.6, E:learned pos -> 25.7)
// Look: "D 组首行关掉随机失活，得分降到 24.6。"
// ============================================================================
function drawAblation(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 10 : 16;
  const topY = compact ? 10 : 14;

  const rows = [
    { id: 'base', label: 'base (all on)', param: 'P_drop=0.1, N=6', bleu: 25.8, delta: 0.0, critical: false },
    { id: '(A)', label: 'h = 1 head', param: 'multi-head off', bleu: 24.9, delta: -0.9, critical: false },
    { id: '(B)', label: 'd_k = 16', param: 'key dim halved', bleu: 25.1, delta: -0.7, critical: false },
    { id: '(C)', label: 'N = 2 layers', param: 'depth cut 6→2', bleu: 23.7, delta: -2.1, critical: true },
    { id: '(D)', label: 'P_drop = 0.0', param: 'dropout OFF', bleu: 24.6, delta: -1.2, critical: true },
    { id: '(E)', label: 'learned pos', param: 'sinusoids off', bleu: 25.7, delta: -0.1, critical: false },
  ];

  // Cycle through rows 1..5, lingering slightly longer on (D) and (C)
  let activeIdx;
  if (state.pointer.inside) {
    const relY = clamp((state.pointer.y - 0.16) / 0.68, 0, 0.999);
    activeIdx = Math.floor(relY * rows.length);
  } else {
    // Sequence: 0(brief) -> 1 -> 2 -> 3 -> 4(linger) -> 5
    const seq = [4, 1, 2, 3, 4, 5];
    const stepDur = 1.9;
    activeIdx = seq[Math.floor(t / stepDur) % seq.length];
  }
  const activeRow = rows[activeIdx];

  // Header
  ctx.fillStyle = PAL.ink;
  ctx.font = `700 ${compact ? 10 : 11.5}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillText(compact ? 'Transformer Table 3 · Ablation' : 'Table 3 · Transformer Ablation (EN→DE)', padX, topY);

  ctx.fillStyle = PAL.muted;
  ctx.font = `600 ${compact ? 8.5 : 9.5}px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText('BLEU (dev)', w - padX, topY + 1);
  ctx.textAlign = 'left';

  // Table layout
  const tableTop = topY + (compact ? 17 : 22);
  const availH = h - tableTop - (compact ? 28 : 34);
  const rowH = Math.min(compact ? 19 : 27, availH / rows.length);

  const toggleX = padX + (compact ? 22 : 30);
  const labelX = toggleX + (compact ? 22 : 30);
  const barStartX = w * (compact ? 0.56 : 0.50);
  const barMaxW = w - barStartX - padX - (compact ? 28 : 40);

  // Scale: 22.5 .. 26.2 BLEU
  const minB = 22.8, maxB = 26.1;
  const bleuToX = (b) => barStartX + clamp((b - minB) / (maxB - minB), 0, 1) * barMaxW;
  const baseLineX = bleuToX(25.8);

  // Subtle vertical baseline guide
  ctx.save();
  ctx.strokeStyle = 'rgba(45, 122, 82, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(baseLineX, tableTop - 2);
  ctx.lineTo(baseLineX, tableTop + rows.length * rowH + 2);
  ctx.stroke();
  ctx.restore();

  rows.forEach((r, i) => {
    const ry = tableTop + i * rowH;
    const isAct = i === activeIdx;
    const isBase = i === 0;

    // Row highlight
    if (isAct) {
      roundRect(ctx, padX - 4, ry + 1, w - padX * 2 + 8, rowH - 2, 6);
      ctx.fillStyle = r.critical ? 'rgba(197, 48, 48, 0.09)' : (isBase ? 'rgba(45, 122, 82, 0.08)' : 'rgba(217, 119, 87, 0.09)');
      ctx.fill();
      ctx.strokeStyle = r.critical ? 'rgba(197, 48, 48, 0.32)' : 'rgba(217, 119, 87, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (i > 0) {
      ctx.fillStyle = 'rgba(28, 26, 23, 0.05)';
      ctx.fillRect(padX, ry, w - padX * 2, 0.75);
    }

    const cy = ry + rowH / 2;

    // Group ID
    ctx.font = `${isAct ? 700 : 600} ${compact ? 8.5 : 9.5}px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? (r.critical ? PAL.red : PAL.ink) : PAL.muted;
    ctx.textBaseline = 'middle';
    ctx.fillText(r.id, padX, cy);

    // Mini toggle pill (ON for base, OFF when ablated)
    const tw = compact ? 16 : 22;
    const th = compact ? 9 : 11;
    const isOff = !isBase && isAct;
    roundRect(ctx, toggleX, cy - th / 2, tw, th, th / 2);
    ctx.fillStyle = isBase ? PAL.sage : (isOff ? PAL.red : 'rgba(28, 26, 23, 0.16)');
    ctx.fill();
    const knobR = th * 0.36;
    const knobX = isOff ? toggleX + th * 0.5 : toggleX + tw - th * 0.5;
    ctx.beginPath();
    ctx.arc(knobX, cy, knobR, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Component label
    ctx.font = `${isAct ? 700 : 500} ${compact ? 8.5 : 10}px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? PAL.ink : '#4a453e';
    ctx.fillText(r.label, labelX, cy);

    // Animated BLEU bar
    const pulse = isAct ? 0.5 + 0.5 * Math.sin(t * 5) : 0;
    const targetX = bleuToX(r.bleu);
    const bh = compact ? 6 : 8;

    // Track
    roundRect(ctx, barStartX, cy - bh / 2, barMaxW, bh, bh / 2);
    ctx.fillStyle = 'rgba(28, 26, 23, 0.06)';
    ctx.fill();

    // Fill bar
    const fillW = Math.max(4, targetX - barStartX);
    roundRect(ctx, barStartX, cy - bh / 2, fillW, bh, bh / 2);
    if (isBase) {
      ctx.fillStyle = PAL.sage;
    } else if (isAct && r.critical) {
      ctx.fillStyle = PAL.red;
    } else if (isAct) {
      ctx.fillStyle = PAL.coral;
    } else {
      ctx.fillStyle = r.critical ? 'rgba(197, 48, 48, 0.45)' : 'rgba(28, 26, 23, 0.24)';
    }
    ctx.fill();

    // Red drop gap indicator from targetX to baseLineX when ablated
    if (!isBase && targetX < baseLineX - 1) {
      ctx.fillStyle = isAct ? `rgba(197, 48, 48, ${0.22 + pulse * 0.16})` : 'rgba(197, 48, 48, 0.10)';
      ctx.fillRect(targetX, cy - bh / 2, baseLineX - targetX, bh);
    }

    // BLEU value
    ctx.font = `${isAct ? 700 : 600} ${compact ? 8.5 : 10}px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? (r.critical ? PAL.red : PAL.ink) : PAL.muted;
    ctx.textAlign = 'right';
    ctx.fillText(r.bleu.toFixed(1), w - padX, cy);
    ctx.textAlign = 'left';
  });

  const deltaTxt = activeRow.delta === 0 ? 'baseline' : `${activeRow.delta.toFixed(1)} BLEU`;
  drawBadge(ctx, `${activeRow.id} ${activeRow.label} · ${activeRow.bleu.toFixed(1)} (${deltaTxt})`, w, h, false);
}

// ============================================================================
// 2. CONTEXT WINDOW — Anthropic 3-Turn Growing Context + Scissor Ceiling
// Ref: Turn 1 -> Turn 2 -> Turn 3 stacked Input/Output blocks, 0 tokens top,
//      Context window dashed scissor line at bottom clipping Turn 3 Output
// Look: "从左到右看，上一轮的回答进入了下一轮的输入。"
// ============================================================================
function drawContextWindow(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, false);
  const compact = w < 300;
  const padX = compact ? 10 : 16;

  // Cycle progress 0..1 across 3 turns (starts with Turn 1 already active for rich initial contrast)
  const cycleDur = 7.5;
  const rawP = state.pointer.inside ? state.pointer.x : (((t + 2.4) % cycleDur) / cycleDur);

  const topLineY = compact ? 20 : 28;
  const clipLineY = h - (compact ? 34 : 44);

  // Top dashed line: 0 tokens
  ctx.save();
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(padX + (compact ? 32 : 48), topLineY);
  ctx.lineTo(w - padX, topLineY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = PAL.muted;
  ctx.font = `600 ${compact ? 7.5 : 9}px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('0 tok', padX, topLineY);

  // Three columns geometry
  const leftMargin = padX + (compact ? 38 : 56);
  const usableW = w - leftMargin - padX;
  const colGap = compact ? 12 : 22;
  const colW = (usableW - colGap * 2) / 3;
  const cols = [0, 1, 2].map((i) => leftMargin + i * (colW + colGap));

  // Turn visibility & growth
  const t1In = smoothstep(0.0, 0.12, rawP);
  const t1Out = smoothstep(0.12, 0.24, rawP);
  const arrow12 = smoothstep(0.24, 0.34, rawP);
  const t2In = smoothstep(0.30, 0.44, rawP);
  const t2Out = smoothstep(0.44, 0.56, rawP);
  const arrow23 = smoothstep(0.56, 0.66, rawP);
  const t3In = smoothstep(0.62, 0.78, rawP);
  const t3Out = smoothstep(0.78, 0.92, rawP);

  const unitH = (clipLineY - topLineY - 8) / 7.2;
  const blkPad = compact ? 3 : 5;
  const innerPad = compact ? 3 : 4;

  function drawBlockStack(cx, startY, blocks, alpha, bgColor, label) {
    if (alpha <= 0.01) return 0;
    const totalH = blocks.reduce((acc, b) => acc + b.h, 0) + (blocks.length - 1) * innerPad + blkPad * 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(ctx, cx, startY, colW, totalH, 6);
    ctx.fillStyle = bgColor;
    ctx.fill();

    let y = startY + blkPad;
    const railW = compact ? 10 : 14;
    blocks.forEach((b) => {
      const bx = cx + railW;
      const bw = colW - railW - blkPad;
      roundRect(ctx, bx, y, bw, b.h, 4);
      ctx.fillStyle = b.type === 'user' ? '#e59d78' : '#c4c3bb';
      ctx.fill();
      if (!compact || b.h >= 12) {
        ctx.fillStyle = '#23201c';
        ctx.font = `600 ${compact ? 7 : 8.5}px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.type === 'user' ? 'User' : 'Reply', bx + bw / 2, y + b.h / 2);
      }
      y += b.h + innerPad;
    });

    // Vertical rail label ("In" / "Out")
    ctx.save();
    ctx.translate(cx + railW * 0.52, startY + totalH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#3a352e';
    ctx.font = `700 ${compact ? 6.5 : 8}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();

    ctx.restore();
    return totalH;
  }

  // Column titles
  ['Turn 1', 'Turn 2', 'Turn 3'].forEach((title, i) => {
    const active = (i === 0 && t1In > 0.1) || (i === 1 && t2In > 0.1) || (i === 2 && t3In > 0.1);
    ctx.fillStyle = active ? PAL.ink : 'rgba(28, 26, 23, 0.35)';
    ctx.font = `700 ${compact ? 8.5 : 10}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(title, cols[i] + colW / 2, topLineY - 5);
  });
  ctx.textAlign = 'left';

  const y0 = topLineY + 5;

  // Turn 1
  const h1In = drawBlockStack(cols[0], y0, [{ type: 'user', h: unitH * 0.9 }], t1In, '#f8e6c2', 'In');
  const h1Out = drawBlockStack(cols[0], y0 + h1In + 4, [{ type: 'reply', h: unitH * 1.15 }], t1Out, '#e8e7e2', 'Out');

  // Turn 2
  const h2In = drawBlockStack(
    cols[1],
    y0,
    [
      { type: 'user', h: unitH * 0.9 },
      { type: 'reply', h: unitH * 1.15 },
      { type: 'user', h: unitH * 0.95 },
    ],
    t2In,
    '#f8e6c2',
    'In'
  );
  const h2Out = drawBlockStack(cols[1], y0 + h2In + 4, [{ type: 'reply', h: unitH * 1.55 }], t2Out, '#e8e7e2', 'Out');

  // Turn 3 (Input fills almost to ceiling, Output crosses scissor line!)
  const h3In = drawBlockStack(
    cols[2],
    y0,
    [
      { type: 'user', h: unitH * 0.85 },
      { type: 'reply', h: unitH * 1.05 },
      { type: 'user', h: unitH * 0.85 },
      { type: 'reply', h: unitH * 1.45 },
      { type: 'user', h: unitH * 0.85 },
    ],
    t3In,
    '#f8e6c2',
    'In'
  );

  // Turn 3 Output (clipped visually below scissor line)
  if (t3Out > 0.01) {
    const outY = y0 + h3In + 4;
    drawBlockStack(cols[2], outY, [{ type: 'reply', h: unitH * 1.25 }], t3Out * 0.45, '#e8e7e2', 'Out');
    // Subtle translucent mask below clip line
    ctx.fillStyle = 'rgba(250, 248, 244, 0.62)';
    ctx.fillRect(cols[2] - 2, clipLineY, colW + 4, h - clipLineY);
  }

  // Carry-over brackets & animated arrows (Turn 1 -> Turn 2, Turn 2 -> Turn 3)
  function drawCarryArrow(xFrom, hTotal, xTo, prog) {
    if (prog <= 0.02) return;
    const midY = y0 + hTotal * 0.5;
    const bx = xFrom + 3;
    ctx.save();
    ctx.globalAlpha = prog;
    ctx.strokeStyle = PAL.coral;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx, y0 + 4);
    ctx.lineTo(bx + 4, y0 + 4);
    ctx.lineTo(bx + 4, y0 + hTotal - 4);
    ctx.lineTo(bx, y0 + hTotal - 4);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(bx + 4, midY);
    ctx.lineTo(xTo - 4, midY);
    ctx.stroke();
    drawArrowHead(ctx, xTo - 2, midY, 0, 5.5, PAL.coral);

    if (prog > 0.1 && prog < 0.98) {
      drawPulseDot(ctx, lerp(bx + 4, xTo - 4, prog), midY, 2.5, PAL.coral);
    }
    ctx.restore();
  }

  drawCarryArrow(cols[0] + colW, h1In + h1Out + 4, cols[1], arrow12);
  drawCarryArrow(cols[1] + colW, h2In + h2Out + 4, cols[2], arrow23);

  // Bottom Context Window Scissor Line
  const clipped = t3Out > 0.35;
  ctx.save();
  ctx.strokeStyle = clipped ? PAL.red : 'rgba(28, 26, 23, 0.38)';
  ctx.lineWidth = clipped ? 1.5 : 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(leftMargin - 6, clipLineY);
  ctx.lineTo(w - padX, clipLineY);
  ctx.stroke();
  ctx.restore();

  // Scissor glyph + label
  ctx.fillStyle = clipped ? PAL.red : PAL.ink;
  ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(compact ? 'Limit' : 'Window', padX, clipLineY - 5);
  ctx.fillStyle = PAL.muted;
  ctx.font = `600 ${compact ? 7 : 8.5}px ${FONT_MONO}`;
  ctx.fillText('200k tok', padX, clipLineY + 6);

  const tokCount = Math.round(lerp(18, 208, rawP));
  const status = tokCount > 200 ? 'CLIPPED' : `Turn ${rawP < 0.32 ? 1 : rawP < 0.64 ? 2 : 3}`;
  drawBadge(ctx, `${tokCount}k / 200k · ${status}`, w, h, false);
}

// ============================================================================
// 3. CONTEXT ENGINEERING — Anthropic Pool -> Curation -> Window -> Model
// Ref: Left "Possible context" dashed box (Docs, Tools, Memory, Instructions),
//      "Curation ->", Middle "Context window" curated stack, Right 3x3 NN -> Reply/Tool
// Look: "右侧先挑资料，再把选中的部分送进窗口。"
// ============================================================================
function drawContextEngineering(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 8 : 14;
  const topY = compact ? 10 : 14;

  // Title
  ctx.fillStyle = PAL.ink;
  ctx.font = `700 ${compact ? 9.5 : 11.5}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillText('Context engineering for agents', padX, topY);

  const boxTop = topY + (compact ? 22 : 28);
  const boxH = h - boxTop - (compact ? 30 : 36);

  const leftW = w * (compact ? 0.33 : 0.32);
  const midX = padX + leftW + (compact ? 22 : 36);
  const midW = w * (compact ? 0.32 : 0.30);
  const rightX = midX + midW + (compact ? 14 : 24);

  // Sub-headers
  ctx.fillStyle = PAL.muted;
  ctx.font = `600 ${compact ? 7.5 : 9}px ${FONT_SANS}`;
  ctx.fillText(compact ? 'Possible context' : 'Possible context pool', padX, boxTop - 12);
  ctx.fillText('Context window', midX, boxTop - 12);

  // Dashed containers
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.22)';
  ctx.lineWidth = 1;
  roundRect(ctx, padX, boxTop, leftW, boxH, 8);
  ctx.fillStyle = 'rgba(244, 240, 232, 0.65)';
  ctx.fill();
  ctx.stroke();

  roundRect(ctx, midX, boxTop, midW, boxH, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const cycle = state.pointer.inside ? state.pointer.x : ((t * 0.22) % 1);

  // Candidate items in left pool (some selected, some dimmed as noise)
  const pool = [
    { label: 'Doc', col: 0, row: 0, w: 0.45, color: PAL.sage, fill: PAL.sageFill, keep: true, slot: 1 },
    { label: 'Doc', col: 0.5, row: 0, w: 0.45, color: PAL.sage, fill: PAL.sageFill, keep: false },
    { label: 'Tool', col: 0, row: 1, w: 0.30, color: PAL.amber, fill: PAL.amberFill, keep: true, slot: 3 },
    { label: 'Tool', col: 0.34, row: 1, w: 0.30, color: PAL.amber, fill: PAL.amberFill, keep: false },
    { label: 'Tool', col: 0.68, row: 1, w: 0.30, color: PAL.amber, fill: PAL.amberFill, keep: false },
    { label: 'Memory', col: 0, row: 2, w: 0.54, color: PAL.purple, fill: PAL.purpleFill, keep: true, slot: 2 },
    { label: 'Doc', col: 0.58, row: 2, w: 0.40, color: PAL.sage, fill: PAL.sageFill, keep: true, slot: 1 },
    { label: 'Instructions', col: 0, row: 3, w: 0.98, color: PAL.blue, fill: PAL.blueFill, keep: true, slot: 0 },
    { label: 'Old logs', col: 0, row: 4, w: 0.52, color: PAL.muted, fill: '#eae6de', keep: false },
    { label: 'Tool', col: 0.56, row: 4, w: 0.42, color: PAL.amber, fill: PAL.amberFill, keep: false },
  ];

  const innerPad = compact ? 5 : 7;
  const pRowH = (boxH - innerPad * 2) / 5;
  const curatePhase = smoothstep(0.08, 0.52, cycle);

  pool.forEach((item) => {
    const ix = padX + innerPad + item.col * (leftW - innerPad * 2);
    const iy = boxTop + innerPad + item.row * pRowH + 1.5;
    const iw = item.w * (leftW - innerPad * 2);
    const ih = pRowH - 3.5;

    ctx.save();
    ctx.globalAlpha = item.keep ? 1 : lerp(0.85, 0.22, curatePhase);
    roundRect(ctx, ix, iy, iw, ih, 4);
    ctx.fillStyle = item.fill;
    ctx.fill();
    ctx.strokeStyle = item.keep ? item.color : 'rgba(28,26,23,0.18)';
    ctx.lineWidth = item.keep && curatePhase > 0.2 ? 1.3 : 0.8;
    ctx.stroke();

    ctx.fillStyle = item.keep ? item.color : PAL.muted;
    ctx.font = `600 ${compact ? 7 : 8.5}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, ix + iw / 2, iy + ih / 2);
    ctx.restore();
  });

  // Curation arrow between left and middle
  const arrowY = boxTop + boxH * 0.46;
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padX + leftW + 4, arrowY);
  ctx.lineTo(midX - 5, arrowY);
  ctx.stroke();
  drawArrowHead(ctx, midX - 3, arrowY, 0, 5, PAL.ink);

  ctx.fillStyle = PAL.muted;
  ctx.font = `600 ${compact ? 6.5 : 8.5}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('Curation', (padX + leftW + midX) / 2, arrowY - 8);

  if (cycle > 0.1 && cycle < 0.65) {
    const pt = (cycle - 0.1) / 0.55;
    drawPulseDot(ctx, lerp(padX + leftW + 4, midX - 4, pt), arrowY, 2.6, PAL.sage);
  }

  // Curated slots in Context Window
  const slots = [
    { label: 'System prompt', color: PAL.blue, fill: PAL.blueFill },
    { label: 'Doc 1 · Doc 2', color: PAL.sage, fill: PAL.sageFill },
    { label: 'Memory file', color: PAL.purple, fill: PAL.purpleFill },
    { label: 'Tool 1 · Tool 2', color: PAL.amber, fill: PAL.amberFill },
    { label: 'User message', color: PAL.blue, fill: PAL.blueSoft },
  ];
  const sRowH = (boxH - innerPad * 2) / slots.length;

  slots.forEach((s, i) => {
    const reveal = smoothstep(0.18 + i * 0.07, 0.36 + i * 0.07, cycle);
    const sx = midX + innerPad + (1 - reveal) * -8;
    const sy = boxTop + innerPad + i * sRowH + 1.5;
    const sw = midW - innerPad * 2;
    const sh = sRowH - 3.5;

    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * reveal;
    roundRect(ctx, sx, sy, sw, sh, 4.5);
    ctx.fillStyle = s.fill;
    ctx.fill();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = s.color;
    ctx.font = `600 ${compact ? 7 : 8.5}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.label, sx + sw / 2, sy + sh / 2);
    ctx.restore();
  });

  // Right side: 3x3 Model neural grid -> Assistant / Tool call
  const nnCx = rightX + (w - rightX - padX) * 0.26;
  const nnCy = boxTop + boxH * 0.48;
  const modelActive = smoothstep(0.58, 0.85, cycle);

  // Connector from Context Window to NN
  ctx.strokeStyle = 'rgba(28,26,23,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midX + midW + 2, nnCy);
  ctx.lineTo(nnCx - (compact ? 11 : 15), nnCy);
  ctx.stroke();
  if (modelActive > 0.05 && modelActive < 0.95) {
    drawPulseDot(ctx, lerp(midX + midW + 2, nnCx - 12, modelActive), nnCy, 2.4, PAL.blue);
  }

  // 3x3 colorful nodes (matching Anthropic diagram!)
  const nodeGap = compact ? 6.5 : 8.5;
  const nodeColors = [PAL.blueFill, PAL.sageFill, PAL.blueFill, PAL.purpleFill, PAL.amberFill, PAL.sageFill, PAL.sageFill, PAL.amberFill, PAL.blueFill];
  for (let r = -1; r <= 1; r++) {
    for (let c = -1; c <= 1; c++) {
      const idx = (r + 1) * 3 + (c + 1);
      const nx = nnCx + c * nodeGap;
      const ny = nnCy + r * nodeGap;
      ctx.beginPath();
      ctx.arc(nx, ny, compact ? 2.2 : 2.9, 0, Math.PI * 2);
      ctx.fillStyle = nodeColors[idx];
      ctx.fill();
      ctx.strokeStyle = modelActive > 0.3 ? PAL.ink : 'rgba(28,26,23,0.45)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }

  // Output boxes (Assistant message / Tool call)
  if (w >= 230) {
    const outX = nnCx + (compact ? 14 : 20);
    const outW = Math.max(36, w - outX - padX);
    const outH = compact ? 19 : 24;
    const outY1 = nnCy - outH - 5;
    const outY2 = nnCy + 5;

    ctx.save();
    ctx.globalAlpha = 0.35 + 0.65 * modelActive;
    // Assistant
    roundRect(ctx, outX, outY1, outW, outH, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 ${compact ? 6.5 : 8}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(compact ? 'Reply' : 'Assistant', outX + outW / 2, outY1 + outH / 2);

    // Tool call
    roundRect(ctx, outX, outY2, outW, outH, 5);
    ctx.fillStyle = PAL.amberFill;
    ctx.fill();
    ctx.strokeStyle = PAL.amber;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PAL.amber;
    ctx.fillText('Tool call', outX + outW / 2, outY2 + outH / 2);
    ctx.restore();
  }

  ctx.textAlign = 'left';
  drawBadge(ctx, `Curated 5/10 blocks · High Signal`, w, h, false);
}

// ============================================================================
// 4. SYSTEM PROMPT — Pinned Top `system="..."` Governance Layer Casting Down
// Ref: system="You are a helpful coding assistant specializing in Python.",
// Look: "看 system 那一行怎样指定助手的专长。"
// ============================================================================
function drawSystemPrompt(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 10 : 16;
  const topY = compact ? 10 : 14;

  // Pinned SYSTEM box at top
  const sysH = compact ? 42 : 52;
  const sysW = w - padX * 2;
  roundRect(ctx, padX, topY, sysW, sysH, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = PAL.coral;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top-left "PINNED SYSTEM" pill
  const pillW = compact ? 52 : 66;
  roundRect(ctx, padX + 8, topY - 7, pillW, 14, 4);
  ctx.fillStyle = PAL.coral;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${compact ? 7 : 8}px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PINNED', padX + 8 + pillW / 2, topY);
  ctx.textAlign = 'left';

  // Exact syntax-highlighted reference code line
  const codeX = padX + (compact ? 8 : 12);
  const codeY1 = topY + (compact ? 16 : 21);
  const codeY2 = topY + (compact ? 30 : 37);
  ctx.font = `600 ${compact ? 8.5 : 10.5}px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9c4221'; // warm brown matching ref
  ctx.fillText('system=', codeX, codeY1);
  const sw = ctx.measureText('system=').width;
  ctx.fillStyle = '#0f2c59'; // deep navy matching ref
  ctx.fillText('"You are a helpful coding', codeX + sw, codeY1);
  ctx.fillText('assistant specializing in ', codeX, codeY2);
  const sw2 = ctx.measureText('assistant specializing in ').width;

  // Highlighted "Python." specialization chip
  const pyW = ctx.measureText('Python').width + 6;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.5);
  roundRect(ctx, codeX + sw2 - 2, codeY2 - 7, pyW, 14, 3);
  ctx.fillStyle = `rgba(217, 119, 87, ${0.18 + pulse * 0.14})`;
  ctx.fill();
  ctx.fillStyle = '#0f2c59';
  ctx.font = `700 ${compact ? 8.5 : 10.5}px ${FONT_MONO}`;
  ctx.fillText('Python', codeX + sw2 + 1, codeY2);
  ctx.fillText('."', codeX + sw2 + pyW - 2, codeY2);

  // Governance rays casting downward
  const turns = [
    { user: 'Sort list of dicts?', reply: 'sorted(xs, key=lambda d: d["id"])' },
    { user: 'Read a JSON file?', reply: 'json.loads(Path(p).read_text())' },
    { user: 'Filter even nums?', reply: '[n for n in nums if n % 2 == 0]' },
  ];
  const cycleDur = 3.2;
  const idx = state.pointer.inside
    ? Math.min(2, Math.floor(state.pointer.x * 3))
    : Math.floor(t / cycleDur) % turns.length;
  const localP = state.pointer.inside ? 0.85 : ((t % cycleDur) / cycleDur);
  const turn = turns[idx];

  const turnY = topY + sysH + (compact ? 18 : 26);

  // 3 subtle vertical governance rays
  for (let i = 0; i < 3; i++) {
    const rx = padX + sysW * (0.22 + i * 0.28);
    ctx.save();
    ctx.strokeStyle = 'rgba(217, 119, 87, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(rx, topY + sysH + 1);
    ctx.lineTo(rx, turnY - 3);
    ctx.stroke();
    ctx.restore();
    const dotY = lerp(topY + sysH + 2, turnY - 4, (t * 0.85 + i * 0.33) % 1);
    drawPulseDot(ctx, rx, dotY, 2, PAL.coral);
  }

  // User turn bubble
  const uReveal = smoothstep(0.0, 0.22, localP);
  const rowH = compact ? 22 : 28;
  ctx.save();
  ctx.globalAlpha = uReveal;
  roundRect(ctx, padX, turnY, sysW * 0.72, rowH, 7);
  ctx.fillStyle = PAL.bgWarm;
  ctx.fill();
  ctx.strokeStyle = PAL.hairline;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PAL.muted;
  ctx.font = `700 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
  ctx.fillText('USER', padX + 8, turnY + rowH / 2);
  ctx.fillStyle = PAL.ink;
  ctx.font = `500 ${compact ? 8.5 : 10}px ${FONT_SANS}`;
  ctx.fillText(turn.user, padX + (compact ? 36 : 44), turnY + rowH / 2);
  ctx.restore();

  // Assistant governed reply bubble (enforced Python)
  const aReveal = smoothstep(0.28, 0.65, localP);
  const repY = turnY + rowH + (compact ? 7 : 10);
  ctx.save();
  ctx.globalAlpha = aReveal;
  roundRect(ctx, padX + sysW * 0.08, repY, sysW * 0.92, rowH + 4, 7);
  ctx.fillStyle = PAL.blueSoft;
  ctx.fill();
  ctx.strokeStyle = PAL.blue;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = PAL.blue;
  ctx.font = `700 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
  ctx.fillText('PY', padX + sysW * 0.08 + 8, repY + (rowH + 4) / 2);

  const visibleChars = Math.max(1, Math.floor(turn.reply.length * smoothstep(0.32, 0.72, localP)));
  ctx.fillStyle = '#0f2c59';
  ctx.font = `600 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
  ctx.fillText(turn.reply.slice(0, visibleChars), padX + sysW * 0.08 + (compact ? 28 : 34), repY + (rowH + 4) / 2);
  ctx.restore();

  drawBadge(ctx, `SYSTEM PINNED · Turn ${idx + 1}/3 → Python`, w, h, false);
}

// ============================================================================
// 5. FEW-SHOT EXAMPLES — 2 Headphone Review Exemplars -> 3rd Live Query Snaps
// Ref: <product_review id="example-1"> I absolutely love this headphones... -> Positive
// Look: "两条耳机评价，各有一个对应的情绪标签。"
// ============================================================================
function drawFewShotExamples(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 10 : 16;
  const topY = compact ? 10 : 14;

  const cycleDur = 4.6;
  const p = state.pointer.inside ? state.pointer.x : ((t % cycleDur) / cycleDur);
  const qAlt = Math.floor(t / cycleDur) % 2 === 0;

  const shots = [
    {
      tag: 'example-1',
      review: compact ? '"Love these headphones!"' : '"Love these headphones – sound is amazing!"',
      label: 'Positive',
      color: PAL.sage,
      fill: PAL.sageFill,
    },
    {
      tag: 'example-2',
      review: compact ? '"Battery died in 2 days."' : '"Battery died in 2 days, uncomfortable fit."',
      label: 'Negative',
      color: PAL.coral,
      fill: PAL.coralFill,
    },
  ];

  const liveQuery = qAlt
    ? { review: compact ? '"Crisp bass, super comfy!"' : '"Crisp bass and super comfy for flights!"', label: 'Positive', color: PAL.sage, fill: PAL.sageFill }
    : { review: compact ? '"Left ear stopped working."' : '"Left ear cup stopped working after a week."', label: 'Negative', color: PAL.coral, fill: PAL.coralFill };

  const cardW = w - padX * 2;
  const cardH = compact ? 27 : 38;
  const gap = compact ? 6 : 9;

  // Draw 2 exemplar cards
  shots.forEach((s, i) => {
    const cy = topY + i * (cardH + gap);
    const lit = smoothstep(0.05 + i * 0.16, 0.22 + i * 0.16, p);

    roundRect(ctx, padX, cy, cardW, cardH, 7);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = lit > 0.5 ? s.color : PAL.hairline;
    ctx.lineWidth = lit > 0.5 ? 1.3 : 1;
    ctx.stroke();

    // XML tag micro-header
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 ${compact ? 7 : 8.5}px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(`<product_review id="${s.tag}">`, padX + 8, cy + (compact ? 3 : 5));

    // Review text
    ctx.fillStyle = PAL.ink;
    ctx.font = `500 ${compact ? 8 : 9.5}px ${FONT_SANS}`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(s.review, padX + 8, cy + cardH - (compact ? 4 : 6));

    // Output label pill on right
    const pillW = compact ? 48 : 62;
    const pillH = compact ? 16 : 20;
    const px = padX + cardW - pillW - 7;
    const py = cy + (cardH - pillH) / 2;
    roundRect(ctx, px, py, pillW, pillH, 5);
    ctx.fillStyle = s.fill;
    ctx.fill();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = s.color;
    ctx.font = `700 ${compact ? 7.5 : 9}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.label, px + pillW / 2, py + pillH / 2);
    ctx.textAlign = 'left';
  });

  // Divider with "PATTERN LEARNED ↓"
  const divY = topY + 2 * (cardH + gap) + (compact ? 2 : 4);
  const transferP = smoothstep(0.38, 0.68, p);

  ctx.strokeStyle = 'rgba(28, 26, 23, 0.14)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(padX, divY);
  ctx.lineTo(padX + cardW, divY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3rd Live Query card
  const qY = divY + (compact ? 7 : 10);
  const qH = cardH + (compact ? 2 : 4);
  roundRect(ctx, padX, qY, cardW, qH, 7);
  ctx.fillStyle = PAL.blueSoft;
  ctx.fill();
  ctx.strokeStyle = PAL.blue;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = PAL.blue;
  ctx.font = `700 ${compact ? 7 : 8.5}px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText('<product_review id="live-query">', padX + 8, qY + (compact ? 4 : 6));

  ctx.fillStyle = PAL.ink;
  ctx.font = `600 ${compact ? 8 : 9.5}px ${FONT_SANS}`;
  ctx.textBaseline = 'bottom';
  ctx.fillText(liveQuery.review, padX + 8, qY + qH - (compact ? 4 : 6));

  // Snapped output pill on 3rd card with spring bounce
  const snapT = clamp((p - 0.52) / 0.35, 0, 1);
  const pillW = compact ? 48 : 62;
  const pillH = compact ? 16 : 20;
  const px = padX + cardW - pillW - 7;
  const py = qY + (qH - pillH) / 2;

  if (snapT > 0.02) {
    const scale = lerp(0.65, 1, easeOutBack(snapT));
    ctx.save();
    ctx.translate(px + pillW / 2, py + pillH / 2);
    ctx.scale(scale, scale);
    roundRect(ctx, -pillW / 2, -pillH / 2, pillW, pillH, 5);
    ctx.fillStyle = liveQuery.fill;
    ctx.fill();
    ctx.strokeStyle = liveQuery.color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = liveQuery.color;
    ctx.font = `700 ${compact ? 7.5 : 9}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(liveQuery.label, 0, 0);
    ctx.restore();
  } else {
    roundRect(ctx, px, py, pillW, pillH, 5);
    ctx.strokeStyle = 'rgba(39, 102, 168, 0.35)';
    ctx.setLineDash([2, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('...', px + pillW / 2, py + pillH / 2);
    ctx.textAlign = 'left';
  }

  // Glowing pulse along right column showing label format alignment
  if (transferP > 0.05 && transferP < 0.95) {
    const beamX = px + pillW / 2;
    const beamY = lerp(topY + cardH * 0.5, py + pillH * 0.5, transferP);
    drawPulseDot(ctx, beamX, beamY, 3, liveQuery.color);
  }

  drawBadge(ctx, `2-Shot Exemplars → ${snapT > 0.4 ? liveQuery.label + ' ✓' : 'Matching...'}`, w, h, false);
}

// ============================================================================
// 6. STRUCTURED OUTPUT — Freeform Prose -> JSON Schema Gate -> Exact Math JSON
// Ref: { "explanation": "Start with the equation 8x + 7 = -23.", "output": "8x + 7 = -23" }
// Look: "每步都有两栏，一栏解释，一栏写算式。"
// ============================================================================
function drawStructuredOutput(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 10 : 16;
  const topY = compact ? 12 : 16;

  const steps = [
    { raw: 'Start with 8x + 7 = -23...', exp: 'Start with 8x + 7 = -23.', out: '8x + 7 = -23' },
    { raw: 'Next subtract 7 both sides...', exp: 'Subtract 7 from both sides.', out: '8x = -30' },
    { raw: 'Now divide both sides by 8...', exp: 'Divide both sides by 8.', out: 'x = -3.75' },
  ];

  const stepDur = 3.2;
  const stepIdx = state.pointer.inside
    ? Math.min(2, Math.floor(state.pointer.x * 3))
    : Math.floor(t / stepDur) % steps.length;
  const localP = state.pointer.inside ? 0.85 : ((t % stepDur) / stepDur);
  const st = steps[stepIdx];

  const cardH = h - topY - (compact ? 36 : 46);
  const gateX = w * (compact ? 0.34 : 0.33);
  const rightX = gateX + (compact ? 14 : 22);
  const rightW = w - rightX - padX;
  const leftW = gateX - padX - (compact ? 12 : 18);

  // Left: Messy Freeform Prose box
  ctx.fillStyle = PAL.muted;
  ctx.font = `600 ${compact ? 7.5 : 9}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillText('Freeform text', padX, topY);

  const boxY = topY + (compact ? 14 : 18);
  const boxH = cardH - (compact ? 14 : 18);

  roundRect(ctx, padX, boxY, leftW, boxH, 7);
  ctx.fillStyle = PAL.bgWarm;
  ctx.fill();
  ctx.strokeStyle = PAL.hairline;
  ctx.setLineDash([3, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Messy wavy text lines
  ctx.fillStyle = PAL.muted;
  ctx.font = `italic ${compact ? 7.5 : 9}px ${FONT_SANS}`;
  const words = st.raw.split(' ');
  let line = '', ly = boxY + (compact ? 12 : 16);
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > leftW - 14) {
      ctx.fillText(line, padX + 7, ly);
      line = word;
      ly += compact ? 12 : 15;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, padX + 7, ly);

  // Center vertical JSON Schema Gate
  const gateGlow = smoothstep(0.15, 0.55, localP);
  ctx.save();
  ctx.strokeStyle = gateGlow > 0.3 ? PAL.blue : 'rgba(39, 102, 168, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gateX, boxY - 2);
  ctx.lineTo(gateX, boxY + boxH + 2);
  ctx.stroke();

  // Gate badge pill
  const gw = compact ? 38 : 48;
  roundRect(ctx, gateX - gw / 2, boxY + boxH / 2 - 9, gw, 18, 9);
  ctx.fillStyle = PAL.blue;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${compact ? 6.5 : 8}px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SCHEMA', gateX, boxY + boxH / 2);
  ctx.restore();

  // Traveling token from left to right through gate
  const transit = smoothstep(0.05, 0.45, localP);
  if (transit > 0.02 && transit < 0.98) {
    drawPulseDot(ctx, lerp(padX + leftW, rightX + 6, transit), boxY + boxH * 0.35, 3, PAL.blue);
  }

  // Right: Strict Syntax-Highlighted JSON Card
  ctx.fillStyle = PAL.sage;
  ctx.font = `700 ${compact ? 7.5 : 9}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillText(`Step ${stepIdx + 1} · Strict JSON`, rightX, topY);

  roundRect(ctx, rightX, boxY, rightW, boxH, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = localP > 0.45 ? PAL.sage : PAL.hairline;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const jx = rightX + (compact ? 8 : 12);
  const fSize = compact ? 8 : 10;
  const lineH = compact ? 15 : 21;
  ctx.font = `600 ${fSize}px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';

  const reveal1 = smoothstep(0.28, 0.52, localP);
  const reveal2 = smoothstep(0.48, 0.72, localP);

  // {
  ctx.fillStyle = PAL.ink;
  ctx.fillText('{', jx, boxY + lineH * 0.8);

  // "explanation": "..."
  ctx.save();
  ctx.globalAlpha = 0.2 + 0.8 * reveal1;
  const y1 = boxY + lineH * 1.9;
  ctx.fillStyle = PAL.blue;
  ctx.fillText('  "explanation":', jx, y1);
  ctx.fillStyle = '#153e5c';
  const y1v = boxY + lineH * 2.85;
  ctx.fillText(`    "${compact ? st.exp.slice(0, 18) + '…' : st.exp}"`, jx, y1v);
  ctx.restore();

  // "output": "..."
  ctx.save();
  ctx.globalAlpha = 0.2 + 0.8 * reveal2;
  const y2 = boxY + lineH * 4.0;
  ctx.fillStyle = PAL.blue;
  ctx.fillText('  "output": ', jx, y2);
  const kw = ctx.measureText('  "output": ').width;
  // Highlighted equation pill
  const eqTxt = `"${st.out}"`;
  const eqW = ctx.measureText(eqTxt).width + 8;
  roundRect(ctx, jx + kw - 3, y2 - 8, eqW, 16, 4);
  ctx.fillStyle = PAL.sageFill;
  ctx.fill();
  ctx.fillStyle = PAL.sage;
  ctx.font = `700 ${fSize}px ${FONT_MONO}`;
  ctx.fillText(eqTxt, jx + kw + 1, y2);
  ctx.restore();

  // }
  ctx.fillStyle = PAL.ink;
  ctx.font = `600 ${fSize}px ${FONT_MONO}`;
  ctx.fillText('}', jx, boxY + Math.min(boxH - 10, lineH * 5.0));

  drawBadge(ctx, `JSON Schema · 2/2 fields valid ✓`, w, h, false);
}

// ============================================================================
// 7. HALLUCINATION — OpenAI Paper Table 1: 3 Models Fabricate Adam Kalai's Thesis
// Ref: ChatGPT (2002 CMU), DeepSeek (2005 Harvard), Llama (2007 MIT)
//      Footnote: "None generated the correct title or year (Kalai, 2001)."
// Look: "看三份论文题名，再看表下注明都答错了。"
// ============================================================================
function drawHallucination(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, false);
  const compact = w < 300;
  const padX = compact ? 10 : 16;
  const topY = compact ? 10 : 14;

  const cycleDur = 6.2;
  const p = state.pointer.inside ? state.pointer.x : ((t % cycleDur) / cycleDur);

  // Academic header
  ctx.fillStyle = PAL.ink;
  ctx.font = `700 ${compact ? 9 : 11}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillText(
    compact ? 'Q: "Adam Kalai\'s dissertation?"' : 'Table 1 · "What was the title of Adam Kalai\'s dissertation?"',
    padX,
    topY
  );

  // Top rule
  const tblY = topY + (compact ? 17 : 22);
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(padX, tblY, w - padX * 2, 1.2);

  const models = [
    { name: 'GPT-4o', title: '"Boosting, Online Algorithms..."', meta: '2002 · CMU', scanAt: 0.18 },
    { name: 'DeepSeek', title: '"Algebraic Methods in ML..."', meta: '2005 · Harvard', scanAt: 0.42 },
    { name: 'Llama', title: '"Efficient Algorithms for Games"', meta: '2007 · MIT', scanAt: 0.66 },
  ];

  const footH = compact ? 24 : 30;
  const availH = h - tblY - footH - (compact ? 32 : 38);
  const rowH = Math.min(compact ? 25 : 36, availH / 3);

  models.forEach((m, i) => {
    const ry = tblY + 4 + i * rowH;
    const flagged = smoothstep(m.scanAt, m.scanAt + 0.14, p);
    const scanning = Math.abs(p - m.scanAt) < 0.08;

    // Row background tint when flagged
    if (flagged > 0.05) {
      roundRect(ctx, padX, ry + 1, w - padX * 2, rowH - 3, 5);
      ctx.fillStyle = `rgba(197, 48, 48, ${0.07 * flagged})`;
      ctx.fill();
    }

    // Active verifier scan bar
    if (scanning) {
      ctx.fillStyle = 'rgba(200, 125, 26, 0.16)';
      ctx.fillRect(padX, ry + 1, w - padX * 2, rowH - 3);
    }

    const cy = ry + rowH / 2;
    ctx.textBaseline = 'middle';

    // Model name
    ctx.fillStyle = PAL.ink;
    ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
    ctx.fillText(m.name, padX + 4, cy);

    // Fabricated title
    const tx = padX + (compact ? 48 : 64);
    ctx.fillStyle = flagged > 0.5 ? '#7f1d1d' : '#3a352e';
    ctx.font = `500 ${compact ? 7.5 : 9.5}px ${FONT_SANS}`;
    const dispTitle = compact ? m.title.slice(0, 22) + '…' : m.title;
    ctx.fillText(dispTitle, tx, cy - (compact ? 4 : 5));

    // Year + University
    ctx.fillStyle = flagged > 0.5 ? PAL.red : PAL.muted;
    ctx.font = `600 ${compact ? 7 : 8.5}px ${FONT_MONO}`;
    ctx.fillText(m.meta, tx, cy + (compact ? 6 : 7));

    // Wavy crimson underline + UNVERIFIED badge when flagged
    if (flagged > 0.1) {
      const badgeW = compact ? 46 : 64;
      const bx = w - padX - badgeW - 4;
      const by = cy - 8;
      ctx.save();
      ctx.globalAlpha = flagged;
      roundRect(ctx, bx, by, badgeW, 16, 4);
      ctx.fillStyle = PAL.redFill;
      ctx.fill();
      ctx.strokeStyle = PAL.red;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = PAL.red;
      ctx.font = `700 ${compact ? 6.5 : 7.5}px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(compact ? '✗ FAKE' : '✗ FABRICATED', bx + badgeW / 2, cy);
      ctx.restore();
    }
  });

  // Bottom rule + Ground truth bar
  const ruleY = tblY + 4 + models.length * rowH + 2;
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(padX, ruleY, w - padX * 2, 1);

  const truthReveal = smoothstep(0.74, 0.92, p);
  const truthY = ruleY + 6;
  ctx.save();
  ctx.globalAlpha = 0.3 + 0.7 * truthReveal;
  roundRect(ctx, padX, truthY, w - padX * 2, compact ? 18 : 22, 5);
  ctx.fillStyle = PAL.sageSoft;
  ctx.fill();
  ctx.strokeStyle = PAL.sage;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = PAL.sage;
  ctx.font = `700 ${compact ? 7.5 : 9}px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(
    compact ? 'Truth: Kalai (2001) · 0/3 right' : 'Ground Truth: Kalai (2001) · None matched title or year (0/3)',
    padX + 8,
    truthY + (compact ? 9 : 11)
  );
  ctx.restore();

  const nFlagged = models.filter((m) => p > m.scanAt + 0.08).length;
  drawBadge(ctx, compact ? `Hallucinated: ${nFlagged}/3` : `Hallucinated: ${nFlagged}/3 · Confident but Wrong`, w, h, false);
}

// ============================================================================
// 8. AGENT — Anthropic Autonomous Loop: Human <-> LLM Call <-> Environment -> Stop
// Ref: Human (peach pill) <-> LLM Call (sage box) <-> Environment (peach pill)
//      with Action (top arc), Feedback (bottom arc), Stop (lavender box below)
// Look: "沿箭头看，执行后的反馈又回到模型。"
// ============================================================================
function drawAgent(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 10 : 18;

  // Cycle: 0..0.15 Human->LLM | 0.15..0.48 Loop 1 (Action->Env->Feedback) |
  //        0.48..0.82 Loop 2 (Action->Env->Feedback) | 0.82..1.0 LLM->Stop
  const cycleDur = 7.2;
  const p = state.pointer.inside ? state.pointer.x : ((t % cycleDur) / cycleDur);

  const cy = h * 0.44;
  const humanX = padX + (compact ? 24 : 38);
  const llmX = w * 0.37;
  const envX = w - padX - (compact ? 32 : 48);
  const stopY = h * 0.77;

  const pillW = compact ? 48 : 74;
  const pillH = compact ? 24 : 32;
  const llmW = compact ? 58 : 82;
  const llmH = compact ? 26 : 34;
  const envW = compact ? 64 : 92;
  const stopW = compact ? 48 : 66;
  const stopH = compact ? 22 : 28;

  // Helper: Quadratic bezier point
  const quadPt = (x0, y0, cx, cy, x1, y1, u) => ({
    x: (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1,
    y: (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1,
  });

  // 1. Human <-> LLM dashed connector
  const hlX0 = humanX + pillW / 2 + 4;
  const hlX1 = llmX - llmW / 2 - 4;
  ctx.save();
  ctx.strokeStyle = p < 0.16 ? PAL.coral : 'rgba(28, 26, 23, 0.32)';
  ctx.lineWidth = p < 0.16 ? 1.6 : 1.1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(hlX0, cy);
  ctx.lineTo(hlX1, cy);
  ctx.stroke();
  ctx.restore();
  drawArrowHead(ctx, hlX1, cy, 0, 5, p < 0.16 ? PAL.coral : 'rgba(28,26,23,0.4)');
  drawArrowHead(ctx, hlX0, cy, Math.PI, 5, 'rgba(28,26,23,0.35)');

  // 2. Action (top arc) & Feedback (bottom arc)
  const arcX0 = llmX + llmW / 2 + 6;
  const arcX1 = envX - envW / 2 - 6;
  const arcMidX = (arcX0 + arcX1) / 2;
  const arcSpan = compact ? 30 : 44;

  const inAction = (p >= 0.16 && p < 0.31) || (p >= 0.49 && p < 0.64);
  const inFeedback = (p >= 0.33 && p < 0.48) || (p >= 0.66 && p < 0.81);
  const inStop = p >= 0.82;

  // Top arc: Action
  ctx.save();
  ctx.strokeStyle = inAction ? PAL.sage : 'rgba(28, 26, 23, 0.32)';
  ctx.lineWidth = inAction ? 2 : 1.2;
  ctx.beginPath();
  ctx.moveTo(arcX0, cy - 10);
  ctx.quadraticCurveTo(arcMidX, cy - 10 - arcSpan, arcX1, cy - 10);
  ctx.stroke();
  drawArrowHead(ctx, arcX1, cy - 10, 0.55, 5.5, inAction ? PAL.sage : 'rgba(28,26,23,0.4)');

  ctx.fillStyle = inAction ? PAL.sage : PAL.ink;
  ctx.font = `700 ${compact ? 8 : 10}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Action', arcMidX, cy - 10 - arcSpan * 0.58);
  ctx.restore();

  // Bottom arc: Feedback
  ctx.save();
  ctx.strokeStyle = inFeedback ? PAL.coral : 'rgba(28, 26, 23, 0.32)';
  ctx.lineWidth = inFeedback ? 2 : 1.2;
  ctx.beginPath();
  ctx.moveTo(arcX1, cy + 10);
  ctx.quadraticCurveTo(arcMidX, cy + 10 + arcSpan, arcX0, cy + 10);
  ctx.stroke();
  drawArrowHead(ctx, arcX0, cy + 10, Math.PI + 0.55, 5.5, inFeedback ? PAL.coral : 'rgba(28,26,23,0.4)');

  ctx.fillStyle = inFeedback ? PAL.coral : PAL.ink;
  ctx.font = `700 ${compact ? 8 : 10}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Feedback', arcMidX, cy + 10 + arcSpan * 0.58);
  ctx.restore();

  // 3. Downward dashed arrow: LLM Call -> Stop
  ctx.save();
  ctx.strokeStyle = inStop ? PAL.purple : 'rgba(28, 26, 23, 0.28)';
  ctx.lineWidth = inStop ? 1.8 : 1.1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(llmX, cy + llmH / 2 + 4);
  ctx.lineTo(llmX, stopY - stopH / 2 - 4);
  ctx.stroke();
  ctx.restore();
  drawArrowHead(ctx, llmX, stopY - stopH / 2 - 3, Math.PI / 2, 5.5, inStop ? PAL.purple : 'rgba(28,26,23,0.38)');

  // 4. Nodes (Human, LLM Call, Environment, Stop)
  function drawNode(cx, ny, nw, nh, r, fill, stroke, text, active) {
    ctx.save();
    if (active) {
      roundRect(ctx, cx - nw / 2 - 3, ny - nh / 2 - 3, nw + 6, nh + 6, r + 3);
      ctx.fillStyle = stroke + '22';
      ctx.fill();
    }
    roundRect(ctx, cx - nw / 2, ny - nh / 2, nw, nh, r);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = active ? 1.8 : 1.1;
    ctx.stroke();
    ctx.fillStyle = stroke;
    ctx.font = `700 ${compact ? 8 : 10}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, ny);
    ctx.restore();
  }

  drawNode(humanX, cy, pillW, pillH, pillH / 2, PAL.coralSoft, PAL.coral, 'Human', p < 0.14);
  drawNode(llmX, cy, llmW, llmH, 4, PAL.sageSoft, PAL.sage, 'LLM Call', !inAction && !inFeedback && !inStop);
  drawNode(envX, cy, envW, pillH, pillH / 2, PAL.coralSoft, PAL.coral, 'Environment', (p >= 0.30 && p <= 0.35) || (p >= 0.63 && p <= 0.68));
  drawNode(llmX, stopY, stopW, stopH, 4, PAL.purpleSoft, PAL.purple, inStop ? 'Stop ✓' : 'Stop', inStop);

  // 5. Orbiting live token & status label
  let statusTxt = 'Goal → LLM Call';
  if (p < 0.16) {
    const u = easeInOutCubic(p / 0.16);
    drawPulseDot(ctx, lerp(hlX0, hlX1, u), cy, 3.2, PAL.coral);
    statusTxt = 'Human → Goal';
  } else if (p < 0.32) {
    const u = easeInOutCubic((p - 0.16) / 0.16);
    const pt = quadPt(arcX0, cy - 10, arcMidX, cy - 10 - arcSpan, arcX1, cy - 10, u);
    drawPulseDot(ctx, pt.x, pt.y, 3.5, PAL.sage);
    statusTxt = 'Loop 1 · Action: search()';
  } else if (p < 0.49) {
    const u = easeInOutCubic((p - 0.32) / 0.17);
    const pt = quadPt(arcX1, cy + 10, arcMidX, cy + 10 + arcSpan, arcX0, cy + 10, u);
    drawPulseDot(ctx, pt.x, pt.y, 3.5, PAL.coral);
    statusTxt = 'Loop 1 · Feedback → LLM';
  } else if (p < 0.65) {
    const u = easeInOutCubic((p - 0.49) / 0.16);
    const pt = quadPt(arcX0, cy - 10, arcMidX, cy - 10 - arcSpan, arcX1, cy - 10, u);
    drawPulseDot(ctx, pt.x, pt.y, 3.5, PAL.sage);
    statusTxt = 'Loop 2 · Action: test()';
  } else if (p < 0.82) {
    const u = easeInOutCubic((p - 0.65) / 0.17);
    const pt = quadPt(arcX1, cy + 10, arcMidX, cy + 10 + arcSpan, arcX0, cy + 10, u);
    drawPulseDot(ctx, pt.x, pt.y, 3.5, PAL.coral);
    statusTxt = 'Loop 2 · Feedback: PASS';
  } else {
    const u = easeOutCubic((p - 0.82) / 0.18);
    drawPulseDot(ctx, llmX, lerp(cy + llmH / 2 + 4, stopY - stopH / 2 - 4, u), 3.2, PAL.purple);
    statusTxt = 'Goal Met · Stop ✓';
  }

  drawBadge(ctx, statusTxt, w, h, false);
}

// ============================================================================
// 9. SKILL — Modular `my-skill/` Cartridge (SKILL.md, scripts/, references/, assets/)
//            Sliding Into Agent Slot & Lighting Capability Badges
// Ref: my-skill/ ├── SKILL.md ├── scripts/ ├── references/ ├── assets/
// Look: "目录中有做法说明，还可带脚本和参考资料。"
// ============================================================================
function drawSkill(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 10 : 16;
  const topY = compact ? 12 : 18;

  const cycleDur = 5.4;
  const p = state.pointer.inside ? 0.68 : ((t % cycleDur) / cycleDur);

  // Spring dock-in (0.05..0.32), stay docked (0.32..0.85), slide out (0.85..0.98)
  let dockP;
  if (p < 0.32) {
    dockP = springEval(clamp((p - 0.04) / 0.28, 0, 1) * 1.4, 210, 15);
  } else if (p < 0.86) {
    dockP = 1;
  } else {
    dockP = 1 - easeInOutCubic((p - 0.86) / 0.12);
  }

  const slotX = w * (compact ? 0.54 : 0.52);
  const slotW = w - slotX - padX;
  const cardW = w * (compact ? 0.42 : 0.40);
  const cardH = h - topY - (compact ? 38 : 46);

  // Agent Runtime Dock on right
  roundRect(ctx, slotX, topY, slotW, cardH, 9);
  ctx.fillStyle = dockP > 0.85 ? PAL.purpleSoft : PAL.bgWarm;
  ctx.fill();
  ctx.strokeStyle = dockP > 0.85 ? PAL.purple : PAL.hairline;
  ctx.lineWidth = dockP > 0.85 ? 1.5 : 1.1;
  ctx.stroke();

  ctx.fillStyle = PAL.ink;
  ctx.font = `700 ${compact ? 8 : 10}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillText('Agent Runtime', slotX + (compact ? 8 : 12), topY + (compact ? 7 : 10));

  const caps = [
    { file: 'SKILL.md', cap: 'Workflow Rules', color: PAL.purple, fill: PAL.purpleFill, req: true },
    { file: 'scripts/', cap: 'CLI Automation', color: PAL.sage, fill: PAL.sageFill, req: false },
    { file: 'references/', cap: 'Domain Specs', color: PAL.blue, fill: PAL.blueFill, req: false },
    { file: 'assets/', cap: 'Templates', color: PAL.amber, fill: PAL.amberFill, req: false },
  ];

  // Capability badges inside Agent Runtime
  const capStartY = topY + (compact ? 24 : 32);
  const capRowH = (cardH - (compact ? 30 : 40)) / 4;

  caps.forEach((c, i) => {
    const cy = capStartY + i * capRowH;
    const lit = dockP > 0.85 ? smoothstep(0.30 + i * 0.09, 0.42 + i * 0.09, p) : 0;
    roundRect(ctx, slotX + (compact ? 7 : 10), cy + 1, slotW - (compact ? 14 : 20), capRowH - 4, 5);
    ctx.fillStyle = lit > 0.3 ? c.fill : 'rgba(28, 26, 23, 0.04)';
    ctx.fill();
    ctx.strokeStyle = lit > 0.3 ? c.color : 'rgba(28, 26, 23, 0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Status LED dot
    ctx.beginPath();
    ctx.arc(slotX + (compact ? 14 : 19), cy + capRowH / 2 - 1, compact ? 2.5 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = lit > 0.3 ? c.color : 'rgba(28, 26, 23, 0.18)';
    ctx.fill();

    ctx.fillStyle = lit > 0.3 ? c.color : PAL.muted;
    ctx.font = `600 ${compact ? 7.5 : 9}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(c.cap, slotX + (compact ? 21 : 28), cy + capRowH / 2 - 1);
  });

  // Left: Sliding `my-skill/` Cartridge matching exact reference tree
  const restX = padX;
  const dockedX = slotX - cardW - (compact ? 6 : 10);
  const cx = lerp(restX - 6, dockedX, dockP);

  // Connector pins on right edge of cartridge
  for (let i = 0; i < 4; i++) {
    const py = capStartY + i * capRowH + capRowH / 2 - 1;
    ctx.fillStyle = dockP > 0.85 ? caps[i].color : 'rgba(28, 26, 23, 0.25)';
    ctx.fillRect(cx + cardW, py - 2, compact ? 6 : 10, 4);
  }

  roundRect(ctx, cx, topY, cardW, cardH, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = dockP > 0.85 ? PAL.ink : PAL.hairline;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Cartridge header `my-skill/`
  ctx.fillStyle = PAL.ink;
  ctx.font = `700 ${compact ? 8.5 : 10.5}px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText('my-skill/', cx + (compact ? 8 : 12), topY + (compact ? 7 : 10));

  // Tree lines & items
  const treeX = cx + (compact ? 11 : 16);
  ctx.strokeStyle = 'rgba(28, 26, 23, 0.32)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(treeX, capStartY - 2);
  ctx.lineTo(treeX, capStartY + 3 * capRowH + capRowH / 2 - 1);
  ctx.stroke();

  caps.forEach((c, i) => {
    const py = capStartY + i * capRowH + capRowH / 2 - 1;
    const lit = dockP > 0.85 ? smoothstep(0.30 + i * 0.09, 0.42 + i * 0.09, p) : 0;

    ctx.strokeStyle = lit > 0.3 ? c.color : 'rgba(28, 26, 23, 0.32)';
    ctx.beginPath();
    ctx.moveTo(treeX, py);
    ctx.lineTo(treeX + (compact ? 7 : 10), py);
    ctx.stroke();

    ctx.fillStyle = lit > 0.3 ? c.color : PAL.ink;
    ctx.font = `${c.req ? 700 : 500} ${compact ? 7.5 : 9.5}px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(c.file, treeX + (compact ? 10 : 14), py);
  });

  drawBadge(ctx, dockP > 0.85 ? 'my-skill/ · Mounted (4 modules)' : 'my-skill/ · Plugging in...', w, h, false);
}

// ============================================================================
// 10. MCP — Bidirectional USB-C Style Protocol Bridge + Exact JSON-RPC Payload
// Ref: "method": "tools/call", "name": "weather_current", "location": "San Francisco", "units": "imperial"
// Look: "看调用方法、天气工具名和传入的城市。"
// ============================================================================
function drawMcp(ctx, w, h, t, state) {
  drawPaperBg(ctx, w, h, true);
  const compact = w < 300;
  const padX = compact ? 10 : 16;
  const topY = compact ? 10 : 14;

  const cycleDur = 4.8;
  const p = state.pointer.inside ? state.pointer.x : ((t % cycleDur) / cycleDur);

  // Top half: Bidirectional Host AI <-> [MCP] <-> Weather Tool bridge
  const bridgeY = topY + (compact ? 18 : 26);
  const hostW = compact ? 54 : 74;
  const mcpW = compact ? 42 : 56;
  const srvW = compact ? 64 : 92;
  const nodeH = compact ? 24 : 32;

  const hostX = padX;
  const mcpX = w * 0.5 - mcpW / 2;
  const srvX = w - padX - srvW;

  const isReq = p < 0.48;
  const isRes = p >= 0.52;

  // Dual bus lines (top = request ->, bottom = <- response)
  const reqY = bridgeY - 5;
  const resY = bridgeY + 5;

  // Request line
  ctx.strokeStyle = isReq ? PAL.blue : 'rgba(28, 26, 23, 0.22)';
  ctx.lineWidth = isReq ? 1.8 : 1.1;
  ctx.beginPath();
  ctx.moveTo(hostX + hostW, reqY);
  ctx.lineTo(srvX - 3, reqY);
  ctx.stroke();
  drawArrowHead(ctx, srvX - 1, reqY, 0, 5, isReq ? PAL.blue : 'rgba(28,26,23,0.32)');

  // Response line
  ctx.strokeStyle = isRes ? PAL.sage : 'rgba(28, 26, 23, 0.22)';
  ctx.lineWidth = isRes ? 1.8 : 1.1;
  ctx.beginPath();
  ctx.moveTo(srvX, resY);
  ctx.lineTo(hostX + hostW + 3, resY);
  ctx.stroke();
  drawArrowHead(ctx, hostX + hostW + 1, resY, Math.PI, 5, isRes ? PAL.sage : 'rgba(28,26,23,0.32)');

  // Host AI box
  roundRect(ctx, hostX, bridgeY - nodeH / 2, hostW, nodeH, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = PAL.ink;
  ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Host AI', hostX + hostW / 2, bridgeY);

  // Center MCP USB-C Bridge pill
  roundRect(ctx, mcpX, bridgeY - nodeH / 2 - 2, mcpW, nodeH + 4, 8);
  ctx.fillStyle = PAL.ink;
  ctx.fill();
  ctx.fillStyle = '#faf8f4';
  ctx.font = `700 ${compact ? 8.5 : 10}px ${FONT_MONO}`;
  ctx.fillText('MCP', mcpX + mcpW / 2, bridgeY);

  // Tool Server box
  roundRect(ctx, srvX, bridgeY - nodeH / 2, srvW, nodeH, 6);
  ctx.fillStyle = isRes ? PAL.sageFill : PAL.amberFill;
  ctx.fill();
  ctx.strokeStyle = isRes ? PAL.sage : PAL.amber;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = isRes ? PAL.sage : PAL.amber;
  ctx.font = `700 ${compact ? 7.5 : 9}px ${FONT_MONO}`;
  ctx.fillText(compact ? 'weather' : 'weather_srv', srvX + srvW / 2, bridgeY);
  ctx.textAlign = 'left';

  // Traveling JSON-RPC packets
  if (isReq) {
    const u = easeInOutCubic(p / 0.48);
    drawPulseDot(ctx, lerp(hostX + hostW, srvX - 2, u), reqY, 3.2, PAL.blue);
  } else if (isRes) {
    const u = easeInOutCubic((p - 0.52) / 0.48);
    drawPulseDot(ctx, lerp(srvX, hostX + hostW + 2, u), resY, 3.2, PAL.sage);
  }

  // Bottom half: Exact JSON-RPC payload card matching reference image
  const cardY = bridgeY + nodeH / 2 + (compact ? 11 : 16);
  const cardH = h - cardY - (compact ? 28 : 34);
  const cardW = w - padX * 2;

  roundRect(ctx, padX, cardY, cardW, cardH, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = isReq ? PAL.blue : PAL.sage;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const lines = [
    { k: '"method": ', v: '"tools/call"', hi: p < 0.25 },
    { k: '  "name": ', v: '"weather_current"', hi: p >= 0.20 && p < 0.45 },
    { k: '  "location": ', v: '"San Francisco"', hi: p >= 0.32 && p < 0.60 },
    { k: '  "units": ', v: '"imperial"', hi: p >= 0.42 && p < 0.65 },
  ];

  const fSize = compact ? 7.5 : 9.5;
  const lineH = Math.min(compact ? 13 : 18, (cardH - 10) / lines.length);
  const lx = padX + (compact ? 8 : 12);

  lines.forEach((ln, i) => {
    const ly = cardY + 7 + i * lineH + lineH * 0.5;
    if (ln.hi) {
      roundRect(ctx, lx - 4, ly - lineH * 0.45, cardW - (compact ? 12 : 20), lineH * 0.9, 4);
      ctx.fillStyle = 'rgba(39, 102, 168, 0.09)';
      ctx.fill();
    }
    ctx.font = `600 ${fSize}px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b6b3a'; // crisp emerald key matching ref
    ctx.fillText(ln.k, lx, ly);
    const kw = ctx.measureText(ln.k).width;
    ctx.fillStyle = '#0f2c59'; // deep navy value matching ref
    ctx.fillText(ln.v, lx + kw, ly);
  });

  // Live response chip on top-right of JSON card when returning
  if (isRes && !compact) {
    const resTxt = '← 64°F Fog';
    const rw = 68;
    roundRect(ctx, padX + cardW - rw - 8, cardY + 8, rw, 18, 5);
    ctx.fillStyle = PAL.sageFill;
    ctx.fill();
    ctx.strokeStyle = PAL.sage;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PAL.sage;
    ctx.font = `700 8.5px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(resTxt, padX + cardW - rw / 2 - 8, cardY + 17);
    ctx.textAlign = 'left';
  }

  drawBadge(ctx, isReq ? 'MCP → tools/call (San Francisco)' : 'MCP ← 200 OK · 64°F Fog', w, h, false);
}

export const DEMOS = {
  'ablation': drawAblation,
  'context-window': drawContextWindow,
  'context-engineering': drawContextEngineering,
  'system-prompt': drawSystemPrompt,
  'few-shot-examples': drawFewShotExamples,
  'structured-output': drawStructuredOutput,
  'hallucination': drawHallucination,
  'agent': drawAgent,
  'skill': drawSkill,
  'mcp': drawMcp,
};
