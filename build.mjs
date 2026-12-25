import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.resolve('.');
const distDir = path.join(root, 'dist');
const refsDir = path.join(root, 'data', 'refs');
fs.mkdirSync(distDir, { recursive: true });

// 0. Embed all offline reference images as base64 data URLs (zero network requests)
const embeddedRefs = {};
if (fs.existsSync(refsDir)) {
  for (const file of fs.readdirSync(refsDir).sort()) {
    if (!file.endsWith('.webp')) continue;
    const slug = file.slice(0, -5);
    const b64 = fs.readFileSync(path.join(refsDir, file)).toString('base64');
    embeddedRefs[slug] = `data:image/webp;base64,${b64}`;
  }
}

// 1. Bundle Antigravity / Claude Desktop MCP App UI into single self-contained dist/app.html
const uiResult = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'adapters', 'mcp-app.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2022'],
  write: false,
});

const jsCode = uiResult.outputFiles[0].text;
const htmlTemplate = fs.readFileSync(path.join(root, 'src', 'app.html'), 'utf8');
const refsScript = `window.__EMBEDDED_REFS__=${JSON.stringify(embeddedRefs)};`;
const safeJs = (refsScript + jsCode).replace(/<\/script/gi, '<\\/script');
const finalHtml = htmlTemplate.replace('<!-- INLINE_SCRIPT -->', () => `<script>${safeJs}</script>`);
fs.writeFileSync(path.join(distDir, 'app.html'), finalHtml, 'utf8');

// 2. Bundle MCP server into single dist/server.cjs (Antigravity + Claude Desktop)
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
  `Built dist/app.html (${(htmlSize / 1024).toFixed(1)} KB, ${Object.keys(embeddedRefs).length} embedded thumbs) and dist/server.cjs (${(srvSize / 1024).toFixed(1)} KB)`
);

// 3. Auto-sync shared glossary, thumbnails, visuals, and bundled UI adapter to Hana App v2
const hanaAppDir = path.join(root, 'hana-app');
if (fs.existsSync(hanaAppDir)) {
  const hanaDataDir = path.join(hanaAppDir, 'data');
  const hanaAssetsDir = path.join(hanaAppDir, 'ui', 'assets');
  const hanaRefsDir = path.join(hanaAssetsDir, 'refs');
  fs.mkdirSync(hanaDataDir, { recursive: true });
  fs.mkdirSync(hanaRefsDir, { recursive: true });

  fs.copyFileSync(path.join(root, 'data', 'terms.json'), path.join(hanaDataDir, 'terms.json'));
  const oldExt = path.join(hanaDataDir, 'extended_terms.json');
  if (fs.existsSync(oldExt)) fs.unlinkSync(oldExt);

  const hanaRootIcon = path.join(hanaAppDir, 'assets', 'icon.svg');
  if (fs.existsSync(hanaRootIcon)) {
    fs.copyFileSync(hanaRootIcon, path.join(hanaAssetsDir, 'icon.svg'));
  }

  if (fs.existsSync(refsDir)) {
    const validRefs = new Set(fs.readdirSync(refsDir).filter((f) => f.endsWith('.webp')));
    for (const oldFile of fs.readdirSync(hanaRefsDir)) {
      if (oldFile.endsWith('.webp') && !validRefs.has(oldFile)) {
        fs.unlinkSync(path.join(hanaRefsDir, oldFile));
      }
    }
    for (const file of validRefs) {
      fs.copyFileSync(path.join(refsDir, file), path.join(hanaRefsDir, file));
    }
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
  console.log(`Synced single-source glossary, visuals & UI adapter to ${hanaAppDir}`);
}
