const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const PORT = Number(process.env.TEST_PORT || 4173);
let mode = 'normal';
let updateMarker = 0;

function updatedIndex(content) {
  return Buffer.from(content.toString()
    .replace('<head>', `<head><meta name="test-release" content="${updateMarker}">`));
}

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function createTestServer() {
  return http.createServer((request, response) => {
    const requestUrl = new URL(request.url, `http://${request.headers.host || '127.0.0.1'}`);

    if (requestUrl.pathname === '/__test__/health') {
      return sendJson(response, 200, { ready: true, mode });
    }

    if (requestUrl.pathname === '/__test__/mode' && request.method === 'POST') {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          if (!['normal', 'fail-workbook', 'offline', 'updated', 'updated-broken', 'update-on-asset', 'update-during-body', 'cache-write-fault'].includes(payload.mode)) {
            return sendJson(response, 400, { error: 'Unknown test server mode.' });
          }
          mode = payload.mode;
          if (mode.startsWith('updated')) updateMarker += 1;
          sendJson(response, 200, { mode, updateMarker });
        } catch {
          sendJson(response, 400, { error: 'Invalid JSON.' });
        }
      });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405);
      return response.end('Method not allowed');
    }

    let pathname;
    try {
      pathname = decodeURIComponent(requestUrl.pathname);
    } catch {
      response.writeHead(400);
      return response.end('Invalid path');
    }

    if (mode === 'offline') {
      response.writeHead(503, { 'cache-control': 'no-store' });
      return response.end('Simulated offline network');
    }
    if (mode === 'update-on-asset' && pathname.endsWith('/js/performance-limits.js')) {
      mode = 'updated';
      updateMarker += 1;
    }
    if ((mode === 'fail-workbook' || mode === 'updated-broken') && /\/(?:se-ltl|se-kvl|se-mju|B190)\.xlsx$/i.test(pathname)) {
      response.writeHead(503, { 'cache-control': 'no-store' });
      return response.end('Simulated workbook download failure');
    }

    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    let filePath = path.resolve(ROOT, relativePath);
    if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
      response.writeHead(403);
      return response.end('Forbidden');
    }
    try {
      if (fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
    } catch {
      response.writeHead(404);
      return response.end('Not found');
    }

    let content;
    try {
      content = fs.readFileSync(filePath);
    } catch {
      response.writeHead(404);
      return response.end('Not found');
    }
    if (mode.startsWith('updated') && pathname.endsWith('/version.js')) {
      content = Buffer.from(`self.APP_VERSION = 'test-release-${updateMarker}';\n`);
    } else if (mode.startsWith('updated') && (pathname === '/' || pathname.endsWith('/index.html'))) {
      content = updatedIndex(content);
    } else if (mode.startsWith('updated') && pathname.endsWith('/js/app.js')) {
      content = Buffer.concat([content, Buffer.from(`\nwindow.__testRelease = ${updateMarker};\n`)]);
    } else if (mode === 'cache-write-fault' && pathname.endsWith('/sw.js')) {
      content = Buffer.concat([content, Buffer.from(`
let failCacheWrite = false;
const originalCachePut = Cache.prototype.put;
Cache.prototype.put = function(request, response) {
  if (failCacheWrite && String(request).endsWith('/js/performance-limits.js')) {
    return Promise.reject(new DOMException('Simulated storage quota failure', 'QuotaExceededError'));
  }
  return originalCachePut.call(this, request, response);
};
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'TEST_CACHE_WRITE_FAULT') return;
  failCacheWrite = event.data.enabled;
  event.ports[0].postMessage('ok');
});
`)]);
    }
    const headers = {
      'content-type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'content-length': String(content.length),
      'cache-control': pathname.endsWith('/sw.js') ? 'no-cache' : 'no-cache',
      'x-content-type-options': 'nosniff',
    };
    response.writeHead(200, headers);
    if (mode === 'update-during-body' && pathname.endsWith('/js/performance-limits.js') && request.method === 'GET') {
      const midpoint = Math.floor(content.length / 2);
      response.write(content.subarray(0, midpoint));
      setTimeout(() => {
        mode = 'updated';
        updateMarker += 1;
        response.end(content.subarray(midpoint));
      }, 200);
      return;
    }
    response.end(request.method === 'HEAD' ? undefined : content);
  });
}

if (require.main === module) {
  const server = createTestServer();
  server.listen(PORT, '127.0.0.1', () => {
    process.stdout.write(`Playwright test server listening on http://127.0.0.1:${PORT}\n`);
  });
}

module.exports = { createTestServer };
