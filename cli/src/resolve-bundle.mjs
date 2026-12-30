import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliError, EXIT_CODES } from './constants.mjs';

function isExistingFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function isExistingDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function readBundleVersion(bundleRoot) {
  const pkgPath = path.join(bundleRoot, 'package.json');
  try {
    if (!isExistingFile(pkgPath)) return null;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : null;
  } catch {
    return null;
  }
}

export function getCliRoot() {
  const selfPath = fs.realpathSync(fileURLToPath(import.meta.url));
  return path.resolve(path.dirname(selfPath), '..');
}

function validateDataDir(dataDirRaw) {
  if (!dataDirRaw) return null;
  const resolved = path.resolve(dataDirRaw);
  if (fs.existsSync(resolved) && !isExistingDir(resolved)) {
    throw new CliError(
      'INVALID_ARGUMENT',
      EXIT_CODES.INVALID_ARGUMENT,
      `--data-dir 必须是目录路径，但目标不是目录：${resolved}`,
      { dataDir: resolved }
    );
  }
  return resolved;
}

/**
 * Resolve the stdio MCP server and bundle paths without reading/duplicating catalog data.
 * Resolution works independently of process.cwd().
 */
export function resolveBundle(options = {}) {
  const cliRoot = getCliRoot();
  const serverOverride = options.server || process.env.YIHUI_MCP_SERVER || null;
  const bundleDirOverride = options.bundleDir || process.env.YIHUI_BUNDLE_DIR || null;
  const dataDir = validateDataDir(options.dataDir || process.env.YIHUI_DATA_DIR || null);

  if (serverOverride) {
    const abs = path.resolve(serverOverride);
    let serverPath = abs;
    if (isExistingDir(abs)) {
      const distCandidate = path.join(abs, 'dist', 'server.cjs');
      const directCandidate = path.join(abs, 'server.cjs');
      if (isExistingFile(distCandidate)) serverPath = distCandidate;
      else if (isExistingFile(directCandidate)) serverPath = directCandidate;
    }
    if (!isExistingFile(serverPath)) {
      throw new CliError(
        'BUNDLE_UNAVAILABLE',
        EXIT_CODES.BUNDLE_UNAVAILABLE,
        `指定的 MCP 服务文件不存在：${serverPath}`,
        { serverPath, source: 'explicit-server' }
      );
    }
    const bundleRoot = path.resolve(path.dirname(serverPath), '..');
    const termsPath = path.join(bundleRoot, 'data', 'terms.json');
    return {
      serverPath,
      bundleRoot,
      termsPath: isExistingFile(termsPath) ? termsPath : null,
      dataDir,
      bundleVersion: readBundleVersion(bundleRoot),
      resolutionSource: 'explicit-server',
    };
  }

  if (bundleDirOverride) {
    const bundleRoot = path.resolve(bundleDirOverride);
    const serverPath = path.join(bundleRoot, 'dist', 'server.cjs');
    const termsPath = path.join(bundleRoot, 'data', 'terms.json');
    if (!isExistingFile(serverPath) || !isExistingFile(termsPath)) {
      throw new CliError(
        'BUNDLE_UNAVAILABLE',
        EXIT_CODES.BUNDLE_UNAVAILABLE,
        `指定的 bundle 目录缺少必要产物（需包含 dist/server.cjs 与 data/terms.json）：${bundleRoot}`,
        {
          bundleRoot,
          hasServer: isExistingFile(serverPath),
          hasTerms: isExistingFile(termsPath),
        }
      );
    }
    return {
      serverPath,
      bundleRoot,
      termsPath,
      dataDir,
      bundleVersion: readBundleVersion(bundleRoot),
      resolutionSource: 'explicit-bundle-dir',
    };
  }

  // Auto-discover relative to CLI install location (works from any external cwd).
  const candidateRoots = [
    cliRoot, // merged directly into repo root
    path.resolve(cliRoot, '..'), // merged as additive subdirectory (e.g., <repo>/cli)
    path.resolve(cliRoot, '..', 'bundle'), // standalone scratch deliverable + sibling bundle
    path.join(cliRoot, 'bundle'), // bundle nested under cliRoot
  ];

  const searched = [];
  for (const root of candidateRoots) {
    const serverPath = path.join(root, 'dist', 'server.cjs');
    const termsPath = path.join(root, 'data', 'terms.json');
    searched.push(root);
    if (isExistingFile(serverPath) && isExistingFile(termsPath)) {
      return {
        serverPath,
        bundleRoot: root,
        termsPath,
        dataDir,
        bundleVersion: readBundleVersion(root),
        resolutionSource: 'auto-discovered',
      };
    }
  }

  throw new CliError(
    'BUNDLE_UNAVAILABLE',
    EXIT_CODES.BUNDLE_UNAVAILABLE,
    '未找到可用的意会图鉴本地 bundle（需要 dist/server.cjs 与 data/terms.json）。请先执行构建，或通过 --bundle-dir / --server / YIHUI_BUNDLE_DIR 指定路径。',
    { searched }
  );
}

export function tryResolveBundle(options = {}) {
  try {
    return resolveBundle(options);
  } catch {
    return null;
  }
}
