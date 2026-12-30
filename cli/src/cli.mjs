import process from 'node:process';
import {
  CLI_NAME,
  CLI_VERSION,
  COMMAND_HELP,
  CliError,
  DEFAULT_TIMEOUT_MS,
  EXIT_CODES,
  GENERAL_HELP_TEXT,
  MAX_TIMEOUT_MS,
  MIN_TIMEOUT_MS,
  SCHEMA_VERSION,
  SEARCH_DEFAULT_LIMIT,
  SEARCH_MAX_LIMIT,
  SEARCH_MIN_LIMIT,
} from './constants.mjs';
import {
  formatCategoriesText,
  formatJsonError,
  formatJsonSuccess,
  formatListText,
  formatSearchText,
  formatShowText,
  formatVersionText,
  getRefStatus,
  serializeTermDetail,
  serializeTermForList,
  serializeTermForSearch,
} from './formatters.mjs';
import { withMcpClient } from './mcp-client.mjs';
import { resolveBundle, tryResolveBundle } from './resolve-bundle.mjs';

const COMMAND_ALIASES = Object.freeze({
  search: 'search',
  match: 'search',
  find: 'search',
  show: 'show',
  get: 'show',
  term: 'show',
  list: 'list',
  ls: 'list',
  categories: 'categories',
  cats: 'categories',
  help: 'help',
  version: 'version',
});

const SAFE_SLUG_RE = /^[a-z0-9\u4e00-\u9fa5][a-z0-9\u4e00-\u9fa5-]*$/i;

function parseStrictInt(raw, flagName, { min, max }) {
  if (typeof raw !== 'string' || !/^-?\d+$/.test(raw.trim())) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `选项 ${flagName} 需要整数值，收到：${raw}`,
      { flag: flagName, value: raw }
    );
  }
  const n = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(n) || n < min || (max !== undefined && n > max)) {
    const range = max !== undefined ? `${min}..${max}` : `>= ${min}`;
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `选项 ${flagName} 超出允许范围（${range}），收到：${n}`,
      { flag: flagName, value: n, min, max }
    );
  }
  return n;
}

function parseArgv(argv) {
  const flags = {
    json: false,
    help: false,
    version: false,
    nonEmpty: false,
    category: null,
    status: null,
    limit: null,
    offset: null,
    timeout: null,
    server: null,
    bundleDir: null,
    dataDir: null,
  };
  const positionals = [];
  let afterDoubleDash = false;

  const takeValue = (i, flagName, inlineVal) => {
    if (inlineVal !== undefined) return { value: inlineVal, nextIndex: i };
    if (i + 1 >= argv.length) {
      throw new CliError(
        'INVALID_ARGUMENT',
        EXIT_CODES.INVALID_ARGUMENT,
        `选项 ${flagName} 缺少参数值。`,
        { flag: flagName }
      );
    }
    return { value: argv[i + 1], nextIndex: i + 1 };
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (afterDoubleDash) {
      positionals.push(token);
      continue;
    }
    if (token === '--') {
      afterDoubleDash = true;
      continue;
    }
    if (!token.startsWith('-') || token === '-') {
      positionals.push(token);
      continue;
    }

    let flag = token;
    let inlineVal;
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flag = token.slice(0, eq);
        inlineVal = token.slice(eq + 1);
      }
    }

    switch (flag) {
      case '--json':
        if (inlineVal !== undefined) {
          throw new CliError('INVALID_ARGUMENT', EXIT_CODES.INVALID_ARGUMENT, '选项 --json 不接受参数值。');
        }
        flags.json = true;
        break;
      case '-h':
      case '--help':
        flags.help = true;
        break;
      case '-v':
      case '--version':
        flags.version = true;
        break;
      case '--non-empty':
        if (inlineVal !== undefined) {
          throw new CliError('INVALID_ARGUMENT', EXIT_CODES.INVALID_ARGUMENT, '选项 --non-empty 不接受参数值。');
        }
        flags.nonEmpty = true;
        break;
      case '-c':
      case '--category': {
        const res = takeValue(i, flag, inlineVal);
        flags.category = res.value;
        i = res.nextIndex;
        break;
      }
      case '--status': {
        const res = takeValue(i, flag, inlineVal);
        flags.status = res.value;
        i = res.nextIndex;
        break;
      }
      case '-n':
      case '--limit': {
        const res = takeValue(i, flag, inlineVal);
        flags.limit = res.value;
        i = res.nextIndex;
        break;
      }
      case '--offset': {
        const res = takeValue(i, flag, inlineVal);
        flags.offset = res.value;
        i = res.nextIndex;
        break;
      }
      case '--timeout': {
        const res = takeValue(i, flag, inlineVal);
        flags.timeout = res.value;
        i = res.nextIndex;
        break;
      }
      case '--server': {
        const res = takeValue(i, flag, inlineVal);
        flags.server = res.value;
        i = res.nextIndex;
        break;
      }
      case '--bundle-dir': {
        const res = takeValue(i, flag, inlineVal);
        flags.bundleDir = res.value;
        i = res.nextIndex;
        break;
      }
      case '--data-dir': {
        const res = takeValue(i, flag, inlineVal);
        flags.dataDir = res.value;
        i = res.nextIndex;
        break;
      }
      default:
        throw new CliError(
          'INVALID_ARGUMENT',
          EXIT_CODES.INVALID_ARGUMENT,
          `未知选项：${flag}。请运行 "${CLI_NAME} --help" 查看用法。`,
          { flag }
        );
    }
  }

  return { flags, positionals };
}

