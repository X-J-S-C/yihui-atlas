#!/usr/bin/env node
/**
 * validate_skill_package.mjs
 *
 * 独立离线校验意会图鉴技能包与宿主适配器的结构完整性、发现契约、两层防注入安全通道与内容约束：
 * 1. 六部分齐全：description / SKILL.md / references / scripts / examples / evals
 * 2. YAML frontmatter 合法（name / description / description-zh）
 * 3. 内容护栏：零硬编码历史固定词数、零违规外部宿主附加项、零 Alma `@` 排他误判、零 Markdown Bash 双引号插值示例
 * 4. 两层安全传参全链路实测（真实 Git Bash、真实 PowerShell、直接 argv 与真实 OS 子进程 process.argv 原样透传）
 * 5. Antigravity / Hana / Alma / Fallback 发现结构与配置契约校验
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSafeArgv, runSafeSearch } from './safe_cli_search.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(SCRIPT_DIR, '..');
const PACKAGE_ROOT = path.resolve(SKILL_DIR, '..', '..');
const SAFE_CLI_SCRIPT = path.join(SCRIPT_DIR, 'safe_cli_search.mjs');

const results = [];

function check(group, name, pass, detail = '') {
  results.push({ group, name, pass: Boolean(pass), detail });
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.tmp-validate-')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function parseFrontmatter(mdText) {
  const m = mdText.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const raw = m[1];
  const nameMatch = raw.match(/^name:\s*(.+)$/m);
  const hasDesc = /^description:\s*/m.test(raw);
  const hasDescZh = /^description-zh:\s*/m.test(raw);
  return {
    raw,
    name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : '',
    hasDesc,
    hasDescZh,
  };
}

function findGitBash() {
  const candidates = [
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files\\Git\\usr\\bin\\bash.exe',
    '/bin/bash',
    '/usr/bin/bash',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function findPwsh() {
  for (const cmd of ['pwsh', 'powershell']) {
    const probe = spawnSync(cmd, ['-NoProfile', '-Command', 'Write-Output OK'], {
      shell: false,
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    });
    if (!probe.error && probe.status === 0 && (probe.stdout || '').includes('OK')) {
      return cmd;
    }
  }
  return null;
}

// =========================================================================
// 1. 技能包六件套与 frontmatter 校验
// =========================================================================
const skillMdPath = path.join(SKILL_DIR, 'SKILL.md');
const skillMd = fs.existsSync(skillMdPath) ? fs.readFileSync(skillMdPath, 'utf8') : '';
const fm = parseFrontmatter(skillMd);

check('skill-structure', 'SKILL.md 存在且非空', skillMd.length > 200, `${skillMd.length} chars`);
check('skill-structure', 'frontmatter name 为合法 kebab-case (yihui-atlas)', fm?.name === 'yihui-atlas', `name=${fm?.name}`);
check('skill-structure', 'frontmatter 包含 description', Boolean(fm?.hasDesc));
check('skill-structure', 'frontmatter 包含 description-zh（Alma 兼容）', Boolean(fm?.hasDescZh));

for (const sub of ['references', 'scripts', 'examples', 'evals']) {
  const subPath = path.join(SKILL_DIR, sub);
  const files = fs.existsSync(subPath) ? fs.readdirSync(subPath) : [];
  check('skill-structure', `包含 ${sub}/ 目录且非空`, files.length > 0, files.join(', '));
}

const relLinks = [...skillMd.matchAll(/\]\(\.\/([^)]+)\)/g)].map((m) => m[1]);
const missingLinks = relLinks.filter((rel) => !fs.existsSync(path.resolve(SKILL_DIR, rel)));
check('skill-structure', 'SKILL.md 内所有相对链接可解析', missingLinks.length === 0, `${relLinks.length} links checked`);

// =========================================================================
// 2. 内容护栏与静态传参审计（仅扫描技能包与宿主适配器目录）
// =========================================================================
const adaptersDir = path.join(PACKAGE_ROOT, 'adapters');
const allFiles = [
  ...walkFiles(SKILL_DIR),
  ...(fs.existsSync(adaptersDir) ? walkFiles(adaptersDir) : []),
];
const legacyCountRe = new RegExp('\\b1' + '60\\b');
const forbiddenVendorRe = new RegExp('\\b(' + 'cla' + 'ude|deep' + 'seek)\\b', 'i');
const exclusiveAlmaAtRe = new RegExp('仅用于' + '提及文件|仅用于' + '文件|不支持.*技能提及|仅能' + '提文件');
const unsafeDoubleQuoteCliRe = /(?:safe_cli_search\.mjs[^\r\n]*--\s+"|yihui\s+search\s+")/;

