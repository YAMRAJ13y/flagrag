import { createHash } from 'node:crypto';

const ENV_KEY = process.env.FLAGSMITH_ENV_KEY || '';
export const liveMode = ENV_KEY.length > 0;

// Live mode: real Flagsmith SDK (bucketing, exposures and events happen server-side).
let fs = null;
if (liveMode) {
  const { Flagsmith } = await import('@flagsmith/nodejs');
  fs = new Flagsmith({
    environmentKey: ENV_KEY,
    enableAnalytics: true,
    enableEvents: true,
  });
}

// Offline mode: deterministic hash bucketing that mirrors Flagsmith's approach
// (stable hash of the identity key), so the runner works before a key exists.
const VARIANTS = [
  { label: 'keyword', pct: 34 },
  { label: 'hybrid', pct: 33 },
  { label: 'contextual', pct: 33 },
];

function offlineBucket(identifier) {
  const h = parseInt(createHash('md5').update(identifier).digest('hex').slice(0, 8), 16) / 0xffffffff;
  let acc = 0;
  for (const v of VARIANTS) {
    acc += v.pct / 100;
    if (h < acc) return v.label;
  }
  return VARIANTS[0].label;
}

export async function start() {
  if (liveMode) {
    console.log('[flagsmith] live mode');
  } else {
    console.log('[flagsmith] offline mode (no FLAGSMITH_ENV_KEY set)');
  }
}

export async function getVariant(identifier) {
  if (liveMode) {
    // getExperimentFlag evaluates the experiment flag for the identity AND
    // records the exposure — a plain identity fetch would not enrol them.
    const flag = await fs.getExperimentFlag('retrieval_pipeline', identifier);
    const variant = typeof flag === 'string' ? flag : flag?.value;
    if (!variant) throw new Error(`no variant for ${identifier}: ${JSON.stringify(flag)}`);
    return variant;
  }
  return offlineBucket(identifier);
}

export async function trackConversion(identifier, hit) {
  if (liveMode) {
    await fs.trackEvent('gold_rank1', { identifier, value: hit ? 1 : 0 });
  }
}

export async function stop() {
  if (liveMode) {
    await fs.close(); // flush any buffered events before exit
  }
}
