// Vercel's storage integrations can add a custom prefix to their variables
// (e.g. STORAGE_DATABASE_URL, ASTRAAPBLIC_READ_WRITE_TOKEN). Map them to the standard names
// before anything else reads them. Imported first by server.js.
const env = process.env;
const findKey = (re) => Object.keys(env).find((k) => re.test(k) && env[k]);

if (!env.DATABASE_URL && !env.POSTGRES_URL) {
  const k = findKey(/_(DATABASE_URL|POSTGRES_URL)$/);
  if (k) env.DATABASE_URL = env[k];
}
if (!env.BLOB_READ_WRITE_TOKEN) {
  const k = findKey(/_READ_WRITE_TOKEN$/);
  if (k && String(env[k]).startsWith('vercel_blob_rw_')) env.BLOB_READ_WRITE_TOKEN = env[k];
}
if (!env.KV_REST_API_URL && !env.UPSTASH_REDIS_REST_URL) {
  const u = findKey(/_KV_REST_API_URL$/); const t = findKey(/_KV_REST_API_TOKEN$/);
  if (u && t) { env.KV_REST_API_URL = env[u]; env.KV_REST_API_TOKEN = env[t]; }
}
