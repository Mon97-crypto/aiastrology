// Tiny JSON-file store for subliminal posts. Swap for Postgres/Supabase/Firestore when you scale.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const FILE = path.join(DATA_DIR, 'subliminals.json');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

let items = [];
try { items = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { items = []; }

function persist() {
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2));
  fs.renameSync(tmp, FILE);
}

export const list = () => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const get = (id) => items.find((s) => s.id === id) || null;

export function create(fields) {
  const item = { id: crypto.randomUUID().slice(0, 8), plays: 0, likes: 0, createdAt: new Date().toISOString(), ...fields };
  items.push(item);
  persist();
  return item;
}

export function update(id, fields) {
  const item = get(id);
  if (!item) return null;
  Object.assign(item, fields, { updatedAt: new Date().toISOString() });
  persist();
  return item;
}

export function remove(id) {
  const item = get(id);
  if (!item) return null;
  items = items.filter((s) => s.id !== id);
  persist();
  if (item.audioFile) fs.rm(path.join(UPLOAD_DIR, item.audioFile), { force: true }, () => {});
  return item;
}

export function bump(id, field) {
  const item = get(id);
  if (!item) return null;
  item[field] = (item[field] || 0) + 1;
  persist();
  return item;
}
