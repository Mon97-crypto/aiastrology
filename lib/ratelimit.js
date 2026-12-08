// Shared rate limits. Counts live in the database (hash "rl:<day>:<name>", one field per network),
// so every server instance sees the same number and a restart or a new instance cannot reset them.
// The network is stored only as a keyed hash, never as an IP address. If the store is unreachable the
// limit fails open: a storage hiccup must never lock customers out.
import crypto from 'node:crypto';
import { cmd } from './kv.js';
import * as pay from './payments.js';

const day = () => new Date().toISOString().slice(0, 10);
const who = (req, name) => crypto.createHmac('sha256', pay.SECRET || 'astaara-rate').update(`${name}:${req.ip || 'unknown'}`).digest('hex').slice(0, 20);
const local = new Map(); // per instance, only for the very busy routes that sync every few hits

/** Adds `by` hits for this network on `name` today and returns today's total (0 if storage is down). */
export async function hits(req, name, by = 1) {
  try {
    const key = `rl:${day()}:${name}`;
    const n = Number(await cmd('HINCRBY', key, who(req, name), by));
    if (n === by) await cmd('EXPIRE', key, 2 * 86400); // Redis drops it; Postgres cleans old days itself
    return n;
  } catch (err) {
    console.error('rate limit store:', err.message);
    return 0;
  }
}

/**
 * True when this network has gone over `max` hits on `name` today. Busy routes can pass `every: N` to touch
 * shared storage once per N hits per instance, which keeps the count global at a fraction of the cost.
 */
export async function limited(req, name, max, { every = 1 } = {}) {
  if (every > 1) {
    const key = `${day()}:${who(req, name)}`;
    if (local.size > 50000) local.clear();
    const c = (local.get(key) || 0) + 1;
    local.set(key, c);
    if (c % every !== 0) return false;
    return (await hits(req, name, every)) > max;
  }
  return (await hits(req, name)) > max;
}
