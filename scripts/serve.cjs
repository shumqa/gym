// Static preview server. Binds only to this computer, never to the local network.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html',
  '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp',
  '.svg':'image/svg+xml', '.woff2':'font/woff2', '.txt':'text/plain' };

const server = http.createServer((request, response) => {
  const name = request.url.split('?')[0].slice(1) || 'index.html';
  const type = mime[path.extname(name)];
  const allowed = /^(?:(?:js|css|assets)\/(?:[\w.-]+\/)*[\w.-]+|index\.html|gym-log-standalone\.html|sw\.js|site\.webmanifest)$/.test(name);
  if (!allowed || name.includes('..') || !type || !['HEAD','GET'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  fs.readFile(path.join(root, name), (error, data) => {
    if (error) return response.writeHead(404).end();
    response.writeHead(200, {
      'Content-Type': type, 'X-Content-Type-Options':'nosniff',
      'Content-Length': data.length, 'Cache-Control':'no-cache'
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  });
});

if (require.main === module) {
  const port = Number(process.argv[2] || 8080);
  server.listen(port, '127.0.0.1', () => console.log('GYM LOG · http://127.0.0.1:' + server.address().port));
}
module.exports = server;
