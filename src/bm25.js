import { tokenize } from './text.js';

// Classic Okapi BM25 over a small in-memory corpus.
export function buildBM25(docs, { k1 = 1.2, b = 0.75 } = {}) {
  const N = docs.length;
  const df = new Map();
  const docTerms = docs.map(d => {
    const tf = new Map();
    for (const w of tokenize(d.text)) tf.set(w, (tf.get(w) || 0) + 1);
    for (const w of tf.keys()) df.set(w, (df.get(w) || 0) + 1);
    return tf;
  });
  const avgdl = docTerms.reduce((s, tf) => s + [...tf.values()].reduce((a, c) => a + c, 0), 0) / N;

  return {
    search(query, topK = 5) {
      const qt = new Set(tokenize(query));
      const scored = docs.map((d, i) => {
        const tf = docTerms[i];
        const dl = [...tf.values()].reduce((a, c) => a + c, 0);
        let s = 0;
        for (const w of qt) {
          const f = tf.get(w) || 0;
          if (!f || !df.has(w)) continue;
          const idf = Math.log((N - df.get(w) + 0.5) / (df.get(w) + 0.5) + 1);
          s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * dl / avgdl));
        }
        return { id: d.id, score: s };
      });
      return scored.sort((a, z) => z.score - a.score).slice(0, topK);
    },
  };
}
