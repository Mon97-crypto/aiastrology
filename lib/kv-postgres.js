// Postgres (Neon) backend for lib/kv.js: the handful of Redis-style commands Astaara uses,
// as SQL over three small tables. A batch of commands runs as one transaction, in order,
// so later commands see earlier ones (analytics relies on that).

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kv_strings (key text PRIMARY KEY, value text NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS kv_hash (key text NOT NULL, field text NOT NULL, value text NOT NULL, PRIMARY KEY (key, field))`,
  `CREATE TABLE IF NOT EXISTS kv_set (key text NOT NULL, member text NOT NULL, expires_at timestamptz, PRIMARY KEY (key, member))`,
  `CREATE INDEX IF NOT EXISTS kv_set_expiry ON kv_set (expires_at) WHERE expires_at IS NOT NULL`,
];

const live = `(expires_at IS NULL OR expires_at > now())`;
export const HOUSEKEEPING = `DELETE FROM kv_hash WHERE
  (key LIKE 'rl:%' AND substring(key from 4 for 10) < to_char(current_date - 2, 'YYYY-MM-DD'))
  OR (key LIKE 'gossip:d:%' AND substring(key from 10 for 10) < to_char(current_date - 3, 'YYYY-MM-DD'))
  OR (key LIKE 'nar:%' AND substring(key from 5 for 10) < to_char(current_date - 3, 'YYYY-MM-DD'))
  OR (key LIKE 'dref:____-__-__' AND substring(key from 6 for 10) < to_char(current_date - 3, 'YYYY-MM-DD'))
  OR ((key LIKE 'gossip:____-__' OR key LIKE 'ask:m:____-__' OR key LIKE 'shiva:deep:____-__') AND right(key, 7) < to_char(current_date - interval '95 days', 'YYYY-MM'))`;

/** Turn one Redis-style command into { text, params, map(rows) }. */
function toSql([op, key, ...a]) {
  switch (op.toUpperCase()) {
    case 'GET': return { text: 'SELECT value FROM kv_strings WHERE key = $1', params: [key], map: (r) => r[0]?.value ?? null };
    case 'SET': {
      const nx = a.includes('NX');
      return nx
        ? { text: 'INSERT INTO kv_strings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING RETURNING key', params: [key, a[0]], map: (r) => (r.length ? 'OK' : null) }
        : { text: 'INSERT INTO kv_strings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', params: [key, a[0]], map: () => 'OK' };
    }
    case 'DEL': return {
      text: `WITH a AS (DELETE FROM kv_strings WHERE key = $1 RETURNING 1), b AS (DELETE FROM kv_hash WHERE key = $1 RETURNING 1),
             c AS (DELETE FROM kv_set WHERE key = $1 RETURNING 1) SELECT (SELECT count(*) FROM a) + (SELECT count(*) FROM b) + (SELECT count(*) FROM c) AS n`,
      params: [key], map: (r) => (Number(r[0].n) > 0 ? 1 : 0),
    };
    case 'HGET': return { text: 'SELECT value FROM kv_hash WHERE key = $1 AND field = $2', params: [key, a[0]], map: (r) => r[0]?.value ?? null };
    case 'HSET': {
      const fields = a.filter((_, i) => i % 2 === 0); const values = a.filter((_, i) => i % 2 === 1);
      return {
        text: `INSERT INTO kv_hash (key, field, value) SELECT $1, f, v FROM unnest($2::text[], $3::text[]) AS t(f, v)
               ON CONFLICT (key, field) DO UPDATE SET value = EXCLUDED.value RETURNING (xmax = 0) AS inserted`,
        params: [key, fields, values], map: (r) => r.filter((x) => x.inserted).length,
      };
    }
    case 'HSETNX': return { text: 'INSERT INTO kv_hash (key, field, value) VALUES ($1, $2, $3) ON CONFLICT (key, field) DO NOTHING RETURNING 1 AS ok', params: [key, a[0], a[1]], map: (r) => r.length };
    case 'HDEL': return { text: 'DELETE FROM kv_hash WHERE key = $1 AND field = ANY($2::text[]) RETURNING 1 AS ok', params: [key, a], map: (r) => r.length };
    case 'HGETALL': return { text: 'SELECT field, value FROM kv_hash WHERE key = $1', params: [key], map: (r) => r.flatMap((x) => [x.field, x.value]) };
    case 'HLEN': return { text: 'SELECT count(*) AS n FROM kv_hash WHERE key = $1', params: [key], map: (r) => Number(r[0].n) };
    case 'HINCRBY': return {
      text: `INSERT INTO kv_hash (key, field, value) VALUES ($1, $2, $3) ON CONFLICT (key, field)
             DO UPDATE SET value = ((kv_hash.value)::bigint + ($3)::bigint)::text RETURNING value`,
      params: [key, a[0], String(a[1])], map: (r) => Number(r[0].value),
    };
    case 'SADD': return {
      text: `INSERT INTO kv_set (key, member) SELECT $1, m FROM unnest($2::text[]) AS t(m)
             ON CONFLICT (key, member) DO NOTHING RETURNING 1 AS ok`,
      params: [key, a], map: (r) => r.length,
    };
    case 'SCARD': return { text: `SELECT count(*) AS n FROM kv_set WHERE key = $1 AND ${live}`, params: [key], map: (r) => Number(r[0].n) };
    case 'SISMEMBER': return { text: `SELECT 1 AS ok FROM kv_set WHERE key = $1 AND member = $2 AND ${live}`, params: [key, a[0]], map: (r) => (r.length ? 1 : 0) };
    case 'EXPIRE': return {
      text: `UPDATE kv_set SET expires_at = now() + make_interval(secs => $2::int) WHERE key = $1 RETURNING 1 AS ok`,
      params: [key, String(a[0])], map: (r) => (r.length ? 1 : 0),
    };
    default: throw new Error(`kv: unsupported command ${op}`);
  }
}

/**
 * @param run (queries: {text, params}[]) => Promise<rows[][]>, executed in order in one transaction
 */
export function postgresBackend(run) {
  let ready = null;
  const ensureSchema = () => (ready ??= run(SCHEMA.map((text) => ({ text, params: [] }))).catch((e) => { ready = null; throw e; }));
  let calls = 0; let lastClean = 0;
  return async function exec(cmds) {
    await ensureSchema();
    const plan = cmds.map((c) => toSql(c.map(String)));
    // Now and then, clear out expired set members (analytics day sets).
    if (++calls % 200 === 0) plan.push({ text: 'DELETE FROM kv_set WHERE expires_at < now()', params: [], map: () => null });
    // Postgres cannot expire hash entries, so now and then (at most every 6 hours per server) delete the counters
    // whose key carries an old date: rate limits (by day), Lifetime Gossip days, and monthly allowances.
    const clean = Date.now() - lastClean > 6 * 3600000;
    if (clean) lastClean = Date.now();
    const rows = await run(plan.map(({ text, params }) => ({ text, params })));
    // Cleanup runs on its own, after the real work, so a problem in it can never fail a request.
    if (clean) { try { await run([{ text: HOUSEKEEPING, params: [] }]); } catch (err) { console.error('kv cleanup:', err.message); } }
    return plan.slice(0, cmds.length).map((p, i) => p.map(rows[i]));
  };
}

/** Neon over HTTP: works inside Vercel functions, no connection pool needed. */
export async function neonRunner(url) {
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  return async (queries) => (queries.length === 1
    ? [await sql.query(queries[0].text, queries[0].params)]
    : sql.transaction(queries.map((q) => sql.query(q.text, q.params))));
}
