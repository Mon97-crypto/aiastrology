// Instagram: a queue of drafts that agents write and the owner approves, and the publishing that only an approval triggers.
// Uses Meta's Instagram API with Instagram Login (works for Creator and Business accounts). Nothing here posts by itself.
import crypto from 'node:crypto';
import { cmd } from './kv.js';
import { seal, open } from './protect.js';

const base = () => (process.env.IG_GRAPH_BASE || 'https://graph.instagram.com').replace(/\/$/, '');
const version = () => process.env.IG_GRAPH_VERSION || 'v21.0';
export const TYPES = ['image', 'carousel', 'reel', 'story'];
export const MAX_CAPTION = 2200;
export const MAX_HASHTAGS = 30;
export const MAX_QUEUE = 200;
export const dailyCap = () => Math.max(1, Number(process.env.IG_DAILY_POSTS) || 3);
const istDay = (t = Date.now()) => new Date(t + 330 * 60000).toISOString().slice(0, 10);

// ---------- the key the agents use (it can only create and edit drafts) ----------
export function agentKeyOk(header) {
  const want = process.env.IG_AGENT_KEY || '';
  if (want.length < 24) return false; // never accept a short or missing key
  const got = String(header || '').replace(/^Bearer\s+/i, '');
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

// ---------- the Instagram token: kept sealed in storage once refreshed, else taken from the environment ----------
async function storedToken() {
  try { const raw = await cmd('GET', 'ig:token'); return raw ? open(JSON.parse(raw), 'ig:token') : null; } catch { return null; }
}
export async function getToken() {
  const s = await storedToken();
  return s?.token || process.env.IG_ACCESS_TOKEN || '';
}
const scrub = (msg, token) => String(msg || '').replace(token || /$^/, '[token]').replace(/access_token=[^&\s"]+/g, 'access_token=[token]').slice(0, 300);

/** One call to the Instagram API. Never logs the token. */
export async function graph(path, { method = 'GET', params = {}, token, versioned = true } = {}) {
  token ??= await getToken();
  if (!token) throw new Error('Instagram is not connected yet. Add IG_ACCESS_TOKEN in Vercel.');
  const url = new URL(`${base()}/${versioned ? `${version()}/` : ''}${path.replace(/^\//, '')}`);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) (method === 'GET' ? url.searchParams : body).set(k, String(v));
  if (method === 'GET') url.searchParams.set('access_token', token); else body.set('access_token', token);
  let res;
  try { res = await fetch(url, { method, ...(method === 'GET' ? {} : { body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), signal: AbortSignal.timeout(25000) }); } catch (err) { throw new Error(scrub(`Could not reach Instagram: ${err.message}`, token)); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(scrub(data.error?.message || `Instagram answered ${res.status}`, token));
  return data;
}

/** Who the token belongs to, and how long it has left if we are tracking it. */
export async function connection() {
  const token = await getToken();
  if (!token) return { connected: false, reason: 'No token yet. Add IG_ACCESS_TOKEN in Vercel and redeploy.' };
  try {
    const me = await graph('me', { params: { fields: 'user_id,username,account_type' }, token });
    const s = await storedToken();
    return { connected: true, id: me.user_id || me.id, handle: me.username, accountType: me.account_type, tokenDaysLeft: s?.expiresAt ? Math.max(0, Math.floor((s.expiresAt - Date.now()) / 86400000)) : null };
  } catch (err) { return { connected: false, reason: err.message }; }
}

/** Renews the long-lived token (it lasts 60 days) and keeps the new one sealed in storage. */
export async function refreshToken() {
  const token = await getToken();
  if (!token) throw new Error('No token to refresh.');
  const r = await graph('refresh_access_token', { params: { grant_type: 'ig_refresh_token' }, token, versioned: false });
  if (!r.access_token) throw new Error('Instagram did not return a new token.');
  const exp = Date.now() + (Number(r.expires_in) || 5184000) * 1000;
  await cmd('SET', 'ig:token', JSON.stringify(seal({ token: r.access_token, expiresAt: exp }, 'ig:token')));
  return { expiresAt: exp, daysLeft: Math.floor((exp - Date.now()) / 86400000) };
}

// ---------- checking a draft ----------
const BAD = [
  [/\bguarantee(d|s)?\b/i, 'promises a guaranteed outcome'],
  [/\b100\s?%\s*(accurate|sure|true|correct)\b/i, 'claims 100% accuracy'],
  [/\breal (vedic )?astrologers?\b/i, 'mentions "real astrologers" (we do not claim that)'],
  [/\b(cursed?|doomed?)\b/i, 'uses fear words (cursed, doomed)'],
  [/\byou will definitely\b/i, 'says "you will definitely"'],
  [/\bremove (your |the )?(bad luck|evil eye|curse|dosh[ao]s?)\b/i, 'promises to remove bad luck or a curse'],
  [/\b(shiva|mahadev) (is )?(speaking|talking|replying|answering) (to )?you\b/i, 'suggests Shiva himself is speaking in the chat'],
  [/\b(predict|prediction|will|going to)\b[^.!?\n]{0,40}\b(death|die|divorce|accident|cancer|illness)\b/i, 'predicts death, illness or divorce'],
];
/** Problems (block) and warnings (the owner must choose to post anyway). */
export function lintDraft(d) {
  const errors = []; const warnings = [];
  const text = String(d.caption || '');
  if (text.length > MAX_CAPTION) errors.push(`The caption is ${text.length} characters; Instagram allows ${MAX_CAPTION}.`);
  const tags = (text.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  if (tags > MAX_HASHTAGS) errors.push(`${tags} hashtags; Instagram allows ${MAX_HASHTAGS}.`);
  if (d.type !== 'story' && !text.trim()) warnings.push('There is no caption.');
  for (const [re, why] of BAD) if (re.test(text)) warnings.push(`The caption ${why}.`);
  if (/[—–]/.test(text)) warnings.push('The caption uses a dash as punctuation (brand rule: use commas or full stops).');
  if (/\{\{[^}]+\}\}/.test(text)) errors.push('The caption still has a {{placeholder}} to fill in.');
  const need = { image: 1, reel: 1, story: 1 }[d.type];
  const m = d.media || [];
  if (need && m.length !== need) errors.push(`A ${d.type} needs exactly ${need} media link${need > 1 ? 's' : ''} (it has ${m.length}).`);
  if (d.type === 'carousel' && (m.length < 2 || m.length > 10)) errors.push(`A carousel needs 2 to 10 media links (it has ${m.length}).`);
  if (d.type === 'reel' && m[0] && !isVideo(m[0])) errors.push('A Reel needs a video link (.mp4 or .mov).');
  return { errors, warnings };
}

export const isVideo = (url) => /\.(mp4|mov|m4v)(\?|#|$)/i.test(String(url));
const httpsUrl = (u) => { try { const x = new URL(String(u).trim()); return x.protocol === 'https:' && !x.username && !x.password ? x.toString() : null; } catch { return null; } };

/** Cleans what an agent or the Studio sends. Returns { draft } or { error }. */
export function cleanDraft(input, { source = 'studio' } = {}) {
  const type = TYPES.includes(input?.type) ? input.type : 'image';
  const caption = String(input?.caption ?? '').replace(/\r/g, '').slice(0, MAX_CAPTION + 500);
  const rawMedia = Array.isArray(input?.media) ? input.media : String(input?.media || '').split(/\s+/).filter(Boolean);
  const media = [];
  for (const u of rawMedia.slice(0, 12)) { const h = httpsUrl(u); if (!h) return { error: `"${String(u).slice(0, 60)}" is not a public https link.` }; media.push(h); }
  const plannedFor = /^\d{4}-\d{2}-\d{2}$/.test(input?.plannedFor || '') ? input.plannedFor : null;
  return { draft: { type, caption, media, plannedFor, notes: String(input?.notes || '').slice(0, 500), source: source === 'agent' ? 'agent' : 'studio' } };
}

// ---------- the queue ----------
export async function listDrafts() {
  const raw = await cmd('HGETALL', 'ig:posts');
  const flat = Array.isArray(raw) ? Array.from({ length: raw.length / 2 }, (_, i) => [raw[i * 2], raw[i * 2 + 1]]) : Object.entries(raw || {});
  const out = [];
  for (const [, v] of flat) { try { out.push(JSON.parse(v)); } catch { /* skip a broken row */ } }
  return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
export async function getDraft(id) { try { const v = await cmd('HGET', 'ig:posts', id); return v ? JSON.parse(v) : null; } catch { return null; } }
const put = (d) => cmd('HSET', 'ig:posts', d.id, JSON.stringify(d));

export async function addDraft(input, opts) {
  const c = cleanDraft(input, opts); if (c.error) return c;
  if ((await listDrafts()).length >= MAX_QUEUE) return { error: `The queue is full (${MAX_QUEUE}). Reject or delete old drafts first.` };
  const d = { id: crypto.randomBytes(6).toString('hex'), ...c.draft, status: 'draft', createdAt: Date.now(), updatedAt: Date.now() };
  await put(d);
  return { draft: d };
}
/** Edits a draft that has not been posted. An agent can only touch drafts, never change a status. */
export async function editDraft(id, input, opts) {
  const cur = await getDraft(id);
  if (!cur) return { error: 'No such draft.', status: 404 };
  if (!['draft', 'failed', 'rejected'].includes(cur.status) || (opts?.source === 'agent' && cur.status !== 'draft')) return { error: `A ${cur.status} draft cannot be edited.`, status: 409 };
  const c = cleanDraft({ ...cur, ...input }, { source: cur.source }); if (c.error) return c;
  const d = { ...cur, ...c.draft, status: cur.status === 'rejected' ? 'draft' : cur.status, error: undefined, updatedAt: Date.now() };
  await put(d);
  return { draft: d };
}
export async function removeDraft(id) {
  const cur = await getDraft(id);
  if (!cur) return { error: 'No such draft.', status: 404 };
  if (['posting', 'processing'].includes(cur.status)) return { error: 'It is being posted. Wait for it to finish.', status: 409 };
  await cmd('HDEL', 'ig:posts', id);
  return { ok: true };
}
export async function rejectDraft(id) {
  const cur = await getDraft(id);
  if (!cur) return { error: 'No such draft.', status: 404 };
  if (cur.status === 'posted') return { error: 'That one is already posted.', status: 409 };
  const d = { ...cur, status: 'rejected', updatedAt: Date.now() }; await put(d); return { draft: d };
}

export const postedToday = async () => Number(await cmd('HGET', `ig:day:${istDay()}`, 'posts')) || 0;

// ---------- publishing (only ever called from an owner's approval) ----------
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function containerState(id, token) { const r = await graph(id, { params: { fields: 'status_code,status' }, token }); return { code: r.status_code, detail: r.status }; }
/** Waits for Instagram to finish processing, up to `ms`. Returns 'FINISHED', 'ERROR', or 'IN_PROGRESS' if it ran out of time. */
async function waitFinished(id, token, ms) {
  const end = Date.now() + ms;
  for (;;) {
    const { code, detail } = await containerState(id, token);
    if (code === 'FINISHED') return { code };
    if (code === 'ERROR' || code === 'EXPIRED') return { code, detail };
    if (Date.now() >= end) return { code: 'IN_PROGRESS' };
    await wait(Number(process.env.IG_POLL_MS) || 3000);
  }
}

async function createContainer(d, token, igId) {
  const caption = d.caption;
  const post = (params) => graph(`${igId}/media`, { method: 'POST', params, token }).then((r) => r.id);
  if (d.type === 'image') return post({ image_url: d.media[0], caption });
  if (d.type === 'reel') return post({ media_type: 'REELS', video_url: d.media[0], caption, share_to_feed: 'true' });
  if (d.type === 'story') return post(isVideo(d.media[0]) ? { media_type: 'STORIES', video_url: d.media[0] } : { media_type: 'STORIES', image_url: d.media[0] });
  const kids = [];
  for (const m of d.media) {
    const id = await post(isVideo(m) ? { media_type: 'VIDEO', video_url: m, is_carousel_item: 'true' } : { image_url: m, is_carousel_item: 'true' });
    if (isVideo(m)) { const s = await waitFinished(id, token, 40000); if (s.code !== 'FINISHED') throw new Error(`A carousel video did not finish processing (${s.code}).`); }
    kids.push(id);
  }
  return post({ media_type: 'CAROUSEL', children: kids.join(','), caption });
}

async function publishContainer(d, token, igId) {
  const pub = await graph(`${igId}/media_publish`, { method: 'POST', params: { creation_id: d.container }, token });
  let permalink = null;
  try { permalink = (await graph(pub.id, { params: { fields: 'permalink' }, token })).permalink || null; } catch { /* the post is live either way */ }
  await cmd('HINCRBY', `ig:day:${istDay()}`, 'posts', 1);
  await cmd('EXPIRE', `ig:day:${istDay()}`, 3 * 86400);
  return { ...d, status: 'posted', mediaId: pub.id, permalink, postedAt: Date.now(), error: undefined, updatedAt: Date.now() };
}

/**
 * The owner approved this draft: check it, create the Instagram post and publish it.
 * A video that Instagram is still processing is left as 'processing' and finished later with checkDraft().
 */
export async function approveDraft(id, { force = false } = {}) {
  const cur = await getDraft(id);
  if (!cur) return { error: 'No such draft.', status: 404 };
  if (!['draft', 'failed'].includes(cur.status)) return { error: `A ${cur.status} draft cannot be approved.`, status: 409 };
  const { errors, warnings } = lintDraft(cur);
  if (errors.length) return { error: errors.join(' '), status: 400 };
  if (warnings.length && !force) return { error: 'There are warnings to look at first.', warnings, status: 409 };
  if ((await postedToday()) >= dailyCap()) return { error: `That is ${dailyCap()} posts today, the daily limit. It protects your account. Try tomorrow.`, status: 429 };
  if (Number(await cmd('HSETNX', 'ig:lock', id, String(Date.now()))) !== 1) return { error: 'This draft is already being posted.', status: 409 };
  try {
    const token = await getToken();
    const conn = await connection();
    if (!conn.connected) throw new Error(conn.reason || 'Instagram is not connected.');
    let d = { ...cur, status: 'posting', error: undefined, updatedAt: Date.now() }; await put(d);
    d.container = await createContainer(d, token, conn.id);
    await put(d);
    const s = await waitFinished(d.container, token, Number(process.env.IG_WAIT_MS) || 40000);
    if (s.code === 'IN_PROGRESS') { d = { ...d, status: 'processing', updatedAt: Date.now() }; await put(d); return { draft: d }; }
    if (s.code !== 'FINISHED') throw new Error(`Instagram could not process it (${s.code}${s.detail ? `: ${s.detail}` : ''}).`);
    d = await publishContainer(d, token, conn.id); await put(d);
    return { draft: d };
  } catch (err) {
    const d = { ...cur, status: 'failed', error: scrub(err.message), updatedAt: Date.now() }; await put(d);
    return { draft: d, error: d.error, status: 502 };
  } finally { await cmd('HDEL', 'ig:lock', id); }
}

/** Finishes a post that Instagram was still processing. */
export async function checkDraft(id) {
  const cur = await getDraft(id);
  if (!cur) return { error: 'No such draft.', status: 404 };
  if (cur.status !== 'processing' || !cur.container) return { error: 'There is nothing waiting on Instagram for this draft.', status: 409 };
  if (Number(await cmd('HSETNX', 'ig:lock', id, String(Date.now()))) !== 1) return { error: 'This draft is already being posted.', status: 409 };
  try {
    const token = await getToken();
    const conn = await connection();
    if (!conn.connected) throw new Error(conn.reason || 'Instagram is not connected.');
    const s = await waitFinished(cur.container, token, 8000);
    if (s.code === 'IN_PROGRESS') return { draft: cur, stillProcessing: true };
    if (s.code !== 'FINISHED') throw new Error(`Instagram could not process it (${s.code}${s.detail ? `: ${s.detail}` : ''}).`);
    const d = await publishContainer(cur, token, conn.id); await put(d);
    return { draft: d };
  } catch (err) {
    const d = { ...cur, status: 'failed', error: scrub(err.message), updatedAt: Date.now() }; await put(d);
    return { draft: d, error: d.error, status: 502 };
  } finally { await cmd('HDEL', 'ig:lock', id); }
}
