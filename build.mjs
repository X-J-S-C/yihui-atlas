import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.resolve('.');
const distDir = path.join(root, 'dist');
const refsDir = path.join(root, 'data', 'refs');
fs.mkdirSync(distDir, { recursive: true });

// 0. Build embedded base64 map for all cached official thumbnails (CSP-free & 100% offline)
const embeddedRefs = {};
if (fs.existsSync(refsDir)) {
  for (const file of fs.readdirSync(refsDir)) {
    if (!file.endsWith('.webp')) continue;
    const slug = file.slice(0, -5);
    const b64 = fs.readFileSync(path.join(refsDir, file)).toString('base64');
    embeddedRefs[slug] = `data:image/webp;base64,${b64}`;
  }
}

// 1. Bundle browser UI JS and inline into single self-contained dist/app.html
const uiResult = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'app.js')],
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

// 2. Bundle MCP server into single dist/server.cjs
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

// 3. Auto-sync shared terms, thumbnails, and visuals to Hana-CN v2 App if installed
const hanaAppDir = path.join(root, 'hana-app');
if (fs.existsSync(hanaAppDir)) {
  fs.mkdirSync(path.join(hanaAppDir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(hanaAppDir, 'ui', 'assets', 'refs'), { recursive: true });
  for (const f of ['terms.json', 'extended_terms.json']) {
    const srcF = path.join(root, 'data', f);
    if (fs.existsSync(srcF)) fs.copyFileSync(srcF, path.join(hanaAppDir, 'data', f));
  }
  if (fs.existsSync(refsDir)) {
    for (const file of fs.readdirSync(refsDir)) {
      if (file.endsWith('.webp')) {
        fs.copyFileSync(path.join(refsDir, file), path.join(hanaAppDir, 'ui', 'assets', 'refs', file));
      }
    }
  }
  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'visuals', 'index.js')],
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2022'],
    outfile: path.join(hanaAppDir, 'ui', 'assets', 'yihui-visuals.js'),
  });
  const hanaHtml = htmlTemplate.replace(
    '<!-- INLINE_SCRIPT -->',
    '<script type="module" src="./assets/yihui-app.js"></script>'
  );
  fs.writeFileSync(path.join(hanaAppDir, 'ui', 'panel.html'), hanaHtml, 'utf8');
  console.log(`Synced shared glossary & visuals to ${hanaAppDir}`);
}
