// Code Part A (10 terms): crisp developer-editorial 60fps Canvas live demos
// Matched 1-to-1 with each term's reference image & look ("看点").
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
const SANS = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

const PAPER_BG = '#f6f3ec';
const PAPER_CARD = '#ffffff';
const PAPER_INK = '#1e1c1a';
const PAPER_MUTED = '#6e685f';
const PAPER_LINE = 'rgba(30, 28, 26, 0.11)';

const TERM_BG = '#141d19';
const TERM_SURFACE = '#1b2722';
const TERM_LINE = 'rgba(235, 240, 232, 0.14)';
const TERM_CREAM = '#ece9dd';
const TERM_MINT = '#9ad9a5';
const TERM_CYAN = '#8ed0d6';
const TERM_CORAL = '#f2a183';
const TERM_AMBER = '#e8c67a';
const TERM_LAVENDER = '#b8c7f2';

function drawPaperBg(ctx, w, h) {
  ctx.fillStyle = PAPER_BG;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(30, 28, 26, 0.055)';
  const step = Math.max(14, Math.round(Math.min(w, h) / 14));
  for (let y = step * 0.6; y < h; y += step) {
    for (let x = step * 0.6; x < w; x += step) {
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  }
}

function drawTermBg(ctx, w, h) {
  ctx.fillStyle = TERM_BG;
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * 0.5, h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(154, 217, 165, 0.045)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawGlowDot(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color + '55');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTag(ctx, x, y, text, fg, bg, border, fontSize = 9) {
  ctx.save();
  ctx.font = `600 ${fontSize}px ${MONO}`;
  const tw = ctx.measureText(text).width;
  const px = Math.round(fontSize * 0.65);
  const th = Math.round(fontSize * 1.75);
  roundRect(ctx, x, y, tw + px * 2, th, 4);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + px, y + th / 2 + 0.5);
  ctx.restore();
  return tw + px * 2;
}

export const DEMOS = {
  // 1. Component — React JSX (<PageLayout>, <NavigationHeader>, <SearchBar />) mapped live to UI slots
  'component': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 9 : 14;
    const bottomSafe = compact ? 26 : 32;
    const usableH = h - pad * 2 - bottomSafe;
    const gap = compact ? 8 : 12;

    const leftW = Math.round((w - pad * 2 - gap) * 0.52);
    const rightW = w - pad * 2 - gap - leftW;
    const rightX = pad + leftW + gap;
    const topY = pad;

    // 5 highlightable component groups matching ref JSX
    const groups = [
      { id: 'nav', label: 'NavigationHeader', lines: [1, 4], color: '#6f42c1' },
      { id: 'search', label: 'SearchBar', lines: [2], color: '#0969da' },
      { id: 'link', label: 'Link', lines: [3], color: '#0a7f5a' },
      { id: 'sidebar', label: 'Sidebar', lines: [5], color: '#b45309' },
      { id: 'content', label: 'PageContent', lines: [6, 7, 8, 9], color: '#be185d' },
    ];

    let activeIdx = Math.floor((t * 0.72) % groups.length);
    if (state.pointer.inside) {
      activeIdx = clamp(Math.floor(state.pointer.y * groups.length), 0, groups.length - 1);
    }
    const active = groups[activeIdx];
    const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);

    // Left Card: JSX Blueprint (exact ref lines)
    roundRect(ctx, pad, topY, leftW, usableH, 8);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = PAPER_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();

    const jsxLines = [
      { indent: 0, tokens: [['<', '#57606a'], ['PageLayout', '#6f42c1'], ['>', '#57606a']], grp: -1 },
      { indent: 1, tokens: [['<', '#57606a'], ['NavigationHeader', '#6f42c1'], ['>', '#57606a']], grp: 0 },
      { indent: 2, tokens: [['<', '#57606a'], ['SearchBar', '#6f42c1'], [' />', '#57606a']], grp: 1 },
      { indent: 2, tokens: [['<', '#57606a'], ['Link', '#6f42c1'], [' to', '#0969da'], ['="/docs"', '#0a3069'], ['>Docs</', '#1e1c1a'], ['Link', '#6f42c1'], ['>', '#57606a']], grp: 2 },
      { indent: 1, tokens: [['</', '#57606a'], ['NavigationHeader', '#6f42c1'], ['>', '#57606a']], grp: 0 },
      { indent: 1, tokens: [['<', '#57606a'], ['Sidebar', '#6f42c1'], [' />', '#57606a']], grp: 3 },
      { indent: 1, tokens: [['<', '#57606a'], ['PageContent', '#6f42c1'], ['>', '#57606a']], grp: 4 },
      { indent: 2, tokens: [['<', '#57606a'], ['TableOfContents', '#6f42c1'], [' />', '#57606a']], grp: 4 },
      { indent: 2, tokens: [['<', '#57606a'], ['DocumentationText', '#6f42c1'], [' />', '#57606a']], grp: 4 },
      { indent: 1, tokens: [['</', '#57606a'], ['PageContent', '#6f42c1'], ['>', '#57606a']], grp: 4 },
      { indent: 0, tokens: [['</', '#57606a'], ['PageLayout', '#6f42c1'], ['>', '#57606a']], grp: -1 },
    ];

    const lineH = (usableH - 12) / jsxLines.length;
    const codeFont = clamp(Math.floor(lineH * 0.62), 6.5, 10.5);
    let sourceAnchorY = topY + usableH * 0.3;

    ctx.save();
    ctx.beginPath();
    roundRect(ctx, pad, topY, leftW, usableH, 8);
    ctx.clip();

    jsxLines.forEach((ln, i) => {
      const ly = topY + 6 + i * lineH;
      const isHit = active.lines.includes(i);
      if (isHit) {
        ctx.fillStyle = active.color + '16';
        ctx.fillRect(pad + 3, ly, leftW - 6, lineH);
        ctx.fillStyle = active.color;
        ctx.fillRect(pad + 3, ly + 1, 2.5, lineH - 2);
        if (i === active.lines[0]) sourceAnchorY = ly + lineH * 0.5;
      }
      ctx.font = `500 ${codeFont}px ${MONO}`;
      ctx.textBaseline = 'middle';
      let cx = pad + (compact ? 7 : 11) + ln.indent * (compact ? 6 : 10);
      ln.tokens.forEach(([txt, col]) => {
        ctx.fillStyle = isHit ? col : col + 'cc';
        ctx.fillText(txt, cx, ly + lineH * 0.52);
        cx += ctx.measureText(txt).width;
      });
    });
    ctx.restore();

    // Right Card: Live PageLayout wireframe assembled from components
    roundRect(ctx, rightX, topY, rightW, usableH, 8);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = PAPER_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();

    const innerPad = compact ? 6 : 9;
    const ix = rightX + innerPad;
    const iy = topY + innerPad;
    const iw = rightW - innerPad * 2;
    const ih = usableH - innerPad * 2;

    // NavigationHeader slot
    const navH = Math.round(ih * 0.24);
    const navRect = { x: ix, y: iy, w: iw, h: navH };
    const searchRect = { x: ix + 5, y: iy + 5, w: Math.round(iw * 0.54), h: navH - 10 };
    const linkRect = { x: ix + iw - Math.round(iw * 0.34) - 5, y: iy + 5, w: Math.round(iw * 0.34), h: navH - 10 };

    // Lower body: Sidebar + PageContent
    const bodyY = iy + navH + (compact ? 5 : 7);
    const bodyH = ih - navH - (compact ? 5 : 7);
    const sideW = Math.round(iw * 0.28);
    const sideRect = { x: ix, y: bodyY, w: sideW, h: bodyH };
    const contentRect = { x: ix + sideW + (compact ? 5 : 7), y: bodyY, w: iw - sideW - (compact ? 5 : 7), h: bodyH };

    const slotMap = {
      nav: navRect,
      search: searchRect,
      link: linkRect,
      sidebar: sideRect,
      content: contentRect,
    };

    const drawSlot = (r, id, title, col) => {
      const isAct = active.id === id;
      const lift = isAct ? -1.5 * pulse : 0;
      roundRect(ctx, r.x, r.y + lift, r.w, r.h, 5);
      ctx.fillStyle = isAct ? col + '18' : '#f4f1ea';
      ctx.fill();
      ctx.strokeStyle = isAct ? col : 'rgba(30,28,26,0.14)';
      ctx.lineWidth = isAct ? 1.6 : 1;
      ctx.stroke();
      if (title && r.w > 26 && r.h > 10) {
        ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
        ctx.fillStyle = isAct ? col : PAPER_MUTED;
        ctx.textBaseline = 'middle';
        ctx.fillText(title, r.x + 5, r.y + lift + Math.min(r.h * 0.5, 11));
      }
    };

    // Draw outer NavigationHeader
    drawSlot(navRect, 'nav', '', '#6f42c1');
    // SearchBar inside nav
    drawSlot(searchRect, 'search', compact ? 'Search' : '🔍 SearchBar', '#0969da');
    // Link inside nav
    drawSlot(linkRect, 'link', 'Docs', '#0a7f5a');
    // Sidebar
    drawSlot(sideRect, 'sidebar', compact ? 'Side' : 'Sidebar', '#b45309');
    // Mini sidebar skeleton lines
    for (let k = 0; k < 3; k++) {
      const sy = sideRect.y + (compact ? 18 : 24) + k * (compact ? 9 : 13);
      if (sy + 4 < sideRect.y + sideRect.h - 4) {
        roundRect(ctx, sideRect.x + 5, sy, sideRect.w - 10 - (k % 2) * 6, 3.5, 2);
        ctx.fillStyle = active.id === 'sidebar' ? 'rgba(180,83,9,0.35)' : 'rgba(30,28,26,0.12)';
        ctx.fill();
      }
    }
    // PageContent
    drawSlot(contentRect, 'content', compact ? 'Content' : 'PageContent', '#be185d');
    // TableOfContents + DocumentationText inside PageContent
    const subPad = compact ? 4 : 6;
    const subTop = contentRect.y + (compact ? 16 : 22);
    const subH = contentRect.h - (compact ? 20 : 28);
    if (subH > 14) {
      const tocH = Math.round(subH * 0.34);
      roundRect(ctx, contentRect.x + subPad, subTop, contentRect.w - subPad * 2, tocH, 3);
      ctx.fillStyle = active.id === 'content' ? 'rgba(190,24,93,0.12)' : 'rgba(30,28,26,0.06)';
      ctx.fill();
      ctx.font = `500 ${compact ? 6.5 : 7.5}px ${MONO}`;
      ctx.fillStyle = active.id === 'content' ? '#be185d' : PAPER_MUTED;
      ctx.textBaseline = 'middle';
      ctx.fillText(compact ? '<TOC />' : '<TableOfContents />', contentRect.x + subPad + 4, subTop + tocH / 2);

      const docY = subTop + tocH + 4;
      const docH = subH - tocH - 4;
      roundRect(ctx, contentRect.x + subPad, docY, contentRect.w - subPad * 2, docH, 3);
      ctx.fillStyle = active.id === 'content' ? 'rgba(190,24,93,0.12)' : 'rgba(30,28,26,0.06)';
      ctx.fill();
      ctx.fillStyle = active.id === 'content' ? '#be185d' : PAPER_MUTED;
      ctx.fillText(compact ? '<DocText />' : '<DocumentationText />', contentRect.x + subPad + 4, docY + Math.min(docH / 2, 10));
    }

    // Animated blueprint bezier connector from JSX line to UI slot
    const target = slotMap[active.id];
    const x1 = pad + leftW - 2;
    const y1 = sourceAnchorY;
    const x2 = target.x;
    const y2 = target.y + target.h * 0.5;
    const mx = (x1 + x2) * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(mx, y1, mx, y2, x2, y2);
    ctx.strokeStyle = active.color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.lineDashOffset = -t * 18;
    ctx.stroke();
    ctx.setLineDash([]);
    drawGlowDot(ctx, x1, y1, 2.6, active.color);
    drawGlowDot(ctx, x2, y2, 2.6, active.color);
    ctx.restore();

    drawBadge(ctx, `<${active.label} />`, w, h, false);
  },

  // 2. Responsive Layout — GOV.UK Styles / Components / Patterns reflowing 3-col -> 2-col -> 1-col
  'responsive-layout': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 9 : 14;
    const bottomSafe = compact ? 26 : 32;
    const topRulerH = compact ? 18 : 22;

    // Smooth viewport width oscillation (or pointer-scrubbed)
    let normW;
    if (state.pointer.inside) {
      normW = clamp((state.pointer.x - 0.1) / 0.8, 0, 1);
    } else {
      // Smooth wave holding at wide (3-col), mid (2-col), narrow (1-col)
      const cyc = (t * 0.22) % 1;
      if (cyc < 0.26) normW = 1;
      else if (cyc < 0.44) normW = lerp(1, 0.52, easeInOutCubic((cyc - 0.26) / 0.18));
      else if (cyc < 0.56) normW = 0.52;
      else if (cyc < 0.72) normW = lerp(0.52, 0.08, easeInOutCubic((cyc - 0.56) / 0.16));
      else if (cyc < 0.86) normW = 0.08;
      else normW = lerp(0.08, 1, easeInOutCubic((cyc - 0.86) / 0.14));
    }

    const pxWidth = Math.round(lerp(360, 1080, normW));
    const cols = pxWidth >= 820 ? 3 : pxWidth >= 560 ? 2 : 1;
    const modeLabel = cols === 3 ? 'DESKTOP 3-COL' : cols === 2 ? 'TABLET 2-COL' : 'MOBILE 1-COL';
    const modeCol = cols === 3 ? '#1d70b8' : cols === 2 ? '#6f42c1' : '#0a7f5a';

    const maxFrameW = w - pad * 2;
    const minFrameW = Math.max(106, Math.round(maxFrameW * 0.36));
    const frameW = lerp(minFrameW, maxFrameW, normW);
    const frameX = (w - frameW) * 0.5;
    const frameY = pad + topRulerH;
    const frameH = h - frameY - bottomSafe;

    // Top width ruler bar
    const rulerY = pad + topRulerH * 0.45;
    ctx.strokeStyle = 'rgba(30,28,26,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(frameX, rulerY);
    ctx.lineTo(frameX + frameW, rulerY);
    ctx.moveTo(frameX, rulerY - 4);
    ctx.lineTo(frameX, rulerY + 4);
    ctx.moveTo(frameX + frameW, rulerY - 4);
    ctx.lineTo(frameX + frameW, rulerY + 4);
    ctx.stroke();

    // Centered width pill on ruler
    const dimTxt = `${pxWidth}px`;
    ctx.font = `700 ${compact ? 8.5 : 10}px ${MONO}`;
    const dimW = ctx.measureText(dimTxt).width + 10;
    roundRect(ctx, w * 0.5 - dimW * 0.5, rulerY - 7, dimW, 14, 4);
    ctx.fillStyle = PAPER_BG;
    ctx.fill();
    ctx.fillStyle = modeCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dimTxt, w * 0.5, rulerY + 0.5);
    ctx.textAlign = 'left';

    // Browser viewport frame
    roundRect(ctx, frameX, frameY, frameW, frameH, 7);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = modeCol + '66';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Mini browser chrome bar
    const barH = compact ? 12 : 16;
    ctx.save();
    roundRect(ctx, frameX, frameY, frameW, frameH, 7);
    ctx.clip();
    ctx.fillStyle = '#f1efe9';
    ctx.fillRect(frameX, frameY, frameW, barH);
    const dotColors = ['#e06c65', '#e2b659', '#6ab86d'];
    dotColors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(frameX + 8 + i * 7, frameY + barH * 0.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Resize handle on right edge
    ctx.fillStyle = modeCol;
    roundRect(ctx, frameX + frameW - 3.5, frameY + frameH * 0.42, 3, frameH * 0.22, 2);
    ctx.fill();

    // 3 GOV.UK Design System blocks (exact ref titles & links)
    const items = [
      { title: 'Styles', desc: 'Layout, typography & colour.', link: 'Browse our styles' },
      { title: 'Components', desc: 'Reusable forms & navigation.', link: 'Browse our components' },
      { title: 'Patterns', desc: 'Common user task flows.', link: 'Browse our patterns' },
    ];

    // Smoothly track target rects in state.custom for silky reflow
    if (!state.custom.cards) {
      state.custom.cards = items.map(() => ({ x: 0, y: 0, w: 80, h: 40, init: false }));
    }

    const innerPad = compact ? 7 : 11;
    const innerX = frameX + innerPad;
    const innerY = frameY + barH + innerPad;
    const innerW = frameW - innerPad * 2;
    const innerH = frameH - barH - innerPad * 2;
    const gapX = compact ? 6 : 10;
    const gapY = compact ? 5 : 8;

    const rows = Math.ceil(items.length / cols);
    const cellW = (innerW - gapX * (cols - 1)) / cols;
    const cellH = (innerH - gapY * (rows - 1)) / rows;

    items.forEach((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const tx = innerX + col * (cellW + gapX);
      const ty = innerY + row * (cellH + gapY);
      const tw = cellW;
      const th = cellH;

      const c = state.custom.cards[i];
      if (!c.init) {
        c.x = tx; c.y = ty; c.w = tw; c.h = th; c.init = true;
      } else {
        const k = 0.22;
        c.x = lerp(c.x, tx, k);
        c.y = lerp(c.y, ty, k);
        c.w = lerp(c.w, tw, k);
        c.h = lerp(c.h, th, k);
      }

      // Draw card content (clipped strictly inside card to prevent text overflow)
      ctx.save();
      roundRect(ctx, c.x, c.y, c.w, c.h, 4);
      ctx.fillStyle = '#faf9f6';
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,28,26,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.clip();

      const tx0 = c.x + (compact ? 5 : 8);
      const maxTxtW = Math.max(12, c.w - (compact ? 10 : 14));
      const titleSize = clamp(Math.min(c.h * 0.24, c.w * 0.135), 8, 12.5);
      ctx.font = `700 ${titleSize}px ${SANS}`;
      ctx.fillStyle = PAPER_INK;
      ctx.textBaseline = 'top';
      ctx.fillText(item.title, tx0, c.y + (compact ? 4 : 7), maxTxtW);

      // Body copy or clean skeleton lines depending on space
      if (c.h > 44 && !compact) {
        ctx.font = `400 ${clamp(titleSize * 0.72, 7.5, 9)}px ${SANS}`;
        ctx.fillStyle = PAPER_MUTED;
        ctx.fillText(item.desc, tx0, c.y + 7 + titleSize + 4, maxTxtW);
      } else if (c.h > 26) {
        roundRect(ctx, tx0, c.y + titleSize + 7, Math.max(18, c.w * 0.72), 3, 1.5);
        ctx.fillStyle = 'rgba(30,28,26,0.14)';
        ctx.fill();
      }

      // Blue underlined GOV.UK link
      const linkY = c.y + c.h - (compact ? 11 : 15);
      if (linkY > c.y + titleSize + 5) {
        const linkFont = clamp(titleSize * 0.72, 7, 9);
        ctx.font = `600 ${linkFont}px ${SANS}`;
        ctx.fillStyle = '#1d70b8';
        const linkTxt = c.w < 92 ? `Browse ${item.title.toLowerCase()}` : item.link;
        ctx.fillText(linkTxt, tx0, linkY, maxTxtW);
        const lw = Math.min(ctx.measureText(linkTxt).width, maxTxtW);
        ctx.fillRect(tx0, linkY + linkFont + 1, lw, 1);
      }
      ctx.restore();
    });

    ctx.restore();
    drawBadge(ctx, `${modeLabel} · ${pxWidth}px`, w, h, false);
  },

  // 3. API — GitHub REST API (GET /octocat -> HTTP/2.0 200 OK) with live animated packet exchange
  'api': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 9 : 14;
    const bottomSafe = compact ? 26 : 32;
    const usableH = h - pad * 2 - bottomSafe;

    const cycle = state.pointer.inside ? state.pointer.x : (t * 0.34) % 1;
    // 0..0.38: Request flies Client -> Server
    // 0.38..0.52: Server processing
    // 0.52..0.90: Response flies Server -> Client
    // 0.90..1.00: Settled 200 OK
    const reqP = clamp(cycle / 0.38, 0, 1);
    const procP = clamp((cycle - 0.38) / 0.14, 0, 1);
    const resP = clamp((cycle - 0.52) / 0.38, 0, 1);
    const isReq = cycle < 0.38;
    const isProc = cycle >= 0.38 && cycle < 0.52;
    const isRes = cycle >= 0.52;

    const topH = Math.round(usableH * 0.34);
    const midH = Math.round(usableH * 0.30);
    const botH = usableH - topH - midH;

    const cardW = w - pad * 2;
    const yReq = pad;
    const yMid = yReq + topH;
    const yRes = yMid + midH;

    // Top Card: Request (exact GitHub REST API ref)
    roundRect(ctx, pad, yReq, cardW, topH, 7);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = isReq ? '#0969da' : PAPER_LINE;
    ctx.lineWidth = isReq ? 1.5 : 1;
    ctx.stroke();

    const codeSz = compact ? 7.5 : 9.5;
    const tagW = drawTag(ctx, pad + 8, yReq + (compact ? 6 : 9), 'GET', '#ffffff', '#0969da', null, compact ? 7.5 : 8.5);
    ctx.font = `600 ${codeSz}px ${MONO}`;
    ctx.fillStyle = PAPER_INK;
    ctx.textBaseline = 'middle';
    ctx.fillText('/octocat', pad + 13 + tagW, yReq + (compact ? 12.5 : 16.5));

    if (!compact) {
      ctx.font = `500 8px ${MONO}`;
      ctx.fillStyle = PAPER_MUTED;
      ctx.fillText("gh api --method GET /octocat", pad + cardW - 155, yReq + 16.5);
    }

    ctx.font = `400 ${compact ? 7 : 8.5}px ${MONO}`;
    ctx.fillStyle = PAPER_MUTED;
    const hdrLine = compact
      ? "Accept: application/vnd.github+json"
      : "--header 'Accept: application/vnd.github+json'";
    ctx.fillText(hdrLine, pad + 8, yReq + topH - (compact ? 9 : 13), cardW - 16);

    // Middle Pipeline: Client <=====> GitHub API Server
    const nodeW = compact ? 54 : 74;
    const nodeH = compact ? 22 : 28;
    const cy = yMid + midH * 0.5;
    const lx = pad + 6;
    const rx = pad + cardW - nodeW - 6;

    // Client node
    roundRect(ctx, lx, cy - nodeH / 2, nodeW, nodeH, 6);
    ctx.fillStyle = isReq ? '#eaf3ff' : PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = isReq ? '#0969da' : PAPER_LINE;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.font = `600 ${compact ? 8 : 9.5}px ${MONO}`;
    ctx.fillStyle = PAPER_INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Client', lx + nodeW / 2, cy + 0.5);

    // Server node
    roundRect(ctx, rx, cy - nodeH / 2, nodeW, nodeH, 6);
    ctx.fillStyle = isProc ? '#fef3c7' : isRes ? '#e8f7ee' : PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = isProc ? '#d97706' : isRes ? '#1a7f37' : PAPER_LINE;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = PAPER_INK;
    ctx.fillText(compact ? 'API' : 'GitHub API', rx + nodeW / 2, cy + 0.5);
    ctx.textAlign = 'left';

    // Two tracks: upper = request (->), lower = response (<-)
    const wireL = lx + nodeW + 6;
    const wireR = rx - 6;
    const reqY = cy - (compact ? 5 : 7);
    const resY = cy + (compact ? 5 : 7);

    ctx.strokeStyle = 'rgba(30,28,26,0.16)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(wireL, reqY);
    ctx.lineTo(wireR, reqY);
    ctx.moveTo(wireL, resY);
    ctx.lineTo(wireR, resY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Moving request packet
    if (isReq) {
      const px = lerp(wireL, wireR, easeInOutCubic(reqP));
      ctx.strokeStyle = '#0969da';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wireL, reqY);
      ctx.lineTo(px, reqY);
      ctx.stroke();
      drawGlowDot(ctx, px, reqY, 3.5, '#0969da');
    } else if (isProc) {
      const ringR = 5 + procP * 8;
      ctx.strokeStyle = `rgba(217, 119, 6, ${1 - procP})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rx + nodeW / 2, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const px = lerp(wireR, wireL, easeInOutCubic(resP));
      ctx.strokeStyle = '#1a7f37';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wireR, resY);
      ctx.lineTo(px, resY);
      ctx.stroke();
      drawGlowDot(ctx, px, resY, 3.5, '#1a7f37');
    }

    // Bottom Card: Response (exact GitHub REST API ref)
    const resAlpha = isRes ? smoothstep(0.15, 0.75, resP) : 0.35;
    roundRect(ctx, pad, yRes, cardW, botH, 7);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = resAlpha > 0.7 ? '#1a7f37' : PAPER_LINE;
    ctx.lineWidth = resAlpha > 0.7 ? 1.5 : 1;
    ctx.stroke();

    ctx.save();
    ctx.globalAlpha = resAlpha;
    const stW = drawTag(
      ctx,
      pad + 8,
      yRes + (compact ? 6 : 9),
      '200 OK',
      '#ffffff',
      '#1a7f37',
      null,
      compact ? 7.5 : 8.5
    );
    ctx.font = `600 ${codeSz}px ${MONO}`;
    ctx.fillStyle = PAPER_INK;
    ctx.textBaseline = 'middle';
    ctx.fillText('HTTP/2.0', pad + 13 + stW, yRes + (compact ? 12.5 : 16.5));

    ctx.font = `400 ${compact ? 7 : 8.5}px ${MONO}`;
    ctx.fillStyle = PAPER_MUTED;
    ctx.fillText('Access-Control-Allow-Origin: *', pad + 8, yRes + botH - (compact ? 9 : 13), cardW - 16);
    ctx.restore();

    const statusBadge = isReq ? 'REQUEST -> /octocat' : isProc ? 'SERVER · 38ms' : 'HTTP/2.0 200 OK · 42ms';
    drawBadge(ctx, statusBadge, w, h, false);
  },

  // 4. Environment Variable — .env (HELLO / OPENAI_API_KEY) -> index.js (process.env.HELLO) -> node output
  'environment-variable': (ctx, w, h, t, state) => {
    drawPaperBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 8 : 13;
    const bottomSafe = compact ? 26 : 30;
    const usableH = h - pad * 2 - bottomSafe;
    const gap = compact ? 5 : 8;
    const cardW = w - pad * 2;

    const h1 = Math.round(usableH * 0.35);
    const h2 = Math.round(usableH * 0.34);
    const h3 = usableH - h1 - h2 - gap * 2;
    const y1 = pad;
    const y2 = y1 + h1 + gap;
    const y3 = y2 + h2 + gap;

    const phase = state.pointer.inside ? state.pointer.x : (t * 0.28) % 1;
    const injectP = smoothstep(0.12, 0.52, phase);
    const outP = smoothstep(0.55, 0.85, phase);

    const fCode = compact ? 7.5 : 9.5;
    const fSmall = compact ? 6.8 : 8.2;

    // Card 1: # .env
    roundRect(ctx, pad, y1, cardW, h1, 7);
    ctx.fillStyle = '#fafbfd';
    ctx.fill();
    ctx.strokeStyle = injectP > 0.05 && injectP < 0.95 ? '#b31d28' : PAPER_LINE;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = `500 ${fSmall}px ${MONO}`;
    ctx.fillStyle = '#6e7781';
    ctx.textBaseline = 'top';
    ctx.fillText('# .env', pad + 9, y1 + (compact ? 4 : 6));
    drawTag(ctx, pad + cardW - (compact ? 44 : 54), y1 + 4, 'VAULT', '#b31d28', '#ffebe9', '#ffcecb', compact ? 6.5 : 7.5);

    const envLine1Y = y1 + (compact ? 15 : 22);
    const envLine2Y = y1 + (compact ? 26 : 37);

    // Highlight HELLO key
    ctx.font = `600 ${fCode}px ${MONO}`;
    const k1 = 'HELLO';
    const k1W = ctx.measureText(k1).width;
    if (injectP > 0.05) {
      roundRect(ctx, pad + 7, envLine1Y - 2, k1W + 4, fCode + 4, 3);
      ctx.fillStyle = `rgba(179, 29, 40, ${0.14 * Math.sin(injectP * Math.PI) + 0.08})`;
      ctx.fill();
    }
    ctx.fillStyle = '#b31d28';
    ctx.fillText(k1, pad + 9, envLine1Y);
    ctx.fillStyle = PAPER_INK;
    ctx.fillText('=', pad + 9 + k1W, envLine1Y);
    ctx.fillStyle = '#032f62';
    ctx.fillText('"Dotenv"', pad + 9 + k1W + ctx.measureText('=').width, envLine1Y);

    // Masked secret line
    ctx.fillStyle = '#b31d28';
    const k2 = 'OPENAI_API_KEY';
    ctx.fillText(k2, pad + 9, envLine2Y);
    const k2W = ctx.measureText(k2).width;
    ctx.fillStyle = PAPER_INK;
    ctx.fillText('=', pad + 9 + k2W, envLine2Y);
    ctx.fillStyle = '#6e7781';
    ctx.fillText(compact ? '"••••••••"' : '"••••••••-••••-4a9f"', pad + 9 + k2W + ctx.measureText('=').width, envLine2Y);

    // Card 2: // index.js
    roundRect(ctx, pad, y2, cardW, h2, 7);
    ctx.fillStyle = PAPER_CARD;
    ctx.fill();
    ctx.strokeStyle = injectP > 0.4 && outP < 0.5 ? '#6f42c1' : PAPER_LINE;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = `500 ${fSmall}px ${MONO}`;
    ctx.fillStyle = '#6e7781';
    ctx.fillText('// index.js', pad + 9, y2 + (compact ? 4 : 6));

    const jsL1 = y2 + (compact ? 15 : 22);
    const jsL2 = y2 + (compact ? 26 : 37);
    ctx.font = `500 ${fCode}px ${MONO}`;
    ctx.fillStyle = '#6f42c1';
    ctx.fillText("require('dotenv').config()", pad + 9, jsL1);

    const pre = 'console.log(`Hello ${process.env.';
    const keyRef = 'HELLO';
    const suf = '}`)';
    ctx.fillStyle = PAPER_INK;
    ctx.fillText(pre, pad + 9, jsL2);
    const preW = ctx.measureText(pre).width;
    const keyRefW = ctx.measureText(keyRef).width;
    if (injectP > 0.3) {
      roundRect(ctx, pad + 7 + preW, jsL2 - 2, keyRefW + 4, fCode + 4, 3);
      ctx.fillStyle = 'rgba(179, 29, 40, 0.16)';
      ctx.fill();
    }
    ctx.fillStyle = '#b31d28';
    ctx.fillText(keyRef, pad + 9 + preW, jsL2);
    ctx.fillStyle = PAPER_INK;
    ctx.fillText(suf, pad + 9 + preW + keyRefW, jsL2);

    // Card 3: $ node index.js terminal output
    roundRect(ctx, pad, y3, cardW, h3, 7);
    ctx.fillStyle = '#18211d';
    ctx.fill();
    ctx.strokeStyle = outP > 0.6 ? TERM_MINT + '88' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = `500 ${fSmall}px ${MONO}`;
    ctx.fillStyle = '#8fa399';
    ctx.fillText('$ node index.js', pad + 9, y3 + (compact ? 4 : 7));

    ctx.save();
    ctx.globalAlpha = outP;
    ctx.font = `500 ${fSmall}px ${MONO}`;
    ctx.fillStyle = TERM_MINT;
    ctx.fillText('◇ injected env (2) from .env', pad + 9, y3 + (compact ? 14 : 21));
    ctx.font = `700 ${fCode}px ${MONO}`;
    ctx.fillStyle = TERM_CREAM;
    ctx.fillText('Hello Dotenv', pad + 9, y3 + (compact ? 25 : 35));
    ctx.restore();

    // Animated glowing connector curve from .env HELLO -> process.env.HELLO
    const sx = pad + 9 + k1W * 0.5;
    const sy = envLine1Y + fCode + 2;
    const ex = Math.min(pad + 9 + preW + keyRefW * 0.5, pad + cardW - 14);
    const ey = jsL2 - 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(179, 29, 40, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(sx, sy + 18, ex, ey - 18, ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    if (injectP > 0.02 && injectP < 0.98) {
      const u = injectP;
      const inv = 1 - u;
      const bx = inv * inv * inv * sx + 3 * inv * inv * u * sx + 3 * inv * u * u * ex + u * u * u * ex;
      const by = inv * inv * inv * sy + 3 * inv * inv * u * (sy + 18) + 3 * inv * u * u * (ey - 18) + u * u * u * ey;
      drawGlowDot(ctx, bx, by, 3, '#b31d28');
    }
    ctx.restore();

    drawBadge(ctx, outP > 0.6 ? 'ENV INJECTED · HELLO="Dotenv"' : 'READING .env -> process.env', w, h, false);
  },

  // 5. Stack Trace — Exact Node.js dark terminal: readTitle (card.cjs:2:21) <- renderCard (card.cjs:6:10)
  'stack-trace': (ctx, w, h, t, state) => {
    drawTermBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 10 : 18;
    const bottomSafe = compact ? 28 : 34;
    const usableH = h - pad * 2 - bottomSafe;

    const frames = [
      { fn: 'readTitle', loc: 'card.cjs:2:21', role: 'ROOT CAUSE', isRoot: true },
      { fn: 'renderCard', loc: 'card.cjs:6:10', role: 'CALLER', isRoot: false },
      { fn: 'main', loc: 'card.cjs:11:3', role: 'ENTRY', isRoot: false },
    ];

    const cycle = state.pointer.inside ? state.pointer.x : (t * 0.32) % 1;
    // Unwind frames from top (crash) down to caller, highlighting root cause
    const activeFrame = cycle < 0.55 ? 0 : cycle < 0.8 ? 1 : 2;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);

    // Header: TypeError banner
    const hdrH = compact ? 22 : 28;
    roundRect(ctx, pad, pad, w - pad * 2, hdrH, 6);
    ctx.fillStyle = 'rgba(242, 161, 131, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 161, 131, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = TERM_CORAL;
    ctx.beginPath();
    ctx.arc(pad + 11, pad + hdrH / 2, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `700 ${compact ? 8 : 10}px ${MONO}`;
    ctx.fillStyle = TERM_CORAL;
    ctx.textBaseline = 'middle';
    ctx.fillText(
      compact ? 'TypeError: title is undefined' : 'TypeError: Cannot read properties of undefined (title)',
      pad + 20,
      pad + hdrH / 2 + 0.5,
      w - pad * 2 - 26
    );

    // Stack rows matching ref layout: left mint function name, right cream file:line:col, crisp divider lines
    const listTop = pad + hdrH + (compact ? 10 : 16);
    const visibleFrames = compact ? frames.slice(0, 2) : frames;
    const rowH = (usableH - hdrH - (compact ? 12 : 20)) / visibleFrames.length;
    const fnSize = compact ? 13 : 18;
    const locSize = compact ? 11.5 : 15;

    visibleFrames.forEach((fr, i) => {
      const ry = listTop + i * rowH;
      const isAct = i === activeFrame;
      const appear = clamp((cycle * 3.5) - i * 0.25, 0.35, 1);

      ctx.save();
      ctx.globalAlpha = appear;

      if (isAct) {
        roundRect(ctx, pad - 4, ry + 2, w - pad * 2 + 8, rowH - 6, 6);
        ctx.fillStyle = fr.isRoot
          ? `rgba(242, 161, 131, ${0.1 + 0.06 * pulse})`
          : 'rgba(154, 217, 165, 0.08)';
        ctx.fill();
        ctx.fillStyle = fr.isRoot ? TERM_CORAL : TERM_MINT;
        ctx.fillRect(pad - 4, ry + 6, 3, rowH - 14);
      }

      // "at" prefix + mint function name (exact ref style)
      const midY = ry + rowH * 0.48;
      ctx.font = `500 ${compact ? 8.5 : 10.5}px ${MONO}`;
      ctx.fillStyle = 'rgba(236, 233, 221, 0.42)';
      ctx.textBaseline = 'middle';
      ctx.fillText('at', pad + 4, midY + 1);

      ctx.font = `600 ${fnSize}px ${MONO}`;
      ctx.fillStyle = fr.isRoot && isAct ? TERM_CORAL : TERM_MINT;
      ctx.fillText(fr.fn, pad + (compact ? 20 : 26), midY);

      // Right-aligned file:line:col (exact ref style)
      ctx.font = `500 ${locSize}px ${MONO}`;
      ctx.fillStyle = TERM_CREAM;
      ctx.textAlign = 'right';
      ctx.fillText(fr.loc, w - pad - 4, midY);
      ctx.textAlign = 'left';

      // Crisp horizontal divider line (exact ref look)
      ctx.strokeStyle = TERM_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, ry + rowH - 1);
      ctx.lineTo(w - pad, ry + rowH - 1);
      ctx.stroke();

      ctx.restore();
    });

    // Animated unwinding arrow along left gutter (caller -> root cause)
    if (visibleFrames.length >= 2) {
      const gx = pad - 1;
      const yBot = listTop + rowH * 1.48;
      const yTop = listTop + rowH * 0.48;
      const arrowY = lerp(yBot, yTop, easeOutCubic((t * 0.65) % 1));
      drawGlowDot(ctx, gx, arrowY, 2.4, TERM_CORAL);
    }

    const badgeTxt = activeFrame === 0 ? 'FRAME #0 · card.cjs:2:21 (ROOT)' : `FRAME #${activeFrame} · ${frames[activeFrame].fn}()`;
    if (!state.isCleanThumb) drawBadge(ctx, badgeTxt, w, h, true);
  },

  // 6. State — Exact ref: 翻一页 (页码 3 字号 16) -> 放大字 (页码 3 字号 20), showing preserved state!
  'state': (ctx, w, h, t, state) => {
    drawTermBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 10 : 18;
    const bottomSafe = compact ? 28 : 34;

    const cycle = state.pointer.inside ? state.pointer.x : (t * 0.28) % 1;
    // 0..0.45: Action 1 "翻一页" -> 页码 3, 字号 16
    // 0.45..1.0: Action 2 "放大字" -> 页码 3 (preserved!), 字号 20
    const isEnlarged = cycle >= 0.48;
    const transP = isEnlarged ? smoothstep(0.48, 0.64, cycle) : 0;
    const liveFontSize = Math.round(lerp(16, 20, transP));
    const flash = isEnlarged ? Math.max(0, 1 - (cycle - 0.48) * 4.5) : Math.max(0, 1 - cycle * 4.5);

    // Top live state store bar
    const topBarH = compact ? 24 : 30;
    roundRect(ctx, pad, pad, w - pad * 2, topBarH, 6);
    ctx.fillStyle = TERM_SURFACE;
    ctx.fill();
    ctx.strokeStyle = TERM_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 ${compact ? 8 : 9.5}px ${MONO}`;
    ctx.fillStyle = 'rgba(236,233,221,0.55)';
    ctx.textBaseline = 'middle';
    ctx.fillText('state =', pad + 10, pad + topBarH / 2 + 0.5);

    // Live state pills: page: 3 (locked) and fontSize: 16 -> 20
    const p1X = pad + (compact ? 54 : 66);
    const p1W = drawTag(
      ctx,
      p1X,
      pad + (topBarH - (compact ? 14 : 17)) / 2,
      'page: 3',
      TERM_MINT,
      'rgba(154, 217, 165, 0.14)',
      'rgba(154, 217, 165, 0.35)',
      compact ? 7.5 : 9
    );
    drawTag(
      ctx,
      p1X + p1W + 6,
      pad + (topBarH - (compact ? 14 : 17)) / 2,
      `fontSize: ${liveFontSize}`,
      isEnlarged ? TERM_CYAN : TERM_CREAM,
      isEnlarged ? `rgba(142, 208, 214, ${0.18 + 0.22 * flash})` : 'rgba(236, 233, 221, 0.08)',
      isEnlarged ? TERM_CYAN : 'rgba(236, 233, 221, 0.2)',
      compact ? 7.5 : 9
    );

    // Two exact ref rows:
    // Row 0: 翻一页   页码 3   字号 16
    // Row 1: 放大字   页码 3   字号 20
    const rows = [
      { action: '翻一页', page: '3', size: '16', active: !isEnlarged },
      { action: '放大字', page: '3', size: '20', active: isEnlarged },
    ];

    const listY = pad + topBarH + (compact ? 10 : 16);
    const rowH = (h - listY - bottomSafe - 4) / 2;
    const actFont = compact ? 13 : 19;
    const valFont = compact ? 14 : 21;

    rows.forEach((r, i) => {
      const ry = listY + i * rowH;
      const midY = ry + rowH * 0.48;

      if (r.active) {
        roundRect(ctx, pad - 4, ry + 2, w - pad * 2 + 8, rowH - 6, 6);
        ctx.fillStyle = `rgba(142, 208, 214, ${0.09 + 0.08 * flash})`;
        ctx.fill();
        ctx.fillStyle = TERM_CYAN;
        ctx.fillRect(pad - 4, ry + 7, 3, rowH - 16);
      }

      ctx.save();
      ctx.globalAlpha = r.active ? 1 : 0.42;
      ctx.textBaseline = 'middle';

      // Left cyan action label
      ctx.font = `600 ${actFont}px ${SANS}`;
      ctx.fillStyle = TERM_CYAN;
      ctx.fillText(r.action, pad + 6, midY);

      // Middle: 页码 3
      const col2X = pad + (w - pad * 2) * 0.36;
      ctx.font = `700 ${valFont}px ${SANS}`;
      ctx.fillStyle = TERM_CREAM;
      ctx.fillText('页码', col2X, midY);
      const wPage = ctx.measureText('页码 ').width;
      ctx.font = `700 ${valFont}px ${MONO}`;
      ctx.fillStyle = r.active && isEnlarged ? TERM_MINT : TERM_CREAM;
      ctx.fillText(r.page, col2X + wPage, midY + 0.5);

      // Right: 字号 16 / 20
      const col3X = pad + (w - pad * 2) * 0.68;
      ctx.font = `700 ${valFont}px ${SANS}`;
      ctx.fillStyle = TERM_CREAM;
      ctx.fillText('字号', col3X, midY);
      const wSize = ctx.measureText('字号 ').width;
      ctx.font = `700 ${valFont}px ${MONO}`;
      ctx.fillStyle = r.active && isEnlarged ? TERM_CYAN : TERM_CREAM;
      ctx.fillText(r.size, col3X + wSize, midY + 0.5);

      // Divider
      ctx.strokeStyle = TERM_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, ry + rowH - 1);
      ctx.lineTo(w - pad, ry + rowH - 1);
      ctx.stroke();
      ctx.restore();
    });

    if (!state.isCleanThumb) drawBadge(ctx, isEnlarged ? '字号 16->20 · 页码仍为 3' : '翻一页 · 页码 3 · 字号 16', w, h, true);
  },

  // 7. Minimal Repro — Stripping unrelated files down to the 3-line bug core: 输入 秒数 = 0 -> 实际 缺少起点
  'minimal-repro': (ctx, w, h, t, state) => {
    drawTermBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 10 : 16;
    const bottomSafe = compact ? 28 : 34;

    const cycle = state.pointer.inside ? state.pointer.x : (t * 0.25) % 1;
    // 0..0.38: Strip away 4 unrelated modules, keeping only bug core
    // 0.38..1.0: Execute minimal repro: 输入 秒数 = 0 -> if (!sec) -> 实际 缺少起点
    const stripP = smoothstep(0.05, 0.38, cycle);
    const execP = smoothstep(0.42, 0.72, cycle);

    // Top module strip bar (5 modules -> 4 fade & cross out, 1 glows)
    const mods = ['auth.js', 'ui.js', 'cache.js', 'start.js', 'log.js'];
    const modH = compact ? 18 : 22;
    const modGap = compact ? 4 : 6;
    const modW = (w - pad * 2 - modGap * (mods.length - 1)) / mods.length;

    mods.forEach((m, i) => {
      const mx = pad + i * (modW + modGap);
      const isCore = i === 3;
      const fade = isCore ? 1 : lerp(0.95, 0.18, clamp(stripP * 1.3 - i * 0.12, 0, 1));
      ctx.save();
      ctx.globalAlpha = fade;
      roundRect(ctx, mx, pad, modW, modH, 4);
      ctx.fillStyle = isCore ? 'rgba(242, 161, 131, 0.18)' : TERM_SURFACE;
      ctx.fill();
      ctx.strokeStyle = isCore ? TERM_CORAL : TERM_LINE;
      ctx.lineWidth = isCore ? 1.4 : 1;
      ctx.stroke();

      ctx.font = `600 ${compact ? 6.8 : 8.5}px ${MONO}`;
      ctx.fillStyle = isCore ? TERM_CORAL : TERM_CREAM;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m, mx + modW / 2, pad + modH / 2 + 0.5);
      if (!isCore && stripP > 0.3) {
        ctx.strokeStyle = 'rgba(236,233,221,0.45)';
        ctx.beginPath();
        ctx.moveTo(mx + 4, pad + modH / 2);
        ctx.lineTo(mx + modW - 4, pad + modH / 2);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.restore();
    });

    // Minimal 1-line bug expression pill
    const exprY = pad + modH + (compact ? 7 : 11);
    const exprH = compact ? 20 : 24;
    roundRect(ctx, pad, exprY, w - pad * 2, exprH, 5);
    ctx.fillStyle = TERM_SURFACE;
    ctx.fill();
    ctx.strokeStyle = execP > 0.2 ? 'rgba(242, 161, 131, 0.5)' : TERM_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 ${compact ? 7.5 : 9.5}px ${MONO}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TERM_CYAN;
    ctx.fillText('if (!sec)', pad + 8, exprY + exprH / 2 + 0.5);
    const wIf = ctx.measureText('if (!sec) ').width;
    ctx.fillStyle = TERM_CORAL;
    ctx.fillText('return "缺少起点"', pad + 8 + wIf, exprY + exprH / 2 + 0.5);
    if (!compact) {
      ctx.fillStyle = 'rgba(236,233,221,0.48)';
      ctx.textAlign = 'right';
      ctx.fillText('!0 === true', w - pad - 8, exprY + exprH / 2 + 0.5);
      ctx.textAlign = 'left';
    }

    // Exact 2-row ref comparison:
    // 输入   秒数 = 0
    // 实际   缺少起点
    const rowsY = exprY + exprH + (compact ? 8 : 12);
    const rowH = (h - rowsY - bottomSafe - 2) / 2;
    const lblSize = compact ? 13 : 18;
    const valSize = compact ? 15 : 21;

    // Row 1: 输入 秒数 = 0
    const mid1 = rowsY + rowH * 0.48;
    ctx.font = `600 ${lblSize}px ${SANS}`;
    ctx.fillStyle = TERM_CORAL;
    ctx.textBaseline = 'middle';
    ctx.fillText('输入', pad + 4, mid1);

    const valX = pad + (w - pad * 2) * 0.28;
    ctx.font = `700 ${valSize}px ${SANS}`;
    ctx.fillStyle = TERM_CREAM;
    ctx.fillText('秒数 = ', valX, mid1);
    const wSec = ctx.measureText('秒数 = ').width;
    ctx.font = `700 ${valSize}px ${MONO}`;
    ctx.fillStyle = execP > 0.1 ? TERM_AMBER : TERM_CREAM;
    ctx.fillText('0', valX + wSec, mid1 + 0.5);

    ctx.strokeStyle = TERM_LINE;
    ctx.beginPath();
    ctx.moveTo(pad, rowsY + rowH - 1);
    ctx.lineTo(w - pad, rowsY + rowH - 1);
    ctx.stroke();

    // Row 2: 实际 缺少起点
    const mid2 = rowsY + rowH * 1.48;
    ctx.save();
    ctx.globalAlpha = lerp(0.35, 1, execP);
    if (execP > 0.5) {
      roundRect(ctx, pad - 2, rowsY + rowH + 3, w - pad * 2 + 4, rowH - 6, 5);
      ctx.fillStyle = 'rgba(242, 161, 131, 0.11)';
      ctx.fill();
    }
    ctx.font = `600 ${lblSize}px ${SANS}`;
    ctx.fillStyle = TERM_CORAL;
    ctx.fillText('实际', pad + 4, mid2);

    ctx.font = `700 ${valSize}px ${SANS}`;
    ctx.fillStyle = TERM_CORAL;
    ctx.fillText('缺少起点', valX, mid2);

    ctx.strokeStyle = TERM_LINE;
    ctx.beginPath();
    ctx.moveTo(pad, rowsY + rowH * 2 - 1);
    ctx.lineTo(w - pad, rowsY + rowH * 2 - 1);
    ctx.stroke();
    ctx.restore();

    const linesLeft = Math.round(lerp(480, 4, stripP));
    if (!state.isCleanThumb) drawBadge(ctx, stripP < 0.9 ? `STRIPPING · ${linesLeft} LINES` : '4 LINES · REPRO CONFIRMED', w, h, true);
  },

  // 8. Edge Case — Exact ref: 240 分钟 允许预订 vs 241 分钟 超出上限 with live boundary sweep
  'edge-case': (ctx, w, h, t, state) => {
    drawTermBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 10 : 18;
    const bottomSafe = compact ? 28 : 34;

    // Sweep minutes from 210 to 260, pausing at 240 and 241!
    let mins;
    if (state.pointer.inside) {
      mins = Math.round(lerp(200, 265, state.pointer.x));
    } else {
      const cyc = (t * 0.24) % 1;
      if (cyc < 0.28) mins = Math.round(lerp(210, 240, easeOutCubic(cyc / 0.28)));
      else if (cyc < 0.50) mins = 240;
      else if (cyc < 0.78) mins = 241;
      else mins = Math.round(lerp(241, 260, easeInOutCubic((cyc - 0.78) / 0.22)));
    }
    const isOver = mins > 240;
    const isEdge = mins === 240 || mins === 241;

    // Top Precision Boundary Ruler (200 .. 240 | 241 .. 265)
    const barY = pad + (compact ? 18 : 26);
    const barX = pad + 4;
    const barW = w - pad * 2 - 8;
    const mapX = (v) => barX + clamp((v - 200) / 65, 0, 1) * barW;
    const limitX = mapX(240.5);
    const curX = mapX(mins);

    // Safe zone (green) & Over zone (coral)
    roundRect(ctx, barX, barY - 4, limitX - barX, 8, [4, 0, 0, 4]);
    ctx.fillStyle = 'rgba(154, 217, 165, 0.22)';
    ctx.fill();
    roundRect(ctx, limitX, barY - 4, barX + barW - limitX, 8, [0, 4, 4, 0]);
    ctx.fillStyle = 'rgba(242, 161, 131, 0.24)';
    ctx.fill();

    // Vertical boundary wall at 240
    ctx.strokeStyle = TERM_AMBER;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(limitX, barY - 14);
    ctx.lineTo(limitX, barY + 14);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = `700 ${compact ? 7.5 : 9}px ${MONO}`;
    ctx.fillStyle = TERM_AMBER;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('MAX 240', limitX, barY - 15);

    // Live probe dot + value readout
    drawGlowDot(ctx, curX, barY, 4, isOver ? TERM_CORAL : TERM_MINT);
    ctx.font = `700 ${compact ? 8 : 9.5}px ${MONO}`;
    ctx.fillStyle = isOver ? TERM_CORAL : TERM_MINT;
    ctx.textBaseline = 'top';
    ctx.fillText(`${mins}m`, curX, barY + 9);
    ctx.textAlign = 'left';

    // Two exact ref rows:
    // 240 分钟     允许预订
    // 241 分钟     超出上限
    const rowsY = barY + (compact ? 26 : 36);
    const rowH = (h - rowsY - bottomSafe - 2) / 2;
    const numSz = compact ? 13 : 19;
    const resSz = compact ? 14 : 21;

    const rows = [
      { min: '240', unit: '分钟', status: '允许预订', active: !isOver, col: TERM_CREAM, hi: TERM_MINT },
      { min: '241', unit: '分钟', status: '超出上限', active: isOver, col: TERM_CORAL, hi: TERM_CORAL },
    ];

    rows.forEach((r, i) => {
      const ry = rowsY + i * rowH;
      const midY = ry + rowH * 0.48;

      if (r.active) {
        roundRect(ctx, pad - 4, ry + 2, w - pad * 2 + 8, rowH - 6, 6);
        ctx.fillStyle = i === 0 ? 'rgba(154, 217, 165, 0.11)' : 'rgba(242, 161, 131, 0.13)';
        ctx.fill();
        ctx.fillStyle = r.hi;
        ctx.fillRect(pad - 4, ry + 6, 3, rowH - 14);
      }

      ctx.save();
      ctx.globalAlpha = r.active ? 1 : 0.42;
      ctx.textBaseline = 'middle';

      // Left amber: 240 分钟 / 241 分钟
      ctx.font = `600 ${numSz}px ${MONO}`;
      ctx.fillStyle = TERM_AMBER;
      ctx.fillText(r.min, pad + 6, midY + 0.5);
      const wNum = ctx.measureText(r.min + ' ').width;
      ctx.font = `500 ${numSz * 0.92}px ${SANS}`;
      ctx.fillText(r.unit, pad + 6 + wNum, midY);

      // Right status: 允许预订 / 超出上限
      ctx.font = `700 ${resSz}px ${SANS}`;
      ctx.fillStyle = r.col;
      ctx.textAlign = 'right';
      ctx.fillText(r.status, w - pad - 6, midY);
      ctx.textAlign = 'left';

      ctx.strokeStyle = TERM_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, ry + rowH - 1);
      ctx.lineTo(w - pad, ry + rowH - 1);
      ctx.stroke();
      ctx.restore();
    });

    if (!state.isCleanThumb) drawBadge(
      ctx,
      isEdge ? `BOUNDARY · ${mins}m (${isOver ? '+1 OVER' : 'AT LIMIT'})` : `TEST INPUT · ${mins} 分钟`,
      w,
      h,
      true
    );
  },

  // 9. Mock Data — Exact ref: 小苍兰 剩余枝数 18 / 洋桔梗 剩余枝数 0 fed by live MOCK JSON vs LIVE DB toggle
  'mock-data': (ctx, w, h, t, state) => {
    drawTermBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 10 : 18;
    const bottomSafe = compact ? 28 : 34;

    const cycle = state.pointer.inside ? state.pointer.x : (t * 0.22) % 1;
    const useMock = cycle < 0.62;
    const packetP = (t * 0.9) % 1;

    // Top source switcher pill: MOCK JSON (2ms) | LIVE DB (140ms)
    const swH = compact ? 22 : 26;
    const swW = Math.min(w - pad * 2, compact ? 196 : 256);
    const swX = pad;
    const swY = pad;
    roundRect(ctx, swX, swY, swW, swH, 6);
    ctx.fillStyle = TERM_SURFACE;
    ctx.fill();
    ctx.strokeStyle = TERM_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();

    const halfW = swW / 2;
    const knobX = useMock ? swX + 2 : swX + halfW;
    roundRect(ctx, knobX, swY + 2, halfW - 2, swH - 4, 4);
    ctx.fillStyle = useMock ? 'rgba(184, 199, 242, 0.22)' : 'rgba(154, 217, 165, 0.2)';
    ctx.fill();
    ctx.strokeStyle = useMock ? TERM_LAVENDER : TERM_MINT;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `700 ${compact ? 7.5 : 9}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = useMock ? TERM_LAVENDER : 'rgba(236,233,221,0.45)';
    ctx.fillText('MOCK JSON · 2ms', swX + halfW * 0.5, swY + swH / 2 + 0.5);
    ctx.fillStyle = !useMock ? TERM_MINT : 'rgba(236,233,221,0.45)';
    ctx.fillText('LIVE DB · 140ms', swX + halfW * 1.5, swY + swH / 2 + 0.5);
    ctx.textAlign = 'left';

    // Flowing data pulse dot along connector from switcher to the 2 inventory cards
    const cardsY = swY + swH + (compact ? 12 : 18);
    const connX = swX + (useMock ? halfW * 0.5 : halfW * 1.5);
    ctx.strokeStyle = useMock ? 'rgba(184,199,242,0.35)' : 'rgba(154,217,165,0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(connX, swY + swH);
    ctx.lineTo(connX, cardsY);
    ctx.stroke();
    ctx.setLineDash([]);
    drawGlowDot(ctx, connX, lerp(swY + swH, cardsY, packetP), 2.5, useMock ? TERM_LAVENDER : TERM_MINT);

    // Exact 2 ref inventory cards with lavender-blue left accent bar:
    // Card 1: 小苍兰   剩余枝数 18
    // Card 2: 洋桔梗   剩余枝数 0
    const cardGap = compact ? 7 : 10;
    const cardH = (h - cardsY - bottomSafe - cardGap) / 2;
    const items = [
      { name: '小苍兰', qty: '18', inStock: true },
      { name: '洋桔梗', qty: '0', inStock: false },
    ];

    const nameSz = compact ? 14 : 20;
    const qtySz = compact ? 13 : 19;

    items.forEach((it, i) => {
      const cy = cardsY + i * (cardH + cardGap);
      const midY = cy + cardH * 0.52;

      // Dark slate card background matching ref
      ctx.fillStyle = '#1f2b27';
      ctx.fillRect(pad, cy, w - pad * 2, cardH);

      // Signature lavender-blue left accent bar (exact ref!)
      ctx.fillStyle = useMock ? TERM_LAVENDER : TERM_MINT;
      ctx.fillRect(pad, cy, compact ? 3.5 : 4.5, cardH);

      // Left flower name in soft lavender
      ctx.font = `600 ${nameSz}px ${SANS}`;
      ctx.fillStyle = TERM_LAVENDER;
      ctx.textBaseline = 'middle';
      ctx.fillText(it.name, pad + (compact ? 12 : 18), midY);

      // Right: 剩余枝数 18 / 0
      ctx.textAlign = 'right';
      ctx.font = `700 ${qtySz}px ${MONO}`;
      ctx.fillStyle = it.inStock ? TERM_CREAM : TERM_CORAL;
      const rightEdge = w - pad - (compact ? 10 : 16);
      ctx.fillText(it.qty, rightEdge, midY + 0.5);
      const wQty = ctx.measureText(it.qty + ' ').width;

      ctx.font = `700 ${qtySz * 0.92}px ${SANS}`;
      ctx.fillStyle = TERM_CREAM;
      ctx.fillText('剩余枝数', rightEdge - wQty, midY);
      ctx.textAlign = 'left';
    });

    if (!state.isCleanThumb) drawBadge(ctx, useMock ? 'FIXTURE · 有货(18) + 零库存(0)' : 'LIVE SCHEMA · IDENTICAL UI', w, h, true);
  },

  // 10. Regression — Exact ref: 改前 PASS (mint) vs 改后 FAIL (coral) with CI commit timeline & shipping diff
  'regression': (ctx, w, h, t, state) => {
    drawTermBg(ctx, w, h);
    const compact = w < 300;
    const pad = compact ? 10 : 18;
    const bottomSafe = compact ? 28 : 34;

    const cycle = state.pointer.inside ? state.pointer.x : (t * 0.25) % 1;
    // 0..0.42: v1.0 改前 -> PASS
    // 0.42..0.58: New commit pushed (feat: coupon)
    // 0.58..1.00: v1.1 改后 -> FAIL (REGRESSION!)
    const isAfter = cycle >= 0.52;
    const failPulse = isAfter ? 0.5 + 0.5 * Math.sin(t * 7) : 0;

    // Top mini CI commit timeline: v1.0 (✓✓✓) ---> feat: 改优惠 ---> v1.1 (✓✕✓)
    const tlY = pad + (compact ? 11 : 14);
    const xA = pad + 14;
    const xB = w * 0.5;
    const xC = w - pad - 14;

    ctx.strokeStyle = TERM_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xA, tlY);
    ctx.lineTo(xC, tlY);
    ctx.stroke();

    // Active progress line
    const progX = lerp(xA, xC, smoothstep(0.08, 0.62, cycle));
    ctx.strokeStyle = isAfter ? TERM_CORAL : TERM_MINT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xA, tlY);
    ctx.lineTo(progX, tlY);
    ctx.stroke();

    const nodes = [
      { x: xA, lbl: 'v1.0', col: TERM_MINT, done: true },
      { x: xB, lbl: compact ? 'commit' : 'feat: 优惠', col: TERM_AMBER, done: cycle >= 0.35 },
      { x: xC, lbl: 'v1.1', col: TERM_CORAL, done: isAfter },
    ];
    nodes.forEach((n) => {
      ctx.beginPath();
      ctx.arc(n.x, tlY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = n.done ? n.col : TERM_SURFACE;
      ctx.fill();
      ctx.strokeStyle = n.done ? n.col : TERM_LINE;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `600 ${compact ? 7 : 8.5}px ${MONO}`;
      ctx.fillStyle = n.done ? n.col : 'rgba(236,233,221,0.4)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(n.lbl, n.x, tlY + 7);
    });
    ctx.textAlign = 'left';

    // Exact 2-row ref display:
    // 改前   运费 ¥0     PASS
    // 改后   运费 ¥12    FAIL
    const rowsY = tlY + (compact ? 24 : 32);
    const rowH = (h - rowsY - bottomSafe - 2) / 2;
    const lblSz = compact ? 14 : 20;
    const statSz = compact ? 18 : 26;

    const rows = [
      {
        label: '改前',
        detail: '订单 ¥128 · 运费 ¥0',
        status: 'PASS',
        col: TERM_MINT,
        active: !isAfter,
      },
      {
        label: '改后',
        detail: '订单 ¥128 · 运费 ¥12',
        status: 'FAIL',
        col: TERM_CORAL,
        active: isAfter,
      },
    ];

    rows.forEach((r, i) => {
      const ry = rowsY + i * rowH;
      const midY = ry + rowH * 0.48;

      if (r.active) {
        roundRect(ctx, pad - 4, ry + 2, w - pad * 2 + 8, rowH - 6, 6);
        ctx.fillStyle = i === 0
          ? 'rgba(154, 217, 165, 0.10)'
          : `rgba(242, 161, 131, ${0.11 + 0.07 * failPulse})`;
        ctx.fill();
        ctx.fillStyle = r.col;
        ctx.fillRect(pad - 4, ry + 6, 3, rowH - 14);
      }

      ctx.save();
      ctx.globalAlpha = r.active ? 1 : 0.42;
      ctx.textBaseline = 'middle';

      // Left mint label: 改前 / 改后 (exact ref!)
      ctx.font = `600 ${lblSz}px ${SANS}`;
      ctx.fillStyle = TERM_MINT;
      ctx.fillText(r.label, pad + 6, midY);

      // Middle subtle shipping detail
      if (!compact) {
        ctx.font = `500 10px ${MONO}`;
        ctx.fillStyle = i === 1 && r.active ? TERM_CORAL : 'rgba(236,233,221,0.58)';
        ctx.fillText(r.detail, pad + 64, midY + 1);
      }

      // Right big bold PASS / FAIL (exact ref!)
      ctx.font = `800 ${statSz}px ${MONO}`;
      ctx.fillStyle = r.col;
      ctx.textAlign = 'right';
      ctx.fillText(r.status, w - pad - 6, midY + 1);
      ctx.textAlign = 'left';

      // Crisp divider
      ctx.strokeStyle = TERM_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, ry + rowH - 1);
      ctx.lineTo(w - pad, ry + rowH - 1);
      ctx.stroke();
      ctx.restore();
    });

    if (!state.isCleanThumb) drawBadge(ctx, isAfter ? 'REGRESSION · 运费 ¥0 -> ¥12' : 'v1.0 BASELINE · ALL PASS', w, h, true);
  },
};
