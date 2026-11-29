import { pipeline } from '@huggingface/transformers';

let extractorPromise = null;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { quantized: true });
  }
  return extractorPromise;
}

export async function embed(texts) {
  const extractor = await getExtractor();
  const out = await extractor(texts, { pooling: 'mean', normalize: true });
  return out.tolist();
}

export function buildDenseIndex(vectors) {
  return {
    search(queryVec, topK = 5) {
      return vectors
        .map(v => ({ id: v.id, score: v.vec.reduce((s, x, i) => s + x * queryVec[i], 0) }))
        .sort((a, z) => z.score - a.score)
        .slice(0, topK);
    },
  };
}
