/* Minimal static server for the tests: serves the repo's rack/ folder on a free local port. No caching. */
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', 'rack');
const ASSETS = path.join(__dirname, '..', '..', 'assets');        // the page asks for ../assets/..., which is /assets/... when rack/ is the web root
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
/* the ladder pictures are not in git: on a checkout without them (CI) their 404s are expected, and only theirs */
const NO_ASSETS = !fs.existsSync(ASSETS);
module.exports = function serve() {
  const server = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), isA = u.startsWith('/assets/');
    const f = isA ? path.join(ASSETS, u.slice(8)) : path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(isA ? ASSETS : ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise(res => server.listen(0, '127.0.0.1', () => res({ server, url: 'http://127.0.0.1:' + server.address().port + '/' })));
};
module.exports.expected = m => NO_ASSETS && /404/.test(m.text()) && /\/assets\//.test(m.location().url);
