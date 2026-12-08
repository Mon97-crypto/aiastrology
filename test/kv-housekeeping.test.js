import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresBackend, HOUSEKEEPING } from '../lib/kv-postgres.js';

// Postgres cannot expire hash entries, so old counters are deleted by the date in their key.
test('the Postgres backend cleans old counters now and then, and never touches current data', async () => {
  const seen = [];
  const exec = postgresBackend(async (queries) => { seen.push(queries.map((q) => q.text)); return queries.map(() => [{ value: '1', n: 0 }]); });
  await exec([['HINCRBY', 'rl:2026-12-08:login', 'abc', 1]]);
  await exec([['HINCRBY', 'rl:2026-12-08:login', 'abc', 1]]);
  const withClean = seen.filter((q) => q.includes(HOUSEKEEPING));
  assert.equal(withClean.length, 1, 'cleaned on the first call, then not again for hours');
  for (const frag of ["key LIKE 'rl:%'", "key LIKE 'gossip:d:%'", "key LIKE 'nar:%'", "gossip:____-__", "ask:m:____-__"]) assert.ok(HOUSEKEEPING.includes(frag), frag);
  assert.ok(!/passes|users|people|upi:orders|ask:credits|gossip:credits/.test(HOUSEKEEPING), 'only counters are ever deleted');
});
