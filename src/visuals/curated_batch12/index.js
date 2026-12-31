// Integrated 12 verified curated visual demos (from atlas-resume-20261229)
import { CAMERA_SEQUENCE_DEMOS } from './camera_sequences.js';
import { LIGHTING_DESIGN_DEMOS } from './lighting_design.js';
import { AUDIO_SIGNAL_DEMOS } from './audio_signals.js';

export const CURATED_BATCH12_DEMOS = {
  ...CAMERA_SEQUENCE_DEMOS,
  ...LIGHTING_DESIGN_DEMOS,
  ...AUDIO_SIGNAL_DEMOS,
};

export const CURATED_BATCH12_META = {
  'dolly-in-out': { goldenTime: 2.0, frameSheet: true },
  'dolly-zoom': { goldenTime: 2.2, frameSheet: true },
  'snorricam': { goldenTime: 1.6, frameSheet: true },
  'responsive-layout': { goldenTime: 2.1, frameSheet: false },
  'bento-grid': { goldenTime: 1.8, frameSheet: false },
  'wireframe': { goldenTime: 1.5, frameSheet: false },
  'rack-focus': { goldenTime: 2.1, frameSheet: true },
  'long-take': { goldenTime: 2.2, frameSheet: true },
  'match-cut': { goldenTime: 3.1, frameSheet: true },
  'subsurface-scattering': { goldenTime: 2.2, frameSheet: false },
  'editorial-grid': { goldenTime: 2.2, frameSheet: false },
  'low-pass-filter': { goldenTime: 2.0, frameSheet: false },
  'room-tone': { goldenTime: 1.6, frameSheet: false },
  'sub-drop': { goldenTime: 1.4, frameSheet: false },
};