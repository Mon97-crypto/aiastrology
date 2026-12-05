import './lib/env.js';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { RASHIS, NAKSHATRAS, INDIAN_CITIES, AUDIO_CATEGORIES, PLANETS, MAHADASHA_THEMES } from './lib/knowledge.js';
import { birthChart, panchang, currentDasha, westernSunSign, signIndex, siderealLongitude, fromLocal, localParts } from './lib/vedic.js';
import { dailyReading, summarisePanchang } from './lib/horoscope.js';
import { aiEnabled, narrate, answerQuestion, matchReading } from './lib/ai.js';
import { gunaMilan, personFrom, describe } from './lib/match.js';
import * as analytics from './lib/analytics.js';
import * as audios from './lib/audios.js';
import { kvMode, flushLocal } from './lib/kv.js';
import { dailyCard, publicCard } from './lib/tarot.js';
import * as pay from './lib/payments.js';
import * as notify from './lib/notify.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Render/Railway/Cloudflare: use the real client IP for rate limits
app.use(express.json({ limit: '100kb' }));

// Shared secrets (pass signing, notification keys) load once per server instance before any request.
// Started on the first request, and retried on the next one if it fails (e.g. the database
// was waking up), so a hiccup never takes the whole server down.
let readyPromise = null;
const ensureReady = () => (readyPromise ??= Promise.all([pay.init(), notify.pushEnabled() ? notify.init() : null])
  .catch((err) => { readyPromise = null; console.error('Astaara startup failed:', err.message); throw err; }));
// Never let a stray promise crash the server function; log it instead.
process.on('unhandledRejection', (err) => console.error('Unhandled:', err?.message || err));
app.use(async (req, res, next) => {
  try { await ensureReady(); next(); } catch (err) {
    // Keep the health check answering, so a broken storage connection is easy to diagnose.
    if (req.path === '/api/health') return res.status(500).json({ ok: false, storage: kvMode, error: `Startup failed: ${err.message}` });
    next(err);
  }
});
// Digital Asset Links: lets the Google Play (TWA) app open astaara full-screen with no browser bar.
app.get('/.well-known/assetlinks.json', (_req, res) => {
  const pkg = process.env.ANDROID_PACKAGE;
  const prints = String(process.env.ANDROID_CERT_SHA256 || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!pkg || !prints.length) return res.status(404).json([]);
  res.json([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: prints } }]);
});
app.use(express.static(path.resolve('public'), { extensions: ['html'] }));
app.use('/media', express.static(audios.UPLOAD_DIR, { maxAge: '7d' }));

const DEFAULT_PLACE = { lat: 28.6139, lon: 77.209, tz: 330 };

// ---------- validation helpers ----------
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const num = (v, min, max) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const LANGS = ['english', 'hinglish', 'hindi'];

function parsePlace(p = {}) {
  const lat = num(p.lat, -66, 66); const lon = num(p.lon, -180, 180); const tz = num(p.tz, -720, 840);
  return lat === null || lon === null || tz === null ? DEFAULT_PLACE : { lat, lon, tz };
}

function parseBirth(b) {
  if (!b || !DATE_RE.test(b.date || '')) return null;
  const timeKnown = b.timeKnown !== false && TIME_RE.test(b.time || '');
  const place = parsePlace(b);
  return { date: b.date, time: timeKnown ? b.time : '12:00', timeKnown, ...place };
}

