// Seeds a handful of gold_rank1 events so the metric-creation dropdown has an event to select.
// These are safe: events sent before any exposure are ignored by experiment attribution.
import { Flagsmith } from '@flagsmith/nodejs';

const KEY = process.argv[2];
if (!KEY) {
  console.error('usage: node src/seed-events.js <environment-key>');
  process.exit(1);
}

const fs = new Flagsmith({ environmentKey: KEY, enableEvents: true });
for (let i = 1; i <= 5; i++) {
  await fs.trackEvent('gold_rank1', { identifier: `seed-${Date.now()}-${i}`, value: 1 });
  console.log('sent gold_rank1 seed event', i);
}
await fs.close();
console.log('seed complete');
