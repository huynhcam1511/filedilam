import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
let esbuild;
try {
  esbuild = await import('esbuild');
} catch (err) {
  console.warn('Native esbuild unavailable, falling back to esbuild-wasm:', err?.message || err);
  esbuild = await import('esbuild-wasm');
}

const rootDir = process.cwd();
const outDir = path.resolve(rootDir, '../pos');
const assetsDir = path.join(outDir, 'assets');
const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const rawPkgVersion = String(pkgJson?.version || '2.1.1').trim();
const coreSemver = rawPkgVersion.startsWith('v') || rawPkgVersion.startsWith('V')
  ? `v${rawPkgVersion.slice(1)}`
  : `v${rawPkgVersion}`;

fs.mkdirSync(assetsDir, { recursive: true });

// 1. Compile Tailwind CSS via PostCSS + esbuild CSS minify
const cssInput = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
const cssResult = await postcss([
  tailwindcss('./tailwind.config.js'),
  autoprefixer,
]).process(cssInput, { from: './src/index.css' });
console.log('Compiled Tailwind CSS bytes:', cssResult.css.length);
fs.writeFileSync(path.join(assetsDir, 'app.css'), cssResult.css, 'utf8');

// 2. Bundle & minify React + Firebase app via native esbuild (with esbuild-wasm fallback)
await esbuild.build({
  entryPoints: [path.join(rootDir, 'src/main.jsx')],
  bundle: true,
  minify: true,
  format: 'esm',
  sourcemap: false,
  outfile: path.join(assetsDir, 'app.js'),
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.FDL_CORE_VERSION': JSON.stringify(coreSemver),
  },
  loader: {
    '.js': 'jsx',
    '.jsx': 'jsx',
  },
});

// 3. Redirect legacy /pos/ -> / so the entire Web App runs at /
const ver = Date.now();
const redirectHtml = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="refresh" content="0;url=/" />
    <title>Đang chuyển hướng về File Đi Làm...</title>
    <script>window.location.replace('/' + (window.location.search || '') + (window.location.hash || ''));</script>
  </head>
  <body></body>
</html>
`;
fs.writeFileSync(path.join(outDir, 'index.html'), redirectHtml, 'utf8');

// 4. Sync cache-busting asset version into root index.html
const rootIndexPath = path.resolve(rootDir, '../index.html');
if (fs.existsSync(rootIndexPath)) {
  let rootIndex = fs.readFileSync(rootIndexPath, 'utf8');
  rootIndex = rootIndex.replace(
    /\/\*__POS_APP_VER__\*\/\s*['"][^'"]*['"]/,
    `/*__POS_APP_VER__*/ '${ver}'`
  );
  fs.writeFileSync(rootIndexPath, rootIndex, 'utf8');
}
console.log('Built pos-app -> ../pos/assets/ & synced root index.html ver:', ver);