function chartPayload(chart, now = new Date()) {
  const moon = chart.planets.Moon;
  const mars = chart.planets.Mars;
  const marsFromMoon = ((mars.sign - moon.sign + 12) % 12) + 1;
  const MANGLIK_HOUSES = [1, 2, 4, 7, 8, 12];
  const manglik = {
    fromLagna: chart.lagna ? MANGLIK_HOUSES.includes(mars.house) : null,
    fromMoon: MANGLIK_HOUSES.includes(marsFromMoon),
  };
  const satFromMoon = ((signIndex(siderealLongitude('Saturn', now)) - moon.sign + 12) % 12) + 1;
  const d = currentDasha(chart.dasha, now);
  return {
    lagna: chart.lagna,
    timeKnown: chart.timeKnown,
    planets: chart.planets,
    moonSign: { index: moon.sign, ...RASHIS[moon.sign] },
    sunSign: { index: chart.planets.Sun.sign, ...RASHIS[chart.planets.Sun.sign] },
    westernSunSign: westernSunSign(chart.birth),
    nakshatra: moon.nakshatra,
    moonUncertain: chart.moonUncertain,
    manglik,
    sadeSati: [12, 1, 2].includes(satFromMoon),
    dasha: d && {
      maha: d.maha.lord, mahaStart: d.maha.start, mahaEnd: d.maha.end, theme: MAHADASHA_THEMES[d.maha.lord],
      antar: d.antar.lord, antarEnd: d.antar.end, nextAntar: d.nextAntar?.lord ?? null,
    },
    timeline: chart.dasha.periods
      .filter((p) => p.end > chart.birth)
      .slice(0, 9)
      .map((p) => ({ lord: p.lord, start: p.start, end: p.end })),
  };
}

function profileFrom(body) {
  const birth = parseBirth(body.birth);
  if (birth) {
    const chart = birthChart(birth);
    return { chart, profile: { moonSign: chart.planets.Moon.sign, nakshatra: chart.planets.Moon.nakshatra.index, chart } };
  }
  const moonSign = num(body.moonSign, 0, 11);
  if (moonSign === null) return null;
  const nak = num(body.nakshatra, 0, 26);
  return { chart: null, profile: { moonSign: Math.floor(moonSign), nakshatra: nak === null ? undefined : Math.floor(nak) } };
}

// Simple in-memory daily quota for AI calls, per IP.
const quota = new Map();
function allowAI(req, limit) {
  const key = `${new Date().toISOString().slice(0, 10)}:${req.ip}`;
  const used = quota.get(key) || 0;
  if (quota.size > 50000) quota.clear();
  if (used >= limit) return false;
  quota.set(key, used + 1);
  return true;
}

/** True when the paywall is off, or the request carries a valid Astaara Pass. */
function isPremium(req) {
  return !pay.paywallEnabled() || Boolean(pay.verifyToken(req.get('x-astaara-pass')));
}

function personSeed(body) {
  const b = parseBirth(body.birth);
  if (b) return `${b.date}T${b.time}@${b.lat.toFixed(2)},${b.lon.toFixed(2)}`;
  return `${body.moonSign}-${body.nakshatra ?? ''}-${String(body.name || '').toLowerCase().trim()}`;
}