function rejectUnsupportedFlags(command, flags, disallowed) {
  for (const [key, label] of disallowed) {
    if (flags[key] !== null && flags[key] !== false) {
      throw new CliError(
        'INVALID_ARGUMENT',
        EXIT_CODES.INVALID_ARGUMENT,
        `命令 ${command} 不支持选项 ${label}。`,
        { command, flag: label }
      );
    }
  }
}

function resolveTimeoutMs(flags) {
  const raw = flags.timeout ?? process.env.YIHUI_TIMEOUT_MS ?? null;
  if (raw === null || raw === '') return DEFAULT_TIMEOUT_MS;
  return parseStrictInt(String(raw), '--timeout', {
    min: MIN_TIMEOUT_MS,
    max: MAX_TIMEOUT_MS,
  });
}

function validateCategory(categoryRaw, categories) {
  if (!categoryRaw) return null;
  const trimmed = categoryRaw.trim();
  if (!trimmed) {
    throw new CliError('INVALID_ARGUMENT', EXIT_CODES.INVALID_ARGUMENT, '选项 --category 不能为空。');
  }
  if (trimmed === 'all') return null;
  const validIds = categories.map((c) => c.id);
  if (!validIds.includes(trimmed)) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `未知分类「${trimmed}」。合法分类 ID：${validIds.join(', ')}`,
      { category: trimmed, validCategories: validIds }
    );
  }
  return trimmed;
}

function findSlugSuggestions(terms, missingSlug) {
  const needle = missingSlug.toLowerCase();
  const scored = [];
  for (const t of terms) {
    const slug = (t.slug || '').toLowerCase();
    const zh = (t.zh || '').toLowerCase();
    const en = (t.en || '').toLowerCase();
    const aliases = (t.aliases || []).map((a) => String(a).toLowerCase());
    let score = 0;
    if (slug.startsWith(needle) || needle.startsWith(slug)) score += 6;
    else if (slug.includes(needle) || needle.includes(slug)) score += 4;
    if (zh.includes(needle) || en.includes(needle)) score += 3;
    if (aliases.some((a) => a.includes(needle))) score += 2;
    if (score > 0) scored.push({ slug: t.slug, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug))
    .slice(0, 3)
    .map((x) => x.slug);
}

function buildSourceMeta(client, tool) {
  return {
    via: 'mcp-stdio',
    tool,
    serverName: client.serverInfo?.name || 'yihui-atlas',
    serverVersion: client.serverInfo?.version || null,
  };
}

async function handleSearch(rest, flags) {
  rejectUnsupportedFlags('search', flags, [
    ['status', '--status'],
    ['offset', '--offset'],
    ['nonEmpty', '--non-empty'],
  ]);

  const query = rest.join(' ').trim();
  if (!query) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `search 缺少查询词。用法：${CLI_NAME} search <query...> [--category <id>] [--limit 1-15] [--json]`
    );
  }

  const limit =
    flags.limit !== null
      ? parseStrictInt(flags.limit, '--limit', { min: SEARCH_MIN_LIMIT, max: SEARCH_MAX_LIMIT })
      : SEARCH_DEFAULT_LIMIT;
  const timeoutMs = resolveTimeoutMs(flags);
  const bundle = resolveBundle({
    server: flags.server,
    bundleDir: flags.bundleDir,
    dataDir: flags.dataDir,
  });

  return withMcpClient({ ...bundle, timeoutMs }, async (client) => {
    let validatedCategory = null;

    if (flags.category !== null) {
      const catalogRes = await client.callTool('glossary_get_data', {});
      const categories = catalogRes.structuredContent?.categories || [];
      validatedCategory = validateCategory(flags.category, categories);
    }

    const toolArgs = { query, limit };
    if (validatedCategory) {
      toolArgs.category = validatedCategory;
    }

    const res = await client.callTool('match_yihui_terms', toolArgs);
    const rawMatches = Array.isArray(res.structuredContent?.matches)
      ? res.structuredContent.matches
      : [];

    const matches = rawMatches.map((t) => serializeTermForSearch(t));
    const data = {
      query,
      category: validatedCategory,
      limit,
      count: matches.length,
      matches,
    };

    const output = flags.json
      ? formatJsonSuccess('search', buildSourceMeta(client, 'match_yihui_terms'), data)
      : formatSearchText(data);
    return { exitCode: EXIT_CODES.OK, stdout: output };
  });
}

