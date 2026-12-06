import './lib/env.js';
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { RASHIS, NAKSHATRAS, INDIAN_CITIES, PLANETS, MAHADASHA_THEMES } from './lib/knowledge.js';
import { birthChart, panchang, currentDasha, westernSunSign, signIndex, siderealLongitude, fromLocal, localParts } from './lib/vedic.js';
import { dailyReading, summarisePanchang } from './lib/horoscope.js';
import { aiEnabled, narrate, answerQuestion, matchReading } from './lib/ai.js';
import { gunaMilan, personFrom, describe } from './lib/match.js';
import * as analytics from './lib/analytics.js';
import { kvMode, flushLocal } from './lib/kv.js';
import { dailyCard, publicCard } from './lib/tarot.js';
import * as pay from './lib/payments.js';
import * as uropay from './lib/uropay.js';
import { getJSON as kvGet, setJSON as kvSet, cmd as kvCmd } from './lib/kv.js';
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
if (process.env.VERCEL) process.on('uncaughtException', (err) => console.error('Uncaught:', err?.stack || err));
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
    pass: { enabled: pay.paywallEnabled(), price: pay.PRICE_PAISE / 100, days: pay.PASS_DAYS, provider: pay.provider() },
    push: { enabled: notify.pushEnabled(), key: notify.pushEnabled() ? notify.publicKey() : null },
    rashis: RASHIS, nakshatras: NAKSHATRAS.map((n) => ({ name: n.name, lord: n.lord })),
    cities: INDIAN_CITIES, planets: PLANETS,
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

// ---------- Studio login (private growth dashboard) ----------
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

// ---------- Astaara Pass (payments) ----------
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,}$/;

// ---------- UroPay: UPI straight to your bank account ----------
// Orders live in hash "upi:orders" (uroPayOrderId → order). Only the device that created an
// order holds its claim code, so nobody else can collect the pass for it.
const UTR_RE = /^\d{12}$/;
const claimFor = (orderId) => crypto.createHmac('sha256', pay.SECRET).update(`upi-claim:${orderId}`).digest('hex').slice(0, 32);
const claimOk = (orderId, claim) => typeof claim === 'string' && claim.length === 32
  && crypto.timingSafeEqual(Buffer.from(claim), Buffer.from(claimFor(orderId)));

/** Marks a UPI order paid and issues its pass (idempotent: the UTR is the payment ID). */
async function completeUpiOrder(order) {
  const pass = await pay.recordPass({ orderId: order.uroPayOrderId, paymentId: order.utr || order.uroPayOrderId, email: order.email, contact: null });
  const next = { ...order, status: 'COMPLETED', passId: pass.id, completedAt: order.completedAt || Date.now() };
  await kvSet('upi:orders', order.uroPayOrderId, next);
  return pass;
}

