// Wave 1-6 v4.0 domain visual registry.
// Domain packs (color, material, artcraft, animation, narrative, industrial,
// and expanded v4 packs) mount their demo draw functions into V4_DEMOS and
// optional metadata (e.g. { goldenTime }) into V4_META.

import { DEMOS as COLOR_A, META as COLOR_A_META } from './color_a.js';
import { DEMOS as COLOR_B, META as COLOR_B_META } from './color_b.js';
import { DEMOS as MATERIAL_A, META as MATERIAL_A_META } from './material_a.js';
import { DEMOS as MAT_COMP_W1, META as MAT_COMP_W1_META } from './mat_comp_w1.js';
import { DEMOS as ARTCRAFT_A, META as ARTCRAFT_A_META } from './artcraft_a.js';
import { DEMOS as ARTCRAFT_B, META as ARTCRAFT_B_META } from './artcraft_b.js';
import { DEMOS as ANIMATION_A, META as ANIMATION_A_META } from './animation_a.js';
import { DEMOS as ANIM_COMP_W2, META as ANIM_COMP_W2_META } from './anim_comp_w2.js';

export const V4_DEMOS = {
  ...COLOR_A,
  ...COLOR_B,
  ...MATERIAL_A,
  ...MAT_COMP_W1,
  ...ARTCRAFT_A,
  ...ARTCRAFT_B,
  ...ANIMATION_A,
  ...ANIM_COMP_W2,
};

export const V4_META = {
  ...COLOR_A_META,
  ...COLOR_B_META,
  ...MATERIAL_A_META,
  ...MAT_COMP_W1_META,
  ...ARTCRAFT_A_META,
  ...ARTCRAFT_B_META,
  ...ANIMATION_A_META,
  ...ANIM_COMP_W2_META,
};

export default V4_DEMOS;