async function handleShow(rest, flags) {
  rejectUnsupportedFlags('show', flags, [
    ['category', '--category'],
    ['status', '--status'],
    ['limit', '--limit'],
    ['offset', '--offset'],
    ['nonEmpty', '--non-empty'],
  ]);

  if (rest.length === 0) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `show 缺少词条 slug。用法：${CLI_NAME} show <slug> [--json]`
    );
  }
  if (rest.length > 1) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `show 仅接受单个 slug 参数，收到多余参数：${rest.slice(1).join(' ')}`,
      { args: rest }
    );
  }

  const slug = rest[0].trim();
  if (!slug || slug.includes('..') || !SAFE_SLUG_RE.test(slug)) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `非法的 slug 格式：「${rest[0]}」。仅允许字母、数字、中文与连字符。`,
      { slug: rest[0] }
    );
  }

  const timeoutMs = resolveTimeoutMs(flags);
  const bundle = resolveBundle({
    server: flags.server,
    bundleDir: flags.bundleDir,
    dataDir: flags.dataDir,
  });

  return withMcpClient({ ...bundle, timeoutMs }, async (client) => {
    const res = await client.callTool('glossary_get_data', {});
    const payload = res.structuredContent;
    if (!payload || !Array.isArray(payload.terms)) {
      throw new CliError('MCP_ERROR', EXIT_CODES.MCP_ERROR, 'MCP glossary_get_data 未返回有效词库列表。');
    }

    const categoryMap = new Map((payload.categories || []).map((c) => [c.id, c]));
    const found = payload.terms.find((t) => t.slug === slug);
    if (!found) {
      const suggestions = findSlugSuggestions(payload.terms, slug);
      const hint = suggestions.length > 0 ? ` 可能的相近词条：${suggestions.join(', ')}` : '';
      throw new CliError(
        'NOT_FOUND',
        EXIT_CODES.NOT_FOUND,
        `未找到 slug 为「${slug}」的词条。${hint}`,
        { slug, suggestions }
      );
    }

    const term = serializeTermDetail(found, categoryMap);
    const output = flags.json
      ? formatJsonSuccess('show', buildSourceMeta(client, 'glossary_get_data'), { term })
      : formatShowText(term);
    return { exitCode: EXIT_CODES.OK, stdout: output };
  });
}

