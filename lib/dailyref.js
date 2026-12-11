// Today's web check for each Moon sign: fetched once a day for everyone, kept for three days.
import { cmd } from './kv.js';
import { RASHIS } from './knowledge.js';

const key = (date) => `dref:${date}`;
/** HGETALL comes back as a flat list on some stores and an object on others. */
const toObject = (h) => (Array.isArray(h) ? Object.fromEntries(Array.from({ length: h.length / 2 }, (_, i) => [h[i * 2], h[i * 2 + 1]])) : h || {});

export async function getRef(date, sign) {
  try { const v = await cmd('HGET', key(date), String(sign)); return v ? JSON.parse(v) : null; } catch { return null; }
}

async function setRef(date, sign, ref) {
  await cmd('HSET', key(date), String(sign), JSON.stringify(ref));
  await cmd('EXPIRE', key(date), 3 * 86400);
}

/** What is ready for this date, and what went wrong last time. */
export async function refStatus(date) {
  let have = [];
  try { have = Object.keys(toObject(await cmd('HGETALL', key(date)))).map(Number); } catch { /* none */ }
  let meta = {};
  try { meta = toObject(await cmd('HGETALL', 'dref:meta')); } catch { /* none */ }
  return { date, ready: have.sort((a, b) => a - b), missing: RASHIS.map((_, i) => i).filter((i) => !have.includes(i)), lastRun: meta.lastRun || null, lastError: meta.lastError || null, lastNotFound: Number(meta.lastNotFound) || 0 };
}

/**
 * Fetches the signs that are missing for this date (or only `only`), a few at a time.
 * `fetcher(sign, date)` returns a reference object, null if nothing reliable was found, or throws.
 */
export async function refreshRefs(date, fetcher, { only = null, force = false, concurrency = 4 } = {}) {
  const todo = (only === null ? RASHIS.map((_, i) => i) : [only]).filter((i) => i >= 0 && i < 12);
  const out = { date, fetched: [], notFound: [], failed: [], skipped: [] };
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      const i = queue.shift();
      if (!force && (await getRef(date, i))) { out.skipped.push(i); continue; }
      try {
        const ref = await fetcher(RASHIS[i], date);
        if (ref) { await setRef(date, i, ref); out.fetched.push(i); } else out.notFound.push(i);
      } catch (err) { out.failed.push(i); out.lastError = String(err?.message || err).slice(0, 200); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  await cmd('HSET', 'dref:meta', 'lastRun', new Date().toISOString()).catch(() => null);
  await cmd('HSET', 'dref:meta', 'lastError', out.lastError || '').catch(() => null);
  await cmd('HSET', 'dref:meta', 'lastNotFound', String(out.notFound.length)).catch(() => null);
  return out;
}
