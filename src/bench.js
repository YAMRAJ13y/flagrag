import { readFileSync } from 'node:fs';
import { init, pipelines } from './pipelines.js';

const queries = JSON.parse(readFileSync(new URL('./queries.json', import.meta.url), 'utf8'));
const K = parseInt(process.argv[2] || '5', 10);

await init();
console.log(`benchmark: gold in top-${K} over ${queries.length} labeled queries\n`);

for (const [name, fn] of Object.entries(pipelines)) {
  let hits = 0;
  const misses = [];
  const t0 = Date.now();
  for (const q of queries) {
    const res = await fn(q.text, K);
    if (res.some(r => r.id === q.gold)) hits++;
    else misses.push(q.qid);
  }
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const pct = ((100 * hits) / queries.length).toFixed(1);
  console.log(`${name.padEnd(11)} gold@${K}: ${String(hits).padStart(3)}/${queries.length} (${pct}%)  [${secs}s]  misses: ${misses.slice(0, 10).join(' ')}${misses.length > 10 ? ' …' : ''}`);
}
