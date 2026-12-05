// Web Push for people who installed Astaara on their home screen.
// Stores each push subscription with the minimum needed to write a personal note
// (name, language, current city, Moon sign, birth star, streak), and a once-a-minute
// scheduler that sends each person's slots in *their* local time.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import webpush from 'web-push';
import { DATA_DIR } from './store.js';
import { dailyReading } from './horoscope.js';
import { SLOTS, CADENCES, compose, welcome } from './friend.js';

const FILE = path.join(DATA_DIR, 'push.json');
const KEY_FILE = path.join(DATA_DIR, '.vapid.json');
const MAX_SUBS = 200000;

export const pushEnabled = () => process.env.PUSH !== 'off';

function loadKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  try { return JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')); } catch { /* first run */ }
  const keys = webpush.generateVAPIDKeys();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(KEY_FILE, JSON.stringify(keys), { mode: 0o600 });
  return keys;
}
const KEYS = loadKeys();
// Apple's push service rejects localhost subjects, so a real contact is required in production.
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hello@astaara.app', KEYS.publicKey, KEYS.privateKey);
export const publicKey = () => KEYS.publicKey;

const subs = new Map();
try { for (const s of JSON.parse(fs.readFileSync(FILE, 'utf8'))) subs.set(s.id, s); } catch { /* none yet */ }
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(`${FILE}.tmp`, JSON.stringify([...subs.values()]));
    fs.renameSync(`${FILE}.tmp`, FILE);
  }, 500);
}

const idOf = (endpoint) => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24);
const localDate = (now, tz) => new Date(now.getTime() + tz * 60000).toISOString().slice(0, 10);
const localMinutes = (now, tz) => { const d = new Date(now.getTime() + tz * 60000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const clampNum = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : null);

function validSubscription(s) {
  return s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000
    && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string'
    && s.keys.p256dh.length < 200 && s.keys.auth.length < 100;
}

/** Create or refresh a subscription. Also called on every app open, which marks the day as "seen". */
export function upsert(body) {
  const sub = body?.subscription;
  if (!validSubscription(sub)) throw new Error('Invalid push subscription');
  const id = idOf(sub.endpoint);
  if (!subs.has(id) && subs.size >= MAX_SUBS) throw new Error('Notifications are full right now');
  const prev = subs.get(id) || { id, createdAt: new Date().toISOString(), sent: {}, jitter: crypto.randomInt(0, 26) };
  const tz = clampNum(body.place?.tz, -720, 840) ?? 330;
  const moonSign = clampNum(body.moonSign, 0, 11);
  const nak = clampNum(body.nakshatra, 0, 26);
  const next = {
    ...prev,
    subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
    name: String(body.name || '').slice(0, 40),
    lang: ['english', 'hinglish', 'hindi'].includes(body.lang) ? body.lang : 'english',
    place: { lat: clampNum(body.place?.lat, -90, 90) ?? 28.61, lon: clampNum(body.place?.lon, -180, 180) ?? 77.21, tz },
    moonSign: moonSign === null ? prev.moonSign ?? 0 : Math.floor(moonSign),
    nakshatra: nak === null ? undefined : Math.floor(nak),
    cadence: CADENCES[body.cadence] ? body.cadence : prev.cadence || 'friendly',
    streak: clampNum(body.streak, 0, 100000) ?? prev.streak ?? 0,
    seen: localDate(new Date(), tz),
  };
  subs.set(id, next);
  save();
  return next;
}

export function remove(endpoint) {
  const ok = subs.delete(idOf(String(endpoint || '')));
  if (ok) save();
  return ok;
}

async function send(sub, payload) {
  try {
    await webpush.sendNotification(sub.subscription, JSON.stringify(payload), { TTL: 4 * 3600, urgency: 'normal', topic: payload.tag?.slice(0, 32) });
    return true;
  } catch (err) {
    // 404/410: the person uninstalled the app or revoked permission.
    if (err.statusCode === 404 || err.statusCode === 410) { subs.delete(sub.id); save(); }
    else console.error('push failed:', err.statusCode ?? '', err.body || err.message);
    return false;
  }
}

export const sendWelcome = (sub) => send(sub, welcome(sub));

/** The note this person would get for a slot right now (also used by tests). */
export function noteFor(sub, slot, now = new Date()) {
  const reading = dailyReading({ moonSign: sub.moonSign, nakshatra: sub.nakshatra }, sub.place, now);
  return compose(slot, {
    name: sub.name, lang: sub.lang, streak: sub.streak, reading, tz: sub.place.tz, seed: sub.id, now,
    openedToday: sub.seen === localDate(now, sub.place.tz),
  });
}

/** Send any slots that are due. A slot stays due for an hour, so a restart doesn't lose it. */
export async function tick(now = new Date()) {
  const jobs = [];
  for (const sub of subs.values()) {
    const tz = sub.place.tz;
    const today = localDate(now, tz);
    const mins = localMinutes(now, tz);
    for (const slot of CADENCES[sub.cadence] || CADENCES.friendly) {
      const [h, m] = SLOTS[slot].split(':').map(Number);
      const due = h * 60 + m + (sub.jitter || 0);
      if (mins >= due && mins < due + 60 && sub.sent[slot] !== today) {
        sub.sent[slot] = today;
        jobs.push(() => send(sub, noteFor(sub, slot, now)));
      }
    }
  }
  if (!jobs.length) return 0;
  save();
  for (let i = 0; i < jobs.length; i += 50) await Promise.all(jobs.slice(i, i + 50).map((j) => j().catch(() => false)));
  return jobs.length;
}

export function startScheduler() {
  if (!pushEnabled()) return;
  const t = setInterval(() => tick().catch((e) => console.error('push tick:', e.message)), 60_000);
  t.unref();
}

export const stats = () => ({ subscribers: subs.size });
