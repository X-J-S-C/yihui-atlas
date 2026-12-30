// Single source of truth for Yihui Atlas 16 first-principles domains (+ custom).
// Synced automatically to hana-app/shared/categories.js by build.mjs.

export const CATEGORY_GROUPS = [
  { id: 'visual', label: '视觉静态', en: 'Visual Stillness' },
  { id: 'temporal', label: '时空动态', en: 'Time & Motion' },
  { id: 'audio', label: '听觉通感', en: 'Sound & Synesthesia' },
  { id: 'spatial', label: '实体空间与造物', en: 'Space & Craft' },
  { id: 'digital', label: '数字界面与工程', en: 'Digital & Engineering' },
];

export const CATEGORIES = [
  { id: 'motion', label: '01 动效节奏', en: 'Motion & Kinetics', group: 'temporal', badge: 'MOTION' },
  { id: 'camera', label: '02 镜头与剪辑', en: 'Camera & Editing', group: 'temporal', badge: 'CAMERA' },
  { id: 'lighting', label: '03 光线与影调', en: 'Lighting & Shadow', group: 'visual', badge: 'LIGHT' },
  { id: 'composition', label: '04 构图与景深', en: 'Composition & Depth', group: 'visual', badge: 'FRAME' },
  { id: 'color', label: '05 色彩与调色', en: 'Color & Grading', group: 'visual', badge: 'COLOR' },
  { id: 'material', label: '06 材质与肌理', en: 'Material & Texture', group: 'visual', badge: 'MAT' },
  { id: 'artcraft', label: '07 绘画与艺术技法', en: 'Art & Illustration', group: 'visual', badge: 'ART' },
  { id: 'animation', label: '08 动画与表演法则', en: 'Animation & Acting', group: 'temporal', badge: 'ANIM' },
  { id: 'narrative', label: '09 叙事与节奏结构', en: 'Narrative & Pacing', group: 'temporal', badge: 'STORY' },
  { id: 'typography', label: '10 排版与风格', en: 'Typography & Style', group: 'visual', badge: 'TYPE' },
  { id: 'audio', label: '11 声音与配乐', en: 'Sound & Music', group: 'audio', badge: 'AUDIO' },
  { id: 'architecture', label: '12 建筑与空间', en: 'Architecture & Space', group: 'spatial', badge: 'ARCH' },
  { id: 'industrial', label: '13 工业与器物造型', en: 'Industrial & Craft', group: 'spatial', badge: 'CRAFT' },
  { id: 'product', label: '14 产品与交互', en: 'Product & Interaction', group: 'digital', badge: 'PRODUCT' },
  { id: 'code', label: '15 代码与系统美学', en: 'Code & Graphics', group: 'digital', badge: 'CODE' },
  { id: 'ai', label: '16 AI 与智能体协作', en: 'AI & Agent Systems', group: 'digital', badge: 'AI / LLM' },
  { id: 'custom', label: '17 我的私有词', en: 'Custom', group: 'custom', badge: 'CUSTOM' },
];

export const CATEGORY_BADGES = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.badge]));
