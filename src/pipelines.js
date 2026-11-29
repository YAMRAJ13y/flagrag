import { buildBM25 } from './bm25.js';
import { embed, buildDenseIndex } from './dense.js';
import corpus from './corpus.json' with { type: 'json' };

// Control index: raw chunks.
const plain = corpus.map(c => ({ id: c.id, text: c.text }));
// Contextual index: each chunk is prefixed with its document + section header
// ("contextual chunk headers"), so both lexical and semantic matching can use
// the document context the chunk came from.
const contextual = corpus.map(c => ({ id: c.id, text: `${c.doc} — ${c.section}. ${c.text}` }));

const bm25Plain = buildBM25(plain);
const bm25Ctx = buildBM25(contextual);

let densePlain = null;
let denseCtx = null;

export async function init() {
  if (densePlain) return;
  const [pv, cv] = await Promise.all([
    embed(plain.map(d => d.text)),
    embed(contextual.map(d => d.text)),
  ]);
  densePlain = buildDenseIndex(plain.map((d, i) => ({ id: d.id, vec: pv[i] })));
  denseCtx = buildDenseIndex(contextual.map((d, i) => ({ id: d.id, vec: cv[i] })));
}

// Reciprocal Rank Fusion of two ranked lists.
function rrf(rankLists, { k = 60, topK = 5 } = {}) {
  const scores = new Map();
  for (const list of rankLists) {
    list.forEach((r, i) => scores.set(r.id, (scores.get(r.id) || 0) + 1 / (k + i + 1)));
  }
  return [...scores.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, z) => z.score - a.score)
    .slice(0, topK);
}

// Variant A (control): BM25 keyword search only.
export function keyword(query, topK = 5) {
  return bm25Plain.search(query, topK);
}

// Variant B: hybrid — BM25 fused with dense embeddings (RRF).
export async function hybrid(query, topK = 5) {
  const [qv] = await embed([query]);
  return rrf([bm25Plain.search(query, 20), densePlain.search(qv, 20)], { topK });
}

// Variant C: hybrid over context-prefixed chunks.
export async function contextualHybrid(query, topK = 5) {
  const [qv] = await embed([query]);
  return rrf([bm25Ctx.search(query, 20), denseCtx.search(qv, 20)], { topK });
}

export const pipelines = {
  keyword,
  hybrid,
  contextual: contextualHybrid,
};
