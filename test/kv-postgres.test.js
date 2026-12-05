// Runs the Postgres (Neon) storage backend against a real Postgres when TEST_PG_URL is set,
// e.g. TEST_PG_URL=postgres://user:pw@localhost:5432/db npm test. Skipped otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresBackend } from '../lib/kv-postgres.js';

const URL_ = process.env.TEST_PG_URL;

test('Postgres backend speaks the same commands as Redis', { skip: !URL_ && 'set TEST_PG_URL to run' }, async () => {
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: URL_ });
  await client.connect();
  await client.query('DROP TABLE IF EXISTS kv_strings, kv_hash, kv_set');
  const run = async (queries) => {
    await client.query('BEGIN');
    try { const out = []; for (const q of queries) out.push((await client.query(q.text, q.params)).rows); await client.query('COMMIT'); return out; }
    catch (e) { await client.query('ROLLBACK'); throw e; }
  };
  const kv = postgresBackend(run);
  const one = async (...c) => (await kv([c]))[0];
  try {
    assert.equal(await one('GET', 's'), null);
    assert.equal(await one('SET', 's', 'a', 'NX'), 'OK');
    assert.equal(await one('SET', 's', 'b', 'NX'), null);
    assert.equal(await one('GET', 's'), 'a');
    assert.equal(await one('HSET', 'h', 'f1', 'x', 'f2', 'y'), 2);
    assert.equal(await one('HSET', 'h', 'f1', 'z'), 0);
    assert.equal(await one('HGET', 'h', 'f1'), 'z');
    assert.equal(await one('HSETNX', 'h', 'f1', 'q'), 0);
    assert.equal(await one('HSETNX', 'h', 'f3', 'q'), 1);
    assert.equal(await one('HLEN', 'h'), 3);
    assert.equal(await one('HINCRBY', 'c', 'n', 5), 5);
    assert.equal(await one('HINCRBY', 'c', 'n', 2), 7);
    assert.deepEqual(Object.fromEntries(chunk(await one('HGETALL', 'h'))), { f1: 'z', f2: 'y', f3: 'q' });
    assert.equal(await one('HDEL', 'h', 'f2', 'nope'), 1);
    assert.equal(await one('SADD', 'set', 'a', 'b'), 2);
    assert.equal(await one('SADD', 'set', 'b', 'c'), 1);
    assert.equal(await one('SCARD', 'set'), 3);
    assert.equal(await one('SISMEMBER', 'set', 'c'), 1);
    assert.equal(await one('EXPIRE', 'set', 60), 1);
    assert.equal(await one('SCARD', 'set'), 3);
    // A batch runs in order inside one transaction: later commands see earlier ones.
    const [isNew, first] = await kv([['HSETNX', 'first', 'dev1', 'day1'], ['HGET', 'first', 'dev1']]);
    assert.equal(isNew, 1); assert.equal(first, 'day1');
    assert.equal(await one('DEL', 'h'), 1);
    assert.equal(await one('HLEN', 'h'), 0);
  } finally {
    await client.end();
  }
});

function chunk(flat) { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; }
