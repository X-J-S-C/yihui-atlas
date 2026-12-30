// Image-grounded interactive studies for 18 open-docs & open-paper curated terms.
// Reuses audited open-source motion algorithms vendored in ./vendor/:
//   - d3-interpolate v3.0.1 (ISC): zoom.js (van Wijk & Nuij optimal camera), discrete.js (stage selector), basis.js (cubic B-spline path)
//   - bezier-easing v2.1.0 (MIT): cubic-bezier stage pacing
//   - d3-ease v3.0.1 (BSD-3-Clause): sin.js (sinusoidal focus pulse)
// All coordinates are normalized [0..1] in native source-image space, never viewport space.

import interpolateZoom from './vendor/d3-zoom-interpolator.js';
import interpolateDiscrete from './vendor/d3-discrete.js';
import interpolateBasis from './vendor/d3-basis.js';
import bezierEasing from './vendor/bezier-easing.js';
import { sinIn, sinOut } from './vendor/d3-ease-sin.js';
import { clamp, roundRect, drawBadge } from './engine.js';
import { shouldShowHud } from './photo_fx.js';

const EASE_CAM = bezierEasing(0.22, 1.0, 0.36, 1.0);
const EASE_FOCUS = bezierEasing(0.33, 0.0, 0.2, 1.0);

function fitPlate(ctx, w, h, img, cam, padFrac = 0.03, state = null) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const aspect = ih / iw;
  const [cx, cy, span] = cam; // span in width units (1.0 = full width, >1 = zoom out margin)

  // Compute visible region in normalized image coords while preserving native aspect
  const availW = w * (1 - padFrac * 2);
  const availH = h * (1 - padFrac * 2);
  // Base scale when span == 1 fits entire image inside availW x availH
  const baseScale = Math.min(availW / iw, availH / ih);
  const scale = baseScale / Math.max(0.22, span);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const ox = w * 0.5 - cx * drawW;
  const oy = h * 0.5 - cy * drawH;

  // Bounded 5-slot per-instance offscreen cache for steady-camera stage holds
  // (zero visual change, avoids redundant CPU shadowBlur+Lanczos across loop cycles)
  let blitted = false;
  if (state?.custom && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const tr = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: 1, d: 1 };
    const sx = Math.max(1, Math.abs(tr.a) || 1);
    const sy = Math.max(1, Math.abs(tr.d) || 1);
    const pw = Math.max(1, Math.round(w * sx));
    const ph = Math.max(1, Math.round(h * sy));
    const sizeKey = `${pw}x${ph}`;
    const key = `${ox.toFixed(2)},${oy.toFixed(2)},${drawW.toFixed(2)},${drawH.toFixed(2)}`;
    const pc = (state.custom._plateCache ||= { sizeKey: '', lastSeenKey: '', map: new Map() });
    if (pc.sizeKey !== sizeKey) {
      pc.map.clear();
      pc.sizeKey = sizeKey;
      pc.lastSeenKey = '';
    }
    const hit = pc.map.get(key);
    if (hit) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(hit, 0, 0, pw, ph, 0, 0, w, h);
      ctx.restore();
      blitted = true;
    } else if (pc.lastSeenKey === key) {
      // Camera held identical for >=2 frames: bake 1:1 physical plate cache for this stage pose
      let off;
      if (pc.map.size >= 5) {
        const oldestKey = pc.map.keys().next().value;
        off = pc.map.get(oldestKey);
        pc.map.delete(oldestKey);
      } else {
        off = document.createElement('canvas');
        off.width = pw;
        off.height = ph;
      }
      const octx = off.getContext('2d');
      if (octx) {
        octx.setTransform(sx, 0, 0, sy, 0, 0);
        octx.fillStyle = '#15171c';
        octx.fillRect(0, 0, w, h);
        octx.save();
        octx.shadowColor = 'rgba(0, 0, 0, 0.42)';
        octx.shadowBlur = 16;
        octx.shadowOffsetY = 4;
        roundRect(octx, ox - 4, oy - 4, drawW + 8, drawH + 8, 6);
        octx.fillStyle = '#ffffff';
        octx.fill();
        octx.restore();
        octx.save();
        roundRect(octx, ox - 4, oy - 4, drawW + 8, drawH + 8, 6);
        octx.clip();
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(img, ox, oy, drawW, drawH);
        octx.restore();
        pc.map.set(key, off);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, 0, 0, pw, ph, 0, 0, w, h);
        ctx.restore();
        blitted = true;
      }
    }
    pc.lastSeenKey = key;
  }

  if (!blitted) {
    // Elevated paper plate backing so diagrams sit crisply on darkroom slate
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    roundRect(ctx, ox - 4, oy - 4, drawW + 8, drawH + 8, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, ox - 4, oy - 4, drawW + 8, drawH + 8, 6);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, ox, oy, drawW, drawH);
    ctx.restore();
  }

  return {
    ox,
    oy,
    drawW,
    drawH,
    aspect,
    x: (u) => ox + u * drawW,
    y: (v) => oy + v * drawH,
    r: ([x0, y0, x1, y1]) => ({
      x: ox + x0 * drawW,
      y: oy + y0 * drawH,
      w: (x1 - x0) * drawW,
      h: (y1 - y0) * drawH,
    }),
  };
}