function localDateStr(now, tz) {
  const p = localParts(now, tz);
  return `${p.y}-${String(p.m + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

// ---------- astrology API ----------
app.get('/api/meta', (_req, res) => {
  res.json({
    aiEnabled: aiEnabled(),
    pass: { enabled: pay.paywallEnabled(), price: pay.PRICE_PAISE / 100, days: pay.PASS_DAYS },
    push: { enabled: notify.pushEnabled(), key: notify.pushEnabled() ? notify.publicKey() : null },
    uploads: audios.blobEnabled() ? 'blob' : process.env.VERCEL ? 'none' : 'local',
    blobAccess: audios.blobAccess(),
    rashis: RASHIS, nakshatras: NAKSHATRAS.map((n) => ({ name: n.name, lord: n.lord })),
    cities: INDIAN_CITIES, categories: AUDIO_CATEGORIES, planets: PLANETS,
  });
});

app.post('/api/chart', (req, res) => {
  const birth = parseBirth(req.body);
  if (!birth) return bad(res, 'Please enter a valid birth date (YYYY-MM-DD).');
  try {
    const payload = chartPayload(birthChart(birth));
    if (!isPremium(req)) {
      payload.locked = true;
      payload.dasha = null; payload.timeline = []; payload.manglik = null;
    }
    res.json(payload);
  } catch (err) {
    bad(res, err.message);
  }
});

app.post('/api/today', async (req, res) => {
  const p = profileFrom(req.body);
  if (!p) return bad(res, 'Send birth details or a moonSign (0-11).');
  const place = parsePlace(req.body.place);
  const lang = LANGS.includes(req.body.lang) ? req.body.lang : 'english';
  try {
    const now = new Date();
    const premium = isPremium(req);
    const reading = dailyReading(p.profile, place, now);
    const card = dailyCard(personSeed(req.body), localDateStr(now, place.tz));
    reading.tarot = card;
    let narrative = null;
    if (req.body.ai && premium && aiEnabled() && allowAI(req, 20)) {
      narrative = await narrate(reading, { name: String(req.body.name || '').slice(0, 40), lang });
    }
    reading.tarot = publicCard(card, premium);
    reading.natal = { moonSign: p.profile.moonSign, nakshatra: p.profile.nakshatra ?? null };
    res.json({ reading, narrative, aiEnabled: aiEnabled(), premium });
  } catch (err) {
    bad(res, err.message);
  }
});

app.get('/api/panchang', (req, res) => {
  const place = parsePlace(req.query);
  const when = DATE_RE.test(req.query.date || '') ? fromLocal(req.query.date, '12:00', place.tz) : new Date();
  try { res.json(summarisePanchang(panchang(when, place.lat, place.lon, place.tz), when)); } catch (err) { bad(res, err.message); }
});

// All twelve signs at a glance (shareable "check your friends' signs").
app.get('/api/rashifal', (req, res) => {
  const place = parsePlace(req.query);
  const now = new Date();
  res.json(RASHIS.map((r, i) => {
    const x = dailyReading({ moonSign: i }, place, now);
    return { index: i, name: r.name, english: r.english, symbol: r.symbol, score: x.scores.overall, headline: x.headline, moonHouse: x.moon.house };
  }));
});

app.post('/api/ask', async (req, res) => {
  const question = String(req.body.question || '').trim();
  if (question.length < 3) return bad(res, 'Ask a question first.');
  if (!aiEnabled()) return bad(res, 'The AI Jyotishi is not configured on this server yet.', 503);
  const premium = isPremium(req);
  if (!premium && !allowAI(req, 1)) return bad(res, 'Your free question for today is used. Astaara Pass unlocks unlimited questions ✨', 402);
  if (premium && !allowAI(req, 30)) return bad(res, 'You have asked 30 questions today — the stars reset at midnight ✨', 429);
  const p = profileFrom(req.body);
  if (!p) return bad(res, 'Set up your profile first.');
  const lang = LANGS.includes(req.body.lang) ? req.body.lang : 'english';
  try {
    const place = parsePlace(req.body.place);
    const now = new Date();
    const reading = dailyReading(p.profile, place, now);
    reading.tarot = dailyCard(personSeed(req.body), localDateStr(now, place.tz));
    const answer = await answerQuestion(question, { reading, chart: p.chart, lang, name: String(req.body.name || '').slice(0, 40) });
    if (!answer) return bad(res, 'The Jyotishi could not answer right now. Try again in a moment.', 502);
    res.json({ answer });
  } catch (err) {
    bad(res, err.message);
  }
});

// ---------- manifesting audio ----------
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const sign = (exp) => crypto.createHmac('sha256', pay.SECRET).update(`admin:${exp}`).digest('hex');

function adminTokenOk(token) {
  const [exp, sig] = String(token || '').replace(/^Bearer /, '').split('.');
  return Boolean(exp && sig && Number(exp) > Date.now() && sig.length === 64
    && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(exp))));
}
function requireAdmin(req, res, next) {
  return adminTokenOk(req.get('authorization')) ? next() : bad(res, 'Studio login required.', 401);
}

app.post('/api/admin/login', (req, res) => {
  if (!ADMIN_PASSWORD) return bad(res, 'Set ADMIN_PASSWORD on the server to enable the Studio.', 503);
  const given = Buffer.from(String(req.body.password || ''));
  const want = Buffer.from(ADMIN_PASSWORD);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return bad(res, 'Wrong password.', 401);
  const exp = Date.now() + 7 * 86400000;
  res.json({ token: `${exp}.${sign(exp)}` });
});

// Local and Render: the Studio uploads through the server to the data disk.
// Vercel: the browser uploads straight to Vercel Blob (no 4.5 MB request limit); the server
// only hands out a short-lived upload token to a logged-in Studio admin.
const upload = multer({
  storage: process.env.VERCEL ? multer.memoryStorage() : multer.diskStorage({
    destination: audios.UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '')}`),
  }),
  limits: { fileSize: (process.env.VERCEL ? 4 : 80) * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^audio\//.test(file.mimetype)),
});

