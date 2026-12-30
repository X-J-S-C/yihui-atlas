import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.resolve('.');
const refsDir = path.join(root, 'data', 'refs');
const htmlTemplate = fs.readFileSync(path.join(root, 'src', 'app.html'), 'utf8');
const termsPath = path.join(root, 'data', 'terms.json');
const validRefs = new Set();
const frameSheets = [];
const isWebP = (name) => /\.webp$/i.test(name);
const diskRefs = new Set();
if (fs.existsSync(refsDir)) {
  for (const entry of fs.readdirSync(refsDir, { withFileTypes: true })) {
    if (!isWebP(entry.name)) continue;
    if (!entry.isFile()) throw new Error(`Expected a regular WebP file: ${entry.name}`);
    diskRefs.add(entry.name);
  }
}
for (const { slug, ref } of JSON.parse(fs.readFileSync(termsPath, 'utf8'))) {
  const file = `${slug}.webp`;
  if (ref?.status === 'withheld' && ('src' in ref || diskRefs.has(file))) {
    throw new Error(`Reference awaiting permission must not be bundled: ${slug}`);
  }
  if (ref?.status !== 'ok') continue;
  if (ref.src !== `refs/${slug}`) throw new Error(`Invalid reference src: ${slug}`);
  for (const field of ['license', 'source']) {
    if (typeof ref[field] !== 'string' || !ref[field].trim()) {
      throw new Error(`Missing reference ${field}: ${slug}`);
    }
  }
  if (!diskRefs.has(file)) throw new Error(`Missing reference WebP: ${slug}`);
  validRefs.add(file);
  if (ref.frameSheet) frameSheets.push(file);
}
for (const file of diskRefs) {
  if (!validRefs.has(file)) throw new Error(`Unregistered reference WebP: ${file}`);
}

const hanaOnly = process.argv[2] === '--hana-only';
if (!hanaOnly) {
  const distDir = path.join(root, 'dist');
  fs.mkdirSync(distDir, { recursive: true });

  // 0. Keep window.__EMBEDDED_REFS__ empty for backward compatibility;
  // MCP App UI now lazy-loads offline WebP thumbnails via glossary_get_ref_images.

  // 1. Bundle Antigravity MCP App UI into single lightweight dist/app.html
  const uiResult = await esbuild.build({
    entryPoints: [path.join(root, 'src', 'adapters', 'mcp-app.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2022'],
    write: false,
  });

  const jsCode = uiResult.outputFiles[0].text;
  const refsScript = 'window.__EMBEDDED_REFS__={};';
  const safeJs = (refsScript + jsCode).replace(/<\/script/gi, '<\\/script');
  const finalHtml = htmlTemplate.replace('<!-- INLINE_SCRIPT -->', () => `<script>${safeJs}</script>`);
  fs.writeFileSync(path.join(distDir, 'app.html'), finalHtml, 'utf8');

  // 2. Bundle MCP server into single dist/server.cjs (Antigravity)
  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'server.js')],
    bundle: true,
    platform: 'node',
    target: ['node20'],
    format: 'cjs',
    outfile: path.join(distDir, 'server.cjs'),
  });

  const htmlSize = fs.statSync(path.join(distDir, 'app.html')).size;
  const srvSize = fs.statSync(path.join(distDir, 'server.cjs')).size;
  console.log(
    `Built dist/app.html (${(htmlSize / 1024).toFixed(1)} KB, lazy-load; ${validRefs.size} refs in data/refs, ${frameSheets.length} frameSheets in data/frames) and dist/server.cjs (${(srvSize / 1024).toFixed(1)} KB)`
  );

  // 2b. Build Alma offline loopback-only web target (replaces Claude Desktop target)
  const almaDir = path.join(root, 'alma-web');
  const almaDataDir = path.join(almaDir, 'data');
  const almaAssetsDir = path.join(almaDir, 'assets');
  const almaRefsDir = path.join(almaAssetsDir, 'refs');
  const almaFramesDir = path.join(almaAssetsDir, 'frames');
  fs.mkdirSync(almaDataDir, { recursive: true });
  fs.mkdirSync(almaRefsDir, { recursive: true });
  fs.mkdirSync(almaFramesDir, { recursive: true });

  fs.copyFileSync(termsPath, path.join(almaDataDir, 'terms.json'));
  for (const oldFile of fs.readdirSync(almaRefsDir)) {
    if (isWebP(oldFile) && !validRefs.has(oldFile)) fs.unlinkSync(path.join(almaRefsDir, oldFile));
  }
  for (const file of validRefs) {
    fs.copyFileSync(path.join(refsDir, file), path.join(almaRefsDir, file));
  }
  for (const oldFile of fs.readdirSync(almaFramesDir)) {
    if (isWebP(oldFile) && !frameSheets.includes(oldFile)) fs.unlinkSync(path.join(almaFramesDir, oldFile));
  }
  for (const file of frameSheets) {
    fs.copyFileSync(path.join(root, 'data', 'frames', file), path.join(almaFramesDir, file));
  }

  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'adapters', 'alma-web.js')],
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2022'],
    outfile: path.join(almaAssetsDir, 'alma-app.js'),
  });

  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'alma-server.js')],
    bundle: true,
    platform: 'node',
    target: ['node20'],
    format: 'esm',
    outfile: path.join(almaDir, 'server.mjs'),
  });

  const almaHtml = htmlTemplate.replace(
    '<!-- INLINE_SCRIPT -->',
    '<script type="module" src="./assets/alma-app.js"></script>'
  );
  fs.writeFileSync(path.join(almaDir, 'index.html'), almaHtml, 'utf8');
  console.log(`Built Alma offline loopback-only web target at ${almaDir} (${validRefs.size} refs, ${frameSheets.length} frameSheets)`);
}

