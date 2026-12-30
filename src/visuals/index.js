// Unified 60fps Canvas visual registry & lifecycle manager (cross-domain glossary + extensible visual packs).
import { CATEGORY_BADGES } from '../shared/categories.js';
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
import { V4_DEMOS, V4_META } from './v4/index.js';
import { CURATED_BATCH12_DEMOS, CURATED_BATCH12_META } from './curated_batch12/index.js';
import { B1229_DEMOS, B1229_META } from './b1229_motion.js';
import { applyOpenDocsStudies } from './open_docs_studies.js';

export const DEFAULT_GOLDEN_TIME = 1.65;

export const ALL_DEMOS = applyOpenDocsStudies({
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
  ...V4_DEMOS,
  ...CURATED_BATCH12_DEMOS,
  ...B1229_DEMOS,
});

export const DEMO_META = {
  ...V4_META,
  ...CURATED_BATCH12_META,
  ...B1229_META,
};

export function getDemoMeta(slug) {
  const explicit = (slug && DEMO_META[slug]) || {};
  const fn = slug ? ALL_DEMOS[slug] : null;
  const fnMeta = fn && typeof fn.meta === 'object' ? fn.meta : {};
  const goldenTime =
    typeof explicit.goldenTime === 'number' && Number.isFinite(explicit.goldenTime)
      ? explicit.goldenTime
      : typeof fnMeta.goldenTime === 'number' && Number.isFinite(fnMeta.goldenTime)
        ? fnMeta.goldenTime
        : typeof fn?.goldenTime === 'number' && Number.isFinite(fn.goldenTime)
          ? fn.goldenTime
          : DEFAULT_GOLDEN_TIME;
  return {
    ...fnMeta,
    ...explicit,
    goldenTime,
  };
}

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

  const catBadge = CATEGORY_BADGES[term?.category] || 'TERM';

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
  const isAlreadyFrameOrData = /^data:image\//i.test(refImgUrl) || /\/frames\/[^/]+\.webp$/i.test(refImgUrl);
  const liveUrl = term.ref?.frameSheet && !isAlreadyFrameOrData
    ? refImgUrl.replace(/\/refs\/(?=[^/]+\.webp$)/, '/frames/')
    : refImgUrl;
  return mountCanvas(stage, liveUrl, (ctx, w, h, t, state) => drawFn(ctx, w, h, t, state, term));
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