app.post('/api/audio/upload-token', async (req, res) => {
  if (!audios.blobEnabled()) return bad(res, 'Vercel Blob is not connected to this project.', 503);
  const { handleUpload } = await import('@vercel/blob/client');
  try {
    const result = await handleUpload({
      body: req.body, request: req,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        if (!adminTokenOk(clientPayload)) throw new Error('Studio login required.');
        return { allowedContentTypes: ['audio/*'], maximumSizeInBytes: 200 * 1024 * 1024, addRandomSuffix: true };
      },
    });
    res.json(result);
  } catch (err) {
    bad(res, err.message, /login/i.test(err.message) ? 401 : 400);
  }
});

const BLOB_URL_RE = /^https:\/\/[a-z0-9-]+\.(public|private)\.blob\.vercel-storage\.com\/([^?#]+)/i;
/** Fields to store for an uploaded Blob file: its URL, path and whether it is private. */
function blobFields(url) {
  const m = String(url || '').match(BLOB_URL_RE);
  return m ? { audioUrl: url, audioPath: decodeURIComponent(m[2]), audioAccess: m[1].toLowerCase() } : null;
}

function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
}

function cleanFields(body) {
  const category = AUDIO_CATEGORIES[body.category] ? body.category : 'self-love';
  const affirmations = String(body.affirmations || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 60).map((s) => s.slice(0, 200));
  return {
    title: String(body.title || '').trim().slice(0, 120),
    description: String(body.description || '').trim().slice(0, 1500),
    category,
    planet: AUDIO_CATEGORIES[category].planet,
    affirmations,
    youtubeId: youtubeId(body.youtubeUrl),
    durationMin: num(body.durationMin, 0, 600),
    premium: body.premium === true || body.premium === 'on' || body.premium === 'true',
  };
}

// Private file links are never sent in lists; players ask /listen for a short-lived link.
const lockAudio = (s, premium) => {
  const { audioUrl, audioPath, ...rest } = s;
  const out = { ...rest, audioUrl: s.audioAccess === 'private' ? null : audioUrl, hasAudio: Boolean(s.audioFile || audioUrl || audioPath) };
  return s.premium && !premium ? { ...out, audioFile: null, audioUrl: null, youtubeId: null, locked: true } : out;
};
app.get('/api/audio', async (req, res) => {
  const cat = req.query.category;
  const premium = isPremium(req);
  res.json((await audios.list()).filter((s) => !cat || s.category === cat).map((s) => lockAudio(s, premium)));
});
app.get('/api/audio/:id', async (req, res) => {
  const s = await audios.get(req.params.id);
  return s ? res.json(lockAudio(s, isPremium(req))) : bad(res, 'Not found', 404);
});
app.get('/api/audio/:id/listen', async (req, res) => {
  const s = await audios.get(req.params.id);
  if (!s) return bad(res, 'Not found', 404);
  if (s.premium && !isPremium(req)) return bad(res, 'This track is part of the Astaara Pass.', 402);
  try {
    const url = await audios.playUrl(s);
    return url ? res.json({ url }) : bad(res, 'This track has no audio file.', 404);
  } catch (err) {
    console.error('listen link failed:', err.message);
    bad(res, 'Could not open this track right now. Please try again.', 502);
  }
});
app.post('/api/audio/:id/play', async (req, res) => {
  const n = await audios.bump(req.params.id, 'plays');
  return n === null ? bad(res, 'Not found', 404) : res.json({ plays: n });
});
app.post('/api/audio/:id/like', async (req, res) => {
  const n = await audios.bump(req.params.id, 'likes');
  return n === null ? bad(res, 'Not found', 404) : res.json({ likes: n });
});

app.post('/api/audio', requireAdmin, upload.single('audio'), async (req, res) => {
  const fields = cleanFields(req.body);
  if (!fields.title) return bad(res, 'Title is required.');
  const blob = blobFields(req.body.audioUrl);
  if (process.env.VERCEL && req.file) return bad(res, 'Connect Vercel Blob to upload audio files on Vercel.', 503);
  if (!req.file && !blob && !fields.youtubeId) return bad(res, 'Upload an audio file or paste a YouTube link.');
  res.status(201).json(await audios.create({ ...fields, audioFile: req.file?.filename ?? null, ...(blob || {}) }));
});

app.put('/api/audio/:id', requireAdmin, upload.single('audio'), async (req, res) => {
  const existing = await audios.get(req.params.id);
  if (!existing) return bad(res, 'Not found', 404);
  const fields = cleanFields({ ...existing, ...req.body, affirmations: req.body.affirmations ?? existing.affirmations.join('\n') });
  if (!req.body.youtubeUrl && existing.youtubeId) fields.youtubeId = existing.youtubeId;
  if (req.file && !process.env.VERCEL) fields.audioFile = req.file.filename;
  Object.assign(fields, blobFields(req.body.audioUrl) || {});
  res.json(await audios.update(req.params.id, fields));
});

app.delete('/api/audio/:id', requireAdmin, async (req, res) => {
  const s = await audios.remove(req.params.id);
  return s ? res.json({ ok: true }) : bad(res, 'Not found', 404);
});

// ---------- Astaara Pass (payments) ----------
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,}$/;