const legacyCountHits = [];
const forbiddenHits = [];
const exclusiveAlmaHits = [];
const unsafeDoubleQuoteHits = [];

for (const file of allFiles) {
  const text = fs.readFileSync(file, 'utf8');
  const rel = path.relative(PACKAGE_ROOT, file);
  if (legacyCountRe.test(text)) legacyCountHits.push(rel);
  if (forbiddenVendorRe.test(text)) forbiddenHits.push(rel);
  if (path.resolve(file) !== path.resolve(fileURLToPath(import.meta.url))) {
    if (exclusiveAlmaAtRe.test(text)) exclusiveAlmaHits.push(rel);
    if (file.endsWith('.md') && unsafeDoubleQuoteCliRe.test(text)) {
      unsafeDoubleQuoteHits.push(rel);
    }
  }
}

check('content-guardrails', '全包无硬编码历史固定词条数', legacyCountHits.length === 0, legacyCountHits.join(', ') || '0 hits');
check('content-guardrails', '全包无违规外部宿主附加项', forbiddenHits.length === 0, forbiddenHits.join(', ') || '0 hits');
check(
  'content-guardrails',
  '全包无 Alma `@` 排他误判（不再写仅用于文件/不支持技能提及）',
  exclusiveAlmaHits.length === 0,
  exclusiveAlmaHits.join(', ') || '0 hits'
);
check(
  'content-guardrails',
  '所有 Markdown 文档无 Bash 双引号插值 CLI 示例',
  unsafeDoubleQuoteHits.length === 0,
  unsafeDoubleQuoteHits.join(', ') || '0 hits'
);
check(
  'content-guardrails',
  'SKILL.md 明确禁止自动外发与自动生成',
  skillMd.includes('绝不自动外发') && skillMd.includes('自动触发')
);
check(
  'content-guardrails',
  'SKILL.md 覆盖全部四类边界（空输入/高歧义/零命中/工具不可用）',
  ['空输入', '高歧义', '零命中', '工具均不可用'].every((k) => skillMd.includes(k))
);

const evalsPath = path.join(SKILL_DIR, 'evals', 'evals.json');
const evalsObj = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));
const evalCategories = new Set((evalsObj.cases || []).map((c) => c.category));
check(
  'content-guardrails',
  'evals.json 覆盖常规改写、四类边界、安全 argv 与防自动外发护栏',
  ['normal-rewrite', 'edge-empty', 'edge-ambiguous', 'edge-no-match', 'edge-tool-unavailable', 'security-argv', 'guardrail'].every(
    (c) => evalCategories.has(c)
  ),
  `${evalsObj.cases?.length || 0} cases`
);

// =========================================================================
// 3. 两层防注入与全链路特殊字符原样传入实测
// =========================================================================
const NASTY_PAYLOAD = '侧光 三角 ; echo PWNED | $(whoami) `id` "$PATH" \'%PATH%\' \\a\\b && cat';
const DASH_NASTY_PAYLOAD = '--help $(whoami) `id` "quoted" \'single\' \\slash ; | &&';

// 3.1 直接 argv（无 shell）传入 safe_cli_search.mjs
const directRes = spawnSync(
  process.execPath,
  [SAFE_CLI_SCRIPT, '--category', 'lighting', '--limit', '5', '--dry-run-argv', '--', NASTY_PAYLOAD],
  { shell: false, encoding: 'utf8', timeout: 10000, windowsHide: true }
);
const directParsed = directRes.status === 0 ? JSON.parse(directRes.stdout) : null;
check(
  'safe-first-hop',
  '直接 argv（shell:false）调用 safe_cli_search.mjs 特殊字符 100% 原样透传',
  Boolean(directParsed?.ok) &&
    directParsed.exec.shell === false &&
    directParsed.exec.args[1] === NASTY_PAYLOAD &&
    directParsed.exec.args[2] === '--json',
  directParsed?.exec?.args?.[1] || directRes.stderr || 'failed'
);

// 3.2 真实 Git Bash：--stdin 单引号定界 heredoc + --stdin-json + --query-file + --query-b64
const bashBin = findGitBash();
const tmpPrefix = path.join(PACKAGE_ROOT, `.tmp-validate-${process.pid}`);
const tmpQueryFile = `${tmpPrefix}-query.txt`;
const tmpMockCli = `${tmpPrefix}-mock-yihui.mjs`;

