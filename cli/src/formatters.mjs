import { SCHEMA_VERSION } from './constants.mjs';

export function normalizeRef(ref) {
  if (!ref || typeof ref !== 'object') {
    return {
      status: 'none',
      available: false,
      src: null,
    };
  }
  if (ref.status === 'withheld') {
    return {
      status: 'withheld',
      available: false,
      src: null,
      note: '参考图暂缓展示（待核授权），当前仅提供文字词条。',
    };
  }
  if (ref.status === 'ok') {
    const out = {
      status: 'ok',
      available: true,
      src: typeof ref.src === 'string' ? ref.src : null,
      alt: typeof ref.alt === 'string' ? ref.alt : null,
      look: typeof ref.look === 'string' ? ref.look : null,
      author: typeof ref.author === 'string' ? ref.author : null,
      license: typeof ref.license === 'string' ? ref.license : null,
      source: typeof ref.source === 'string' ? ref.source : null,
    };
    if (ref.fit) out.fit = ref.fit;
    if (ref.layout) out.layout = ref.layout;
    if (ref.strategy) out.strategy = ref.strategy;
    if (ref.frameSheet) out.frameSheet = ref.frameSheet;
    return out;
  }
  return {
    status: String(ref.status || 'unknown'),
    available: false,
    src: null,
  };
}

export function getRefStatus(term) {
  if (!term?.ref || typeof term.ref !== 'object') return 'none';
  return String(term.ref.status || 'none');
}

export function serializeTermForSearch(term) {
  const ref = normalizeRef(term.ref);
  return {
    slug: term.slug,
    zh: term.zh || '',
    en: term.en || '',
    category: term.category || '',
    aliases: Array.isArray(term.aliases) ? term.aliases : [],
    tags: Array.isArray(term.tags) ? term.tags : [],
    plain: term.plain || '',
    definition: term.definition || null,
    when: term.when || null,
    scene: term.scene || null,
    prompt: term.prompt || null,
    refStatus: ref.status,
    ref,
    isCustom: Boolean(term.isCustom),
  };
}

export function serializeTermForList(term, categoryMap = null) {
  const cat = categoryMap?.get(term.category);
  return {
    slug: term.slug,
    zh: term.zh || '',
    en: term.en || '',
    category: term.category || '',
    categoryLabel: cat?.label || null,
    aliases: Array.isArray(term.aliases) ? term.aliases : [],
    tags: Array.isArray(term.tags) ? term.tags : [],
    plain: term.plain || '',
    refStatus: getRefStatus(term),
    isCustom: Boolean(term.isCustom),
  };
}

export function serializeTermDetail(term, categoryMap = null) {
  const cat = categoryMap?.get(term.category);
  const ref = normalizeRef(term.ref);
  return {
    slug: term.slug,
    zh: term.zh || '',
    en: term.en || '',
    category: term.category || '',
    categoryLabel: cat?.label || null,
    aliases: Array.isArray(term.aliases) ? term.aliases : [],
    tags: Array.isArray(term.tags) ? term.tags : [],
    plain: term.plain || '',
    definition: term.definition || null,
    when: term.when || null,
    scene: term.scene || null,
    prompt: term.prompt || null,
    related: Array.isArray(term.related) ? term.related : [],
    sources: Array.isArray(term.sources) ? term.sources : [],
    demo: term.demo && typeof term.demo === 'object' ? term.demo : null,
    refStatus: ref.status,
    ref,
    isCustom: Boolean(term.isCustom),
  };
}

export function formatJsonSuccess(command, source, data) {
  return JSON.stringify(
    {
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      command,
      source,
      data,
    },
    null,
    2
  ) + '\n';
}

export function formatJsonError(command, err) {
  const payload = {
    ok: false,
    schemaVersion: SCHEMA_VERSION,
    command: command || null,
    error: {
      code: err.code || 'MCP_ERROR',
      exitCode: err.exitCode ?? 6,
      message: err.message || '未知错误',
    },
  };
  if (err.details !== undefined) {
    payload.error.details = err.details;
  }
  return JSON.stringify(payload, null, 2) + '\n';
}

function formatRefBadgeText(refStatus) {
  if (refStatus === 'ok') return '参考图：可用 (ok)';
  if (refStatus === 'withheld') return '参考图：暂缓展示 (withheld，仅文字)';
  return `参考图：${refStatus}`;
}

