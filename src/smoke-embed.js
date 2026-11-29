// Smoke test: can we load the local embedding model and embed text?
import { pipeline } from '@huggingface/transformers';

const t0 = Date.now();
const extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { quantized: true });
console.log('model loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');

const t1 = Date.now();
const out = await extractor(['how do I create a multivariate flag', 'setup an A/B experiment in Flagsmith', 'recipe for chocolate cake'], { pooling: 'mean', normalize: true });
console.log('embedded 3 texts in', ((Date.now() - t1) / 1000).toFixed(2), 's; dim =', out.dims.at(-1));

const cosine = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const v = out.tolist();
console.log('sim(flagsmith Q, flagsmith Q) =', cosine(v[0], v[1]).toFixed(3));
console.log('sim(flagsmith Q, cake)       =', cosine(v[0], v[2]).toFixed(3));
console.log('SMOKE OK');