async function handleList(rest, flags) {
  rejectUnsupportedFlags('list', flags, [['nonEmpty', '--non-empty']]);

  if (rest.length > 0) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `list 不接受位置参数：${rest.join(' ')}。如需按关键词检索请使用 "${CLI_NAME} search <query>"。`,
      { args: rest }
    );
  }

  const statusFilter = flags.status === null ? 'all' : flags.status.trim().toLowerCase();
  if (!['all', 'ok', 'withheld'].includes(statusFilter)) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `选项 --status 仅支持 all / ok / withheld，收到：${flags.status}`,
      { status: flags.status, allowed: ['all', 'ok', 'withheld'] }
    );
  }

  const limit =
    flags.limit !== null ? parseStrictInt(flags.limit, '--limit', { min: 1, max: 10000 }) : null;
  const offset =
    flags.offset !== null ? parseStrictInt(flags.offset, '--offset', { min: 0, max: 100000 }) : 0;

  const timeoutMs = resolveTimeoutMs(flags);
  const bundle = resolveBundle({
    server: flags.server,
    bundleDir: flags.bundleDir,
    dataDir: flags.dataDir,
  });

  return withMcpClient({ ...bundle, timeoutMs }, async (client) => {
    const res = await client.callTool('glossary_get_data', {});
    const payload = res.structuredContent;
    if (!payload || !Array.isArray(payload.terms)) {
      throw new CliError('MCP_ERROR', EXIT_CODES.MCP_ERROR, 'MCP glossary_get_data 未返回有效词库列表。');
    }

    const categories = payload.categories || [];
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const validatedCategory = flags.category !== null ? validateCategory(flags.category, categories) : null;

    let filtered = payload.terms;
    if (validatedCategory) {
      filtered = filtered.filter((t) => t.category === validatedCategory);
    }
    if (statusFilter !== 'all') {
      filtered = filtered.filter((t) => getRefStatus(t) === statusFilter);
    }

    const total = filtered.length;
    const sliced = limit !== null ? filtered.slice(offset, offset + limit) : filtered.slice(offset);
    const items = sliced.map((t) => serializeTermForList(t, categoryMap));

    const data = {
      total,
      returned: items.length,
      offset,
      limit,
      filters: {
        category: validatedCategory,
        status: statusFilter,
      },
      items,
    };

    const output = flags.json
      ? formatJsonSuccess('list', buildSourceMeta(client, 'glossary_get_data'), data)
      : formatListText(data);
    return { exitCode: EXIT_CODES.OK, stdout: output };
  });
}

async function handleCategories(rest, flags) {
  rejectUnsupportedFlags('categories', flags, [
    ['category', '--category'],
    ['status', '--status'],
    ['limit', '--limit'],
    ['offset', '--offset'],
  ]);

  if (rest.length > 0) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `categories 不接受位置参数：${rest.join(' ')}`,
      { args: rest }
    );
  }

  const timeoutMs = resolveTimeoutMs(flags);
  const bundle = resolveBundle({
    server: flags.server,
    bundleDir: flags.bundleDir,
    dataDir: flags.dataDir,
  });

  return withMcpClient({ ...bundle, timeoutMs }, async (client) => {
    const res = await client.callTool('glossary_get_data', {});
    const payload = res.structuredContent;
    if (!payload || !Array.isArray(payload.categories) || !Array.isArray(payload.terms)) {
      throw new CliError('MCP_ERROR', EXIT_CODES.MCP_ERROR, 'MCP glossary_get_data 未返回有效分类或词库数据。');
    }

    const counts = new Map();
    let okRefTerms = 0;
    let withheldRefTerms = 0;
    for (const t of payload.terms) {
      const st = getRefStatus(t);
      if (st === 'ok') okRefTerms += 1;
      else if (st === 'withheld') withheldRefTerms += 1;

      const cur = counts.get(t.category) || { termCount: 0, okRefCount: 0, withheldRefCount: 0 };
      cur.termCount += 1;
      if (st === 'ok') cur.okRefCount += 1;
      else if (st === 'withheld') cur.withheldRefCount += 1;
      counts.set(t.category, cur);
    }

    let enriched = payload.categories.map((c) => {
      const stat = counts.get(c.id) || { termCount: 0, okRefCount: 0, withheldRefCount: 0 };
      return {
        id: c.id,
        label: c.label,
        en: c.en,
        group: c.group,
        badge: c.badge,
        termCount: stat.termCount,
        okRefCount: stat.okRefCount,
        withheldRefCount: stat.withheldRefCount,
      };
    });

    const nonEmptyCategoryCount = enriched.filter((c) => c.termCount > 0).length;
    if (flags.nonEmpty) {
      enriched = enriched.filter((c) => c.termCount > 0);
    }

    const data = {
      summary: {
        totalTerms: payload.terms.length,
        okRefTerms,
        withheldRefTerms,
        categoryCount: payload.categories.length,
        nonEmptyCategoryCount,
      },
      categoryGroups: payload.categoryGroups || [],
      categories: enriched,
    };

    const output = flags.json
      ? formatJsonSuccess('categories', buildSourceMeta(client, 'glossary_get_data'), data)
      : formatCategoriesText(data);
    return { exitCode: EXIT_CODES.OK, stdout: output };
  });
}

