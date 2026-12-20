// Unified 160-term 60fps Canvas visual registry & lifecycle manager.
import { mountCanvas } from './engine.js';
import { DEMOS as MOTION_A } from './motion_a.js';
import { DEMOS as MOTION_B } from './motion_b.js';
import { DEMOS as CAMERA_A } from './camera_a.js';
import { DEMOS as CAMERA_B } from './camera_b.js';
import { DEMOS as LIGHTING } from './lighting.js';
import { DEMOS as COMPOSITION } from './composition.js';
import { DEMOS as TYPOGRAPHY } from './typography.js';
import { DEMOS as AUDIO } from './audio.js';
import { DEMOS as ARCHITECTURE } from './architecture.js';
import { DEMOS as PRODUCT } from './product.js';
import { DEMOS as CODE_A } from './code_a.js';
import { DEMOS as CODE_B } from './code_b.js';
import { DEMOS as AI_A } from './ai_a.js';
import { DEMOS as AI_B } from './ai_b.js';
import { DEMOS as EXP_MOTION_LIGHT } from './exp_motion_light.js';
import { DEMOS as EXP_FRAME_TYPE } from './exp_frame_type.js';
import { DEMOS as EXP_PRODUCT_CRAFT } from './exp_product_craft.js';
import { DEMOS as EXP_ARCH_SYS } from './exp_arch_sys.js';

export const ALL_DEMOS = {
  ...MOTION_A,
  ...MOTION_B,
  ...CAMERA_A,
  ...CAMERA_B,
  ...LIGHTING,
  ...COMPOSITION,
  ...TYPOGRAPHY,
  ...AUDIO,
  ...ARCHITECTURE,
  ...PRODUCT,
  ...CODE_A,
  ...CODE_B,
  ...AI_A,
  ...AI_B,
  ...EXP_MOTION_LIGHT,
  ...EXP_FRAME_TYPE,
  ...EXP_PRODUCT_CRAFT,
  ...EXP_ARCH_SYS,
};

export function hasLiveDemo(slug) {
  return Object.prototype.hasOwnProperty.call(ALL_DEMOS, slug);
}

export function getLiveDemoCount() {
  return Object.keys(ALL_DEMOS).length;
}

export function renderVisual(term, refImgUrl = '') {
  const slug = term?.slug || '';
  if (hasLiveDemo(slug)) {
    return `<div class="demo-stage vstage" data-vslug="${escapeHtml(slug)}"><canvas class="vcanvas"></canvas></div>`;
  }

  const catBadge = {
    motion: 'MOTION',
    camera: 'CAMERA',
    lighting: 'LIGHT',
    composition: 'FRAME',
    typography: 'TYPE',
    code: 'CODE',
    product: 'PRODUCT',
    ai: 'AI / LLM',
    audio: 'AUDIO',
    architecture: 'ARCH',
    custom: 'CUSTOM',
  }[term?.category] || 'TERM';

  const label = term?.en || term?.zh || slug;
  return `<div class="demo-stage demo-schematic">
    <span class="schem-kicker">${catBadge}</span>
    <code class="schem-code">${escapeHtml(label)}</code>
  </div>`;
}

export function mountVisual(container, term, refImgUrl = '') {
  if (!container || !term) return () => {};
  const drawFn = ALL_DEMOS[term.slug];
  if (!drawFn) return () => {};
  const stage = container.classList?.contains('vstage')
    ? container
    : container.querySelector('.vstage');
  if (!stage) return () => {};
  return mountCanvas(stage, refImgUrl, (ctx, w, h, t, state) => drawFn(ctx, w, h, t, state, term));
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
