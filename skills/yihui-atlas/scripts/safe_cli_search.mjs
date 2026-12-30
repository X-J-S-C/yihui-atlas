#!/usr/bin/env node
/**
 * safe_cli_search.mjs
 *
 * 两层防注入安全调用器，用于调用 `yihui search <request> --json`：
 * - 第一层（Agent -> Node）：严禁把不可信用户原文插值进 Bash/PowerShell 双引号！
 *   请使用以下安全数据通道之一，或通过宿主无 shell 的直接 argv 数组调用：
 *   1) --stdin          从标准输入读取原始 UTF-8 查询（Bash 配合单引号定界 <<'YIHUI_QUERY_EOF'，PowerShell 配合 @'...'@）
 *   2) --stdin-json     从标准输入读取 JSON：{"query":"...","category?":"...","limit?":6}
 *   3) --query-file <p> 从 UTF-8 文本文件读取原始查询（零 shell 展开，连 EOF 标记冲突也能规避）
 *   4) --json-file <p>  从 UTF-8 JSON 文件读取 {"query","category?","limit?"}
 *   5) --query-b64 <b>  从纯 ASCII Base64（UTF-8 编码）读取查询，在任意 shell 中均无元字符风险
 *   6) -- <query>       仅限直接 argv 数组调用（shell:false）时使用，切勿在 shell 双引号内拼接原文
 *
 * - 第二层（Node -> yihui）：强制 `spawnSync(..., { shell: false })`，
 *   查询以 `-` 开头时自动转为 `search --json [opts] -- <query>` 防止选项注入；
 *   自动拦截空输入、NUL 字节、非法 Base64/JSON、缺失二进制（ENOENT）与超时。
 *
 * 安全调用示例（Bash，零展开）：
 *   node ./scripts/safe_cli_search.mjs --stdin <<'YIHUI_QUERY_EOF'
 *   侧光 三角
 *   YIHUI_QUERY_EOF
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

function discoverLocalYihuiMjs() {
  const candidates = [
    path.resolve(SCRIPT_DIR, '..', '..', '..', 'cli', 'bin', 'yihui.mjs'),
    path.resolve(SCRIPT_DIR, '..', '..', '..', '..', 'cli', 'bin', 'yihui.mjs'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

const BASE64_RE = /^[A-Za-z0-9+/=_-]+$/;

function decodeUtf8Base64(b64) {
  const cleaned = String(b64 || '').trim();
  if (!cleaned || !BASE64_RE.test(cleaned)) {
    throw new Error('INVALID_BASE64');
  }
  const std = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  const buf = Buffer.from(std, 'base64');
  // 严格校验编码往返一致性，避免静默忽略非法字符
  const normalizedIn = std.replace(/=+$/, '');
  const normalizedOut = buf.toString('base64').replace(/=+$/, '');
  if (normalizedIn !== normalizedOut) {
    throw new Error('INVALID_BASE64');
  }
  return buf.toString('utf8');
}

function parseJsonPayload(rawText) {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON 负载必须是对象，且包含字符串字段 query');
  }
  if (typeof parsed.query !== 'string') {
    throw new Error('JSON 负载缺少字符串字段 query');
  }
  const out = { query: parsed.query };
  if (typeof parsed.category === 'string') out.category = parsed.category.trim();
  if (parsed.limit !== undefined && parsed.limit !== null) {
    const n = Number(parsed.limit);
    if (Number.isInteger(n) && n >= 1 && n <= 15) out.limit = n;
  }
  return out;
}

function parseCliArgs(argv) {
  let category = '';
  let limit = null;
  let bin = process.env.YIHUI_CLI_BIN || 'yihui';
  let timeoutMs = 10000;
  let dryRunArgv = false;
  let inputMode = 'argv'; // 'argv' | 'stdin' | 'stdin-json' | 'query-file' | 'json-file' | 'query-b64'
  let inputValue = '';
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (arg === '--dry-run-argv') {
      dryRunArgv = true;
    } else if (arg === '--stdin') {
      inputMode = 'stdin';
    } else if (arg === '--stdin-json') {
      inputMode = 'stdin-json';
    } else if (arg === '--query-file' && i + 1 < argv.length) {
      inputMode = 'query-file';
      inputValue = argv[++i];
    } else if (arg === '--json-file' && i + 1 < argv.length) {
      inputMode = 'json-file';
      inputValue = argv[++i];
    } else if (arg === '--query-b64' && i + 1 < argv.length) {
      inputMode = 'query-b64';
      inputValue = argv[++i];
    } else if (arg === '--category' && i + 1 < argv.length) {
      category = argv[++i];
    } else if (arg === '--limit' && i + 1 < argv.length) {
      const n = Number(argv[++i]);
      if (Number.isInteger(n) && n >= 1 && n <= 15) limit = n;
    } else if (arg === '--bin' && i + 1 < argv.length) {
      bin = argv[++i];
    } else if (arg === '--timeout' && i + 1 < argv.length) {
      const ms = Number(argv[++i]);
      if (Number.isFinite(ms) && ms >= 500 && ms <= 60000) timeoutMs = ms;
    } else if (arg === '-h' || arg === '--help') {
      return { help: true };
    } else {
      positional.push(arg);
    }
  }

  return {
    help: false,
    bin,
    category: category.trim(),
    limit,
    timeoutMs,
    dryRunArgv,
    inputMode,
    inputValue,
    positional,
  };
}

function resolveQueryInput(parsed) {
  let query = '';
  let category = parsed.category;
  let limit = parsed.limit;

  try {
    if (parsed.inputMode === 'stdin') {
      query = fs.readFileSync(0, 'utf8');
    } else if (parsed.inputMode === 'stdin-json') {
      const raw = fs.readFileSync(0, 'utf8');
      const obj = parseJsonPayload(raw);
      query = obj.query;
      if (!category && obj.category) category = obj.category;
      if (limit === null && obj.limit !== undefined) limit = obj.limit;
    } else if (parsed.inputMode === 'query-file') {
      query = fs.readFileSync(parsed.inputValue, 'utf8');
    } else if (parsed.inputMode === 'json-file') {
      const raw = fs.readFileSync(parsed.inputValue, 'utf8');
      const obj = parseJsonPayload(raw);
      query = obj.query;
      if (!category && obj.category) category = obj.category;
      if (limit === null && obj.limit !== undefined) limit = obj.limit;
    } else if (parsed.inputMode === 'query-b64') {
      query = decodeUtf8Base64(parsed.inputValue);
    } else {
      query = parsed.positional.join(' ');
    }
  } catch (err) {
    return {
      ok: false,
      errorCode: err.message === 'INVALID_BASE64' ? 'INVALID_BASE64' : 'INVALID_INPUT_CHANNEL',
      message: `读取安全输入通道（${parsed.inputMode}）失败：${err.message}`,
    };
  }

  return { ok: true, query, category, limit };
}

export function buildSafeArgv({ query, category = '', limit = null }) {
  if (typeof query !== 'string') {
    throw new Error('query must be a string');
  }
  if (query.includes('\0')) {
    throw new Error('query contains NUL byte');
  }
  // 仅折叠换行符为单空格，完整保留 $()、`、$VAR、"、'、\、;、| 等全部原始可见字符
  const normalized = query.replace(/[\r\n]+/g, ' ').trim();
  if (!normalized) {
    return null;
  }

  const extra = [];
  if (category) extra.push('--category', category);
  if (limit !== null && limit !== undefined) extra.push('--limit', String(limit));

  // 正常输入保持 `yihui search <request> --json` 约定；
  // 若以 `-` 开头，前置 `--json` 并加 `--` 防止被目标 CLI 误解析为选项。
  if (normalized.startsWith('-')) {
    return ['search', '--json', ...extra, '--', normalized];
  }
  return ['search', normalized, '--json', ...extra];
}

export function runSafeSearch(opts) {
  const {
    bin = 'yihui',
    binArgsPrefix = [],
    query = '',
    category = '',
    limit = null,
    timeoutMs = 10000,
    dryRunArgv = false,
  } = opts;

  if (typeof query === 'string' && query.includes('\0')) {
    return {
      ok: false,
      errorCode: 'INVALID_QUERY',
      message: '查询内容包含非法 NUL 字节，已拒绝执行。',
    };
  }

  const searchArgs = buildSafeArgv({ query, category, limit });
  if (!searchArgs) {
    return {
      ok: false,
      errorCode: 'EMPTY_QUERY',
      message: '未提供有效的检索词，请先补充大白话需求。',
    };
  }

  const fullArgs = [...binArgsPrefix, ...searchArgs];

  if (dryRunArgv) {
    return {
      ok: true,
      mode: 'dry-run-argv',
      exec: { command: bin, args: fullArgs, shell: false },
    };
  }

  let execCommand = bin;
  let execArgs = fullArgs;
  if (binArgsPrefix.length === 0) {
    if (/\.(mjs|cjs|js)$/i.test(bin)) {
      execCommand = process.execPath;
      execArgs = [bin, ...fullArgs];
    } else if (bin === 'yihui' && !process.env.YIHUI_CLI_BIN) {
      const localMjs = discoverLocalYihuiMjs();
      if (localMjs) {
        execCommand = process.execPath;
        execArgs = [localMjs, ...fullArgs];
      }
    }
  }

  const res = spawnSync(execCommand, execArgs, {
    shell: false,
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
  });

  if (res.error) {
    if (res.error.code === 'ENOENT') {
      return {
        ok: false,
        errorCode: 'CLI_UNAVAILABLE',
        message: `未检测到可执行命令「${bin}」，请确认 yihui CLI 是否已安装或在 PATH 中，或改用本地 MCP 工具 match_yihui_terms。`,
        exec: { command: execCommand, args: execArgs, shell: false },
      };
    }
    if (res.error.code === 'ETIMEDOUT') {
      return {
        ok: false,
        errorCode: 'CLI_TIMEOUT',
        message: `调用「${bin}」超时（>${timeoutMs}ms）。`,
        exec: { command: execCommand, args: execArgs, shell: false },
      };
    }
    return {
      ok: false,
      errorCode: 'CLI_SPAWN_ERROR',
      message: `调用「${bin}」失败：${res.error.message}`,
      exec: { command: execCommand, args: execArgs, shell: false },
    };
  }

  if (res.status !== 0) {
    const stderrTrimmed = (res.stderr || '').trim();
    let cliError = null;
    if (stderrTrimmed.startsWith('{')) {
      try {
        const parsedErr = JSON.parse(stderrTrimmed);
        if (parsedErr && parsedErr.ok === false && parsedErr.error) {
          cliError = parsedErr.error;
        }
      } catch {
        // non-JSON stderr
      }
    }
    return {
      ok: false,
      errorCode: 'CLI_NONZERO_EXIT',
      exitCode: res.status,
      message: cliError?.message || `yihui CLI 返回非零状态码（${res.status}）。`,
      ...(cliError ? { cliError } : {}),
      stderr: stderrTrimmed.slice(0, 600),
      exec: { command: execCommand, args: execArgs, shell: false },
    };
  }

  const rawOut = (res.stdout || '').trim();
  if (!rawOut) {
    return {
      ok: false,
      errorCode: 'INVALID_JSON',
      message: 'yihui CLI 返回空输出，无法解析为 JSON。',
      exec: { command: execCommand, args: execArgs, shell: false },
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawOut);
  } catch (err) {
    return {
      ok: false,
      errorCode: 'INVALID_JSON',
      message: `yihui CLI 输出不是有效 JSON：${err.message}`,
      stdoutPreview: rawOut.slice(0, 300),
      exec: { command: execCommand, args: execArgs, shell: false },
    };
  }

  const matches = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.data?.matches)
      ? parsed.data.matches
      : Array.isArray(parsed?.matches)
        ? parsed.matches
        : Array.isArray(parsed?.results)
          ? parsed.results
          : Array.isArray(parsed?.terms)
            ? parsed.terms
            : [];

  return {
    ok: true,
    source: 'yihui-cli',
    query: query.replace(/[\r\n]+/g, ' ').trim(),
    count: matches.length,
    matches,
    raw: parsed,
  };
}

// 仅作为独立 CLI 运行时输出结果
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const parsed = parseCliArgs(process.argv.slice(2));
  if (parsed.help) {
    console.log(
      [
        '用法（推荐安全数据通道，严禁在 shell 双引号内插值不可信原文）：',
        '  node safe_cli_search.mjs --stdin [--category <id>] [--limit <1-15>]',
        '  node safe_cli_search.mjs --stdin-json',
        '  node safe_cli_search.mjs --query-file <utf8-file> [--category <id>] [--limit <1-15>]',
        '  node safe_cli_search.mjs --json-file <json-file>',
        '  node safe_cli_search.mjs --query-b64 <utf8-base64> [--category <id>] [--limit <1-15>]',
        '  （仅限宿主直接 argv 数组无 shell 调用时）：node safe_cli_search.mjs -- <query>',
      ].join('\n')
    );
    process.exit(0);
  }

  const resolved = resolveQueryInput(parsed);
  if (!resolved.ok) {
    console.log(JSON.stringify(resolved, null, 2));
    process.exit(1);
  }

  const result = runSafeSearch({
    bin: parsed.bin,
    query: resolved.query,
    category: resolved.category,
    limit: resolved.limit,
    timeoutMs: parsed.timeoutMs,
    dryRunArgv: parsed.dryRunArgv,
  });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}
