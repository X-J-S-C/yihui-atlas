export const REPO_URL = 'https://github.com/X-J-S-C/yihui-atlas';
export const APP_VERSION = '3.1.1';
const MAX_URL_LENGTH = 6000;

export function getVersionLabel() {
  return `意会图鉴 v${APP_VERSION} · 离线图鉴`;
}

function trimField(v, max = 1200) {
  return String(v || '').trim().slice(0, max);
}

function buildIssueUrl(template, labels, params) {
  const qs = new URLSearchParams();
  qs.set('template', template);
  if (labels) qs.set('labels', labels);
  for (const [k, v] of Object.entries(params)) {
    const val = String(v || '').trim();
    if (val) qs.set(k, val);
  }
  const full = `${REPO_URL}/issues/new?${qs.toString()}`;
  if (full.length <= MAX_URL_LENGTH) {
    return { issueUrl: full, urlTruncated: false };
  }
  const compact = new URLSearchParams();
  compact.set('template', template);
  if (labels) compact.set('labels', labels);
  for (const [k, v] of Object.entries(params)) {
    const val = String(v || '').trim();
    if (val) compact.set(k, val.slice(0, 240));
  }
  return {
    issueUrl: `${REPO_URL}/issues/new?${compact.toString()}`,
    urlTruncated: true,
  };
}

export function buildNewTermFeedback({
  zh = '',
  en = '',
  category = '其他 / 待定',
  plain = '',
  when = '',
  refUrl = '',
  note = '',
  hostName = '未知宿主',
} = {}) {
  const cleanZh = trimField(zh, 80);
  const cleanEn = trimField(en, 120);
  const cleanCat = trimField(category, 60) || '其他 / 待定';
  const cleanPlain = trimField(plain, 800);
  const cleanWhen = trimField(when, 800);
  const cleanRef = trimField(refUrl, 500);
  const cleanNote = trimField(note, 800);

  const title = `[荐词] ${cleanZh}${cleanEn ? ` (${cleanEn})` : ''}`;
  const markdown = [
    `### 推荐新词条：${cleanZh}${cleanEn ? ` (${cleanEn})` : ''}`,
    '',
    `- **分类**：${cleanCat}`,
    `- **来源端**：${hostName} · v${APP_VERSION}`,
    `- **大白话解释**：${cleanPlain}`,
    cleanWhen ? `- **什么时候用**：${cleanWhen}` : '',
    cleanRef ? `- **参考图或出处链接**：${cleanRef}` : '',
    cleanNote ? `- **补充说明**：${cleanNote}` : '',
  ]
    .filter((line) => line !== null && line !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const { issueUrl, urlTruncated } = buildIssueUrl('new-term.yml', 'new-term', {
    title,
    'term-zh': cleanZh,
    'term-en': cleanEn,
    category: cleanCat,
    plain: cleanPlain,
    scene: cleanWhen,
    'ref-url': cleanRef,
    notes: cleanNote ? `${cleanNote}\n\n来源端：${hostName} · v${APP_VERSION}` : `来源端：${hostName} · v${APP_VERSION}`,
  });

  return { title, markdown, issueUrl, urlTruncated };
}

export function buildGeneralFeedback({
  kind = '词条纠错',
  hostName = '未知宿主',
  termRef = '',
  summary = '',
  detail = '',
} = {}) {
  const cleanKind = trimField(kind, 40) || '问题与建议';
  const cleanTerm = trimField(termRef, 120);
  const cleanSummary = trimField(summary, 120);
  const cleanDetail = trimField(detail, 1500);

  const title = `[反馈·${cleanKind}] ${cleanSummary || cleanTerm || '体验建议'}`;
  const markdown = [
    `### ${cleanKind}：${cleanSummary || '（未填摘要）'}`,
    '',
    `- **使用端**：${hostName}`,
    `- **版本**：v${APP_VERSION}`,
    cleanTerm ? `- **相关词条**：${cleanTerm}` : '',
    '',
    cleanDetail || '（待补充详情）',
  ]
    .filter((line) => line !== null && line !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const { issueUrl, urlTruncated } = buildIssueUrl('feedback.yml', 'feedback', {
    title,
    client: hostName,
    version: `v${APP_VERSION}`,
    'term-ref': cleanTerm,
    summary: cleanSummary,
    details: cleanDetail,
  });

  return { title, markdown, issueUrl, urlTruncated };
}
