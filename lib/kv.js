// Storage for everything that must survive restarts (audio library, Astaara Passes,
// notification subscribers, analytics, secrets).
//
// On Vercel, it talks to Upstash Redis over its REST API (add "Upstash for Redis" from the
// Vercel Marketplace; it sets KV_REST_API_URL / KV_REST_API_TOKEN). Everywhere else (local,
// Render, a VPS) the same Redis-style commands run in memory and are saved to DATA_DIR/kv.json.
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
// On Vercel the disk is read-only, so without Redis we keep data in memory only (it works,
// but forgets everything between server instances) and say so loudly.
// Neon / any Postgres works too: the Vercel Neon integration sets DATABASE_URL.
const PG_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;
export const kvMode = URL_ && TOKEN ? 'redis' : PG_URL ? 'postgres' : process.env.VERCEL ? 'memory' : 'file';
if (kvMode === 'memory') console.warn('Astaara: no database connected. Data is kept in memory only. Connect Neon or Upstash in Vercel (see VERCEL.md).');

let pgExec = null;
async function postgres(cmds) {
  if (!pgExec) {
    const { postgresBackend, neonRunner } = await import('./kv-postgres.js');
    pgExec = postgresBackend(await neonRunner(PG_URL));
  }
  return pgExec(cmds);
}
/** Tests: run the Postgres backend through any runner (e.g. node-postgres against a local server). */
export function usePostgresRunner(exec) { pgExec = exec; }

// ---------- Upstash REST ----------
async function rest(pathPart, body) {
  const res = await fetch(`${URL_}${pathPart}`, {
    method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Redis error ${res.status}: ${data?.error || 'request failed'}`);
  return data;
}

// ---------- local file-backed emulation ----------
const FILE = path.join(DATA_DIR, 'kv.json');
let db = null; let saveTimer = null;
function load() {
  if (db) return db;
  try { db = kvMode === 'file' ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { s: {}, h: {}, set: {} }; } catch { db = { s: {}, h: {}, set: {} }; }
  for (const [k, arr] of Object.entries(db.set)) db.set[k] = new Set(arr);
  return db;
}
function save() {
  if (kvMode !== 'file') return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const out = { s: db.s, h: db.h, set: Object.fromEntries(Object.entries(db.set).map(([k, v]) => [k, [...v]])) };
      fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(out));
      fs.renameSync(`${FILE}.tmp`, FILE);
    } catch (err) {
      console.error('Astaara: could not save data to disk:', err.message);
    }
  }, 200);
  saveTimer.unref?.();
}
export function flushLocal() {
  if (!db || kvMode !== 'file') return;
  clearTimeout(saveTimer);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify({ s: db.s, h: db.h, set: Object.fromEntries(Object.entries(db.set).map(([k, v]) => [k, [...v]])) }));
}

function local([op, key, ...a]) {
  const d = load();
  const H = () => (d.h[key] ??= {});
  const S = () => (d.set[key] ??= new Set());
  switch (op.toUpperCase()) {
    case 'GET': return d.s[key] ?? null;
    case 'SET': {
      if (a.includes('NX') && d.s[key] !== undefined) return null;
      d.s[key] = String(a[0]); save(); return 'OK';
    }
    case 'DEL': { const had = key in d.s || key in d.h || key in d.set; delete d.s[key]; delete d.h[key]; delete d.set[key]; save(); return had ? 1 : 0; }
    case 'HGET': return d.h[key]?.[a[0]] ?? null;
    case 'HSET': { const h = H(); let n = 0; for (let i = 0; i < a.length; i += 2) { if (!(a[i] in h)) n++; h[a[i]] = String(a[i + 1]); } save(); return n; }
    case 'HSETNX': { const h = H(); if (a[0] in h) return 0; h[a[0]] = String(a[1]); save(); return 1; }
    case 'HDEL': { const h = d.h[key] || {}; let n = 0; for (const f of a) if (f in h) { delete h[f]; n++; } save(); return n; }
    case 'HGETALL': return Object.entries(d.h[key] || {}).flat();
    case 'HLEN': return Object.keys(d.h[key] || {}).length;
    case 'HINCRBY': { const h = H(); h[a[0]] = String((Number(h[a[0]]) || 0) + Number(a[1])); save(); return Number(h[a[0]]); }
    case 'SADD': { const s = S(); let n = 0; for (const m of a) if (!s.has(m)) { s.add(m); n++; } save(); return n; }
    case 'SCARD': return d.set[key]?.size || 0;
    case 'SISMEMBER': return d.set[key]?.has(a[0]) ? 1 : 0;
    case 'EXPIRE': return 1; // local data is small; keys are pruned by their callers
    default: throw new Error(`kv: unsupported command ${op}`);
  }
}

/** Run one Redis command, e.g. cmd('HGET', 'passes', id). */
export async function cmd(...args) {
  if (kvMode === 'postgres') return (await postgres([args]))[0];
  if (kvMode !== 'redis') return local(args.map(String));
  const { result, error } = await rest('', args.map(String));
  if (error) throw new Error(error);
  return result;
}

/** Run several commands in one round trip. Returns their results in order. */
export async function pipe(cmds) {
  if (!cmds.length) return [];
  if (kvMode === 'postgres') return postgres(cmds);
  if (kvMode !== 'redis') return cmds.map((c) => local(c.map(String)));
  const out = await rest('/pipeline', cmds.map((c) => c.map(String)));
  return out.map((r) => { if (r.error) throw new Error(r.error); return r.result; });
}

/** HGETALL as a plain object. */
export function toObject(flat) {
  if (!Array.isArray(flat)) return flat || {};
  const o = {};
  for (let i = 0; i < flat.length; i += 2) o[flat[i]] = flat[i + 1];
  return o;
}

export async function getJSON(hash, field) {
  const v = await cmd('HGET', hash, field);
  return v ? JSON.parse(v) : null;
}
export const setJSON = (hash, field, value) => cmd('HSET', hash, field, JSON.stringify(value));
export async function allJSON(hash) {
  return Object.values(toObject(await cmd('HGETALL', hash))).map((v) => JSON.parse(v));
}

/** A secret that must be identical on every server instance: env var, else stored once in KV. */
export async function sharedSecret(name, envValue, generate) {
  if (envValue) return envValue;
  const key = `secret:${name}`;
  const existing = await cmd('GET', key);
  if (existing) return existing;
  await cmd('SET', key, generate(), 'NX');
  return cmd('GET', key);
}
