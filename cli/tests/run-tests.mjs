#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_ROOT = path.resolve(__dirname, '..');
const BIN_MJS = path.join(CLI_ROOT, 'bin', 'yihui.mjs');
const BIN_CMD = path.join(CLI_ROOT, 'bin', 'yihui.cmd');
const BIN_SH = path.join(CLI_ROOT, 'bin', 'yihui');

function parseCliArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

const explicitBundleDir = parseCliArg('--bundle-dir');
const reportPath = parseCliArg('--report');
const bundleDir = explicitBundleDir
  ? path.resolve(explicitBundleDir)
  : fs.existsSync(path.resolve(CLI_ROOT, '..', 'bundle', 'dist', 'server.cjs'))
    ? path.resolve(CLI_ROOT, '..', 'bundle')
    : path.resolve(CLI_ROOT, '..');

function runNodeCli(args, { cwd = CLI_ROOT, env = {} } = {}) {
  const res = spawnSync(process.execPath, [BIN_MJS, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    windowsHide: true,
    timeout: 20000,
  });
  return {
    status: res.status,
    signal: res.signal,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error || null,
  };
}

function runCmdWrapper(args, { cwd = CLI_ROOT, env = {} } = {}) {
  const res = spawnSync('cmd.exe', ['/d', '/c', BIN_CMD, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    windowsHide: true,
    timeout: 20000,
  });
  return {
    status: res.status,
    signal: res.signal,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error || null,
  };
}

function snapshotDir(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isFile()) {
      const buf = fs.readFileSync(full);
      out[entry.name] = {
        size: buf.length,
        sha256: createHash('sha256').update(buf).digest('hex'),
      };
    } else if (entry.isDirectory()) {
      out[entry.name] = { dir: true };
    }
  }
  return out;
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err && err.code === 'EPERM') return true;
    return false;
  }
}

async function waitForPidExit(pid, maxMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    if (!isPidAlive(pid)) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return !isPidAlive(pid);
}

const results = [];
async function test(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', durationMs: Date.now() - t0, detail: detail || null });
    process.stdout.write(`PASS  ${name} (${Date.now() - t0}ms)\n`);
  } catch (err) {
    results.push({
      name,
      status: 'FAIL',
      durationMs: Date.now() - t0,
      error: err?.stack || err?.message || String(err),
    });
    process.stdout.write(`FAIL  ${name}: ${err?.message || String(err)}\n`);
  }
}

const bundleDataDir = path.join(bundleDir, 'data');
const initialDataSnapshot = snapshotDir(bundleDataDir);
const expectedCatalogTerms = JSON.parse(fs.readFileSync(path.join(bundleDataDir, 'terms.json'), 'utf8'));
const expectedTotalTerms = expectedCatalogTerms.length;
const expectedOkTerms = expectedCatalogTerms.filter((t) => t.ref?.status === 'ok').length;
const expectedWithheldTerms = expectedCatalogTerms.filter((t) => t.ref?.status === 'withheld');
const expectedWithheldSlugs = expectedWithheldTerms.map((t) => t.slug);
const expectedDollyStatus = expectedCatalogTerms.find((t) => t.slug === 'dolly-in-out')?.ref?.status || 'none';
const tmpSandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'yihui-cli-test-'));
const readOnlyDataDir = path.join(tmpSandbox, 'ro-data');
fs.mkdirSync(readOnlyDataDir, { recursive: true });