app.get('/api/pass/status', (req, res) => {
  const t = pay.verifyToken(req.get('x-astaara-pass'));
  res.json({ enabled: pay.paywallEnabled(), premium: isPremium(req), expiresAt: t?.expiresAt ?? null });
});

app.post('/api/pass/order', async (req, res) => {
  if (!pay.paywallEnabled()) return bad(res, 'Payments are not configured on this server.', 503);
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return bad(res, 'Enter a valid email — your receipt and restore link use it.');
  try {
    const order = await pay.createOrder({ email });
    res.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: pay.publicKeyId() });
  } catch (err) {
    console.error('order failed:', err.message);
    bad(res, 'Could not start the payment. Please try again.', 502);
  }
});

app.post('/api/pass/verify', async (req, res) => {
  const { orderId, paymentId, signature, email, contact } = req.body;
  if (!pay.verifyCheckoutSignature(String(orderId || ''), String(paymentId || ''), String(signature || ''))) {
    return bad(res, 'Payment could not be verified. If money was debited, write to us with your payment ID.', 400);
  }
  const pass = await pay.recordPass({ orderId, paymentId, email, contact });
  res.json({ token: pay.issueToken(pass), expiresAt: pass.expiresAt });
});

app.post('/api/pass/restore', async (req, res) => {
  const pass = await pay.restorePass(req.body.email, req.body.paymentId);
  if (!pass) return bad(res, 'No active pass found for that email and payment ID.', 404);
  res.json({ token: pay.issueToken(pass), expiresAt: pass.expiresAt });
});

const hits = new Map();
function limited(req, name, max) {
  const key = `${name}:${new Date().toISOString().slice(0, 10)}:${req.ip}`;
  const n = (hits.get(key) || 0) + 1;
  if (hits.size > 50000) hits.clear();
  hits.set(key, n);
  return n > max;
}

// ---------- Match (Ashtakoota Guna Milan) ----------
app.post('/api/match', async (req, res) => {
  if (limited(req, 'match', 200)) return bad(res, 'Too many matches today. The stars need a rest 🌙', 429);
  const clean = (p) => p && ({ ...p, name: String(p.name || '').trim().slice(0, 40) || undefined });
  const a = personFrom(clean(req.body.a)); const b = personFrom(clean(req.body.b));
  if (!a || !b) return bad(res, 'Add a birth date, or a Moon sign and birth star, for both people.');
  const lang = LANGS.includes(req.body.lang) ? req.body.lang : 'english';
  try {
    const result = gunaMilan(a, b);
    const da = describe(a), db = describe(b);
    const premium = isPremium(req);
    let narrative = null;
    if (req.body.ai && premium && aiEnabled() && allowAI(req, 30)) narrative = await matchReading(result, { a: da, b: db, lang });
    res.json({ a: da, b: db, result, narrative, premium, aiEnabled: aiEnabled() });
  } catch (err) {
    bad(res, err.message);
  }
});

