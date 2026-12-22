import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import * as esbuild from 'esbuild-wasm';

const rootDir = process.cwd();
const outDir = path.resolve(rootDir, '../pos');
const assetsDir = path.join(outDir, 'assets');

fs.mkdirSync(assetsDir, { recursive: true });

// 1. Compile Tailwind CSS via PostCSS + esbuild CSS minify
const cssInput = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
const cssResult = await postcss([
  tailwindcss('./tailwind.config.js'),
  autoprefixer,
]).process(cssInput, { from: './src/index.css' });
console.log('Compiled Tailwind CSS bytes:', cssResult.css.length);
fs.writeFileSync(path.join(assetsDir, 'app.css'), cssResult.css, 'utf8');

// 2. Bundle & minify React + Firebase app via pure-WASM esbuild
await esbuild.build({
  entryPoints: [path.join(rootDir, 'src/main.jsx')],
  bundle: true,
  minify: true,
  format: 'esm',
  sourcemap: false,
  outfile: path.join(assetsDir, 'app.js'),
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  loader: {
    '.js': 'jsx',
    '.jsx': 'jsx',
  },
});

// 3. Emit production index.html with cache-busting timestamp
const ver = Date.now();
const html = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="theme-color" content="#059669" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <title>FILE ĐI LÀM POS — Bán Hàng &amp; Kho Tối Giản</title>
    <link rel="stylesheet" href="/pos/assets/app.css?v=${ver}" />
  </head>
  <body class="bg-slate-50 text-slate-900 antialiased">
    <div id="root"></div>
    <script type="module" src="/pos/assets/app.js?v=${ver}"></script>
  </body>
</html>
`;
fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
console.log('Built pos-app -> ../pos/ successfully.');
