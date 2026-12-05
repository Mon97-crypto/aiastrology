// The manifesting-audio library: tracks posted by the creator from the Studio.
// Records live in shared storage (hash "audios"); plays and likes are separate counters so
// they can be bumped safely from many server instances at once.
// The audio itself is either an uploaded file (Vercel Blob on Vercel, the data disk
// elsewhere) or a YouTube video.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, cmd, pipe, getJSON, setJSON, allJSON, toObject } from './kv.js';

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
// New Vercel Blob stores are private by default; set BLOB_ACCESS=public for a public store.
export const blobAccess = () => (process.env.BLOB_ACCESS === 'public' ? 'public' : 'private');

/**
 * A playable URL for a track. Private Blob files get a signed link that expires, so a shared
 * link stops working after a few hours; public files and local uploads use their plain URL.
 */
export async function playUrl(a, hours = 6) {
  if (a.audioAccess === 'private' && a.audioPath) {
    const { issueSignedToken, presignUrl } = await import('@vercel/blob');
    const validUntil = Date.now() + hours * 3600e3;
    const token = await issueSignedToken({ pathname: a.audioPath, operations: ['get'], validUntil });
    const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname: a.audioPath, access: 'private', validUntil });
    return presignedUrl;
  }
  if (a.audioUrl) return a.audioUrl;
  if (a.audioFile) return `/media/${encodeURIComponent(a.audioFile)}`;
  return null;
}
if (!process.env.VERCEL) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

async function counters() {
  const [plays, likes] = await pipe([['HGETALL', 'audio:plays'], ['HGETALL', 'audio:likes']]);
  return { plays: toObject(plays), likes: toObject(likes) };
}
const withCounts = (a, c) => ({ ...a, plays: Number(c.plays[a.id]) || 0, likes: Number(c.likes[a.id]) || 0 });

export async function list() {
  const [items, c] = await Promise.all([allJSON('audios'), counters()]);
  return items.map((a) => withCounts(a, c)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function get(id) {
  const a = await getJSON('audios', id);
  if (!a) return null;
  const [p, l] = await pipe([['HGET', 'audio:plays', id], ['HGET', 'audio:likes', id]]);
  return { ...a, plays: Number(p) || 0, likes: Number(l) || 0 };
}

export async function create(fields) {
  const item = { id: crypto.randomUUID().slice(0, 8), createdAt: new Date().toISOString(), ...fields };
  await setJSON('audios', item.id, item);
  return { ...item, plays: 0, likes: 0 };
}

export async function update(id, fields) {
  const a = await getJSON('audios', id);
  if (!a) return null;
  const next = { ...a, ...fields, updatedAt: new Date().toISOString() };
  await setJSON('audios', id, next);
  return get(id);
}

export async function remove(id) {
  const a = await getJSON('audios', id);
  if (!a) return null;
  await pipe([['HDEL', 'audios', id], ['HDEL', 'audio:plays', id], ['HDEL', 'audio:likes', id]]);
  if (a.audioFile) fs.rm(path.join(UPLOAD_DIR, a.audioFile), { force: true }, () => {});
  if (a.audioUrl && blobEnabled()) {
    const { del } = await import('@vercel/blob');
    await del(a.audioUrl).catch((e) => console.error('blob delete failed:', e.message));
  }
  return a;
}

/** Atomic +1 on plays or likes. Returns the new count, or null if the track is gone. */
export async function bump(id, field) {
  if (!['plays', 'likes'].includes(field) || !(await cmd('HGET', 'audios', id))) return null;
  return Number(await cmd('HINCRBY', `audio:${field}`, id, 1));
}
