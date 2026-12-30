import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const ALLOWED_ROOT_JS_FILES = new Set([
  '/admin.js',
  '/shared-catalog.js',
  '/firebase-config.js',
  '/agentation-vanilla.js',
  '/storefront.js',
  '/storefront-data.js',
  '/storefront-products.generated.js',
]);

const ALLOWED_ROOT_ASSET_EXTS = new Set([
  '.css',
  '.webmanifest',
  '.png',
  '.jpg',
  '.jpeg',
  '.svg',
  '.ico',
  '.webp',
  '.woff',
  '.woff2',
  '.ttf',
]);

function isAllowedRootStaticPath(subPath) {
  if (!subPath || subPath === '/' || subPath === '/index.html') return false;
  if (subPath.startsWith('/assets/') || subPath.startsWith('/themes/')) return true;
  if (ALLOWED_ROOT_JS_FILES.has(subPath)) return true;
  if (subPath === '/manifest.json' || subPath === '/favicon.ico') return true;
  const ext = path.extname(subPath).toLowerCase();
  return ALLOWED_ROOT_ASSET_EXTS.has(ext);
}

function resolveSafeRootFile(subPath) {
  const rel = subPath.replace(/^\/+/, '');
  if (!rel) return null;
  const resolved = path.resolve(REPO_ROOT, rel);
  if (resolved !== REPO_ROOT && !resolved.startsWith(REPO_ROOT + path.sep)) {
    return null;
  }
  try {
    const stat = fs.statSync(resolved);
    return stat.isFile() ? resolved : null;
  } catch {
    return null;
  }
}

function serveStaticFile(res, filePath, method) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = STATIC_MIME_TYPES[ext] || 'application/octet-stream';
  let data = fs.readFileSync(filePath);
  if (path.basename(filePath) === 'admin.html' && ext === '.html') {
    const html = data
      .toString('utf8')
      .replace(
        /<script\s+src=["']\.\/agentation-vanilla\.js["'][^>]*><\/script>/i,
        '<script type="module" src="/pos/src/devAgentationMount.js"></script>'
      );
    data = Buffer.from(html, 'utf8');
  }
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  });
  if (method === 'HEAD') {
    res.end();
  } else {
    res.end(data);
  }
}

function rootPagesDevProxyPlugin() {
  return {
    name: 'fdl-root-pages-dev-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const method = (req.method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
          return next();
        }

        const rawUrl = req.url || '/';
        let pathname = '/';
        try {
          pathname = decodeURIComponent(rawUrl.split('?')[0]);
        } catch {
          return next();
        }

        // Serve built /pos/assets/* from repo root when index.html mounts the Web App on localhost:3000
        if (pathname.startsWith('/pos/assets/')) {
          const builtAsset = resolveSafeRootFile(pathname);
          if (builtAsset) {
            serveStaticFile(res, builtAsset, method);
            return;
          }
        }

        // Preserve Vite POS app (base: '/pos/'), HMR internals, and /api proxy
        if (
          pathname === '/pos' ||
          pathname.startsWith('/pos/') ||
          pathname.startsWith('/@') ||
          pathname === '/api' ||
          pathname.startsWith('/api/') ||
          pathname.startsWith('/src/') ||
          pathname.startsWith('/node_modules/')
        ) {
          return next();
        }

        // Emulate Firebase Hosting reserved /__/firebase/init.js for admin.html & ecom.html
        if (pathname === '/__/firebase/init.js') {
          res.writeHead(200, {
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          if (method === 'HEAD') {
            res.end();
          } else {
            res.end(
              "if (typeof firebase !== 'undefined' && (!firebase.apps || !firebase.apps.length)) {\n" +
              "  firebase.initializeApp({\n" +
              "    apiKey: 'AIzaSyDBO9kY1C9SXuTLkbIxpVDwu8ynJtt4eQY',\n" +
              "    authDomain: 'filedilam.firebaseapp.com',\n" +
              "    databaseURL: 'https://filedilam-default-rtdb.asia-southeast1.firebasedatabase.app',\n" +
              "    messagingSenderId: '808461994761',\n" +
              "    projectId: 'filedilam',\n" +
              "    storageBucket: 'filedilam.firebasestorage.app'\n" +
              "  });\n" +
              "}\n"
            );
          }
          return;
        }

        // Serve / and /index.html from repo root
        if (pathname === '/' || pathname === '/index.html') {
          const rootHtml = resolveSafeRootFile('/index.html');
          if (rootHtml) {
            serveStaticFile(res, rootHtml, method);
            return;
          }
        }

        // Serve /admin and /admin/* from repo root
        if (pathname === '/admin' || pathname === '/admin/') {
          const adminHtml = resolveSafeRootFile('/admin.html');
          if (adminHtml) {
            serveStaticFile(res, adminHtml, method);
            return;
          }
        } else if (pathname.startsWith('/admin/')) {
          const subPath = pathname.slice('/admin'.length);
          if (isAllowedRootStaticPath(subPath)) {
            const assetFile = resolveSafeRootFile(subPath);
            if (assetFile) {
              serveStaticFile(res, assetFile, method);
              return;
            }
          }
          if (!path.extname(subPath)) {
            const adminHtml = resolveSafeRootFile('/admin.html');
            if (adminHtml) {
              serveStaticFile(res, adminHtml, method);
              return;
            }
          }
        }

        // Serve /ecom and /ecom/* from repo root
        if (pathname === '/ecom' || pathname === '/ecom/') {
          const ecomHtml = resolveSafeRootFile('/ecom.html');
          if (ecomHtml) {
            serveStaticFile(res, ecomHtml, method);
            return;
          }
        } else if (pathname.startsWith('/ecom/')) {
          const subPath = pathname.slice('/ecom'.length);
          if (isAllowedRootStaticPath(subPath)) {
            const assetFile = resolveSafeRootFile(subPath);
            if (assetFile) {
              serveStaticFile(res, assetFile, method);
              return;
            }
          }
          if (!path.extname(subPath)) {
            const ecomHtml = resolveSafeRootFile('/ecom.html');
            if (ecomHtml) {
              serveStaticFile(res, ecomHtml, method);
              return;
            }
          }
        }

        // Serve root static assets requested from /admin or /ecom (e.g. /admin.js, /storefront*, /firebase-config.js, /assets/*)
        if (isAllowedRootStaticPath(pathname)) {
          const staticFile = resolveSafeRootFile(pathname);
          if (staticFile) {
            serveStaticFile(res, staticFile, method);
            return;
          }
        }

        return next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), rootPagesDevProxyPlugin()],
  base: '/pos/',
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'https://filedilam.web.app',
        changeOrigin: true,
        secure: true,
      },
    },
  },
  build: {
    outDir: '../pos',
    emptyOutDir: true,
    sourcemap: false,
    minify: 'esbuild',
  },
});