// 3. Auto-sync shared taxonomy, glossary, thumbnails, visuals, and bundled UI adapter to Hana App v2
const hanaAppDir = path.join(root, 'hana-app');
if (fs.existsSync(hanaAppDir)) {
  const hanaDataDir = path.join(hanaAppDir, 'data');
  const hanaSharedDir = path.join(hanaAppDir, 'shared');
  const hanaAssetsDir = path.join(hanaAppDir, 'ui', 'assets');
  const hanaRefsDir = path.join(hanaAssetsDir, 'refs');
  fs.mkdirSync(hanaDataDir, { recursive: true });
  fs.mkdirSync(hanaSharedDir, { recursive: true });
  fs.mkdirSync(hanaRefsDir, { recursive: true });

  fs.copyFileSync(
    path.join(root, 'src', 'shared', 'categories.js'),
    path.join(hanaSharedDir, 'categories.js')
  );
  fs.copyFileSync(termsPath, path.join(hanaDataDir, 'terms.json'));
  const oldExt = path.join(hanaDataDir, 'extended_terms.json');
  if (fs.existsSync(oldExt)) fs.unlinkSync(oldExt);

  const hanaRootIcon = path.join(hanaAppDir, 'assets', 'icon.svg');
  if (fs.existsSync(hanaRootIcon)) {
    fs.copyFileSync(hanaRootIcon, path.join(hanaAssetsDir, 'icon.svg'));
  }
  const hanaPageIcon = path.join(hanaAppDir, 'assets', 'page-icon.svg');
  if (fs.existsSync(hanaPageIcon)) {
    fs.copyFileSync(hanaPageIcon, path.join(hanaAssetsDir, 'page-icon.svg'));
  }

  for (const oldFile of fs.readdirSync(hanaRefsDir)) {
    if (isWebP(oldFile) && !validRefs.has(oldFile)) {
      fs.unlinkSync(path.join(hanaRefsDir, oldFile));
    }
  }
  for (const file of validRefs) {
    fs.copyFileSync(path.join(refsDir, file), path.join(hanaRefsDir, file));
  }
  const framesDir = path.join(hanaAssetsDir, 'frames');
  fs.mkdirSync(framesDir, { recursive: true });
  for (const file of fs.readdirSync(framesDir)) {
    if (isWebP(file) && !frameSheets.includes(file)) throw new Error(`Unregistered frame sheet: ${file}`);
  }
  for (const file of frameSheets) {
    fs.copyFileSync(path.join(root, 'data', 'frames', file), path.join(framesDir, file));
  }

  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'visuals', 'index.js')],
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2022'],
    outfile: path.join(hanaAssetsDir, 'yihui-visuals.js'),
  });

  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'adapters', 'hana-app.js')],
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2022'],
    external: ['./sdk.js', './yihui-visuals.js'],
    outfile: path.join(hanaAssetsDir, 'yihui-app.js'),
  });

  const hanaHtml = htmlTemplate.replace(
    '<!-- INLINE_SCRIPT -->',
    '<script type="module" src="./assets/yihui-app.js"></script>'
  );
  fs.writeFileSync(path.join(hanaAppDir, 'ui', 'panel.html'), hanaHtml, 'utf8');

  // Additive sync of single-source yihui-atlas skill & third-party notices into Hana App v2 (no manifest.json change needed)
  const rootNotices = path.join(root, 'THIRD_PARTY_NOTICES.md');
  if (fs.existsSync(rootNotices)) {
    fs.copyFileSync(rootNotices, path.join(hanaAppDir, 'THIRD_PARTY_NOTICES.md'));
  }
  const rootSkillDir = path.join(root, 'skills', 'yihui-atlas');
  if (fs.existsSync(rootSkillDir)) {
    const hanaSkillDir = path.join(hanaAppDir, 'skills', 'yihui-atlas');
    fs.rmSync(hanaSkillDir, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(hanaSkillDir), { recursive: true });
    fs.cpSync(rootSkillDir, hanaSkillDir, { recursive: true });
  }

  console.log(`Synced single-source glossary, visuals, UI adapter & skill to ${hanaAppDir}`);
} else if (hanaOnly) {
  throw new Error(`Missing Hana App directory: ${hanaAppDir}`);
}
