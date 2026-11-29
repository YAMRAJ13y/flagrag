// Traffic runner: each simulated user = one query run.
// The Flagsmith flag decides which retrieval pipeline serves them;
// we measure whether the gold chunk ranked first and send that back as an event.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { init, pipelines } from './pipelines.js';
import { start, getVariant, trackConversion, stop, liveMode } from './flagsmith.js';

const args = process.argv.slice(2);
const N = parseInt((args.find(a => a.startsWith('--n=')) || '--n=450').split('=')[1], 10);
const K = 1; // calibrated metric: gold ranked first (see README - offline calibration)

const queries = JSON.parse(readFileSync(new URL('./queries.json', import.meta.url), 'utf8'));

await init();
await start();

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const localCounts = {}; // offline mode tallies, since there is no server-side split
const rows = [];

let done = 0;
const CONCURRENCY = 8;

async function runOne(i) {
  const identifier = liveMode ? `run-${stamp}-${i}` : `run-${i}`;
  const query = queries[i % queries.length];
  const variant = await getVariant(identifier);
  const pipeline = pipelines[variant];
  if (!pipeline) throw new Error(`unknown variant: ${variant}`);
  const ranked = await pipeline(query.text, 5);
  const hit = ranked[0] && ranked[0].id === query.gold;
  // Occurrence metric semantics: the event must fire ONLY on success.
  // Exposed identities that never send the event count as 0 — sending an
  // event with value 0 would still count as a conversion.
  if (hit) await trackConversion(identifier, hit);
  localCounts[variant] = localCounts[variant] || { runs: 0, hits: 0 };
  localCounts[variant].runs++;
  if (hit) localCounts[variant].hits++;
  rows.push({ identifier, variant, qid: query.qid, gold: query.gold, hit });
  done++;
  if (done % 50 === 0) console.log(`  ${done}/${N}`);
}

let next = 0;
async function worker() {
  while (true) {
    const i = next++;
    if (i >= N) break;
    await runOne(i);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));

console.log(`\nrun complete: ${rows.length} identities, mode=${liveMode ? 'live' : 'offline'}\n`);
for (const [variant, c] of Object.entries(localCounts)) {
  console.log(`  ${variant.padEnd(11)} ${c.hits}/${c.runs} gold@1 (${((100 * c.hits) / c.runs).toFixed(1)}%)`);
}

mkdirSync('results', { recursive: true });
const outName = `results/${liveMode ? 'live' : 'offline'}-${stamp}.json`;
writeFileSync(outName, JSON.stringify({ n: rows.length, counts: localCounts, rows }, null, 1));
console.log(`\nsaved ${outName}`);

await stop();
process.exit(0);