try {
  await test('01. help 与 version 输出及退出码 0（不依赖 MCP）', async () => {
    const h = runNodeCli(['--help']);
    assert.equal(h.status, 0);
    assert.equal(h.stderr, '');
    assert.match(h.stdout, /意会图鉴离线命令行工具/);
    assert.match(h.stdout, /退出码/);

    const hs = runNodeCli(['help', 'search']);
    assert.equal(hs.status, 0);
    assert.equal(hs.stderr, '');
    assert.match(hs.stdout, /match_yihui_terms/);

    const vj = runNodeCli(['version', '--json', '--bundle-dir', bundleDir]);
    assert.equal(vj.status, 0);
    assert.equal(vj.stderr, '');
    const parsed = JSON.parse(vj.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.schemaVersion, '1.0');
    assert.equal(parsed.command, 'version');
    assert.equal(parsed.data.name, 'yihui');
    assert.ok(parsed.data.bundle?.serverPath);
    return { cliVersion: parsed.data.version, bundleVersion: parsed.data.bundle.bundleVersion };
  });

  await test('02. 真实 stdio MCP 中文检索（含最新五词 bundle 新增项）', async () => {
    const r1 = runNodeCli(['search', '甩镜转场', '--bundle-dir', bundleDir, '--json']);
    assert.equal(r1.status, 0);
    assert.equal(r1.stderr, '');
    const j1 = JSON.parse(r1.stdout);
    assert.equal(j1.ok, true);
    assert.equal(j1.source.via, 'mcp-stdio');
    assert.equal(j1.source.tool, 'match_yihui_terms');
    assert.ok(j1.data.count >= 1);
    const whip = j1.data.matches.find((m) => m.slug === 'whip-pan');
    assert.ok(whip, 'expected whip-pan in search results');
    assert.equal(whip.zh, '甩镜转场');
    assert.equal(whip.refStatus, 'ok');

    const r2 = runNodeCli(['search', '环境变量', '--bundle-dir', bundleDir, '--json']);
    assert.equal(r2.status, 0);
    assert.equal(r2.stderr, '');
    const j2 = JSON.parse(r2.stdout);
    assert.ok(j2.data.matches.some((m) => m.slug === 'environment-variable'));

    const rText = runNodeCli(['search', '事前验尸', '--bundle-dir', bundleDir]);
    assert.equal(rText.status, 0);
    assert.equal(rText.stderr, '');
    assert.match(rText.stdout, /事前验尸/);
    assert.match(rText.stdout, /pre-mortem/);
    return { whipPanMatched: true, envVarMatched: true, preMortemTextOk: true };
  });

  await test('03. 真实 stdio MCP 别名/大白话检索与分类筛选', async () => {
    const rAlias1 = runNodeCli(['search', '近快远慢', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rAlias1.status, 0);
    assert.equal(rAlias1.stderr, '');
    const j1 = JSON.parse(rAlias1.stdout);
    assert.ok(j1.data.matches.some((m) => m.slug === 'parallax'), 'alias 近快远慢 should hit parallax');

    const rAlias2 = runNodeCli(['search', '画面往前推进', '--category', 'camera', '--limit', '3', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rAlias2.status, 0);
    assert.equal(rAlias2.stderr, '');
    const j2 = JSON.parse(rAlias2.stdout);
    assert.equal(j2.data.category, 'camera');
    assert.ok(j2.data.count >= 1 && j2.data.count <= 3);
    const dolly = j2.data.matches.find((m) => m.slug === 'dolly-in-out');
    assert.ok(dolly, 'alias 画面往前推进 should hit dolly-in-out');
    assert.equal(dolly.refStatus, expectedDollyStatus);
    if (expectedDollyStatus === 'withheld') {
      assert.equal(dolly.ref.available, false);
      assert.equal(dolly.ref.src, null);
    } else if (expectedDollyStatus === 'ok') {
      assert.equal(dolly.ref.available, true);
      assert.equal(dolly.ref.src, 'refs/dolly-in-out');
    }

    // Search with zero matches returns exit 0 and empty array
    const rEmpty = runNodeCli(['search', '绝无此词条xyz999', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rEmpty.status, 0);
    assert.equal(rEmpty.stderr, '');
    const jEmpty = JSON.parse(rEmpty.stdout);
    assert.equal(jEmpty.ok, true);
    assert.equal(jEmpty.data.count, 0);
    assert.deepEqual(jEmpty.data.matches, []);
    return { parallaxByAlias: true, dollyByAliasWithheld: true, zeroMatchExit0: true };
  });

  await test('04. show 按 slug 查询（正常 ok 词条与 withheld 词条不泄漏路径）', async () => {
    const rOk = runNodeCli(['show', 'whip-pan', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rOk.status, 0);
    assert.equal(rOk.stderr, '');
    const jOk = JSON.parse(rOk.stdout);
    assert.equal(jOk.ok, true);
    assert.equal(jOk.source.tool, 'glossary_get_data');
    assert.equal(jOk.data.term.slug, 'whip-pan');
    assert.equal(jOk.data.term.refStatus, 'ok');
    assert.equal(jOk.data.term.ref.available, true);
    assert.equal(jOk.data.term.ref.src, 'refs/whip-pan');

    const rSnorri = runNodeCli(['show', 'snorricam', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rSnorri.status, 0);
    assert.equal(rSnorri.stderr, '');
    const jSnorri = JSON.parse(rSnorri.stdout);
    assert.equal(jSnorri.data.term.slug, 'snorricam');
    assert.equal(jSnorri.data.term.refStatus, 'ok');
    assert.equal(jSnorri.data.term.ref.available, true);
    assert.equal(jSnorri.data.term.ref.src, 'refs/snorricam');

    const withheldCheckSlugs = expectedWithheldSlugs.slice(0, 5);
    assert.ok(withheldCheckSlugs.includes('dogfooding'), 'expected dogfooding to be withheld');
    for (const wSlug of withheldCheckSlugs) {
      const rW = runNodeCli(['show', wSlug, '--bundle-dir', bundleDir, '--json']);
      assert.equal(rW.status, 0);
      assert.equal(rW.stderr, '');
      const jW = JSON.parse(rW.stdout);
      assert.equal(jW.data.term.slug, wSlug);
      assert.equal(jW.data.term.refStatus, 'withheld');
      assert.equal(jW.data.term.ref.status, 'withheld');
      assert.equal(jW.data.term.ref.available, false);
      assert.equal(jW.data.term.ref.src, null);
    }

    const rWText = runNodeCli(['show', 'dogfooding', '--bundle-dir', bundleDir]);
    assert.equal(rWText.status, 0);
    assert.equal(rWText.stderr, '');
    assert.match(rWText.stdout, /withheld/);
    assert.match(rWText.stdout, /暂缓展示/);
    return { okSlug: 'whip-pan', withheldSlugsVerified: withheldCheckSlugs };
  });

  await test(`05. list 与 categories 实时统计（${expectedTotalTerms} 词 = ${expectedOkTerms} ok + ${expectedWithheldSlugs.length} withheld）`, async () => {
    const rCats = runNodeCli(['categories', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rCats.status, 0);
    assert.equal(rCats.stderr, '');
    const jCats = JSON.parse(rCats.stdout);
    assert.equal(jCats.data.summary.totalTerms, expectedTotalTerms);
    assert.equal(jCats.data.summary.okRefTerms, expectedOkTerms);
    assert.equal(jCats.data.summary.withheldRefTerms, expectedWithheldSlugs.length);
    assert.equal(jCats.data.categories.length, 17);

    const rNonEmpty = runNodeCli(['categories', '--non-empty', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rNonEmpty.status, 0);
    const jNonEmpty = JSON.parse(rNonEmpty.stdout);
    assert.ok(jNonEmpty.data.categories.every((c) => c.termCount > 0));
    assert.equal(jNonEmpty.data.categories.length, jCats.data.summary.nonEmptyCategoryCount);

    const rWithheld = runNodeCli(['list', '--status', 'withheld', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rWithheld.status, 0);
    assert.equal(rWithheld.stderr, '');
    const jWithheld = JSON.parse(rWithheld.stdout);
    assert.equal(jWithheld.data.total, expectedWithheldSlugs.length);
    assert.equal(jWithheld.data.returned, expectedWithheldSlugs.length);
    assert.ok(jWithheld.data.items.every((i) => i.refStatus === 'withheld'));
    assert.ok(jWithheld.data.items.some((i) => i.slug === 'dogfooding'));

    const rPaged = runNodeCli(['list', '--category', 'camera', '--limit', '5', '--offset', '2', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rPaged.status, 0);
    const jPaged = JSON.parse(rPaged.stdout);
    assert.equal(jPaged.data.total, 17);
    assert.equal(jPaged.data.returned, 5);
    assert.equal(jPaged.data.offset, 2);
    assert.ok(jPaged.data.items.every((i) => i.category === 'camera'));
    return jCats.data.summary;
  });

  await test('06. 缺失场景：不存在的 slug（退出码 3）与缺失 bundle（退出码 4），stdout 严格为空', async () => {
    const rMiss = runNodeCli(['show', 'parallax-nonexistent', '--bundle-dir', bundleDir, '--json']);
    assert.equal(rMiss.status, 3);
    assert.equal(rMiss.stdout, '');
    const jMiss = JSON.parse(rMiss.stderr);
    assert.equal(jMiss.ok, false);
    assert.equal(jMiss.error.code, 'NOT_FOUND');
    assert.equal(jMiss.error.exitCode, 3);
    assert.ok(jMiss.error.details.suggestions.includes('parallax'));

    const rNoBundle = runNodeCli(['list', '--bundle-dir', path.join(tmpSandbox, 'missing-bundle'), '--json']);
    assert.equal(rNoBundle.status, 4);
    assert.equal(rNoBundle.stdout, '');
    const jNoBundle = JSON.parse(rNoBundle.stderr);
    assert.equal(jNoBundle.ok, false);
    assert.equal(jNoBundle.error.code, 'BUNDLE_UNAVAILABLE');
    assert.equal(jNoBundle.error.exitCode, 4);
    return { notFoundExit: 3, missingBundleExit: 4 };
  });

  await test('07. 非法参数与命令校验（全部退出码 2，stdout 严格为空）', async () => {
    const invalidCases = [
      ['unknown-cmd', '--json'],
      ['list', '--unknown-flag', '--json'],
      ['search', '--json'],
      ['search', '   ', '--json'],
      ['show', '--json'],
      ['show', '../terms', '--json'],
      ['show', 'parallax', 'extra-arg', '--json'],
      ['show', 'parallax', '--limit', '3', '--json'],
      ['search', '视差', '--limit', '0', '--json', '--bundle-dir', bundleDir],
      ['search', '视差', '--limit', '16', '--json', '--bundle-dir', bundleDir],
      ['search', '视差', '--limit', 'abc', '--json', '--bundle-dir', bundleDir],
      ['search', '视差', '--category', 'bogus-cat', '--json', '--bundle-dir', bundleDir],
      ['list', '--category', 'bogus-cat', '--json', '--bundle-dir', bundleDir],
      ['list', '--status', 'invalid', '--json', '--bundle-dir', bundleDir],
      ['list', '--timeout', '10', '--json', '--bundle-dir', bundleDir],
      ['list', '--timeout', 'not-a-number', '--json', '--bundle-dir', bundleDir],
    ];
    for (const args of invalidCases) {
      const r = runNodeCli(args);
      assert.equal(r.status, 2, `Expected exit 2 for [${args.join(' ')}], got ${r.status} (stderr=${r.stderr})`);
      assert.equal(r.stdout, '', `Expected clean empty stdout for [${args.join(' ')}]`);
      const errJson = JSON.parse(r.stderr);
      assert.equal(errJson.ok, false);
      assert.equal(errJson.error.code, 'INVALID_ARGUMENT');
      assert.equal(errJson.error.exitCode, 2);
    }
    return { invalidCaseCount: invalidCases.length };
  });

  await test('08. 外部 cwd 自动定位 bundle 与便携命令封装验证', async () => {
    // Run from os.tmpdir() without passing --bundle-dir when auto-discovery can resolve bundle
    const canAutoDiscover =
      !explicitBundleDir &&
      (fs.existsSync(path.resolve(CLI_ROOT, '..', 'dist', 'server.cjs')) ||
        fs.existsSync(path.resolve(CLI_ROOT, '..', 'bundle', 'dist', 'server.cjs')));

    const extraArgs = canAutoDiscover ? [] : ['--bundle-dir', bundleDir];
    const rExt = runNodeCli(['search', '画面往前推进', ...extraArgs, '--json'], { cwd: os.tmpdir() });
    assert.equal(rExt.status, 0);
    assert.equal(rExt.stderr, '');
    const jExt = JSON.parse(rExt.stdout);
    assert.ok(jExt.data.matches.some((m) => m.slug === 'dolly-in-out'));

    // Check POSIX wrapper LF-only formatting
    const shContent = fs.readFileSync(BIN_SH, 'utf8');
    assert.ok(!shContent.includes('\r\n'), 'bin/yihui POSIX wrapper must use LF line endings');
    assert.ok(shContent.startsWith('#!/usr/bin/env sh\n'));

    // On Windows, also execute bin/yihui.cmd from os.tmpdir() (ASCII + Chinese UTF-8 args)
    let cmdWrapperTested = false;
    if (process.platform === 'win32') {
      const rCmd = runCmdWrapper(['show', 'whip-pan', ...extraArgs, '--json'], { cwd: os.tmpdir() });
      assert.equal(rCmd.status, 0, `yihui.cmd failed: ${rCmd.stderr}`);
      assert.equal(rCmd.stderr, '');
      const jCmd = JSON.parse(rCmd.stdout);
      assert.equal(jCmd.data.term.slug, 'whip-pan');
      assert.equal(jCmd.data.term.zh, '甩镜转场');

      const rCmdZh = runCmdWrapper(['search', '甩镜转场', ...extraArgs, '--json'], { cwd: os.tmpdir() });
      assert.equal(rCmdZh.status, 0, `yihui.cmd Chinese search failed: ${rCmdZh.stderr}`);
      assert.equal(rCmdZh.stderr, '');
      const jCmdZh = JSON.parse(rCmdZh.stdout);
      assert.ok(jCmdZh.data.matches.some((m) => m.slug === 'whip-pan'), 'yihui.cmd Chinese search should hit whip-pan');
      cmdWrapperTested = true;
    }

    // Verify package.json bin & scripts declaration
    const pkg = JSON.parse(fs.readFileSync(path.join(CLI_ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.bin?.yihui, './bin/yihui.mjs');
    assert.equal(pkg.dependencies, undefined);

    return { externalCwd: os.tmpdir(), autoDiscovered: canAutoDiscover, cmdWrapperTested };
  });

  await test('09. 超时控制（退出码 5）、异常崩溃（退出码 6）与子进程彻底回收验证', async () => {
    const pidFile = path.join(tmpSandbox, 'hang-mcp.pid');
    const hangStub = path.join(tmpSandbox, 'hang-mcp.cjs');
    fs.writeFileSync(
      hangStub,
      `const fs = require('node:fs');
fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid), 'utf8');
process.stdin.resume();
setInterval(() => {}, 60000);
`,
      'utf8'
    );

    const t0 = Date.now();
    const rTimeout = runNodeCli(['search', '视差', '--server', hangStub, '--timeout', '250', '--json']);
    const elapsed = Date.now() - t0;
    assert.equal(rTimeout.status, 5, `Expected exit 5 on timeout, got ${rTimeout.status}`);
    assert.equal(rTimeout.stdout, '');
    assert.ok(elapsed < 4000, `Timeout took too long: ${elapsed}ms`);
    const jTimeout = JSON.parse(rTimeout.stderr);
    assert.equal(jTimeout.ok, false);
    assert.equal(jTimeout.error.code, 'MCP_TIMEOUT');
    assert.equal(jTimeout.error.exitCode, 5);

    assert.ok(fs.existsSync(pidFile), 'Expected hanging stub to record its PID');
    const childPid = Number.parseInt(fs.readFileSync(pidFile, 'utf8').trim(), 10);
    assert.ok(Number.isInteger(childPid) && childPid > 0);
    const cleaned = await waitForPidExit(childPid, 1500);
    assert.equal(cleaned, true, `Leaked child process detected: PID ${childPid} is still alive!`);

    // Also test crashing MCP server stub -> exit 6
    const crashStub = path.join(tmpSandbox, 'crash-mcp.cjs');
    fs.writeFileSync(crashStub, `console.error('simulated startup crash'); process.exit(17);\n`, 'utf8');
    const rCrash = runNodeCli(['show', 'whip-pan', '--server', crashStub, '--json']);
    assert.equal(rCrash.status, 6);
    assert.equal(rCrash.stdout, '');
    const jCrash = JSON.parse(rCrash.stderr);
    assert.equal(jCrash.ok, false);
    assert.equal(jCrash.error.code, 'MCP_ERROR');
    assert.equal(jCrash.error.exitCode, 6);

    return { timeoutElapsedMs: elapsed, childPid, childCleanedUp: cleaned, crashExit: 6 };
  });

  await test('10. 只读零状态变更、零词库复制、零联网静态核查', async () => {
    // Run read commands with explicit --data-dir pointing to an empty temp dir
    const rRo = runNodeCli(['search', '视差', '--bundle-dir', bundleDir, '--data-dir', readOnlyDataDir, '--json']);
    assert.equal(rRo.status, 0);
    assert.equal(rRo.stderr, '');
    const rRo2 = runNodeCli(['show', 'whip-pan', '--bundle-dir', bundleDir, '--data-dir', readOnlyDataDir, '--json']);
    assert.equal(rRo2.status, 0);

    // Ensure neither readOnlyDataDir nor bundle/data was mutated
    assert.deepEqual(fs.readdirSync(readOnlyDataDir), [], 'read-only --data-dir must remain empty');
    const finalDataSnapshot = snapshotDir(bundleDataDir);
    assert.deepEqual(finalDataSnapshot, initialDataSnapshot, 'bundle/data must not be mutated by reads');
    assert.equal(fs.existsSync(path.join(bundleDataDir, 'state.json')), false, 'state.json must not be created');

    // Ensure deliverable contains no duplicated terms.json and no network client imports
    const scanFiles = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else scanFiles.push(full);
      }
    };
    walk(CLI_ROOT);
    assert.equal(
      scanFiles.some((f) => path.basename(f).toLowerCase() === 'terms.json'),
      false,
      'deliverable must never duplicate terms.json'
    );

    const codeFiles = scanFiles.filter((f) =>
      f.startsWith(path.join(CLI_ROOT, 'src')) || f.startsWith(path.join(CLI_ROOT, 'bin'))
    );
    const forbiddenNetRe = /\b(fetch|http|https|node:http|node:https|node:net|node:tls|node:dgram|XMLHttpRequest|WebSocket)\b/;
    for (const f of codeFiles) {
      const src = fs.readFileSync(f, 'utf8');
      assert.equal(forbiddenNetRe.test(src), false, `Unexpected network primitive in ${f}`);
    }

    return {
      readOnlyDataDirMutated: false,
      bundleDataMutated: false,
      catalogDuplicated: false,
      codeFilesScanned: codeFiles.length,
    };
  });
} finally {
  fs.rmSync(tmpSandbox, { recursive: true, force: true });
}

const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
const summary = {
  timestamp: new Date().toISOString(),
  nodeVersion: process.version,
  platform: process.platform,
  cliRoot: CLI_ROOT,
  bundleDir,
  total: results.length,
  passed,
  failed,
  verdict: failed === 0 ? 'ALL_PASS' : 'FAILED',
  results,
};

if (reportPath) {
  fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
  fs.writeFileSync(path.resolve(reportPath), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
}

process.stdout.write(`\nSUMMARY: ${passed}/${results.length} passed (${summary.verdict})\n`);
if (failed > 0) {
  process.exitCode = 1;
}