app.post('/api/pass/upi/order', async (req, res) => {
  if (pay.provider() !== 'uropay' || !pay.paywallEnabled()) return bad(res, 'UPI payments are not set up on this server.', 503);
  if (limited(req, 'upi-order', 20)) return bad(res, 'Too many attempts today. Please try again tomorrow.', 429);
  const email = String(req.body.email || '').trim().toLowerCase();
  const name = String(req.body.name || '').trim().slice(0, 60) || 'Astaara friend';
  if (!EMAIL_RE.test(email)) return bad(res, 'Enter a valid email — your receipt and restore option use it.');
  const merchantOrderId = `AST${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  try {
    const o = await uropay.createOrder({ merchantOrderId, amountPaise: pay.PRICE_PAISE, customerName: name, customerEmail: email, transactionNote: `Astaara Pass ${merchantOrderId}` });
    await kvSet('upi:orders', o.uroPayOrderId, { uroPayOrderId: o.uroPayOrderId, merchantOrderId, email, name, status: 'CREATED', createdAt: Date.now() });
    res.json({ orderId: o.uroPayOrderId, claim: claimFor(o.uroPayOrderId), upiString: o.upiString, qrCode: o.qrCode, amount: o.amountInRupees });
  } catch (err) {
    console.error('uropay order failed:', err.message);
    bad(res, 'Could not start the UPI payment. Please try again in a minute.', 502);
  }
});

app.post('/api/pass/upi/utr', async (req, res) => {
  const { orderId, claim } = req.body || {};
  const utr = String(req.body?.utr || '').replace(/\s+/g, '');
  if (!claimOk(String(orderId || ''), claim)) return bad(res, 'This payment session has expired. Please start again.', 403);
  if (!UTR_RE.test(utr)) return bad(res, 'The UPI reference number (UTR) has 12 digits. You will find it in your UPI app under the payment details.');
  const order = await kvGet('upi:orders', orderId);
  if (!order) return bad(res, 'Payment not found. Please start again.', 404);
  if (order.status === 'COMPLETED') return res.json({ status: 'COMPLETED' });
  // One UTR can only ever unlock one pass.
  const owner = Number(await kvCmd('HSETNX', 'upi:utr', utr, orderId)) === 1 ? orderId : await kvCmd('HGET', 'upi:utr', utr);
  if (owner !== orderId) return bad(res, 'This UPI reference number has already been used.', 409);
  try {
    const d = await uropay.submitUtr(orderId, utr);
    await kvSet('upi:orders', orderId, { ...order, utr, status: d.orderStatus || 'UTR_SUBMITTED', utrAt: Date.now() });
    res.json({ status: d.orderStatus || 'UTR_SUBMITTED' });
  } catch (err) {
    await kvCmd('HDEL', 'upi:utr', utr);
    console.error('uropay utr failed:', err.message);
    bad(res, err.status === 400 ? 'UroPay did not accept that reference number. Please check it and try again.' : 'Could not submit the reference number. Please try again.', err.status === 400 ? 400 : 502);
  }
});

app.get('/api/pass/upi/status/:orderId', async (req, res) => {
  const orderId = req.params.orderId;
  if (!claimOk(orderId, req.query.claim)) return bad(res, 'This payment session has expired.', 403);
  let order = await kvGet('upi:orders', orderId);
  if (!order) return bad(res, 'Payment not found.', 404);
  // Ask UroPay at most every 8 seconds per order (its API allows 60 requests a minute in total).
  if (order.status !== 'COMPLETED' && Date.now() - (order.checkedAt || 0) > 8000) {
    try {
      const status = await uropay.orderStatus(orderId);
      order = { ...order, status: status === 'COMPLETED' ? order.status : status, checkedAt: Date.now() };
      await kvSet('upi:orders', orderId, order);
      if (status === 'COMPLETED') order.status = 'COMPLETED';
    } catch (err) { console.error('uropay status failed:', err.message); }
  }
  if (order.status !== 'COMPLETED') return res.json({ status: order.status });
  const pass = await completeUpiOrder(order);
  res.json({ status: 'COMPLETED', token: pay.issueToken(pass), expiresAt: pass.expiresAt, paymentId: order.utr || orderId });
});

// UroPay webhook: set this URL in the UroPay dashboard → Webhooks: https://<your-domain>/api/pass/upi/webhook
app.post('/api/pass/upi/webhook', async (req, res) => {
  const body = req.body || {};
  if (!uropay.verifyWebhook(body, req.get('x-uropay-signature'))) return res.status(401).json({ error: 'Invalid signature' });
  const orderId = body.uroPayOrderId;
  const order = orderId && await kvGet('upi:orders', orderId);
  if (order) {
    const utr = order.utr || body.submittedUTR || body.referenceNumber || null;
    const smsMatches = body.event === 'companion.sms.data' && Math.round(Number(body.amount) * 100) === pay.PRICE_PAISE;
    if (body.orderStatus === 'COMPLETED' || smsMatches) await completeUpiOrder({ ...order, utr });
    else if (body.orderStatus && order.status !== 'COMPLETED') await kvSet('upi:orders', orderId, { ...order, utr, status: body.orderStatus });
  }
  res.json({ ok: true });
});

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
  ok: true, storage: kvMode,
  ...(kvMode === 'memory' ? { warning: 'No database connected: passes, notification subscribers and analytics are not saved. Connect Neon (or Upstash) — see VERCEL.md step 2.' } : {}),
}));

app.use('/api', (_req, res) => bad(res, 'Not found', 404));
app.use((err, _req, res, _next) => {
  console.error(err);
  bad(res, `Something went wrong on the server: ${err.message}`, 500);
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
