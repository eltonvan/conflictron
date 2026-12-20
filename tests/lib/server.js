/* Minimal static server for the tests: serves the repo's rack/ folder on a free local port. No caching. */
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', 'rack');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
module.exports = function serve() {
  const server = http.createServer((q, r) => {
    const f = path.join(ROOT, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise(res => server.listen(0, '127.0.0.1', () => res({ server, url: 'http://127.0.0.1:' + server.address().port + '/' })));
};
