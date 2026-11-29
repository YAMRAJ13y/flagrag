import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { init, pipelines } from './src/pipelines.js';
import { start, getVariant, trackConversion, liveMode } from './src/flagsmith.js';

const queries = JSON.parse(readFileSync(new URL('./src/queries.json', import.meta.url), 'utf8'));
const corpus = JSON.parse(readFileSync(new URL('./src/corpus.json', import.meta.url), 'utf8'));
const byId = new Map(corpus.map(c => [c.id, c]));

await init();
await start();

const html = readFileSync(new URL('./public/index.html', import.meta.url), 'utf8');

function json(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body ? JSON.parse(body) : {};
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(html);
      return;
    }

    if (req.method === 'POST' && req.url === '/api/search') {
      const { q, identity } = await readBody(req);
      if (!q || typeof q !== 'string' || q.length > 300) return json(res, 400, { error: 'bad query' });
      const id = identity && /^[a-zA-Z0-9_-]{1,64}$/.test(identity) ? identity : `web-${Date.now()}`;
      const variant = await getVariant(id); // records an exposure in live mode
      const pipeline = pipelines[variant];
      if (!pipeline) return json(res, 500, { error: `unknown variant ${variant}` });
      const ranked = await pipeline(q, 5);
      const results = ranked.map(r => {
        const c = byId.get(r.id);
        return { id: r.id, doc: c.doc, section: c.section, text: c.text, score: Number(r.score.toFixed(5)) };
      });
      return json(res, 200, { variant, liveMode, results });
    }

    if (req.method === 'POST' && req.url === '/api/benchmark') {
      const out = {};
      for (const [name, fn] of Object.entries(pipelines)) {
        let hits = 0;
        const t0 = Date.now();
        for (const q of queries) {
          const r = await fn(q.text, 1);
          if (r[0] && r[0].id === q.gold) hits++;
        }
        out[name] = { hits, total: queries.length, ms: Date.now() - t0 };
      }
      return json(res, 200, { benchmark: out, note: 'offline ground-truth evaluation over 120 labeled questions (not sent to Flagsmith)' });
    }

    if (req.method === 'POST' && req.url === '/api/simulate') {
      // Sends n query runs through Flagsmith as real identities (live mode only).
      const { n = 20 } = await readBody(req);
      if (!liveMode) return json(res, 400, { error: 'set FLAGSMITH_ENV_KEY to simulate live traffic' });
      if (!Number.isInteger(n) || n < 1 || n > 200) return json(res, 400, { error: 'n must be 1-200' });
      const stamp = Date.now();
      let done = 0;
      for (let i = 0; i < n; i++) {
        const identifier = `web-${stamp}-${i}`;
        const query = queries[Math.floor(Math.random() * queries.length)];
        const variant = await getVariant(identifier);
        const ranked = await pipelines[variant](query.text, 5);
        const hit = ranked[0] && ranked[0].id === query.gold;
        await trackConversion(identifier, hit);
        done++;
      }
      return json(res, 200, { sent: done });
    }

    json(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: String(e.message || e) });
  }
});

const port = process.env.PORT || 8000;
server.listen(port, () => {
  console.log(`FlagRAG UI ready on http://localhost:${port}  (mode: ${liveMode ? 'LIVE' : 'offline'})`);
});

process.on('SIGINT', async () => {
  const { stop } = await import('./src/flagsmith.js');
  await stop();
  process.exit(0);
});