// ---------- Analytics (first-party, anonymous) ----------
app.post('/api/e', async (req, res) => {
  if (!limited(req, 'events', 2000)) {
    const { aid, e, k, source } = req.body || {};
    // Awaited: on Vercel the function may freeze as soon as the response is sent.
    await analytics.track(aid, e, { k, source }).catch((err) => console.error('analytics:', err.message));
  }
  res.status(204).end();
});
app.get('/api/admin/analytics', requireAdmin, async (_req, res) => res.json(await analytics.report()));

// ---------- Astaara the friend (home-screen push notifications) ----------
app.post('/api/push/subscribe', async (req, res) => {
  if (!notify.pushEnabled()) return bad(res, 'Notifications are switched off on this server.', 404);
  if (limited(req, 'push-sub', 60)) return bad(res, 'Too many requests, try again tomorrow.', 429);
  try {
    const sub = await notify.upsert(req.body);
    if (req.body.welcome && !limited(req, 'push-welcome', 5)) await notify.sendWelcome(sub);
    res.json({ ok: true, cadence: sub.cadence });
  } catch (err) {
    bad(res, err.message);
  }
});

app.post('/api/push/unsubscribe', async (req, res) => {
  await notify.remove(req.body?.endpoint);
  res.json({ ok: true });
});

// Sends any of Astaara's notes that are due. Vercel Cron (Pro) or a free scheduler such as
// cron-job.org calls this every 10 minutes with "Authorization: Bearer <CRON_SECRET>".
app.get('/api/cron/notes', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.get('authorization') !== `Bearer ${secret}`) return bad(res, 'Unauthorized', 401);
  try { res.json({ sent: await notify.tick() }); } catch (err) { bad(res, err.message, 500); }
});

app.get('/api/health', (_req, res) => res.json({
  ok: true, storage: kvMode, uploads: audios.blobEnabled() ? 'blob' : process.env.VERCEL ? 'none' : 'local',
  ...(kvMode === 'memory' ? { warning: 'No database connected: passes, audio and analytics are not saved. Connect Neon (or Upstash) — see VERCEL.md step 2.' } : {}),
}));

app.use('/api', (_req, res) => bad(res, 'Not found', 404));
app.use((err, _req, res, _next) => {
  console.error(err);
  bad(res, err.code === 'LIMIT_FILE_SIZE' ? 'Audio file is too large for a direct upload.' : `Something went wrong on the server: ${err.message}`, 500);
});

export default app;

if (!process.env.VERCEL) {
  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, async () => {
    await ensureReady().catch(() => {});
    console.log(`✨ Astaara running on http://localhost:${PORT}`);
    console.log(`   Storage: ${{ redis: 'Upstash Redis', postgres: 'Postgres (Neon)', file: 'local file (DATA_DIR/kv.json)' }[kvMode] || kvMode}`);
    console.log(`   AI Jyotishi: ${aiEnabled() ? 'on' : 'off (set ANTHROPIC_API_KEY to enable)'}`);
    console.log(`   Studio: ${ADMIN_PASSWORD ? 'enabled at /#studio' : 'disabled (set ADMIN_PASSWORD to enable)'}`);
    notify.startScheduler();
    console.log(`   Friend notifications: ${notify.pushEnabled() ? `on (${(await notify.stats()).subscribers} subscribed)` : 'off (PUSH=off)'}`);
    console.log(`   Astaara Pass paywall: ${pay.paywallEnabled() ? `on (₹${pay.PRICE_PAISE / 100} / ${pay.PASS_DAYS} days)` : 'off — everything unlocked (set RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET)'}`);
  });
  process.once('SIGTERM', () => { flushLocal(); process.exit(0); });
  process.once('SIGINT', () => { flushLocal(); process.exit(0); });
}
