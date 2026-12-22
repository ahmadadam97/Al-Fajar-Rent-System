// Small web server for the Al Fajar demo. No packages to install: run "node server.js".
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, 'public'), PORT = Number(process.env.PORT) || 4000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

http.createServer((req, res) => {
  let name;
  try { name = decodeURIComponent(req.url.split('?')[0]); } catch { name = '/bad'; }
  const file = path.join(ROOT, name === '/' ? 'index.html' : name);
  if (!file.startsWith(ROOT + path.sep) || !TYPES[path.extname(file)]) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Al Fajar may already be running at http://localhost:${PORT}` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => console.log(`Al Fajar is running at http://localhost:${PORT}  (close this window to stop)`));
