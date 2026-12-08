// Web Push for people who installed Astaara on their home screen.
// Stores each push subscription with the minimum needed to write a personal note
// (name, language, current city, Moon sign, birth star, streak), and a once-a-minute
// scheduler that sends each person's slots in *their* local time.
import crypto from 'node:crypto';
import webpush from 'web-push';
import { cmd, getJSON, setJSON, allJSON, sharedSecret } from './kv.js';
import { dailyReading } from './horoscope.js';
import { SLOTS, CADENCES, compose, welcome } from './friend.js';

const MAX_SUBS = 200000;

export const pushEnabled = () => process.env.PUSH !== 'off';

// VAPID keys must be identical on every server instance, so they come from env vars or are
// generated once and kept in shared storage.
let KEYS = null;
export async function init() {
  if (KEYS) return KEYS;
  const fromEnv = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? JSON.stringify({ publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }) : null;
  KEYS = JSON.parse(await sharedSecret('vapid', fromEnv, () => JSON.stringify(webpush.generateVAPIDKeys())));
  webpush.setVapidDetails(vapidSubject(), KEYS.publicKey, KEYS.privateKey);
  return KEYS;
}
export const publicKey = () => KEYS?.publicKey ?? null;

/** A contact for push services: accepts "you@site.in" as well as "mailto:you@site.in" or an https URL. */
function vapidSubject() {
  const raw = String(process.env.VAPID_SUBJECT || '').trim();
  if (/^(mailto:|https:\/\/)/i.test(raw)) return raw;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return `mailto:${raw}`;
  if (raw) console.warn(`Astaara: VAPID_SUBJECT "${raw}" is not an email or https URL; using a placeholder.`);
  // Apple's push service rejects localhost subjects, so a real contact is needed in production.
  return 'https://www.astaaraastro.store';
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
export async function upsert(body) {
  const sub = body?.subscription;
  if (!validSubscription(sub)) throw new Error('Invalid push subscription');
  const id = idOf(sub.endpoint);
  const stored = await getJSON('push', id);
  if (!stored && Number(await cmd('HLEN', 'push')) >= MAX_SUBS) throw new Error('Notifications are full right now');
  const prev = stored || { id, createdAt: new Date().toISOString(), sent: {}, jitter: crypto.randomInt(0, 26) };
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
  await setJSON('push', id, next);
  return next;
}

export async function remove(endpoint) {
  return Number(await cmd('HDEL', 'push', idOf(String(endpoint || '')))) > 0;
}

async function send(sub, payload) {
  try {
    await webpush.sendNotification(sub.subscription, JSON.stringify(payload), { TTL: 4 * 3600, urgency: 'normal', topic: payload.tag?.slice(0, 32) });
    return true;
  } catch (err) {
    // 404/410: the person uninstalled the app or revoked permission.
    if (err.statusCode === 404 || err.statusCode === 410) await cmd('HDEL', 'push', sub.id);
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
  await init();
  const jobs = [];
  const dirty = new Set();
  for (const sub of await allJSON('push')) {
    const tz = sub.place.tz;
    const today = localDate(now, tz);
    const mins = localMinutes(now, tz);
    for (const slot of CADENCES[sub.cadence] || CADENCES.friendly) {
      const [h, m] = SLOTS[slot].split(':').map(Number);
      const due = h * 60 + m + (sub.jitter || 0);
      if (mins >= due && mins < due + 60 && sub.sent[slot] !== today) {
        sub.sent[slot] = today;
        dirty.add(sub);
        jobs.push(() => send(sub, noteFor(sub, slot, now)));
      }
    }
  }
  if (!jobs.length) return 0;
  // Mark slots as sent before sending, so an overlapping run never sends twice.
  await Promise.all([...dirty].map((s) => setJSON('push', s.id, s)));
  for (let i = 0; i < jobs.length; i += 50) await Promise.all(jobs.slice(i, i + 50).map((j) => j().catch(() => false)));
  return jobs.length;
}

/** Long-running servers (local, Render) tick every minute; on Vercel a cron call hits /api/cron/notes. */
export function startScheduler() {
  if (!pushEnabled() || process.env.VERCEL) return;
  const t = setInterval(() => tick().catch((e) => console.error('push tick:', e.message)), 60_000);
  t.unref();
}

export const stats = async () => ({ subscribers: Number(await cmd('HLEN', 'push')) });
