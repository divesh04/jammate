const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const work = path.resolve(__dirname, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return path.resolve(i < 0 ? fallback : process.argv[i + 1]); };
const preview = arg('--preview', path.join(work, 'neural-preview'));
const pilot = arg('--pilot', path.join(work, 'browser-pilot'));
const models = arg('--models', path.join(work, 'beatthis-assets'));
const resultFile = arg('--results', path.join(work, 'neural-browser-results.json'));
const mime = {'.html':'text/html', '.js':'application/javascript', '.mjs':'application/javascript', '.json':'application/json', '.css':'text/css', '.wasm':'application/wasm'};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost'); let root, relative;
  if (url.pathname === '/checks') { res.setHeader('Content-Type', 'text/html'); res.end(`<!doctype html><meta charset="utf-8"><title>Neural rhythm checks</title><h1>Beat This! + Basic Pitch checks</h1><pre id="progress">Starting…</pre><pre id="result"></pre><script type="module" src="/checks.mjs"></script>`); return; }
  if (url.pathname === '/checks.mjs') { root = __dirname; relative = 'test-neural-browser.mjs'; }
  else if (url.pathname === '/reference.json') { root = models; relative = 'reference.json'; }
  else if (url.pathname.startsWith('/pcm/')) { root = pilot; relative = decodeURIComponent(url.pathname.slice(5)); }
  else if (url.pathname.startsWith('/jammate/neural/')) { root = preview; relative = decodeURIComponent(url.pathname.slice('/jammate/neural/'.length)) || 'index.html'; }
  else if (url.pathname === '/save-results' && req.method === 'POST') {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 10e6) req.destroy(); else chunks.push(c); });
    req.on('end', () => { try { const result = JSON.parse(Buffer.concat(chunks)); fs.writeFileSync(resultFile, JSON.stringify(result, null, 2)); res.end('saved'); } catch { res.writeHead(400).end('Invalid result'); } }); return;
  } else { res.writeHead(404).end(); return; }
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
server.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port));