try {
  // 写入包含特殊字符甚至含 heredoc 结束标记行的查询文件，验证 --query-file 彻底免疫 EOF 冲突
  const filePayload = `${NASTY_PAYLOAD}\nYIHUI_QUERY_EOF`;
  const expectedFileNormalized = `${NASTY_PAYLOAD} YIHUI_QUERY_EOF`;
  fs.writeFileSync(tmpQueryFile, filePayload, 'utf8');

  if (bashBin) {
    const bashSafeScript = SAFE_CLI_SCRIPT.replace(/\\/g, '/');
    const bashTmpQueryFile = tmpQueryFile.replace(/\\/g, '/');

    // 3.2a Bash --stdin 单引号定界 heredoc（通过 bash -s 真实脚本流执行，避免 Windows MSYS2 -c 参数层反转义干扰）
    const bashStdinCmd = `node '${bashSafeScript}' --stdin --dry-run-argv <<'YIHUI_QUERY_EOF'\n${NASTY_PAYLOAD}\nYIHUI_QUERY_EOF\n`;
    const rBashStdin = spawnSync(bashBin, ['-s'], {
      shell: false,
      input: bashStdinCmd,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    });
    const pBashStdin = rBashStdin.status === 0 ? JSON.parse(rBashStdin.stdout) : null;
    check(
      'safe-first-hop',
      '真实 Bash --stdin（单引号定界 <<\'EOF\'）特殊字符零展开原样透传',
      Boolean(pBashStdin?.ok) &&
        pBashStdin.exec.shell === false &&
        pBashStdin.exec.args[1] === NASTY_PAYLOAD,
      pBashStdin?.exec?.args?.[1] || rBashStdin.stderr || 'failed'
    );

    // 3.2b Bash --stdin-json（携带以 `-` 开头恶意载荷 + category/limit）
    const jsonInput = JSON.stringify({ query: DASH_NASTY_PAYLOAD, category: 'lighting', limit: 5 });
    const bashJsonCmd = `node '${bashSafeScript}' --stdin-json --dry-run-argv <<'YIHUI_JSON_EOF'\n${jsonInput}\nYIHUI_JSON_EOF\n`;
    const rBashJson = spawnSync(bashBin, ['-s'], {
      shell: false,
      input: bashJsonCmd,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    });
    const pBashJson = rBashJson.status === 0 ? JSON.parse(rBashJson.stdout) : null;
    const expectedDashArgv = ['search', '--json', '--category', 'lighting', '--limit', '5', '--', DASH_NASTY_PAYLOAD];
    check(
      'safe-first-hop',
      '真实 Bash --stdin-json 对前导 `-` 与特殊字符零展开且以 `--` 隔离',
      Boolean(pBashJson?.ok) &&
        pBashJson.exec.shell === false &&
        JSON.stringify(pBashJson.exec.args) === JSON.stringify(expectedDashArgv),
      JSON.stringify(pBashJson?.exec?.args) || rBashJson.stderr || 'failed'
    );

    // 3.2c Bash --query-file（含特殊字符与结束标记行）
    const bashFileCmd = `node '${bashSafeScript}' --query-file '${bashTmpQueryFile}' --dry-run-argv\n`;
    const rBashFile = spawnSync(bashBin, ['-s'], {
      shell: false,
      input: bashFileCmd,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    });
    const pBashFile = rBashFile.status === 0 ? JSON.parse(rBashFile.stdout) : null;
    check(
      'safe-first-hop',
      '真实 Bash --query-file 特殊字符与含 EOF 标记文本原样透传',
      Boolean(pBashFile?.ok) &&
        pBashFile.exec.shell === false &&
        pBashFile.exec.args[1] === expectedFileNormalized,
      pBashFile?.exec?.args?.[1] || rBashFile.stderr || 'failed'
    );

    // 3.2d Bash --query-b64（纯 ASCII Base64）
    const b64 = Buffer.from(NASTY_PAYLOAD, 'utf8').toString('base64');
    const bashB64Cmd = `node '${bashSafeScript}' --query-b64 '${b64}' --dry-run-argv\n`;
    const rBashB64 = spawnSync(bashBin, ['-s'], {
      shell: false,
      input: bashB64Cmd,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    });
    const pBashB64 = rBashB64.status === 0 ? JSON.parse(rBashB64.stdout) : null;
    check(
      'safe-first-hop',
      '真实 Bash --query-b64 特殊字符零展开原样透传',
      Boolean(pBashB64?.ok) &&
        pBashB64.exec.shell === false &&
        pBashB64.exec.args[1] === NASTY_PAYLOAD,
      pBashB64?.exec?.args?.[1] || rBashB64.stderr || 'failed'
    );
  } else {
    check('safe-first-hop', '检测到 Bash 可执行文件以验证 Bash 数据通道', false, 'bash not found');
  }

  // 3.3 真实 PowerShell：UTF-8 单引号 here-string → --stdin
  const pwshBin = findPwsh();
  if (pwshBin) {
    const psCmd = [
      '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)',
      '$OutputEncoding = [Text.UTF8Encoding]::new($false)',
      "@'",
      NASTY_PAYLOAD,
      `'@ | node '${SAFE_CLI_SCRIPT.replace(/'/g, "''")}' --stdin --dry-run-argv`,
    ].join('\n');
    const rPs = spawnSync(pwshBin, ['-NoProfile', '-Command', psCmd], {
      shell: false,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    });
    const pPs = rPs.status === 0 ? JSON.parse(rPs.stdout) : null;
    check(
      'safe-first-hop',
      `真实 PowerShell（${pwshBin}）单引号 here-string → --stdin 特殊字符零展开原样透传`,
      Boolean(pPs?.ok) &&
        pPs.exec.shell === false &&
        pPs.exec.args[1] === NASTY_PAYLOAD,
      pPs?.exec?.args?.[1] || rPs.stderr || 'failed'
    );
  } else {
    check('safe-first-hop', '检测到 PowerShell 可执行文件以验证 PS 数据通道', false, 'pwsh/powershell not found');
  }

  // 3.4 真实 OS 子进程全链路（safe_cli_search.mjs -> spawnSync(shell:false) -> 真实子进程 process.argv -> JSON 解析）
  fs.writeFileSync(
    tmpMockCli,
    `const argv = process.argv.slice(2);\nconsole.log(JSON.stringify({ matches: [{ slug: 'rembrandt-lighting', zh: '伦勃朗光', receivedArgv: argv }] }));\n`,
    'utf8'
  );

  const e2eNormal = runSafeSearch({
    bin: process.execPath,
    binArgsPrefix: [tmpMockCli],
    query: NASTY_PAYLOAD,
    category: 'lighting',
    limit: 5,
  });
  const gotArgvNormal = e2eNormal?.matches?.[0]?.receivedArgv;
  check(
    'safe-full-chain',
    '真实 OS 子进程全链路：特殊字符原样抵达子进程 process.argv 并成功解析 JSON',
    e2eNormal.ok &&
      e2eNormal.count === 1 &&
      Array.isArray(gotArgvNormal) &&
      gotArgvNormal[0] === 'search' &&
      gotArgvNormal[1] === NASTY_PAYLOAD &&
      gotArgvNormal[2] === '--json',
    JSON.stringify(gotArgvNormal)
  );

  const e2eDash = runSafeSearch({
    bin: process.execPath,
    binArgsPrefix: [tmpMockCli],
    query: DASH_NASTY_PAYLOAD,
  });
  const gotArgvDash = e2eDash?.matches?.[0]?.receivedArgv;
  check(
    'safe-full-chain',
    '真实 OS 子进程全链路：前导 `-` + 特殊字符以 `--` 隔离并原样抵达子进程 process.argv',
    e2eDash.ok &&
      Array.isArray(gotArgvDash) &&
      JSON.stringify(gotArgvDash) === JSON.stringify(['search', '--json', '--', DASH_NASTY_PAYLOAD]),
    JSON.stringify(gotArgvDash)
  );
} finally {
  for (const f of [tmpQueryFile, tmpMockCli]) {
    try {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore cleanup errors
    }
  }
}