function handleHelp(rest, flags) {
  const targetRaw = rest[0] ? rest[0].trim().toLowerCase() : null;
  if (targetRaw && !COMMAND_ALIASES[targetRaw]) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `未知帮助主题：「${rest[0]}」。可选：search, show, list, categories, version`,
      { topic: rest[0] }
    );
  }
  const topic = targetRaw ? COMMAND_ALIASES[targetRaw] : null;
  const text = topic ? COMMAND_HELP[topic] : GENERAL_HELP_TEXT;
  if (flags.json) {
    return {
      exitCode: EXIT_CODES.OK,
      stdout: formatJsonSuccess(
        'help',
        { via: 'cli-local', tool: null, serverName: null, serverVersion: null },
        {
          topic: topic || 'general',
          exitCodes: EXIT_CODES,
          commands: ['search', 'show', 'list', 'categories', 'help', 'version'],
          text,
        }
      ),
    };
  }
  return { exitCode: EXIT_CODES.OK, stdout: text };
}

function handleVersion(rest, flags) {
  if (rest.length > 0) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `version 不接受位置参数：${rest.join(' ')}`,
      { args: rest }
    );
  }
  const bundle = tryResolveBundle({
    server: flags.server,
    bundleDir: flags.bundleDir,
    dataDir: flags.dataDir,
  });
  const data = {
    name: CLI_NAME,
    version: CLI_VERSION,
    schemaVersion: SCHEMA_VERSION,
    nodeVersion: process.version,
    bundle: bundle
      ? {
          bundleRoot: bundle.bundleRoot,
          serverPath: bundle.serverPath,
          bundleVersion: bundle.bundleVersion,
          resolutionSource: bundle.resolutionSource,
        }
      : null,
  };
  const output = flags.json
    ? formatJsonSuccess(
        'version',
        { via: 'cli-local', tool: null, serverName: null, serverVersion: null },
        data
      )
    : formatVersionText(data);
  return { exitCode: EXIT_CODES.OK, stdout: output };
}

export async function runCli(argv = process.argv.slice(2)) {
  let command = null;
  let wantsJson = argv.includes('--json');

  try {
    const { flags, positionals } = parseArgv(argv);
    wantsJson = flags.json;

    if (flags.version && positionals.length === 0) {
      return handleVersion([], flags);
    }

    if (positionals.length === 0) {
      return handleHelp([], flags);
    }

    const rawCmd = positionals[0].trim().toLowerCase();
    const resolvedCmd = COMMAND_ALIASES[rawCmd];

    if (!resolvedCmd) {
      throw new CliError(
        'INVALID_ARGUMENT',
        EXIT_CODES.INVALID_ARGUMENT,
        `未知命令：「${positionals[0]}」。可用命令：search, show, list, categories, help, version`,
        { command: positionals[0] }
      );
    }

    command = resolvedCmd;
    const rest = positionals.slice(1);

    if (flags.help && command !== 'help') {
      return handleHelp([command], flags);
    }

    switch (command) {
      case 'search':
        return await handleSearch(rest, flags);
      case 'show':
        return await handleShow(rest, flags);
      case 'list':
        return await handleList(rest, flags);
      case 'categories':
        return await handleCategories(rest, flags);
      case 'help':
        return handleHelp(rest, flags);
      case 'version':
        return handleVersion(rest, flags);
      default:
        throw new CliError('INVALID_ARGUMENT', EXIT_CODES.INVALID_ARGUMENT, `不支持的命令：${command}`);
    }
  } catch (err) {
    const cliErr =
      err instanceof CliError
        ? err
        : new CliError(
            'MCP_ERROR',
            EXIT_CODES.MCP_ERROR,
            err?.message || String(err)
          );
    const stderr = wantsJson
      ? formatJsonError(command, cliErr)
      : `错误 [${cliErr.code}] (退出码 ${cliErr.exitCode})：${cliErr.message}\n`;
    return {
      exitCode: cliErr.exitCode,
      stdout: '',
      stderr,
    };
  }
}