export function formatSearchText(data) {
  const { query, category, count, matches } = data;
  if (count === 0) {
    const scope = category ? `（分类：${category}）` : '';
    return `未在本地词库中匹配到「${query}」${scope}相关词条。\n`;
  }
  const lines = [`匹配到 ${count} 个专业词条（查询：「${query}」${category ? `，分类：${category}` : ''}）：`];
  for (let i = 0; i < matches.length; i++) {
    const t = matches[i];
    lines.push('');
    lines.push(`${i + 1}. ${t.zh} (${t.en})  [${t.slug}]`);
    lines.push(`   分类：${t.categoryLabel ? `${t.categoryLabel} (${t.category})` : t.category} | ${formatRefBadgeText(t.refStatus)}`);
    if (t.aliases.length > 0) {
      lines.push(`   常见说法：${t.aliases.join(' / ')}`);
    }
    if (t.plain) lines.push(`   大白话：${t.plain}`);
    if (t.definition) lines.push(`   专业定义：${t.definition}`);
    if (t.scene || t.when) lines.push(`   适用场景：${t.scene || t.when}`);
    if (t.prompt) lines.push(`   参考提示词：${t.prompt}`);
  }
  return lines.join('\n') + '\n';
}

export function formatShowText(term) {
  const lines = [
    `${term.zh} (${term.en})`,
    `slug：${term.slug}`,
    `分类：${term.categoryLabel ? `${term.categoryLabel} (${term.category})` : term.category}`,
  ];
  if (term.aliases.length > 0) lines.push(`常见说法：${term.aliases.join(' / ')}`);
  if (term.tags.length > 0) lines.push(`标签：${term.tags.join('、')}`);
  if (term.plain) lines.push(`大白话：${term.plain}`);
  if (term.definition) lines.push(`专业定义：${term.definition}`);
  if (term.when) lines.push(`何时使用：${term.when}`);
  if (term.scene) lines.push(`典型场景：${term.scene}`);
  if (term.prompt) lines.push(`参考提示词：${term.prompt}`);

  if (term.ref.status === 'withheld') {
    lines.push('参考图状态：暂缓展示（withheld，当前仅保留文字词条，不含参考图）');
  } else if (term.ref.status === 'ok') {
    lines.push(`参考图状态：可用（ok，标识：${term.ref.src || '无'}）`);
    if (term.ref.alt) lines.push(`图例内容：${term.ref.alt}`);
    if (term.ref.look) lines.push(`观察要点：${term.ref.look}`);
    if (term.ref.author || term.ref.license) {
      lines.push(`图例来源：${[term.ref.author, term.ref.license, term.ref.source].filter(Boolean).join(' | ')}`);
    }
  } else {
    lines.push(`参考图状态：${term.ref.status}`);
  }

  if (term.related.length > 0) {
    lines.push(`关联词条：${term.related.join(', ')}`);
  }
  if (term.sources.length > 0) {
    lines.push('参考出处：');
    for (const s of term.sources) {
      const title = s?.title || s?.url || '';
      const url = s?.url ? ` (${s.url})` : '';
      lines.push(`  - ${title}${url}`);
    }
  }
  return lines.join('\n') + '\n';
}

export function formatListText(data) {
  const { total, returned, offset, filters, items } = data;
  const headerParts = [`共 ${total} 条匹配词条，本次显示 ${returned} 条`];
  if (offset > 0) headerParts.push(`偏移 ${offset}`);
  if (filters.category) headerParts.push(`分类=${filters.category}`);
  if (filters.status && filters.status !== 'all') headerParts.push(`状态=${filters.status}`);

  const lines = [headerParts.join('，') + '：'];
  if (items.length === 0) {
    lines.push('（无匹配词条）');
    return lines.join('\n') + '\n';
  }
  for (const item of items) {
    const statusTag = item.refStatus === 'withheld' ? ' [withheld]' : '';
    lines.push(`- ${item.slug} | ${item.zh} (${item.en}) [${item.category}]${statusTag}`);
  }
  return lines.join('\n') + '\n';
}

export function formatCategoriesText(data) {
  const { summary, categories } = data;
  const lines = [
    `意会图鉴分类总览（总计 ${summary.totalTerms} 词：可用图例 ${summary.okRefTerms}，暂缓图例 ${summary.withheldRefTerms}；显示 ${categories.length}/${summary.categoryCount} 个分类）：`,
  ];
  for (const c of categories) {
    lines.push(
      `- ${c.id.padEnd(13)} ${c.label} (${c.en}) | 词条 ${c.termCount}（ok ${c.okRefCount} / withheld ${c.withheldRefCount}）`
    );
  }
  return lines.join('\n') + '\n';
}

export function formatVersionText(data) {
  const lines = [
    `${data.name} v${data.version} (schema v${data.schemaVersion})`,
    `Node.js: ${data.nodeVersion}`,
  ];
  if (data.bundle) {
    lines.push(
      `Bundle: ${data.bundle.bundleRoot}${data.bundle.bundleVersion ? ` (v${data.bundle.bundleVersion})` : ''} [${data.bundle.resolutionSource}]`
    );
    lines.push(`MCP Server: ${data.bundle.serverPath}`);
  } else {
    lines.push('Bundle: 未自动检测到（可通过 --bundle-dir / --server 指定）');
  }
  return lines.join('\n') + '\n';
}