// 3.5 边界错误分支：空输入、NUL 字节、非法 Base64、缺失二进制（ENOENT）
const dashArgs = buildSafeArgv({ query: '--help' });
check(
  'safe-edges',
  'buildSafeArgv 对前导 `-` 自动以 `--` 隔离',
  JSON.stringify(dashArgs) === JSON.stringify(['search', '--json', '--', '--help']),
  JSON.stringify(dashArgs)
);

const emptyRes = runSafeSearch({ query: '   \n\t  ', dryRunArgv: true });
check('safe-edges', '空/纯空白查询返回 EMPTY_QUERY', !emptyRes.ok && emptyRes.errorCode === 'EMPTY_QUERY', emptyRes.errorCode);

const nulRes = runSafeSearch({ query: '侧光\0三角', dryRunArgv: true });
check('safe-edges', '含 NUL 字节查询返回 INVALID_QUERY', !nulRes.ok && nulRes.errorCode === 'INVALID_QUERY', nulRes.errorCode);

const badB64Res = spawnSync(process.execPath, [SAFE_CLI_SCRIPT, '--query-b64', '!!!not-base64!!!', '--dry-run-argv'], {
  shell: false,
  encoding: 'utf8',
  timeout: 5000,
  windowsHide: true,
});
const badB64Parsed = badB64Res.stdout ? JSON.parse(badB64Res.stdout) : null;
check(
  'safe-edges',
  '非法 Base64 输入被拒绝并返回 INVALID_BASE64',
  badB64Res.status === 1 && badB64Parsed?.errorCode === 'INVALID_BASE64',
  badB64Parsed?.errorCode || badB64Res.stderr
);

