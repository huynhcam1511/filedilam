const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const API_PROXY_HOST = 'filedilam.web.app';
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade'
]);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/';
  let reqPath = decodeURIComponent(rawUrl.split('?')[0]);

  // Proxy /api/* to deployed Firebase Hosting / Cloud Functions origin
  if (reqPath === '/api' || reqPath.startsWith('/api/')) {
    const forwardHeaders = { ...req.headers };
    delete forwardHeaders.host;
    delete forwardHeaders.connection;

    const proxyReq = https.request(
      {
        hostname: API_PROXY_HOST,
        port: 443,
        path: rawUrl,
        method: req.method,
        headers: forwardHeaders
      },
      (proxyRes) => {
        const resHeaders = {};
        for (const [key, val] of Object.entries(proxyRes.headers)) {
          if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase()) && val !== undefined) {
            resHeaders[key] = val;
          }
        }
        res.writeHead(proxyRes.statusCode || 502, resHeaders);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      }
      res.end(JSON.stringify({ ok: false, error: 'Upstream proxy error: ' + err.message }));
    });

    req.on('aborted', () => {
      proxyReq.destroy();
    });

    req.pipe(proxyReq);
    return;
  }

  if (reqPath === '/') reqPath = '/index.html';
  if (reqPath === '/admin' || reqPath === '/admin/') reqPath = '/admin.html';
  if (reqPath === '/ecom' || reqPath === '/ecom/') reqPath = '/ecom.html';
  if (reqPath === '/pos' || reqPath === '/pos/') {
    res.writeHead(302, { Location: '/' });
    res.end();
    return;
  }

  // Provide exact Firebase config matching production
  if (reqPath === '/__/firebase/init.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(`
      if (typeof firebase === 'undefined') throw new Error('hosting/init-error: Firebase SDK not detected.');
      if (!firebase.apps.length) {
        firebase.initializeApp({
          "apiKey": "AIzaSyDBO9kY1C9SXuTLkbIxpVDwu8ynJtt4eQY",
          "authDomain": "filedilam.firebaseapp.com",
          "databaseURL": "https://filedilam-default-rtdb.asia-southeast1.firebasedatabase.app",
          "messagingSenderId": "808461994761",
          "projectId": "filedilam",
          "storageBucket": "filedilam.firebasestorage.app"
        });
      }
    `);
    return;
  }

  // Redirect SDK requests to Google CDN
  if (reqPath.startsWith('/__/firebase/')) {
    const fileName = path.basename(reqPath);
    res.writeHead(302, { 'Location': 'https://www.gstatic.com/firebasejs/10.7.1/' + fileName });
    res.end();
    return;
  }

  const filePath = path.join(__dirname, reqPath);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found: ' + reqPath);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(data);
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Server started on http://localhost:${PORT}`);
});