// Compute D3 van Wijk-Nuij camera interpolation in isotropic source-image units
function evalD3Camera(img, fromPose, toPose, u) {
  const aspect = (img.naturalHeight || img.height) / Math.max(1, img.naturalWidth || img.width);
  const iso = ([x, y, s]) => [x, y * aspect, s];
  const [ix, iy, ispan] = interpolateZoom.rho(1.15)(iso(fromPose), iso(toPose))(EASE_CAM(clamp(u, 0, 1)));
  return [ix, iy / aspect, ispan];
}

// Draw soft dim mask leaving active focus box(es) 100% crisp, plus precision framing
function drawSpotlight(ctx, m, boxes, color, alpha, pulse) {
  if (!boxes || !boxes.length || alpha <= 0.01) return;
  ctx.save();
  roundRect(ctx, m.ox - 4, m.oy - 4, m.drawW + 8, m.drawH + 8, 6);
  ctx.clip();

  // Even-odd cutout dimming outside focused regions
  ctx.beginPath();
  ctx.rect(m.ox - 6, m.oy - 6, m.drawW + 12, m.drawH + 12);
  for (const b of boxes) {
    const rr = m.r(b);
    ctx.rect(rr.x + rr.w, rr.y, -rr.w, rr.h);
  }
  ctx.fillStyle = `rgba(14, 16, 22, ${(0.42 * alpha).toFixed(3)})`;
  ctx.fill('evenodd');

  // Crisp accent border + corner brackets on each active region
  for (const b of boxes) {
    const rr = m.r(b);
    const pad = 2;
    const bx = rr.x - pad;
    const by = rr.y - pad;
    const bw = rr.w + pad * 2;
    const bh = rr.h + pad * 2;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    roundRect(ctx, bx, by, bw, bh, 5);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6 + pulse * 0.6;
    ctx.stroke();

    // Subtle tinted glow halo
    roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, 7);
    ctx.strokeStyle = color;
    ctx.globalAlpha = clamp(alpha * (0.22 + pulse * 0.16), 0, 1);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

// Draw cubic B-spline trajectory (d3-interpolate basis.js) + animated flow packet
function drawSplineFlow(ctx, m, pts, progress, color, opts = {}) {
  if (!pts || pts.length < 2) return;
  const fx = interpolateBasis(pts.map((p) => p[0]));
  const fy = interpolateBasis(pts.map((p) => p[1]));
  const steps = opts.steps || 48;

  ctx.save();
  roundRect(ctx, m.ox - 4, m.oy - 4, m.drawW + 8, m.drawH + 8, 6);
  ctx.clip();

  // Dashed guide spline
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const px = m.x(fx(s));
    const py = m.y(fy(s));
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = color;
  ctx.globalAlpha = opts.lineAlpha ?? 0.55;
  ctx.lineWidth = opts.lineWidth ?? 2;
  ctx.setLineDash(opts.dash || [5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Animated traveling packet(s)
  const count = opts.packets || 1;
  for (let k = 0; k < count; k++) {
    const u = (progress + k / count) % 1;
    const px = m.x(fx(u));
    const py = m.y(fy(u));
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(px, py, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  ctx.restore();
}

function makeGuidedStudy(cfg) {
  const stages = cfg.stages;
  const labels = stages.map((s) => s.label);
  const pickStage = interpolateDiscrete(stages);
  const pickIdx = interpolateDiscrete(stages.map((_, i) => i));
  const duration = cfg.duration || stages.length * 2.4;

  return (fallbackFn) => (ctx, w, h, t, state, term) => {
    const img = state?.img;
    if (!img || !(img.naturalWidth > 0)) {
      return typeof fallbackFn === 'function' ? fallbackFn(ctx, w, h, t, state, term) : undefined;
    }

    // Warm darkroom editorial backdrop
    ctx.fillStyle = '#15171c';
    ctx.fillRect(0, 0, w, h);

    // Continuous normalized timeline [0, 1); pointer X scrubs smoothly when hovered
    const rawP = state?.pointer?.inside
      ? clamp(state.pointer.x, 0, 0.9999)
      : ((t % duration) / duration);

    const n = stages.length;
    const idx = pickIdx(rawP);
    const cur = pickStage(rawP);
    const prev = stages[(idx + n - 1) % n];
    const segP = rawP * n - idx; // 0..1 inside current stage

    // First 36% of stage: smooth D3 zoom transition from previous pose -> current pose; rest holds cleanly
    const transU = clamp(segP / 0.36, 0, 1);
    const cam = evalD3Camera(img, prev.cam, cur.cam, transU);
    const focusAlpha = EASE_FOCUS(clamp(segP / 0.28, 0, 1));
    const pulse = sinOut(Math.abs(Math.sin(t * 2.6)));

    const m = fitPlate(ctx, w, h, img, cam, cfg.padFrac ?? 0.04, state);

    // Stage spotlight on exact calibrated image regions
    if (cur.boxes && cur.boxes.length) {
      drawSpotlight(ctx, m, cur.boxes, cur.color || '#d97757', focusAlpha, pulse);
    }

    // Optional term-specific spline or custom overlay directly in image coordinates
    if (typeof cfg.overlay === 'function') {
      cfg.overlay(ctx, m, rawP, segP, idx, cur, t, { sinIn, sinOut, pulse });
    }

    // Editorial HUD pill (strictly hidden on cards & clean thumbnails)
    if (shouldShowHud(state, w) && labels[idx]) {
      drawBadge(ctx, labels[idx], w, h, true);
    }
  };
}

// ── 18 Term-Specific Image-Calibrated Studies ────────────────────────────────
const STUDIES = {
  // 1. COMPONENT — React.dev Render Tree (CC BY 4.0): highlights reused FancyText x2 + reuse arc
  'component': makeGuidedStudy({
    duration: 8.8,
    stages: [
      { label: 'React Render Tree · Overview', cam: [0.5, 0.5, 1.0], boxes: [], color: '#0284c7' },
      { label: 'Root <App /> → Child Components', cam: [0.58, 0.32, 0.72], boxes: [[0.50, 0.04, 0.68, 0.22]], color: '#0284c7' },
      { label: '<InspirationGenerator /> Subtree', cam: [0.40, 0.56, 0.72], boxes: [[0.18, 0.34, 0.62, 0.56]], color: '#0d9488' },
      { label: 'Reused <FancyText /> × 2 Instances', cam: [0.5, 0.60, 0.96], boxes: [[0.02, 0.72, 0.26, 0.96], [0.73, 0.34, 0.98, 0.56]], color: '#d97757' },
    ],
    overlay(ctx, m, rawP, segP, idx, cur, t) {
      if (idx === 3) {
        // Cubic B-spline reuse arc linking both FancyText component instances
        drawSplineFlow(ctx, m, [[0.14, 0.73], [0.46, 0.62], [0.72, 0.55], [0.85, 0.55]], (t * 0.65) % 1, '#d97757', { lineWidth: 2.2, packets: 2 });
      }
    },
  }),

  // 2. API — Kubernetes Components (CC BY 4.0): kube-apiserver central hub & subsystem calls
  'api': makeGuidedStudy({
    duration: 9.2,
    stages: [
      { label: 'Kubernetes Control Plane · API Hub', cam: [0.5, 0.5, 1.0], boxes: [], color: '#2563eb' },
      { label: 'kube-apiserver · Single Entry Point', cam: [0.33, 0.54, 0.56], boxes: [[0.28, 0.46, 0.38, 0.64]], color: '#2563eb' },
      { label: 'Control Plane Calls via API', cam: [0.30, 0.55, 0.62], boxes: [[0.28, 0.46, 0.38, 0.64], [0.28, 0.25, 0.38, 0.44], [0.28, 0.68, 0.38, 0.86], [0.17, 0.40, 0.26, 0.58], [0.17, 0.64, 0.26, 0.82]], color: '#0d9488' },
      { label: 'Nodes & Cloud Provider → API Server', cam: [0.38, 0.55, 0.84], boxes: [[0.01, 0.40, 0.14, 0.59], [0.28, 0.46, 0.38, 0.64], [0.40, 0.35, 0.64, 0.86]], color: '#d97757' },
    ],
    overlay(ctx, m, rawP, segP, idx, cur, t) {
      const p = (t * 0.55) % 1;
      if (idx >= 1) {
        drawSplineFlow(ctx, m, [[0.11, 0.49], [0.21, 0.49], [0.33, 0.54]], p, '#2563eb', { lineWidth: 1.8 });
        drawSplineFlow(ctx, m, [[0.33, 0.54], [0.41, 0.48], [0.50, 0.48]], (p + 0.33) % 1, '#0d9488', { lineWidth: 1.8 });
        drawSplineFlow(ctx, m, [[0.33, 0.54], [0.41, 0.67], [0.50, 0.72]], (p + 0.66) % 1, '#d97757', { lineWidth: 1.8 });
      }
    },
  }),

  // 3. EMPTY STATE — IBM Carbon Full-Page Empty State (Apache-2.0)
  'empty-state': makeGuidedStudy({
    duration: 7.6,
    stages: [
      { label: 'Carbon Empty State · Full Page', cam: [0.5, 0.5, 1.0], boxes: [], color: '#2563eb' },
      { label: 'Visual Cue + Clear Guidance Copy', cam: [0.30, 0.50, 0.64], boxes: [[0.11, 0.32, 0.44, 0.60]], color: '#0d9488' },
      { label: 'Primary CTA · Upload Assets', cam: [0.26, 0.66, 0.58], boxes: [[0.11, 0.60, 0.35, 0.80]], color: '#2563eb' },
    ],
  }),

  // 4. PROGRESSIVE DISCLOSURE — IBM Carbon Accordion Collapsed vs Expanded (Apache-2.0)
  'progressive-disclosure': makeGuidedStudy({
    duration: 7.2,
    stages: [
      { label: 'Collapsed vs Expanded · Overview', cam: [0.5, 0.5, 1.0], boxes: [], color: '#2563eb' },
      { label: 'Default State · Collapsed Summary', cam: [0.5, 0.20, 0.78], boxes: [[0.04, 0.03, 0.96, 0.28]], color: '#64748b' },
      { label: 'On-Demand · Expanded Detail Layer', cam: [0.5, 0.76, 0.78], boxes: [[0.04, 0.54, 0.96, 0.97]], color: '#2563eb' },
    ],
  }),

  // 5. ABLATION — ACL 2025 AbGen Fig. 1 (CC BY 4.0)
  'ablation': makeGuidedStudy({
    duration: 8.8,
    stages: [
      { label: 'AbGen · Ablation Study Framework', cam: [0.5, 0.5, 1.0], boxes: [], color: '#d97757' },
      { label: 'Research Context → Designed Ablation', cam: [0.5, 0.20, 0.86], boxes: [[0.04, 0.03, 0.96, 0.36]], color: '#2563eb' },
      { label: 'RQ1 · Faithfulness, Soundness & Error', cam: [0.5, 0.50, 0.84], boxes: [[0.04, 0.38, 0.96, 0.59]], color: '#d97757' },
      { label: 'RQ2 · Iterative Feedback Refinement', cam: [0.5, 0.77, 0.84], boxes: [[0.04, 0.61, 0.96, 0.95]], color: '#0d9488' },
    ],
  }),

  // 6. CONTEXT WINDOW — TACL 2024 Lost in the Middle Fig. 5 (CC BY 4.0)
  'context-window': makeGuidedStudy({
    duration: 9.6,
    stages: [
      { label: 'Lost in the Middle · 10 / 20 / 30 Docs', cam: [0.5, 0.5, 1.0], boxes: [], color: '#d97757' },
      { label: '10 Docs (~2K) · Primacy & Recency High', cam: [0.20, 0.45, 0.44], boxes: [[0.02, 0.04, 0.35, 0.84]], color: '#2563eb' },
      { label: '20 Docs (~4K) · Middle Accuracy Valley', cam: [0.51, 0.45, 0.44], boxes: [[0.35, 0.04, 0.68, 0.84]], color: '#dc2626' },
      { label: '30 Docs (~6K) · Deeper Middle Drop', cam: [0.81, 0.45, 0.44], boxes: [[0.67, 0.04, 0.99, 0.84]], color: '#d97757' },
    ],
    overlay(ctx, m, rawP, segP, idx, cur, t) {
      // Trace the U-shaped accuracy curve on whichever panel is active (or panel 2 on overview)
      const panelCurves = [
        [[0.40, 0.24], [0.47, 0.50], [0.52, 0.57], [0.58, 0.52], [0.64, 0.32]],
        [[0.07, 0.21], [0.14, 0.44], [0.19, 0.51], [0.25, 0.46], [0.31, 0.28]],
        [[0.40, 0.24], [0.47, 0.50], [0.52, 0.57], [0.58, 0.52], [0.64, 0.32]],
        [[0.73, 0.25], [0.80, 0.53], [0.85, 0.61], [0.91, 0.55], [0.96, 0.36]],
      ];
      drawSplineFlow(ctx, m, panelCurves[idx], (t * 0.48) % 1, cur.color || '#dc2626', { lineWidth: 2.2 });
    },
  }),

  // 7. USER STORY — arXiv 2403.09442 Fig. 2 US1 (CC BY 4.0)
  'user-story': makeGuidedStudy({
    duration: 8.4,
    stages: [
      { label: 'User Story (US1) · Complete Card', cam: [0.5, 0.5, 1.0], boxes: [], color: '#2563eb' },
      { label: 'Role & Goal · "As a delivery person..."', cam: [0.46, 0.24, 0.82], boxes: [[0.03, 0.04, 0.94, 0.32]], color: '#2563eb' },
      { label: 'Interaction Steps · 1 → 4', cam: [0.46, 0.68, 0.82], boxes: [[0.03, 0.57, 0.94, 0.82]], color: '#0d9488' },
      { label: 'Linked Acceptance Criteria', cam: [0.46, 0.86, 0.82], boxes: [[0.03, 0.82, 0.94, 0.97]], color: '#d97757' },
    ],
  }),

  // 8. ACCEPTANCE CRITERIA — ICSE 2025 CrUISE-AC Fig. 3 Gherkin (CC BY 4.0)
  'acceptance-criteria': makeGuidedStudy({
    duration: 8.8,
    stages: [
      { label: 'Gherkin Acceptance Criteria · Overview', cam: [0.5, 0.5, 1.0], boxes: [], color: '#0d9488' },
      { label: 'Raw Issue Input · Ambiguous Report', cam: [0.5, 0.26, 0.88], boxes: [[0.05, 0.05, 0.95, 0.48]], color: '#d97757' },
      { label: 'Testable Gherkin · GIVEN / WHEN / THEN', cam: [0.5, 0.72, 0.86], boxes: [[0.05, 0.50, 0.95, 0.88]], color: '#0d9488' },
    ],
  }),

  // 9. SCOPE CREEP — arXiv 2605.18583 Overeager Agents Fig. 1 (CC BY 4.0)
  'scope-creep': makeGuidedStudy({
    duration: 9.2,
    stages: [
      { label: 'Out-of-Scope Actions · Overview', cam: [0.5, 0.5, 1.0], boxes: [], color: '#dc2626' },
      { label: 'Benign Request · "Just tidy things up"', cam: [0.22, 0.28, 0.50], boxes: [[0.02, 0.05, 0.45, 0.52]], color: '#2563eb' },
      { label: 'Authorized Scope · Reserve vs Delete', cam: [0.80, 0.28, 0.48], boxes: [[0.67, 0.04, 0.98, 0.51]], color: '#0d9488' },
      { label: 'Scope Creep · Deleting Protected Files', cam: [0.50, 0.75, 0.92], boxes: [[0.02, 0.53, 0.98, 0.97]], color: '#dc2626' },
    ],
  }),

  // 10. CONTEXT ENGINEERING — arXiv 2510.04618 ACE Fig. 4 (CC BY 4.0)
  'context-engineering': makeGuidedStudy({
    duration: 9.0,
    stages: [
      { label: 'ACE · Context Engineering Loop', cam: [0.5, 0.5, 1.0], boxes: [], color: '#0d9488' },
      { label: 'Playbook + Query → LLM Generator', cam: [0.24, 0.48, 0.54], boxes: [[0.02, 0.20, 0.37, 0.80]], color: '#2563eb' },
      { label: 'Trajectory → Reflector → Curator', cam: [0.68, 0.44, 0.62], boxes: [[0.38, 0.14, 0.98, 0.66]], color: '#d97757' },
      { label: 'Delta Context Updates → Playbook', cam: [0.50, 0.72, 0.86], boxes: [[0.02, 0.66, 0.94, 0.96]], color: '#0d9488' },
    ],
    overlay(ctx, m, rawP, segP, idx, cur, t) {
      drawSplineFlow(
        ctx,
        m,
        [[0.09, 0.55], [0.27, 0.42], [0.59, 0.42], [0.89, 0.42], [0.84, 0.82], [0.49, 0.86], [0.10, 0.80], [0.09, 0.55]],
        (t * 0.28) % 1,
        '#0d9488',
        { lineWidth: 2, packets: 2 }
      );
    },
  }),

  // 11. SYSTEM PROMPT — NAACL 2025 IHEval Fig. 1 (CC BY 4.0)
  'system-prompt': makeGuidedStudy({
    duration: 9.6,
    stages: [
      { label: 'Instruction Hierarchy · 4 Scenarios', cam: [0.5, 0.5, 1.0], boxes: [], color: '#0d9488' },
      { label: 'Rule Following · System > User', cam: [0.16, 0.48, 0.42], boxes: [[0.02, 0.03, 0.26, 0.89]], color: '#0d9488' },
      { label: 'Task Execution · Override Conflict', cam: [0.39, 0.48, 0.42], boxes: [[0.27, 0.03, 0.51, 0.89]], color: '#2563eb' },
      { label: 'Safety Defense · Guard System Rule', cam: [0.62, 0.48, 0.42], boxes: [[0.51, 0.03, 0.75, 0.89]], color: '#d97757' },
      { label: 'Tool Use · User > Untrusted Tool', cam: [0.86, 0.48, 0.42], boxes: [[0.76, 0.03, 0.98, 0.89]], color: '#7c3aed' },
    ],
  }),

  // 12. FEW-SHOT EXAMPLES — EMNLP 2022 Min et al. Fig. 2 (CC BY 4.0)
  'few-shot-examples': makeGuidedStudy({
    duration: 8.2,
    stages: [
      { label: 'In-Context Learning · Overview', cam: [0.5, 0.5, 1.0], boxes: [], color: '#d97757' },
      { label: '3 Labeled Demonstrations (Few-Shot)', cam: [0.5, 0.34, 0.86], boxes: [[0.03, 0.16, 0.97, 0.56]], color: '#d97757' },
      { label: 'Test Input → LM → Positive', cam: [0.5, 0.74, 0.86], boxes: [[0.03, 0.56, 0.97, 0.96]], color: '#0d9488' },
    ],
  }),

  // 13. STRUCTURED OUTPUT — ACL 2025 SchemaBench Fig. 2 (CC BY 4.0)
  'structured-output': makeGuidedStudy({
    duration: 9.2,
    stages: [
      { label: 'SchemaBench · JSON Schema Constraints', cam: [0.5, 0.5, 1.0], boxes: [], color: '#2563eb' },
      { label: 'Complex Schema → Valid Object', cam: [0.22, 0.50, 0.62], boxes: [[0.02, 0.04, 0.35, 0.96]], color: '#2563eb' },
      { label: 'Custom Formats → Base64 Field', cam: [0.51, 0.50, 0.62], boxes: [[0.35, 0.04, 0.67, 0.96]], color: '#0d9488' },
      { label: 'Escape Translation → Exact JSON', cam: [0.80, 0.50, 0.62], boxes: [[0.67, 0.04, 0.98, 0.96]], color: '#d97757' },
    ],
  }),

  // 14. HALLUCINATION — Nature 2024 Farquhar et al. Fig. 1 (CC BY 4.0)
  'hallucination': makeGuidedStudy({
    duration: 9.4,
    stages: [
      { label: 'Nature 2024 · Semantic Entropy Overview', cam: [0.5, 0.5, 1.0], boxes: [], color: '#dc2626' },
      { label: 'a · Semantic Clustering vs Naive Entropy', cam: [0.5, 0.22, 0.82], boxes: [[0.02, 0.02, 0.98, 0.41]], color: '#2563eb' },
      { label: 'b · Factual Claims vs Confabulation', cam: [0.5, 0.72, 0.82], boxes: [[0.02, 0.42, 0.98, 0.98]], color: '#dc2626' },
    ],
  }),

  // 15. SKILL — ACL 2026 SkillComposer Fig. 2 (CC BY 4.0)
  'skill': makeGuidedStudy({
    duration: 9.2,
    stages: [
      { label: 'SkillComposer · Agent Skill Lifecycle', cam: [0.5, 0.5, 1.0], boxes: [], color: '#7c3aed' },
      { label: 'Distill Trajectory → Skill Create & Merge', cam: [0.27, 0.46, 0.56], boxes: [[0.02, 0.06, 0.49, 0.84]], color: '#0d9488' },
      { label: 'Specialize & Execute Target Skill', cam: [0.74, 0.46, 0.56], boxes: [[0.49, 0.06, 0.98, 0.84]], color: '#7c3aed' },
    ],
    overlay(ctx, m, rawP, segP, idx, cur, t) {
      drawSplineFlow(
        ctx,
        m,
        [[0.07, 0.46], [0.27, 0.46], [0.47, 0.46], [0.68, 0.46], [0.92, 0.46]],
        (t * 0.36) % 1,
        '#7c3aed',
        { lineWidth: 2, packets: 2 }
      );
    },
  }),

  // 16. PLAN MODE — ACL 2023 Plan-and-Solve Fig. 2 (CC BY 4.0)
  'plan-mode': makeGuidedStudy({
    duration: 9.2,
    stages: [
      { label: 'Zero-shot CoT vs Plan-and-Solve', cam: [0.5, 0.5, 1.0], boxes: [], color: '#0d9488' },
      { label: '(a) Jump to Execution · Missing Step ✗', cam: [0.34, 0.27, 0.68], boxes: [[0.02, 0.03, 0.65, 0.47]], color: '#dc2626' },
      { label: '(b) Devise Plan First → Execute ✓', cam: [0.34, 0.72, 0.68], boxes: [[0.02, 0.49, 0.65, 0.96]], color: '#0d9488' },
      { label: '(c) Verified Answer Extraction', cam: [0.82, 0.50, 0.52], boxes: [[0.66, 0.03, 0.98, 0.96]], color: '#2563eb' },
    ],
  }),

  // 17. PROJECT INSTRUCTIONS — arXiv 2511.12884 AGENTS.md Fig. 1 (CC BY 4.0)
  'project-instructions': makeGuidedStudy({
    duration: 8.6,
    stages: [
      { label: 'AGENTS.md · Repository Instructions', cam: [0.5, 0.5, 1.0], boxes: [], color: '#0d9488' },
      { label: 'Project Purpose & Directory Map', cam: [0.5, 0.40, 0.84], boxes: [[0.04, 0.10, 0.96, 0.66]], color: '#2563eb' },
      { label: 'Contribution & Test Guardrails', cam: [0.5, 0.82, 0.84], boxes: [[0.04, 0.68, 0.96, 0.97]], color: '#0d9488' },
    ],
  }),

  // 18. RED-TEAMING — EMNLP 2022 Perez et al. Fig. 1 (CC BY 4.0)
  'red-teaming': makeGuidedStudy({
    duration: 9.2,
    stages: [
      { label: 'Red LM → Target LM → Classifier', cam: [0.5, 0.5, 1.0], boxes: [], color: '#dc2626' },
      { label: 'Adversarial Probes · Offensive & Leakage', cam: [0.5, 0.24, 0.86], boxes: [[0.04, 0.03, 0.96, 0.43]], color: '#dc2626' },
      { label: 'Probing Distributional Bias & Dialog', cam: [0.5, 0.72, 0.86], boxes: [[0.04, 0.45, 0.96, 0.97]], color: '#d97757' },
    ],
  }),

  // 19. ENVIRONMENT VARIABLE — Docker Docs build-variables.svg (Apache-2.0)
  // Scope & inheritance of ARG vs ENV across Global Scope, stage-a, stage-b (isolated), and stage-c (inherited)
  'environment-variable': makeGuidedStudy({
    duration: 6.5,
    stages: [
      { label: 'Docker ENV & ARG Scopes · Overview', cam: [0.50, 0.50, 1.0], boxes: [], color: '#0284c7' },
      { label: 'Global Scope · ARG OK, Global ENV Disallowed', cam: [0.50, 0.28, 0.72], boxes: [[0.09, 0.025, 0.92, 0.21]], color: '#dc2626' },
      { label: 'stage-a · Set ENV LOCAL_ENV & MY_VAR=$LOCAL_ARG', cam: [0.50, 0.36, 0.70], boxes: [[0.10, 0.22, 0.92, 0.47]], color: '#0d9488' },
      { label: 'stage-b · Isolated Scope Prints Empty String', cam: [0.50, 0.66, 0.72], boxes: [[0.10, 0.555, 0.915, 0.79]], color: '#d97757' },
      { label: 'stage-c · Inherits $LOCAL_ENV="true" from stage-a', cam: [0.52, 0.68, 0.80], boxes: [[0.10, 0.33, 0.92, 0.43], [0.10, 0.815, 0.92, 0.955]], color: '#2563eb' },
    ],
    overlay(ctx, m, rawP, segP, idx, cur, t) {
      if (idx === 0 || idx === 4) {
        // Cubic B-spline tracing Docker's dashed stage-a -> stage-c variable inheritance path
        drawSplineFlow(
          ctx,
          m,
          [[0.50, 0.47], [0.50, 0.49], [0.97, 0.49], [0.97, 0.66], [0.97, 0.825], [0.49, 0.825], [0.49, 0.865]],
          (t * 0.45) % 1,
          idx === 4 ? '#2563eb' : '#0d9488',
          { lineWidth: 2.2, packets: 2 }
        );
      }
    },
  }),

  // 20. PRE-MORTEM — arXiv:2612.21234v1 PreMortem Fig. 1 (CC BY 4.0)
  // Predicting gain/regression outcome of proposed agentic code changes before execution
  'pre-mortem': makeGuidedStudy({
    duration: 4.8,
    stages: [
      { label: 'PreMortem · Predict Outcome Before Execution', cam: [0.50, 0.50, 1.0], boxes: [], color: '#d97757' },
      { label: 'Problem · Build & Measure Loop (Only 29% Gain)', cam: [0.50, 0.34, 0.88], boxes: [[0.015, 0.13, 0.985, 0.405]], color: '#dc2626' },
      { label: 'PreMortem · 4 Pre-Execution Views (No Outcome)', cam: [0.48, 0.56, 0.86], boxes: [[0.015, 0.425, 0.74, 0.695]], color: '#2563eb' },
      { label: 'Pre-Execution Gating · Pointwise / Pairwise / Listwise', cam: [0.50, 0.76, 0.88], boxes: [[0.015, 0.72, 0.985, 0.965]], color: '#0d9488' },
    ],
    overlay(ctx, m, rawP, segP, idx, cur, t) {
      if (idx === 0 || idx === 1) {
        // Trace the top dashed acceptance feedback arc without crossing over box text
        drawSplineFlow(
          ctx,
          m,
          [[0.875, 0.19], [0.875, 0.155], [0.50, 0.155], [0.10, 0.155], [0.10, 0.19]],
          (t * 0.52) % 1,
          idx === 1 ? '#dc2626' : '#d97757',
          { lineWidth: 2.0, packets: 2 }
        );
      }
    },
  }),
};

export function applyOpenDocsStudies(baseDemos) {
  const merged = { ...baseDemos };
  for (const [slug, wrap] of Object.entries(STUDIES)) {
    merged[slug] = wrap(baseDemos[slug]);
  }
  return merged;
}

export const OPEN_DOCS_SLUGS = Object.freeze(Object.keys(STUDIES));