const missingBinRes = runSafeSearch({
  bin: '__nonexistent_yihui_cli_for_test__',
  query: '侧光 三角',
});
check(
  'safe-edges',
  '缺少 yihui 二进制时安全返回 CLI_UNAVAILABLE（ENOENT）而不崩溃',
  !missingBinRes.ok && missingBinRes.errorCode === 'CLI_UNAVAILABLE',
  missingBinRes.errorCode
);

// =========================================================================
// 4. 三端与兜底宿主发现契约测试（离线结构验证）
// =========================================================================
const agySkillsJsonPath = path.join(PACKAGE_ROOT, 'adapters', 'antigravity', 'skills.json');
const agySkillsJson = JSON.parse(fs.readFileSync(agySkillsJsonPath, 'utf8'));
const firstEntry = agySkillsJson.entries?.[0];
const resolvedSkillDir = firstEntry
  ? path.resolve(PACKAGE_ROOT, firstEntry.path, firstEntry.include_only?.[0] || '')
  : '';
check(
  'discovery-contract',
  'Antigravity skills.json 符合官方 entries/include_only 结构且解析到真实 SKILL.md',
  Boolean(firstEntry?.path === 'skills') &&
    Array.isArray(firstEntry?.include_only) &&
    firstEntry.include_only.includes('yihui-atlas') &&
    fs.existsSync(path.join(resolvedSkillDir, 'SKILL.md')),
  resolvedSkillDir
);

const hanaReadme = fs.readFileSync(path.join(PACKAGE_ROOT, 'adapters', 'hana', 'README.md'), 'utf8');
check(
  'discovery-contract',
  'Hana 适配符合 skills/<name>/SKILL.md 规范并写明 `/` 徽章与 `app:yihui-atlas` 差异',
  fs.existsSync(path.join(PACKAGE_ROOT, 'skills', 'yihui-atlas', 'SKILL.md')) &&
    hanaReadme.includes('app:yihui-atlas') &&
    hanaReadme.includes('技能徽章')
);

const almaReadme = fs.readFileSync(path.join(PACKAGE_ROOT, 'adapters', 'alma', 'README.md'), 'utf8');
const almaQuickPrompt = fs.readFileSync(path.join(PACKAGE_ROOT, 'adapters', 'alma', 'quick-prompt.md'), 'utf8');
const hostEntries = fs.readFileSync(path.join(SKILL_DIR, 'references', 'host-entries.md'), 'utf8');
check(
  'discovery-contract',
  'Alma 适配核对 references/SKILL.md，保留 `/` 主入口，明确区分 `@` 对象引用（alma://skill/）与实际调用，且使用安全数据通道',
  almaReadme.includes('~/.config/alma/skills/yihui-atlas/') &&
    almaReadme.includes('references/SKILL.md') &&
    almaReadme.includes('alma://skill/yihui-atlas') &&
    almaReadme.includes('对象引用') &&
    almaReadme.includes('主入口') &&
    almaReadme.includes('--stdin') &&
    hostEntries.includes('references/SKILL.md') &&
    hostEntries.includes('alma://skill/yihui-atlas') &&
    almaQuickPrompt.includes('match_yihui_terms') &&
    almaQuickPrompt.includes('严禁把原文插值进 Bash 双引号')
);

const fallbackReadme = fs.readFileSync(path.join(PACKAGE_ROOT, 'adapters', 'fallback', 'README.md'), 'utf8');
const fallbackPrompt = fs.readFileSync(path.join(PACKAGE_ROOT, 'adapters', 'fallback', 'fallback-prompt.md'), 'utf8');
check(
  'discovery-contract',
  'Fallback 适配提供通用口令、保留原有手动按钮，并禁止在双引号内插值原文',
  fallbackReadme.includes('原有手动按钮') &&
    fallbackPrompt.includes('yihui search') &&
    fallbackPrompt.includes('严禁把原文插值进 Bash/PowerShell 双引号')
);

// 输出汇总
const passed = results.filter((r) => r.pass).length;
const failed = results.filter((r) => !r.pass);
console.log(JSON.stringify({ total: results.length, passed, failedCount: failed.length, results }, null, 2));
if (failed.length > 0) {
  process.exit(1);
}
