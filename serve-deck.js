// Minimal static server for the demo-deck pages + docs images (port 8010).
import { createServer } from 'node:http';
import { readFile } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = process.cwd();
const types = { '.html': 'text/html', '.png': 'image/png', '.css': 'text/css', '.js': 'text/javascript' };

createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const path = normalize(url).replace(/^([/\\])+/, '');
  const file = join(root, path || 'docs/deck/index.html');
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(8010, () => console.log('deck server on http://localhost:8010'));
