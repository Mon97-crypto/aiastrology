import './lib/env.js';
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { RASHIS, NAKSHATRAS, INDIAN_CITIES, PLANETS, MAHADASHA_THEMES } from './lib/knowledge.js';
import { birthChart, panchang, currentDasha, westernSunSign, signIndex, siderealLongitude, fromLocal, localParts } from './lib/vedic.js';
import { dailyReading, summarisePanchang } from './lib/horoscope.js';
import * as dailyref from './lib/dailyref.js';
import * as numerology from './lib/mulank.js';
import * as ig from './lib/instagram.js';
import { LANGS as AI_LANGS, webReference, changesSince, aiEnabled, narrate, answerQuestion, matchReading, reunionStory, timingBrief, synastryAnswer, chatRead, shivaChat } from './lib/ai.js';
import * as people from './lib/people.js';
import { aboutFrom, pulse as peoplePulse } from './lib/bestie.js';
import { secretFor } from './lib/secret.js';
import { premiumChart, premiumTeaser } from './lib/premium.js';
import { yearForecast, yearTeaser } from './lib/year.js';
import * as seo from './lib/seo.js';
import * as seoPages from './lib/seo-pages.js';
import * as translate from './lib/translate.js';
import { securityHeaders } from './lib/security.js';
import { limited, hits } from './lib/ratelimit.js';
import * as usage from './lib/usage.js';
import { encryptionOn, isSealed, seal as sealRec, open as openRec } from './lib/protect.js';
import { gunaMilan, personFrom, describe } from './lib/match.js';
import { reunionReading } from './lib/reunite.js';
import { cosmicCalendar, DECISIONS } from './lib/timing.js';
import * as analytics from './lib/analytics.js';
import { kvMode, flushLocal } from './lib/kv.js';
import { dailyCard, publicCard } from './lib/tarot.js';
import * as pay from './lib/payments.js';
import * as uropay from './lib/uropay.js';
import * as credits from './lib/credits.js';
import * as accounts from './lib/accounts.js';
import { getJSON as kvGet, setJSON as kvSet, cmd as kvCmd, allJSON as kvAll, toObject as kvObject } from './lib/kv.js';
import * as notify from './lib/notify.js';
import { searchPlaces } from './lib/places.js';

const app = express();
app.disable('x-powered-by');
// One address for everything: with CANONICAL_HOST set (for example www.astaaraastro.store), page requests that
// arrive on any other host (the apex domain, the vercel.app address) are sent there permanently, so search engines
// see a single site. API calls are left alone so older installed copies keep working.
const CANONICAL_HOST = String(process.env.CANONICAL_HOST || '').trim().toLowerCase();
app.use((req, res, next) => {
  if (!CANONICAL_HOST || (req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/') || req.path.startsWith('/.well-known/')) return next();
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  if (!host || host === CANONICAL_HOST || host === 'localhost' || host === '127.0.0.1') return next();
  res.redirect(301, `https://${CANONICAL_HOST}${req.originalUrl}`);
});
app.use(securityHeaders);
app.set('trust proxy', 1); // behind Render/Railway/Cloudflare: use the real client IP for rate limits
// Small JSON bodies everywhere, except the People Vault chat, which may carry one shrunken
// screenshot (the phone resizes it first; Vercel's own request limit is 4.5 MB).
const smallJson = express.json({ limit: '100kb' });
const imageJson = express.json({ limit: '4mb' });
app.use((req, res, next) => (/^\/api\/(people\/[^/]+\/ask|chatread)$/.test(req.path) ? imageJson : smallJson)(req, res, next));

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
  try {
    await ensureReady();
    const uid = req.path.startsWith('/api/') ? accounts.sessionUser(req.get('x-astaara-session')) : null;
    req.user = uid ? await accounts.getUser(uid) : null;
    if (req.user?.id?.startsWith('guest_')) req.user = null; // guest login no longer exists
    next();
  } catch (err) {
    // Keep the health check answering, so a broken storage connection is easy to diagnose.
    if (req.path === '/api/health') return res.status(500).json({ ok: false, storage: kvMode, error: `Startup failed: ${err.message}` });
    next(err);
  }
});
// Everyone signs in. Every feature route needs a signed-in account; only the routes the sign-in screen,
// the language bar, payment webhooks, the cron job and the Studio's own login need stay open.
// (If Google sign-in is not configured at all, nobody could sign in, so the app stays open for development.)
const OPEN_API = [/^\/api\/(meta|health|auth\/google|translate|e)$/, /^\/api\/admin\//, /^\/api\/ig\//, /^\/api\/cron\//, /^\/api\/pass\/upi\/webhook$/];
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/') || req.user || !accounts.loginEnabled() || OPEN_API.some((re) => re.test(req.path))) return next();
  res.status(401).json({ error: 'Please sign in to continue.', signIn: true });
});
// Mulank (birth-day number) and Bhagyank. The number and what it stands for are free; the full reading is for the Pass.
app.post('/api/mulank', async (req, res) => {
  if (await limited(req, 'mulank', 400)) return bad(res, 'Too many checks today. Come back tomorrow.', 429);
  const mine = numerology.mulankOf(String(req.body.date || req.user?.profile?.birth?.date || ''));
  if (!mine) return bad(res, 'Add your date of birth first.');
  const premium = isPremium(req);
  const todayStr = localDateStr(new Date(), parsePlace(req.body.place).tz);
  const todayNum = numerology.dayNumber(todayStr);
  const rel = numerology.relation(mine.mulank, todayNum);
  const out = {
    ...numerology.brief(mine.mulank), bhagyank: { number: mine.bhagyank, planet: numerology.planetOf(mine.bhagyank), essence: numerology.NUMBERS[mine.bhagyank].essence },
    today: { date: todayStr, number: todayNum, planet: numerology.planetOf(todayNum), ...(premium ? { relation: rel, text: numerology.TODAY_TEXT[rel] } : {}) },
    premium, full: premium ? numerology.full(mine.mulank) : null,
  };
  if (req.body.other) {
    const other = numerology.mulankOf(String(req.body.other));
    if (!other) return bad(res, 'That date could not be read.');
    const r = numerology.relation(mine.mulank, other.mulank);
    out.other = { number: other.mulank, planet: numerology.planetOf(other.mulank), essence: numerology.NUMBERS[other.mulank].essence, relation: r, text: numerology.RELATION_TEXT[r] };
  }
  res.json(out);
});

// ---------- Instagram: agents write drafts, only the owner's approval in the Studio posts ----------
// The agents' key (IG_AGENT_KEY) can create and edit drafts and read their status. It can never approve or post.
const agentOnly = async (req, res, next) => {
  if (await limited(req, 'ig-agent', 600)) return bad(res, 'Too many requests today.', 429);
  return ig.agentKeyOk(req.get('authorization')) ? next() : bad(res, 'Agent key required.', 401);
};
const withLint = (d) => ({ ...d, ...ig.lintDraft(d) });
app.get('/api/ig/drafts', agentOnly, async (_req, res) => res.json({ drafts: (await ig.listDrafts()).map(withLint) }));
app.post('/api/ig/drafts', agentOnly, async (req, res) => {
  const r = await ig.addDraft(req.body, { source: 'agent' });
  if (r.error) return bad(res, r.error, r.status || 400);
  res.status(201).json({ draft: withLint(r.draft) });
});
app.put('/api/ig/drafts/:id', agentOnly, async (req, res) => {
  const r = await ig.editDraft(req.params.id, req.body, { source: 'agent' });
  if (r.error) return bad(res, r.error, r.status || 400);
  res.json({ draft: withLint(r.draft) });
});
const igStudio = (fn) => async (req, res) => {
  try {
    const r = await fn(req);
    if (r.error) return res.status(r.status || 400).json({ error: r.error, ...(r.warnings ? { warnings: r.warnings } : {}), ...(r.draft ? { draft: withLint(r.draft) } : {}) });
    res.json({ ...r, ...(r.draft ? { draft: withLint(r.draft) } : {}) });
  } catch (err) { bad(res, err.message, 500); }
};
app.get('/api/admin/ig', requireAdmin, igStudio(async () => ({
  connection: await ig.connection(), drafts: (await ig.listDrafts()).map(withLint),
  postedToday: await ig.postedToday(), dailyCap: ig.dailyCap(), agentKeySet: (process.env.IG_AGENT_KEY || '').length >= 24,
})));
app.post('/api/admin/ig/drafts', requireAdmin, igStudio((req) => ig.addDraft(req.body, { source: 'studio' })));
app.put('/api/admin/ig/drafts/:id', requireAdmin, igStudio((req) => ig.editDraft(req.params.id, req.body, { source: 'studio' })));
app.delete('/api/admin/ig/drafts/:id', requireAdmin, igStudio((req) => ig.removeDraft(req.params.id)));
app.post('/api/admin/ig/drafts/:id/reject', requireAdmin, igStudio((req) => ig.rejectDraft(req.params.id)));
app.post('/api/admin/ig/drafts/:id/approve', requireAdmin, igStudio((req) => ig.approveDraft(req.params.id, { force: req.body?.force === true })));
app.post('/api/admin/ig/drafts/:id/check', requireAdmin, igStudio((req) => ig.checkDraft(req.params.id)));
app.post('/api/admin/ig/token/refresh', requireAdmin, igStudio(() => ig.refreshToken()));

// Once a day (06:00 IST by the schedule in vercel.json) every Moon sign's web check is prepared for everyone.
app.get('/api/cron/horoscopes', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.get('authorization') !== `Bearer ${secret}`) return bad(res, 'Unauthorized', 401);
  if (!aiEnabled() || process.env.DAILY_WEB_REFERENCE === '0') return res.json({ skipped: true });
  try { res.json(await dailyref.refreshRefs(localDateStr(new Date(), 330), webReference, { concurrency: 6 })); } catch (err) { bad(res, err.message, 500); }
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
const LANGS = AI_LANGS;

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

// A daily budget of AI calls per network, kept in shared storage (see lib/ratelimit.js).
const allowAI = async (req, limit) => !(await limited(req, 'ai', limit));

/** Tester mode: the owner's own device, signed in to the Studio, gets everything free. */
function isTester(req) {
  return Boolean(ADMIN_PASSWORD) && adminTokenOk(req.get('x-astaara-admin'));
}
/** True when the paywall is off, the request carries a valid Astaara Pass, or it is the owner testing. */
function isPremium(req) {
  return !pay.paywallEnabled() || isTester(req) || Boolean(pay.verifyToken(req.get('x-astaara-pass'))) || pay.passActive(req.user?.passUntil || 0);
}
/** Signed-in users keep their question credits on the account; others on a device wallet. */
const personaOf = (req) => req.user?.profile?.persona || (accounts.PERSONAS.includes(req.body?.persona) ? req.body.persona : 'astaara');
/** What Astaara remembers about the person asking (profile, today's mood, their people). */
async function aboutOf(req) {
  let saved = [];
  if (req.user) { try { saved = await people.list(req.user.id); } catch { /* storage hiccup: answer without them */ } }
  return aboutFrom(req.body, req.user, saved);
}
const walletOf = (req) => (req.user ? `u_${req.user.id}` : credits.walletFrom(req.get('x-astaara-wallet')));
/** Who an allowance belongs to: the owner testing, a signed-in account, or a Pass without an account. */
const memberKey = (req) => {
  if (isTester(req)) return 'tester';
  if (req.user) return `u_${req.user.id}`;
  const t = pay.verifyToken(req.get('x-astaara-pass'));
  return t ? `p_${t.id}` : null;
};
/** Lifetime members (and the owner testing) get the bigger allowances. */
const isLifetimeMember = (req) => {
  if (isTester(req)) return true;
  const exp = Math.max(pay.verifyToken(req.get('x-astaara-pass'))?.expiresAt || 0, req.user?.passUntil || 0);
  return exp > 0 && pay.isLifetimePass(exp);
};
const askLimit = (req) => (isLifetimeMember(req) ? credits.ASK_MONTHLY_LIFETIME : credits.ASK_MONTHLY);
const monthNow = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7);
const nextMonthFirst = () => { const d = new Date(Date.now() + 330 * 60000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10); };
const freeKeyOf = (req) => (req.user ? crypto.createHash('sha256').update(`acct:${req.user.id}`).digest('hex').slice(0, 24) : String(req.body?.deviceId || req.query?.deviceId || ''));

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
    auth: { google: accounts.loginEnabled() ? accounts.googleClientId() : null },
    pass: { enabled: pay.paywallEnabled(), price: pay.PRICE_PAISE / 100, days: pay.PASS_DAYS, years: Math.round(pay.PASS_DAYS / 365), lifetimePrice: pay.LIFETIME_PRICE_PAISE / 100, provider: pay.provider() },
    ask: { packs: aiEnabled() && pay.provider() === 'uropay' && pay.paywallEnabled(), packPrice: credits.PACK_PRICE_PAISE / 100, packSize: credits.PACK_SIZE, proPackSize: credits.PRO_PACK_SIZE, monthly: credits.ASK_MONTHLY, lifetimeMonthly: credits.ASK_MONTHLY_LIFETIME, freeQuestions: credits.FREE_QUESTIONS },
    gossip: { monthly: credits.GOSSIP_MONTHLY, lifetimeDaily: credits.GOSSIP_DAILY_LIFETIME, packs: aiEnabled() && pay.provider() === 'uropay' && pay.paywallEnabled() ? credits.GOSSIP_PACKS.map((p) => ({ id: p.id, texts: p.texts, price: p.paise / 100 })) : [] },
    people: { freeLimit: people.MAX_FREE_PEOPLE, relations: people.RELATIONS },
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
    if (req.body.ai && premium && aiEnabled()) {
      // The personal reading is written once a day per member (per language, astrologer and mood) and kept for 3 days,
      // so opening the app again, on another phone or another server, never pays for a second one.
      const who = memberKey(req) || `d_${String(req.body.deviceId || req.ip).slice(0, 40)}`;
      const field = `${who}|${lang}|${personaOf(req)}|${String(req.body.mood || '').slice(0, 12)}`;
      const hash = `nar:${reading.date}`; const aad = `${hash}:${field}`;
      const kept = await kvCmd('HGET', hash, field).catch(() => null);
      if (kept) { try { narrative = openRec(JSON.parse(kept), aad)?.t || null; } catch { narrative = null; } }
      if (!narrative && await allowAI(req, 20)) {
        // Today's web check for this Moon sign (prepared once a day for everyone), and what changed since yesterday.
        const reference = process.env.DAILY_WEB_REFERENCE === '0' ? null : await dailyref.getRef(reading.date, p.profile.moonSign);
        const yDate = new Date(now.getTime() - 86400000);
        let changes = []; let yesterdayText = null;
        try { changes = changesSince(reading, dailyReading(p.profile, place, yDate)); } catch { /* the narrative still works without it */ }
        try {
          const yHash = `nar:${localDateStr(yDate, place.tz)}`;
          const yKept = await kvCmd('HGET', yHash, field).catch(() => null);
          if (yKept) yesterdayText = openRec(JSON.parse(yKept), `${yHash}:${field}`)?.t || null;
        } catch { /* no yesterday */ }
        narrative = await narrate(reading, { name: String(req.body.name || '').slice(0, 40), lang, persona: personaOf(req), about: await aboutOf(req), reference, changes, yesterday: yesterdayText });
        if (narrative) {
          await kvCmd('HSET', hash, field, JSON.stringify(sealRec({ t: narrative }, aad))).catch(() => null);
          await kvCmd('EXPIRE', hash, 3 * 86400).catch(() => null);
        }
      }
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

// Birth place and "where you live" search: offline, so a birth place never leaves our server.
app.get('/api/places', async (req, res) => {
  if (await limited(req, 'places', 1500)) return bad(res, 'Too many searches today. Enter your coordinates instead.', 429);
  res.json({ places: searchPlaces(String(req.query.q || '').slice(0, 60), 8) });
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

// Ask Astaara. Who pays for a question, in order: an Astaara Pass (30 a day), a question pack
// (x-astaara-wallet token), or this phone's one free question. A failed answer is refunded.
const askMonthKey = () => `ask:m:${monthNow()}`;
const askMonthUsed = async (who) => Number(await kvCmd('HGET', askMonthKey(), who)) || 0;
/** Takes one of this month's included questions. */
async function askMonthTake(who, limit) {
  const key = askMonthKey();
  const n = Number(await kvCmd('HINCRBY', key, who, 1));
  if (n === 1) await kvCmd('EXPIRE', key, 40 * 86400);
  if (n <= limit) return true;
  await kvCmd('HINCRBY', key, who, -1);
  return false;
}
const askStatus = async (req, wallet) => {
  const member = pay.paywallEnabled() && isPremium(req);
  const who = member ? memberKey(req) : null;
  const limit = askLimit(req);
  const monthLeft = who && who !== 'tester' ? Math.max(0, limit - await askMonthUsed(who)) : null;
  return {
    premium: pay.paywallEnabled() ? isPremium(req) : true,
    credits: await credits.balance(wallet),
    free: await credits.freeLeft(freeKeyOf(req)),
    ...(monthLeft !== null ? { monthLeft, monthTotal: limit, lifetime: isLifetimeMember(req) } : {}),
  };
};
app.get('/api/ask/balance', async (req, res) => {
  const wallet = walletOf(req);
  await settleOpenOrders(req);
  res.json(await askStatus(req, wallet));
});

/**
 * Takes one question from whoever pays for it: the pass, a question pack, or the free question.
 * Sends the 402/429 itself and returns null when nothing can pay.
 */
async function chargeQuestion(req, res) {
  const wallet = walletOf(req);
  const deviceId = freeKeyOf(req);
  let paidWith = null;
  const member = pay.paywallEnabled() && isPremium(req) ? memberKey(req) : null;
  if (isTester(req)) {
    if (!(await allowAI(req, 300))) { bad(res, 'Tester limit: 300 questions a day.', 429); return null; }
    paidWith = 'tester';
  } else if (!pay.paywallEnabled()) {
    // No payments configured (development): open to everyone, with a daily safety limit.
    if (!(await allowAI(req, 60))) { bad(res, 'You have asked 60 questions today: the stars reset at midnight ✨', 429); return null; }
    paidWith = 'pass';
  } else if (isPremium(req)) {
    // Members: this month's included questions first, then any they have bought (those never expire).
    if (member && await askMonthTake(member, askLimit(req))) paidWith = 'month';
    else if (wallet && ((await credits.spend(wallet)) !== null || (await settleOpenOrders(req) && (await credits.spend(wallet)) !== null))) paidWith = 'wallet';
  } else if (wallet && ((await credits.spend(wallet)) !== null || (await settleOpenOrders(req) && (await credits.spend(wallet)) !== null))) {
    paidWith = 'wallet';
  } else if (!(await limited(req, 'ask-free', 3)) && await credits.takeFree(deviceId)) {
    paidWith = 'free';
  }
  if (!paidWith) {
    res.status(402).json({
      error: member
        ? `You have used your ${askLimit(req)} questions for this month. Get ${credits.PRO_PACK_SIZE} more for ₹${credits.PACK_PRICE_PAISE / 100}: they never expire.`
        : `Get ${credits.PACK_SIZE} more questions for ₹${credits.PACK_PRICE_PAISE / 100}, or ask with the Astaara Pass.`,
      needQuestions: true, pro: Boolean(member),
    });
    return null;
  }
  const refund = () => (paidWith === 'wallet' ? credits.refund(wallet) : paidWith === 'free' ? credits.giveBackFree(deviceId) : paidWith === 'month' ? kvCmd('HINCRBY', askMonthKey(), member, -1) : null);
  return { paidWith, refund, wallet };
}

// Language switcher: interface strings in Hindi, Kannada or Tamil, translated once and shared.
app.post('/api/translate', async (req, res) => {
  const lang = String(req.body.lang || '');
  const texts = translate.cleanBatch(req.body.texts);
  if (!translate.UI_LANGS.includes(lang)) return bad(res, 'Unknown language.');
  if (!texts.length) return res.json({ translations: [] });
  // A generous per-IP budget of fresh strings a day keeps this from becoming a free translator.
  if ((await hits(req, 'translate', texts.length)) - texts.length > 4000) return res.json({ translations: texts.map(() => null) });
  res.json({ translations: await translate.translateUi(texts, lang) });
});

app.post('/api/ask', async (req, res) => {
  const question = String(req.body.question || '').trim().slice(0, 800);
  if (question.length < 3) return bad(res, 'Ask a question first.');
  if (!aiEnabled()) return bad(res, 'Ask Astaara is not switched on yet.', 503);
  const p = profileFrom(req.body);
  if (!p) return bad(res, 'Set up your profile first.');
  const charge = await chargeQuestion(req, res);
  if (!charge) return;
  const { paidWith, refund, wallet } = charge;

  const history = (Array.isArray(req.body.history) ? req.body.history : []).slice(-3)
    .map((h) => ({ q: String(h?.q || '').slice(0, 500), a: String(h?.a || '').slice(0, 1500) })).filter((h) => h.q && h.a);
  const lang = LANGS.includes(req.body.lang) ? req.body.lang : 'english';
  try {
    const place = parsePlace(req.body.place);
    const now = new Date();
    const reading = dailyReading(p.profile, place, now);
    reading.tarot = dailyCard(personSeed(req.body), localDateStr(now, place.tz));
    const result = await answerQuestion(question, { reading, chart: p.chart, lang, name: String(req.body.name || '').slice(0, 40), history, persona: personaOf(req), about: await aboutOf(req) });
    if (!result) { await refund(); return bad(res, 'Astaara could not answer right now. Your question was not used. Try again in a moment.', 502); }
    res.json({ ...result, paidWith, ...(await askStatus(req, wallet)) });
  } catch (err) {
    await refund();
    bad(res, err.message);
  }
});

// ---------- The Cosmic Calendar (Muhurta for real decisions) ----------
const hhmm = (isoStr, tz) => { const d = new Date(new Date(isoStr).getTime() + tz * 60000); const h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
function calendarFor(req) {
  const decision = String(req.body.decision || '');
  if (!DECISIONS[decision]) return { error: 'Choose what you are deciding.' };
  const p = profileFrom(req.body);
  if (!p) return { error: 'Set up your profile first.' };
  const place = parsePlace(req.body.place);
  const plannedDate = DATE_RE.test(req.body.plannedDate || '') ? req.body.plannedDate : null;
  const cal = cosmicCalendar(decision, { ...p.profile, chart: p.chart }, { place, plannedDate, days: 45 });
  const local = (d) => d && ({ ...d, best: d.best && { ...d.best, local: `${hhmm(d.best.from, place.tz)} to ${hhmm(d.best.to, place.tz)}` } });
  return { cal: { ...cal, planned: local(cal.planned), best: cal.best.map(local), days: cal.days.map(local) } };
}
app.get('/api/timing/decisions', (_req, res) => res.json(Object.entries(DECISIONS).map(([key, d]) => ({ key, label: d.label, karakas: d.karakas }))));

// Free: the calendar itself — risk index, GO/CAUTION/AVOID per day, best days, ranges to avoid.
// Free members get ONE timing check for good (the decision they pick first; changing the planned
// day on that same decision is still the same check). Pass and Lifetime members check as often as they like.
async function timingCheckAllowed(req) {
  if (isTester(req) || !pay.paywallEnabled() || isPremium(req)) return true;
  const who = freeKeyOf(req);
  const decision = String(req.body?.decision || '');
  if (!who || !decision) return false;
  await kvCmd('HSETNX', 'timing:free', who, decision);
  return (await kvCmd('HGET', 'timing:free', who)) === decision;
}
app.post('/api/timing', async (req, res) => {
  if (await limited(req, 'timing', 300)) return bad(res, 'Too many checks today. The stars need a rest 🌙', 429);
  try {
    const { cal, error } = calendarFor(req);
    if (error) return bad(res, error);
    if (!(await timingCheckAllowed(req))) {
      return res.status(402).json({ error: 'You have used your free timing check. The Astaara Pass gives you as many as you like.', needPass: true });
    }
    res.json(cal);
  } catch (err) { bad(res, err.message); }
});

// Paid: the strict go / no-go brief in the chosen persona's voice — costs one question.
app.post('/api/timing/brief', async (req, res) => {
  if (!aiEnabled()) return bad(res, 'Timing briefs are not switched on yet.', 503);
  let built;
  try { built = calendarFor(req); } catch (err) { return bad(res, err.message); }
  if (built.error) return bad(res, built.error);
  const charge = await chargeQuestion(req, res);
  if (!charge) return;
  const c = built.cal;
  const slim = {
    label: c.label, riskIndexNext14Days: c.riskIndex, rulingPlanet: c.ruler, karakas: c.karakas, dasha: c.dasha,
    plannedDate: c.planned && { date: c.planned.date, verdict: c.planned.verdict, risk: c.planned.risk, reasons: c.planned.reasons.map((r) => r.text), bestTime: c.planned.best?.local },
    bestDays: c.best.map((d) => ({ date: d.date, weekday: d.weekday, risk: d.risk, bestTime: d.best?.local, why: d.best?.why, reasons: d.reasons.filter((r) => r.impact > 0).map((r) => r.text).slice(0, 2) })),
    avoid: c.avoid,
  };
  try {
    const brief = await timingBrief(slim, { question: String(req.body.question || '').slice(0, 400), name: String(req.body.name || '').slice(0, 40), lang: LANGS.includes(req.body.lang) ? req.body.lang : 'english', persona: personaOf(req), about: await aboutOf(req) });
    if (!brief) { await charge.refund(); return bad(res, 'Astaara could not write your brief right now. Your question was not used. Try again in a moment.', 502); }
    res.json({ ...brief, paidWith: charge.paidWith, ...(await askStatus(req, charge.wallet)) });
  } catch (err) { await charge.refund(); bad(res, err.message); }
});

// ---------- The premium birth chart (Astaara Pass) ----------
// Navamsa, soul planet, yogas, planet strength and all twelve houses. Free users get the real
// counts (how many yogas, how many rare) but not what they are.
app.post('/api/chart/premium', (req, res) => {
  const birth = parseBirth(req.body);
  if (!birth) return bad(res, 'Add your birth date, time and place first.');
  try {
    const full = premiumChart(birthChart(birth));
    res.json(isPremium(req) ? full : premiumTeaser(full));
  } catch (err) { bad(res, err.message); }
});

// ---------- Your 2027: a year forecast for each Moon sign ----------
app.get('/api/year/:sign', (req, res) => {
  const sign = Number(req.params.sign);
  if (!Number.isInteger(sign) || sign < 0 || sign > 11) return bad(res, 'Choose a sign.');
  const f = yearForecast(sign, 2027);
  res.json(isPremium(req) ? f : yearTeaser(f));
});

// ---------- The Secret: 90 affirmations and the 21-day 3·6·9 ritual (Astaara Pass) ----------
// The affirmations are only ever sent to pass holders; everyone else gets one sample per topic.
app.get('/api/secret', (req, res) => {
  const premium = isPremium(req);
  res.json({ premium, topics: secretFor(premium) });
});

// ---------- Will we reunite? (the "will my ex come back" reading) ----------
function reunionInputs(body) {
  const clean = (x) => x && ({ ...x, name: String(x.name || '').trim().slice(0, 40) || undefined });
  const me = personFrom(clean(body.me));
  const them = personFrom(clean(body.them));
  if (!me || !them) return null;
  const chart = body.me?.date ? birthChart({ date: body.me.date, time: body.me.time || '12:00', tz: Number(body.me.tz) || 330, timeKnown: Boolean(body.me.timeKnown) }) : null;
  const pick = (v, ok) => (ok.includes(v) ? v : undefined);
  const context = {
    apartFor: pick(body.context?.apartFor, ['under a month', '1 to 6 months', '6 to 12 months', 'over a year']),
    endedBy: pick(body.context?.endedBy, ['me', 'them', 'both of us', 'not sure']),
    note: String(body.context?.note || '').trim().slice(0, 300) || undefined,
  };
  return { me, them, chart, context, exName: String(body.them?.name || '').trim().slice(0, 40), name: String(body.me?.name || body.name || '').trim().slice(0, 40) };
}

// Free: the compatibility, today's relationship sky and the coming windows.
app.post('/api/reunite', async (req, res) => {
  if (await limited(req, 'reunite', 200)) return bad(res, 'Too many readings today. The stars need a rest 🌙', 429);
  const inp = reunionInputs(req.body);
  if (!inp) return bad(res, 'Add a birth date (or Rashi and star) for both of you.');
  try { res.json({ ...reunionReading(inp.me, inp.them, { chart: inp.chart }), aiEnabled: aiEnabled() }); } catch (err) { bad(res, err.message); }
});

// Paid: Astaara's full, honest reading — costs one question (the free question works too).
app.post('/api/reunite/reading', async (req, res) => {
  if (!aiEnabled()) return bad(res, 'Full readings are not switched on yet.', 503);
  const inp = reunionInputs(req.body);
  if (!inp) return bad(res, 'Add a birth date (or Rashi and star) for both of you.');
  const charge = await chargeQuestion(req, res);
  if (!charge) return;
  try {
    const data = reunionReading(inp.me, inp.them, { chart: inp.chart });
    const lang = LANGS.includes(req.body.lang) ? req.body.lang : 'english';
    const story = await reunionStory({ ...data, match: { total: data.match.total, verdict: data.match.verdict.label, kootas: data.match.kootas.map((k) => [k.name, k.score, k.max]), doshas: data.match.doshas } },
      { name: inp.name, exName: inp.exName, lang, context: inp.context, persona: personaOf(req), about: await aboutOf(req) });
    if (!story) { await charge.refund(); return bad(res, 'Astaara could not write your reading right now. Your question was not used. Try again in a moment.', 502); }
    res.json({ ...story, paidWith: charge.paidWith, ...(await askStatus(req, charge.wallet)) });
  } catch (err) {
    await charge.refund();
    bad(res, err.message);
  }
});

// ---------- Accounts: Sign in with Google ----------
/** Gives a signed-in user the pass (extending, never shortening). */
async function attachPass(userId, pass) {
  const user = userId && await accounts.getUser(userId);
  if (user && pass) await accounts.saveUser({ ...user, passUntil: Math.max(user.passUntil || 0, pass.expiresAt) });
}

app.post('/api/auth/google', async (req, res) => {
  if (!accounts.loginEnabled()) return bad(res, 'Google sign-in is not set up on this server yet.', 503);
  if (await limited(req, 'login', 60)) return bad(res, 'Too many sign-in attempts. Please try again later.', 429);
  let claims;
  try { claims = await accounts.verifyGoogleToken(req.body?.credential); } catch (err) { return bad(res, `Google sign-in failed: ${err.message}`, 401); }
  const { user: u, isNew } = await accounts.upsertGoogleUser(claims);
  let user = u;
  // Bring along anything bought on this phone before signing in.
  const pass = pay.verifyToken(req.body?.passToken);
  if (pass) user = { ...user, passUntil: Math.max(user.passUntil || 0, pass.expiresAt) };
  const oldWallet = credits.walletFrom(req.body?.walletToken);
  if (oldWallet && Number(await kvCmd('HSETNX', 'ask:merged', oldWallet, user.id)) === 1) {
    const n = await credits.balance(oldWallet);
    if (n > 0) { await kvCmd('HINCRBY', 'ask:credits', `u_${user.id}`, n); await kvCmd('HINCRBY', 'ask:credits', oldWallet, -n); }
  }
  if (pass) await accounts.saveUser(user);
  res.json({ session: accounts.issueSession(user.id), user: accounts.publicUser(user), isNew });
});

app.get('/api/me', async (req, res) => {
  if (!req.user) return bad(res, 'Please sign in again.', 401);
  res.json({ user: accounts.publicUser(req.user), ...(await askStatus(req, walletOf(req))) });
});

app.put('/api/me/profile', async (req, res) => {
  if (!req.user) return bad(res, 'Please sign in again.', 401);
  const { profile, error } = accounts.cleanProfile(req.body?.profile);
  if (error) return bad(res, error);
  const user = { ...req.user, profile, persona: profile.persona };
  await accounts.saveUser(user);
  res.json({ user: accounts.publicUser(user) });
});

app.put('/api/me/persona', async (req, res) => {
  if (!req.user?.profile) return bad(res, 'Please sign in again.', 401);
  const persona = accounts.PERSONAS.includes(req.body?.persona) ? req.body.persona : null;
  if (!persona) return bad(res, 'Unknown persona.');
  const user = { ...req.user, persona, profile: { ...req.user.profile, persona } };
  await accounts.saveUser(user);
  res.json({ user: accounts.publicUser(user) });
});

// Deletes the account and everything saved with it (profile and People Vault).
app.delete('/api/me', async (req, res) => {
  if (!req.user) return bad(res, 'Please sign in again.', 401);
  await kvCmd('HDEL', 'users', req.user.id);
  await kvCmd('DEL', `people:${req.user.id}`);
  res.json({ ok: true });
});

// A copy of everything Astaara stores about the signed-in person (their right to access their data).
// The Gossip chat and the daily mood live only on their phone, so they are not here.
app.get('/api/me/export', async (req, res) => {
  if (!req.user) return bad(res, 'Please sign in again.', 401);
  if (await limited(req, 'export', 10)) return bad(res, 'Too many downloads today. Please try again tomorrow.', 429);
  const u = req.user;
  const saved = await people.list(u.id);
  res.set('Content-Disposition', 'attachment; filename="astaara-my-data.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    about: 'Everything Astaara stores about you on our servers. Your Gossip chat and daily mood are kept only on your phone, so they are not part of this file.',
    account: { id: u.id, email: u.email || null, name: u.googleName || null, picture: u.picture || null, persona: u.persona || null,
      createdAt: u.createdAt || null, lastLoginAt: u.lastLoginAt || null, passUntil: u.passUntil || null },
    profile: u.profile || null,
    people: saved,
  });
});

// ---------- The People Vault (saved people + synastry chat) ----------
// Needs a signed-in account. Free accounts keep MAX_FREE_PEOPLE people; the Astaara Pass
// unlocks unlimited people. Chat screenshots are sent straight to Claude and never stored.
const hasPass = (req) => !pay.paywallEnabled() || isPremium(req);
const needAccount = (req, res) => { if (req.user) return false; bad(res, 'Sign in to use your People Vault.', 401); return true; };
const passLimit = () => res402(`Free accounts keep ${people.MAX_FREE_PEOPLE} ${people.MAX_FREE_PEOPLE === 1 ? 'person' : 'people'}. The Astaara Pass unlocks unlimited people and dynamic readings for everyone in your life.`);
const res402 = (error) => ({ status: 402, body: { error, needPass: true } });
/** Free accounts can only use their first N people (by when they were added). */
async function personFor(req, res) {
  const list = await people.list(req.user.id);
  const i = list.findIndex((p) => p.id === req.params.id);
  if (i < 0) { bad(res, 'That person is not in your vault any more.', 404); return null; }
  if (i >= people.MAX_FREE_PEOPLE && !hasPass(req)) { const r = passLimit(); res.status(r.status).json(r.body); return null; }
  return list[i];
}
const meInputOf = (body) => (body.birth?.date ? { date: body.birth.date, time: body.birth.time, timeKnown: body.birth.timeKnown, tz: body.birth.tz } : { moonSign: body.moonSign, nakshatra: body.nakshatra });

app.get('/api/people', async (req, res) => {
  if (needAccount(req, res)) return;
  res.json({ people: await people.list(req.user.id), limit: hasPass(req) ? null : people.MAX_FREE_PEOPLE, relations: people.RELATIONS });
});

app.post('/api/people', async (req, res) => {
  if (needAccount(req, res)) return;
  const { person, error } = people.cleanPerson(req.body?.person);
  if (error) return bad(res, error);
  if (!hasPass(req) && (await people.count(req.user.id)) >= people.MAX_FREE_PEOPLE) { const r = passLimit(); return res.status(r.status).json(r.body); }
  try { res.json({ person: await people.save(req.user.id, person) }); } catch (err) { bad(res, err.message); }
});

app.put('/api/people/:id', async (req, res) => {
  if (needAccount(req, res)) return;
  if (!(await people.get(req.user.id, req.params.id))) return bad(res, 'That person is not in your vault any more.', 404);
  const { person, error } = people.cleanPerson(req.body?.person, req.params.id);
  if (error) return bad(res, error);
  res.json({ person: await people.save(req.user.id, person) });
});

app.delete('/api/people/:id', async (req, res) => {
  if (needAccount(req, res)) return;
  await people.remove(req.user.id, req.params.id);
  res.json({ ok: true });
});

// Free: one line per saved person for today (birthdays, tender days, open days) for the Today screen.
app.post('/api/people/pulse', async (req, res) => {
  if (!req.user) return res.json({ pulse: [] });
  try {
    const list = await people.list(req.user.id);
    const usable = hasPass(req) ? list : list.slice(0, people.MAX_FREE_PEOPLE);
    const place = parsePlace(req.body.place);
    const today = localDateStr(new Date(), place.tz);
    res.json({ pulse: peoplePulse(meInputOf(req.body), usable, { place, today }) });
  } catch (err) { bad(res, err.message); }
});

// Free: compatibility plus both skies on a chosen day.
app.post('/api/people/:id/snapshot', async (req, res) => {
  if (needAccount(req, res)) return;
  const person = await personFor(req, res);
  if (!person) return;
  try {
    const date = DATE_RE.test(req.body.date || '') ? req.body.date : null;
    res.json(people.snapshot(meInputOf(req.body), person, { place: parsePlace(req.body.place), date }));
  } catch (err) { bad(res, err.message); }
});

// Paid: ask about this person ("Why did he withdraw yesterday?"), optionally with a chat screenshot.
const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
app.post('/api/people/:id/ask', async (req, res) => {
  if (needAccount(req, res)) return;
  if (!aiEnabled()) return bad(res, 'Readings about your people are not switched on yet.', 503);
  const question = String(req.body.question || '').trim().slice(0, 600);
  if (question.length < 3) return bad(res, 'Ask a question first.');
  let image = null;
  if (req.body.image) {
    const m = IMAGE_RE.exec(String(req.body.image));
    if (!m || m[2].length > 3_500_000) return bad(res, 'That screenshot could not be read. Try a smaller one.');
    image = { mediaType: `image/${m[1]}`, data: m[2] };
  }
  const person = await personFor(req, res);
  if (!person) return;
  let snap;
  try { snap = people.snapshot(meInputOf(req.body), person, { place: parsePlace(req.body.place), date: DATE_RE.test(req.body.date || '') ? req.body.date : null }); }
  catch (err) { return bad(res, err.message); }
  const charge = await chargeQuestion(req, res);
  if (!charge) return;
  const history = (Array.isArray(req.body.history) ? req.body.history : []).slice(-3)
    .map((h) => ({ q: String(h?.q || '').slice(0, 500), a: String(h?.a || '').slice(0, 1500) })).filter((h) => h.q && h.a);
  try {
    const result = await synastryAnswer(question, {
      snapshot: { ...snap, bond: { ...snap.bond, kootas: snap.bond.kootas.map((k) => [k.name, k.score, k.max, k.detail]) } },
      myChart: people.chartSummary(req.body.birth), theirChart: people.chartSummary(person), notes: person.notes,
      image, history, lang: LANGS.includes(req.body.lang) ? req.body.lang : 'english', name: String(req.body.name || '').slice(0, 40), persona: personaOf(req), about: await aboutOf(req),
    });
    if (!result) { await charge.refund(); return bad(res, 'Astaara could not answer right now. Your question was not used. Try again in a moment.', 502); }
    res.json({ ...result, paidWith: charge.paidWith, ...(await askStatus(req, charge.wallet)) });
  } catch (err) { await charge.refund(); bad(res, err.message); }
});

// Shiva chat (Astaara Pass only), on the cheapest model. One shared pool of messages for every deity: each member gets
// GOSSIP_MONTHLY messages a month (Lifetime: GOSSIP_DAILY_LIFETIME a day, India time). More come in packs (100, 200 or 400)
// that never expire and are used after the included ones. Counted per account (or Pass) in "gossip:<month>" and
// "gossip:credits" (the keys keep their old names so nothing already bought is lost).
const GOSSIP_LIMIT = (lifetime) => (lifetime ? credits.GOSSIP_DAILY_LIFETIME : credits.GOSSIP_MONTHLY);
const dayNow = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const nextDay = () => new Date(Date.now() + 330 * 60000 + 86400000).toISOString().slice(0, 10);
/** The counter a member's included texts come out of: today for Lifetime, this month for the Pass. */
const gossipKey = (lifetime) => (lifetime ? `gossip:d:${dayNow()}` : `gossip:${monthNow()}`);
const gossipBought = async (who) => Math.max(0, Number(await kvCmd('HGET', 'gossip:credits', who)) || 0);
/** Takes one text: the included ones first, then a bought one. Returns { src } on success or { stop: true }. */
async function gossipTake(who, lifetime) {
  if (who === 'tester') return { src: 'tester' };
  const key = gossipKey(lifetime);
  const n = Number(await kvCmd('HINCRBY', key, who, 1));
  if (n === 1) await kvCmd('EXPIRE', key, (lifetime ? 3 : 40) * 86400);
  if (n <= GOSSIP_LIMIT(lifetime)) return { src: 'included', key };
  await kvCmd('HINCRBY', key, who, -1);
  if (Number(await kvCmd('HINCRBY', 'gossip:credits', who, -1)) >= 0) return { src: 'bought' };
  await kvCmd('HINCRBY', 'gossip:credits', who, 1);
  return { stop: true };
}
const gossipGiveBack = async (who, taken) => {
  if (taken?.src === 'included') await kvCmd('HINCRBY', taken.key, who, -1);
  else if (taken?.src === 'bought') await kvCmd('HINCRBY', 'gossip:credits', who, 1);
};
async function gossipState(who, lifetime) {
  const total = GOSSIP_LIMIT(lifetime);
  if (who === 'tester') return { included: total, bought: 0, left: total };
  if (!who) return { included: 0, bought: 0, left: 0 };
  const included = Math.max(0, total - (Number(await kvCmd('HGET', gossipKey(lifetime), who)) || 0));
  const bought = await gossipBought(who);
  return { included, bought, left: included + bought };
}
const gossipInfo = async (who, lifetime) => ({
  ...(await gossipState(who, lifetime)), total: GOSSIP_LIMIT(lifetime), period: lifetime ? 'day' : 'month', lifetime,
  resets: lifetime ? nextDay() : nextMonthFirst(), packs: credits.GOSSIP_PACKS.map((p) => ({ id: p.id, texts: p.texts, price: p.paise / 100 })),
});
app.get('/api/shiva/status', async (req, res) => {
  const premium = isPremium(req);
  if (premium) await settleOpenOrders(req);
  res.json({ premium, ...(premium ? await gossipInfo(memberKey(req), isLifetimeMember(req)) : { left: 0, included: 0, bought: 0, total: GOSSIP_LIMIT(false), period: 'month', resets: nextMonthFirst(), packs: [] }) });
});
// Stronger replies (Sonnet): the first reply of a conversation and any long, heartfelt message, up to SHIVA_DEEP_MONTHLY
// a month per member (default 15; 0 turns it off). Everything else, and everything after the limit, uses the cheapest model.
const DEEP_MONTHLY = process.env.SHIVA_DEEP_MONTHLY === undefined || process.env.SHIVA_DEEP_MONTHLY === '' ? 15 : Math.max(0, Number(process.env.SHIVA_DEEP_MONTHLY) || 0);
const DEEP_MIN_CHARS = 140;
const deepKey = () => `shiva:deep:${monthNow()}`;
async function deepTake(who) {
  if (who === 'tester') return true;
  if (!DEEP_MONTHLY) return false;
  const key = deepKey();
  const n = Number(await kvCmd('HINCRBY', key, who, 1));
  if (n === 1) await kvCmd('EXPIRE', key, 40 * 86400);
  if (n <= DEEP_MONTHLY) return true;
  await kvCmd('HINCRBY', key, who, -1);
  return false;
}
// A message about ending one's life or self-harm always gets the helpline, even if the AI forgot it.
const CRISIS_RE = /(kill myself|end my life|want to die|wanna die|don'?t want to (live|be here)|do not want to live|suicid|hurt myself|self[- ]?harm|no reason to live|better off (dead|without me)|मरना चाहत|आत्महत्या|जीना नहीं|जीने का मन नहीं|ಸಾಯ(ಬೇಕು|ಲು)|ಆತ್ಮಹತ್ಯೆ|ಬದುಕ(ಲು)? ಇಷ್ಟವಿಲ್ಲ|சாக(ணும்|வேண்டும்)|தற்கொலை|வாழ பிடிக்கவில்லை|marna chah|jeena nahi|jeene ka mann nahi|maroon|saayabeku|saaganum)/i;
const CRISIS_LINE = 'If you are thinking of ending your life, please talk to someone right now. Tele-MANAS 14416 is free, open 24 hours, in many languages. If you are in danger right now, call 112.';
app.post('/api/shiva', async (req, res) => {
  if (!aiEnabled()) return bad(res, 'Shiva is not switched on yet.', 503);
  if (!isPremium(req)) return res.status(402).json({ error: 'Connecting with Shiva is part of the Astaara Pass.', needPass: true });
  if (await limited(req, 'shiva', 1500)) return bad(res, 'That is a lot of messages for one day. Rest now, and come back tomorrow.', 429);
  const text = String(req.body.text || '').trim().slice(0, 700);
  if (!text) return bad(res, 'Write something first.');
  // Counted per account, or per Pass when there is no account.
  const who = memberKey(req) || `d_${String(req.body.deviceId || req.ip).slice(0, 40)}`;
  const lifetime = isLifetimeMember(req);
  let taken = await gossipTake(who, lifetime);
  if (taken.stop && (await settleOpenOrders(req))) taken = await gossipTake(who, lifetime); // a pack approved in UroPay a moment ago
  if (taken.stop) {
    return res.status(429).json({ error: `You have used your ${GOSSIP_LIMIT(lifetime)} messages for ${lifetime ? 'today' : 'this month'}. Get more any time: they never expire.`, needTexts: true, ...(await gossipInfo(who, lifetime)) });
  }
  const history = (Array.isArray(req.body.history) ? req.body.history : []).slice(-8)
    .map((h) => ({ r: h?.r === 'me' ? 'me' : 'her', t: String(h?.t || '').slice(0, 600) })).filter((h) => h.t);
  const wantsDeep = !history.some((h) => h.r === 'me') || text.length >= DEEP_MIN_CHARS;
  const deep = wantsDeep && (await deepTake(who));
  const giveBackDeep = async () => { if (deep && who !== 'tester') await kvCmd('HINCRBY', deepKey(), who, -1); };
  try {
    let reply = await shivaChat(text, { history, name: String(req.body.name || '').slice(0, 40), deep });
    if (!reply) { await gossipGiveBack(who, taken); await giveBackDeep(); return bad(res, 'Shiva could not reply just now. That message was not counted. Try again in a moment.', 502); }
    if (CRISIS_RE.test(text) && !/14416/.test(reply)) reply = `${reply}\n\n${CRISIS_LINE}`;
    res.json({ reply, ...(await gossipInfo(who, lifetime)) });
  } catch (err) { await gossipGiveBack(who, taken); await giveBackDeep(); bad(res, err.message); }
});

// Chat Reader (Astaara Pass only): is it love, or a gossip partner? Screenshots are read once and never stored.
app.post('/api/chatread', async (req, res) => {
  if (!aiEnabled()) return bad(res, 'The Chat Reader is not switched on yet.', 503);
  if (!isPremium(req)) {
    return res.status(402).json({ error: 'The Chat Reader is part of the Astaara Pass.', needPass: true });
  }
  const list = (Array.isArray(req.body.images) ? req.body.images : []).slice(0, 3);
  if (!list.length) return bad(res, 'Add a screenshot of the chat first.');
  const images = [];
  for (const raw of list) {
    const m = IMAGE_RE.exec(String(raw));
    if (!m || m[2].length > 1_600_000) return bad(res, 'One screenshot could not be read. Try a smaller one.');
    images.push({ mediaType: `image/${m[1]}`, data: m[2] });
  }
  const charge = await chargeQuestion(req, res);
  if (!charge) return;
  try {
    const result = await chatRead(images, {
      them: String(req.body.them || '').trim().slice(0, 40), relation: String(req.body.relation || '').slice(0, 30),
      note: String(req.body.note || '').trim().slice(0, 400), lang: LANGS.includes(req.body.lang) ? req.body.lang : 'english',
      name: String(req.body.name || '').slice(0, 40), persona: personaOf(req), about: await aboutOf(req),
    });
    if (!result) { await charge.refund(); return bad(res, 'Astaara could not read that chat right now. Nothing was used. Try again in a moment.', 502); }
    res.json({ ...result, paidWith: charge.paidWith, ...(await askStatus(req, charge.wallet)) });
  } catch (err) { await charge.refund(); bad(res, err.message); }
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

// Wrong Studio passwords are counted per network per day in shared storage, so the limit holds
// across every server instance: 10 wrong guesses and that network is locked out until tomorrow.
const ADMIN_FAIL_LIMIT = 10;
const failKey = (req) => crypto.createHash('sha256').update(`admin-fail:${req.ip}`).digest('hex').slice(0, 24);
app.post('/api/admin/login', async (req, res) => {
  if (!ADMIN_PASSWORD) return bad(res, 'Set ADMIN_PASSWORD on the server to enable the Studio.', 503);
  const day = new Date().toISOString().slice(0, 10);
  const fails = Number(await kvCmd('HGET', `lim:admin:${day}`, failKey(req))) || 0;
  if (fails >= ADMIN_FAIL_LIMIT) return bad(res, 'Too many wrong passwords from this network. Try again tomorrow.', 429);
  const given = Buffer.from(String(req.body.password || ''));
  const want = Buffer.from(ADMIN_PASSWORD);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    await kvCmd('HINCRBY', `lim:admin:${day}`, failKey(req), 1);
    await kvCmd('EXPIRE', `lim:admin:${day}`, 2 * 86400);
    return bad(res, 'Wrong password.', 401);
  }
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

/** Marks a UPI order paid and delivers it, exactly once: a pass, or a question pack. */
async function completeUpiOrder(order) {
  const stored = (await kvGet('upi:orders', order.uroPayOrderId)) || order;
  // The pass is filed under one key for good, so delivering again (webhook, phone, Studio,
  // restore) always finds the same pass and never makes a second one.
  const passKey = stored.passKey || (stored.status === 'COMPLETED' ? stored.utr || stored.uroPayOrderId : order.uroPayOrderId);
  const utr = order.utr || stored.utr || null;
  // Remember the UTR, so the customer can restore with it on any phone.
  if (utr) await kvCmd('HSETNX', 'upi:utr', utr, order.uroPayOrderId);
  const done = { ...stored, ...order, utr, passKey, status: 'COMPLETED', completedAt: stored.completedAt || order.completedAt || Date.now() };
  if (order.product === 'questions') {
    const balance = await credits.creditOrder(order.walletId, order.uroPayOrderId, order.packSize || credits.PACK_SIZE);
    await kvSet('upi:orders', order.uroPayOrderId, done);
    await unindexOpen(order);
    await usage.recordRevenue(order.uroPayOrderId, 'questions', order.amountPaise || credits.PACK_PRICE_PAISE);
    return { questions: true, walletToken: credits.walletToken(order.walletId), credits: balance };
  }
  if (String(order.product).startsWith('gossip')) {
    // Gossip texts go to the member's own balance, exactly once per paid order. They never expire.
    if (Number(await kvCmd('HSETNX', 'gossip:credited', order.uroPayOrderId, order.gossipWho)) === 1) await kvCmd('HINCRBY', 'gossip:credits', order.gossipWho, order.texts);
    await kvSet('upi:orders', order.uroPayOrderId, done);
    await unindexOpen(order);
    await usage.recordRevenue(order.uroPayOrderId, order.product, order.amountPaise);
    return { gossip: true, texts: order.texts, bought: Math.max(0, Number(await kvCmd('HGET', 'gossip:credits', order.gossipWho)) || 0) };
  }
  const pass = await pay.recordPass({ orderId: order.uroPayOrderId, paymentId: passKey, email: order.email, contact: null, purchasedAt: order.createdAt || Date.now(), tier: order.product === 'lifetime' ? 'lifetime' : 'pass' });
  await kvSet('upi:orders', order.uroPayOrderId, { ...done, passId: pass.id });
  await usage.recordRevenue(order.uroPayOrderId, order.product === 'lifetime' ? 'lifetime' : 'pass', order.amountPaise || (order.product === 'lifetime' ? pay.LIFETIME_PRICE_PAISE : pay.PRICE_PAISE));
  await attachPass(order.userId, pass);
  return { pass };
}
// ---- Order indexes: no request ever loads every order ----
//   upi:open:<wallet or member>  hash  open question / Gossip orders of that person (expires after 8 days)
//   upi:mail:<hash of email>     hash  that email's orders, for restoring a payment (expires after 31 days)
//   upi:day:<YYYY-MM-DD>         hash  every order made that day, for the Studio list
// Orders made before these existed are still found while there are only a few hundred orders in total.
const LEGACY_ORDER_SCAN_MAX = Number(process.env.LEGACY_ORDER_SCAN_MAX ?? 300);
let legacyScan = { at: 0, ok: true };
async function legacyScanOk() {
  if (LEGACY_ORDER_SCAN_MAX <= 0) return false;
  if (Date.now() - legacyScan.at > 600000) legacyScan = { at: Date.now(), ok: Number(await kvCmd('HLEN', 'upi:orders')) <= LEGACY_ORDER_SCAN_MAX };
  return legacyScan.ok;
}
const mailKey = (email) => crypto.createHash('sha256').update(String(email || '').toLowerCase()).digest('hex').slice(0, 24);
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const ownerKeys = (o) => [...new Set([o.product === 'questions' ? o.walletId : null, String(o.product).startsWith('gossip') ? o.gossipWho : null].filter(Boolean))];
async function indexOrder(o) {
  try {
    const id = o.uroPayOrderId; const t = String(o.createdAt);
    await kvCmd('HSET', `upi:day:${dayOf(o.createdAt)}`, id, t);
    await kvCmd('HSET', `upi:mail:${mailKey(o.email)}`, id, t); await kvCmd('EXPIRE', `upi:mail:${mailKey(o.email)}`, 31 * 86400);
    for (const k of ownerKeys(o)) { await kvCmd('HSET', `upi:open:${k}`, id, t); await kvCmd('EXPIRE', `upi:open:${k}`, 8 * 86400); }
  } catch (err) { console.error('order index:', err.message); }
}
const unindexOpen = (o) => Promise.all(ownerKeys(o).map((k) => kvCmd('HDEL', `upi:open:${k}`, o.uroPayOrderId))).catch(() => null);
/** The orders listed in an index hash, newest first, loaded one by one (never the whole table). */
async function ordersFromIndex(hash, max = 6) {
  const entries = Object.entries(kvObject(await kvCmd('HGETALL', hash))).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, max);
  const out = [];
  for (const [id] of entries) { const o = await kvGet('upi:orders', id); if (o) out.push(o); }
  return out;
}
const UPI_OPEN = (o) => o.status !== 'COMPLETED' && o.status !== 'FAILED' && o.status !== 'CANCELLED';
/** Asks UroPay about one open order (at most every 8 seconds) and delivers it if it is paid. */
async function refreshUpiOrder(order) {
  if (!UPI_OPEN(order) || Date.now() - (order.checkedAt || 0) < 8000) return order;
  try {
    const status = await uropay.orderStatus(order.uroPayOrderId);
    if (status === 'COMPLETED') { await completeUpiOrder(order); return { ...order, status: 'COMPLETED' }; }
    const next = { ...order, status: status || order.status, checkedAt: Date.now() };
    await kvSet('upi:orders', order.uroPayOrderId, next);
    if (!UPI_OPEN(next)) await unindexOpen(next);
    return next;
  } catch (err) { console.error('uropay status failed:', err.message); return order; }
}
/**
 * A paid order can be approved in UroPay long after the phone stopped waiting. Before telling
 * someone to pay, settle their own open question packs from the last 7 days.
 * Returns true if something was delivered.
 */
async function settleOpenOrders(req) {
  if (pay.provider() !== 'uropay') return false;
  const wallet = walletOf(req); const who = memberKey(req);
  if (!wallet && !who) return false;
  const found = new Map();
  for (const k of new Set([wallet, who].filter(Boolean))) for (const o of await ordersFromIndex(`upi:open:${k}`)) found.set(o.uroPayOrderId, o);
  if (await legacyScanOk()) for (const o of await kvAll('upi:orders')) if (!found.has(o.uroPayOrderId)) found.set(o.uroPayOrderId, o);
  const mine = [...found.values()].filter((o) => UPI_OPEN(o) && Date.now() - o.createdAt < 7 * 86400000 && (
    (o.product === 'questions' && wallet && (o.walletId === wallet || (req.user && o.userId === req.user.id)))
    || (String(o.product).startsWith('gossip') && who && o.gossipWho === who))).slice(-3);
  let got = false;
  for (const o of mine) if ((await refreshUpiOrder(o)).status === 'COMPLETED') got = true;
  return got;
}
/** What the phone needs after a completed order. */
const deliveredBody = (order, got) => (got.gossip
  ? { status: 'COMPLETED', product: 'gossip', texts: got.texts, bought: got.bought, paymentId: order.utr || order.uroPayOrderId }
  : got.questions
  ? { status: 'COMPLETED', product: 'questions', walletToken: got.walletToken, credits: got.credits, paymentId: order.utr || order.uroPayOrderId }
  : { status: 'COMPLETED', product: 'pass', token: pay.issueToken(got.pass), expiresAt: got.pass.expiresAt, paymentId: order.utr || order.uroPayOrderId });

app.post('/api/pass/upi/order', async (req, res) => {
  if (pay.provider() !== 'uropay' || !pay.paywallEnabled()) return bad(res, 'UPI payments are not set up on this server.', 503);
  if (await limited(req, 'upi-order', 20)) return bad(res, 'Too many attempts today. Please try again tomorrow.', 429);
  const email = String(req.body.email || req.user?.email || '').trim().toLowerCase();
  const name = String(req.body.name || req.user?.profile?.name || '').trim().slice(0, 60) || 'Astaara friend';
  if (!EMAIL_RE.test(email)) return bad(res, 'Enter a valid email: your receipt and restore option use it.');
  const gossipPack = credits.GOSSIP_PACKS.find((p) => p.id === req.body.product);
  const product = gossipPack ? gossipPack.id : req.body.product === 'questions' ? 'questions' : req.body.product === 'lifetime' ? 'lifetime' : 'pass';
  if (gossipPack) {
    if (!isPremium(req)) return res.status(402).json({ error: 'Gossip texts are for Astaara Pass members.', needPass: true });
    const who = memberKey(req);
    if (!who || who === 'tester') return bad(res, 'Sign in, or restore your Pass, to buy Gossip texts.');
  }
  // Pass members get bigger question packs for the same price.
  const packSize = product === 'questions' ? (pay.paywallEnabled() && isPremium(req) ? credits.PRO_PACK_SIZE : credits.PACK_SIZE) : null;
  const amountPaise = gossipPack ? gossipPack.paise : product === 'questions' ? credits.PACK_PRICE_PAISE : product === 'lifetime' ? pay.LIFETIME_PRICE_PAISE : pay.PRICE_PAISE;
  // Question packs top up the phone's existing wallet if it has one.
  const walletId = product === 'questions' ? (req.user ? `u_${req.user.id}` : credits.walletFrom(req.body.walletToken) || credits.newWalletId()) : null;
  const merchantOrderId = `AST${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const label = gossipPack ? `Astaara ${gossipPack.texts} Gossip texts` : product === 'questions' ? `Astaara ${packSize} questions` : product === 'lifetime' ? 'Astaara Lifetime' : 'Astaara Pass';
  try {
    const o = await uropay.createOrder({ merchantOrderId, amountPaise, customerName: name, customerEmail: email, transactionNote: `${label} ${merchantOrderId}` });
    const record = { uroPayOrderId: o.uroPayOrderId, merchantOrderId, email, name, product, amountPaise, packSize, texts: gossipPack?.texts || null, gossipWho: gossipPack ? memberKey(req) : null, walletId, userId: req.user?.id || null, status: 'CREATED', createdAt: Date.now() };
    await kvSet('upi:orders', o.uroPayOrderId, record);
    await indexOrder(record);
    res.json({ orderId: o.uroPayOrderId, claim: claimFor(o.uroPayOrderId), upiString: o.upiString, qrCode: o.qrCode, amount: o.amountInRupees, product, packSize, texts: gossipPack?.texts || null });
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
  if (order.status !== 'COMPLETED') return res.json({ status: order.status, product: order.product || 'pass' });
  res.json(deliveredBody(order, await completeUpiOrder(order)));
});

// UroPay webhook: set this URL in the UroPay dashboard → Webhooks: https://<your-domain>/api/pass/upi/webhook
app.post('/api/pass/upi/webhook', async (req, res) => {
  const body = req.body || {};
  if (!uropay.verifyWebhook(body, req.get('x-uropay-signature'))) return res.status(401).json({ error: 'Invalid signature' });
  const orderId = body.uroPayOrderId;
  const order = orderId && await kvGet('upi:orders', orderId);
  if (order) {
    const utr = order.utr || body.submittedUTR || body.referenceNumber || null;
    const smsMatches = body.event === 'companion.sms.data' && Math.round(Number(body.amount) * 100) === (order.amountPaise || pay.PRICE_PAISE);
    if (body.orderStatus === 'COMPLETED' || smsMatches) await completeUpiOrder({ ...order, utr });
    else if (body.orderStatus && order.status !== 'COMPLETED') await kvSet('upi:orders', orderId, { ...order, utr, status: body.orderStatus });
  }
  res.json({ ok: true });
});

app.get('/api/pass/status', (req, res) => {
  const t = pay.verifyToken(req.get('x-astaara-pass'));
  res.json({ enabled: pay.paywallEnabled(), premium: isPremium(req), tester: isTester(req), expiresAt: t?.expiresAt ?? null, lifetime: isLifetimeMember(req) });
});

app.post('/api/pass/order', async (req, res) => {
  if (!pay.paywallEnabled()) return bad(res, 'Payments are not configured on this server.', 503);
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return bad(res, 'Enter a valid email: your receipt and restore link use it.');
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
    return bad(res, 'Payment could not be verified. If money was debited, message us on Instagram with your payment ID.', 400);
  }
  const pass = await pay.recordPass({ orderId, paymentId, email: email || req.user?.email, contact });
  await usage.recordRevenue(paymentId, 'pass', pay.PRICE_PAISE);
  await attachPass(req.user?.id, pass);
  res.json({ token: pay.issueToken(pass), expiresAt: pass.expiresAt });
});

app.post('/api/pass/restore', async (req, res) => {
  if (await limited(req, 'restore', 30)) return bad(res, 'Too many attempts today. Please try again tomorrow.', 429);
  const pass = await pay.restorePass(req.body.email, req.body.paymentId);
  if (pass) return res.json({ token: pay.issueToken(pass), expiresAt: pass.expiresAt });
  const email = String(req.body.email || '').trim().toLowerCase();
  const utr = String(req.body.paymentId || '').replace(/\s+/g, '');
  const notFound = () => bad(res, 'Nothing found for that email and payment ID.', 404);
  if (!UTR_RE.test(utr) || !EMAIL_RE.test(email)) return notFound();

  // A UPI payment: first by the UTR we already know...
  let orderId = await kvCmd('HGET', 'upi:utr', utr);
  let order = orderId && await kvGet('upi:orders', orderId);
  if (order && order.email !== email) return notFound();
  // ...else it was never typed in: hand it to UroPay against this customer's recent unpaid orders.
  // UroPay matches it with the bank, so a made-up number unlocks nothing.
  if (!order && pay.provider() === 'uropay') {
    const known = new Map((await ordersFromIndex(`upi:mail:${mailKey(email)}`)).map((o) => [o.uroPayOrderId, o]));
    if (await legacyScanOk()) for (const o of await kvAll('upi:orders')) if (o.email === email && !known.has(o.uroPayOrderId)) known.set(o.uroPayOrderId, o);
    const open = [...known.values()].filter((o) => o.email === email && !o.utr && UPI_OPEN(o) && Date.now() - o.createdAt < 30 * 86400000)
      .sort((x, y) => y.createdAt - x.createdAt).slice(0, 3);
    for (const o of open) {
      if (Number(await kvCmd('HSETNX', 'upi:utr', utr, o.uroPayOrderId)) !== 1) return bad(res, 'This UPI reference number has already been used.', 409);
      try {
        const d = await uropay.submitUtr(o.uroPayOrderId, utr);
        order = { ...o, utr, status: d.orderStatus || 'UTR_SUBMITTED', utrAt: Date.now() };
        await kvSet('upi:orders', o.uroPayOrderId, order);
        break;
      } catch (err) {
        await kvCmd('HDEL', 'upi:utr', utr);
        console.error('uropay restore utr failed:', err.message);
      }
    }
  }
  if (!order) return notFound();
  if (order.status !== 'COMPLETED') order = await refreshUpiOrder({ ...order, checkedAt: 0 });
  if (order.status === 'COMPLETED') {
    const got = await completeUpiOrder(order);
    if (got.gossip) return res.json({ product: 'gossip', texts: got.texts, bought: got.bought });
    if (got.questions) return res.json({ product: 'questions', walletToken: got.walletToken, credits: got.credits });
    if (!pay.passActive(got.pass.expiresAt)) return bad(res, 'That pass has ended. You can buy a new one above.', 404);
    const p = pay.isLifetimePass(got.pass.expiresAt) ? { ...got.pass, expiresAt: pay.LIFETIME_UNTIL } : got.pass;
    return res.json({ token: pay.issueToken(p), expiresAt: p.expiresAt });
  }
  if (order.status === 'FAILED' || order.status === 'CANCELLED') return bad(res, 'UroPay marked this payment as not received. If money left your account, message us on Instagram with this UPI reference number.', 404);
  // Found, but the bank confirmation is still on its way: this phone now waits for it.
  res.json({ pending: true, status: order.status, product: order.product || 'pass', orderId: order.uroPayOrderId, claim: claimFor(order.uroPayOrderId), email });
});

// ---------- Match (Ashtakoota Guna Milan) ----------
app.post('/api/match', async (req, res) => {
  if (await limited(req, 'match', 200)) return bad(res, 'Too many matches today. The stars need a rest 🌙', 429);
  const clean = (p) => p && ({ ...p, name: String(p.name || '').trim().slice(0, 40) || undefined });
  const a = personFrom(clean(req.body.a)); const b = personFrom(clean(req.body.b));
  if (!a || !b) return bad(res, 'Add a birth date, or a Moon sign and birth star, for both people.');
  const lang = LANGS.includes(req.body.lang) ? req.body.lang : 'english';
  try {
    const result = gunaMilan(a, b);
    const da = describe(a), db = describe(b);
    const premium = isPremium(req);
    let narrative = null;
    if (req.body.ai && premium && aiEnabled() && await allowAI(req, 30)) narrative = await matchReading(result, { a: da, b: db, lang, persona: personaOf(req), about: await aboutOf(req) });
    res.json({ a: da, b: db, result, narrative, premium, aiEnabled: aiEnabled() });
  } catch (err) {
    bad(res, err.message);
  }
});

// ---------- Analytics (first-party, anonymous) ----------
app.post('/api/e', async (req, res) => {
  if (!(await limited(req, 'events', 2000, { every: 20 }))) {
    const { aid, e, k, source } = req.body || {};
    // Awaited: on Vercel the function may freeze as soon as the response is sent.
    await analytics.track(aid, e, { k, source }).catch((err) => console.error('analytics:', err.message));
  }
  res.status(204).end();
});
// ---------- Search: robots.txt, sitemap.xml and the public Rashifal 2027 pages ----------
const seoCache = (res) => res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
app.get('/robots.txt', (req, res) => { seoCache(res); res.type('text/plain').send(seo.robots(seo.originOf(req))); });
app.get('/sitemap.xml', (req, res) => { seoCache(res); res.type('application/xml').send(seo.sitemap(seo.originOf(req))); });
// Daily pages change with the sky, so they are cached for an hour at most.
const dailyCache = (res) => res.set('Cache-Control', 'public, max-age=900, s-maxage=3600');
app.get('/horoscope-today', (req, res) => { dailyCache(res); res.type('html').send(seoPages.horoscopeIndexPage(seo.originOf(req))); });
app.get('/horoscope-today/:sign', (req, res) => {
  const i = seoPages.signIndexOf(req.params.sign);
  if (i < 0) return res.redirect(301, '/horoscope-today');
  const canonical = seoPages.signSlug(i);
  if (req.params.sign.toLowerCase() !== canonical) return res.redirect(301, `/horoscope-today/${canonical}`);
  dailyCache(res); res.type('html').send(seoPages.horoscopeSignPage(i, seo.originOf(req)));
});
app.get('/panchang-today', (req, res) => { dailyCache(res); res.type('html').send(seoPages.panchangPage(0, seo.originOf(req), true)); });
app.get('/panchang-today/:city', (req, res) => {
  const i = seoPages.cityIndexOf(req.params.city);
  if (i < 0) return res.redirect(301, '/panchang-today');
  dailyCache(res); res.type('html').send(seoPages.panchangPage(i, seo.originOf(req)));
});
app.get('/free-kundli', (req, res) => { seoCache(res); res.type('html').send(seoPages.freeKundliPage(seo.originOf(req))); });
app.get('/kundli-matching', (req, res) => { seoCache(res); res.type('html').send(seoPages.kundliMatchingPage(seo.originOf(req))); });
app.get('/rashifal-2027', (req, res) => { seoCache(res); res.type('html').send(seo.yearIndexPage(seo.originOf(req))); });
app.get('/rashifal-2027/:sign', (req, res) => {
  const sign = seo.signFromSlug(req.params.sign);
  if (sign < 0) return res.redirect(301, '/rashifal-2027');
  seoCache(res); res.type('html').send(seo.yearSignPage(sign, seo.originOf(req)));
});


// Studio → AI usage: what each feature spends, against the share of revenue you allow for AI.
app.get('/api/admin/daily-reference', requireAdmin, async (_req, res) => res.json({ enabled: aiEnabled() && process.env.DAILY_WEB_REFERENCE !== '0', ...(await dailyref.refStatus(localDateStr(new Date(), 330))) }));
app.post('/api/admin/daily-reference/run', requireAdmin, async (req, res) => {
  if (!aiEnabled()) return bad(res, 'The AI is not switched on.', 400);
  const only = Number.isInteger(Number(req.body?.sign)) && req.body?.sign !== undefined && req.body?.sign !== '' ? Number(req.body.sign) : null;
  try { res.json(await dailyref.refreshRefs(localDateStr(new Date(), 330), webReference, { only, force: Boolean(req.body?.force), concurrency: 6 })); } catch (err) { bad(res, err.message, 500); }
});
app.get('/api/admin/ai-usage', requireAdmin, async (_req, res) => res.json(await usage.usageReport()));

// Studio → Data protection: is encryption on, and how much stored data is still plaintext.
async function protectionCounts() {
  const users = kvObject(await kvCmd('HGETALL', 'users'));
  const ids = Object.keys(users);
  const out = { users: { total: ids.length, sealed: ids.filter((id) => isSealed(JSON.parse(users[id]))).length }, people: { total: 0, sealed: 0 } };
  for (const id of ids) {
    const p = kvObject(await kvCmd('HGETALL', `people:${id}`));
    for (const v of Object.values(p)) { out.people.total++; if (isSealed(JSON.parse(v))) out.people.sealed++; }
  }
  return out;
}
const isGuestId = (id) => String(id).startsWith('guest_');
const guestAccounts = async () => Object.keys(kvObject(await kvCmd('HGETALL', 'users'))).filter(isGuestId);
app.get('/api/admin/data-protection', requireAdmin, async (_req, res) => res.json({ on: encryptionOn(), guests: (await guestAccounts()).length, ...(await protectionCounts()) }));
// Guest login was removed: this deletes the guest accounts, their saved people and guest statistics left behind.
app.post('/api/admin/guest-data/delete', requireAdmin, async (_req, res) => {
  const ids = await guestAccounts();
  for (const id of ids) { await kvCmd('HDEL', 'users', id); await kvCmd('DEL', `people:${id}`); }
  await kvCmd('DEL', 'guest:asks'); await kvCmd('DEL', 'an:guests'); await kvCmd('DEL', 'an:gseen');
  for (let i = 0; i < 60; i++) {
    const d = new Date(Date.now() + 330 * 60000 - i * 86400000).toISOString().slice(0, 10);
    await kvCmd('DEL', `an:g:${d}`); await kvCmd('HDEL', `an:d:${d}`, 'guest_new');
  }
  res.json({ ok: true, deleted: ids.length });
});
app.post('/api/admin/data-protection/encrypt', requireAdmin, async (_req, res) => {
  if (!encryptionOn()) return bad(res, 'Set DATA_KEY (24 or more random characters) in your server environment first, then redeploy.');
  const users = kvObject(await kvCmd('HGETALL', 'users'));
  let done = 0;
  for (const [id, raw] of Object.entries(users)) {
    const rec = JSON.parse(raw);
    if (!isSealed(rec)) { await kvSet('users', id, sealRec(rec, `users:${id}`)); done++; }
    const p = kvObject(await kvCmd('HGETALL', `people:${id}`));
    for (const [pid, praw] of Object.entries(p)) {
      const prec = JSON.parse(praw);
      if (!isSealed(prec)) { await kvSet(`people:${id}`, pid, sealRec(prec, `people:${id}:${pid}`)); done++; }
    }
  }
  res.json({ ok: true, encrypted: done, ...(await protectionCounts()) });
});

/** The newest orders for the Studio: a full list while there are few, otherwise the last days by their day index. */
async function recentOrders(limit) {
  if (await legacyScanOk()) return (await kvAll('upi:orders')).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, limit);
  const entries = [];
  for (let i = 0; i < 45 && entries.length < limit; i++) {
    const h = kvObject(await kvCmd('HGETALL', `upi:day:${dayOf(Date.now() - i * 86400000)}`));
    entries.push(...Object.entries(h).map(([id, t]) => [id, Number(t)]));
  }
  entries.sort((a, b) => b[1] - a[1]);
  const out = [];
  for (const [id] of entries.slice(0, limit)) { const o = await kvGet('upi:orders', id); if (o) out.push(o); }
  return out;
}
// Studio → UPI payments: every order, newest first; "refresh" asks UroPay about open ones.
const orderRow = (o) => ({ id: o.uroPayOrderId, ref: o.merchantOrderId, email: o.email, name: o.name, product: o.product || 'pass',
  amount: (o.amountPaise || pay.PRICE_PAISE) / 100, status: o.status, utr: o.utr || null, createdAt: o.createdAt, completedAt: o.completedAt || null,
  account: o.userId ? 'google' : 'phone' });
app.get('/api/admin/upi-orders', requireAdmin, async (req, res) => {
  let orders = await recentOrders(60);
  if (req.query.refresh && pay.provider() === 'uropay') {
    const open = orders.filter((o) => UPI_OPEN(o) && Date.now() - o.createdAt < 14 * 86400000).slice(0, 10);
    for (const o of open) { const n = await refreshUpiOrder({ ...o, checkedAt: 0 }); orders = orders.map((x) => (x.uroPayOrderId === o.uroPayOrderId ? n : x)); }
  }
  res.json({ orders: orders.map(orderRow) });
});
// Deliver an order by hand once you have seen the money in your bank (e.g. approved in the UroPay app).
app.post('/api/admin/upi-orders/:id/deliver', requireAdmin, async (req, res) => {
  let order = await kvGet('upi:orders', req.params.id);
  if (!order) return bad(res, 'Order not found.', 404);
  const utr = String(req.body?.utr || '').replace(/\s+/g, '');
  if (utr && !UTR_RE.test(utr)) return bad(res, 'A UPI reference (UTR) has 12 digits.');
  if (utr && !order.utr) {
    const owner = Number(await kvCmd('HSETNX', 'upi:utr', utr, order.uroPayOrderId)) === 1 ? order.uroPayOrderId : await kvCmd('HGET', 'upi:utr', utr);
    if (owner !== order.uroPayOrderId) return bad(res, 'That UTR already belongs to another payment.', 409);
    order = { ...order, utr };
  }
  const got = await completeUpiOrder(order);
  res.json({ ok: true, order: orderRow(await kvGet('upi:orders', order.uroPayOrderId)), credits: got.credits ?? null, pass: Boolean(got.pass) });
});

app.get('/api/admin/analytics', requireAdmin, async (_req, res) => {
  res.json(await analytics.report());
});

// ---------- Astaara the friend (home-screen push notifications) ----------
app.post('/api/push/subscribe', async (req, res) => {
  if (!notify.pushEnabled()) return bad(res, 'Notifications are switched off on this server.', 404);
  if (await limited(req, 'push-sub', 60)) return bad(res, 'Too many requests, try again tomorrow.', 429);
  try {
    const sub = await notify.upsert(req.body);
    if (req.body.welcome && !(await limited(req, 'push-welcome', 5))) await notify.sendWelcome(sub);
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
  ok: true, storage: kvMode, encryption: encryptionOn() ? 'on' : 'off',
  ...(!encryptionOn() && kvMode !== 'memory' ? { warning: 'Saved accounts and people are stored unencrypted. Set DATA_KEY (24+ random characters) in your environment.' } : {}),
  ...(kvMode === 'memory' ? { warning: 'No database connected: passes, notification subscribers and analytics are not saved. Connect Neon (or Upstash): see VERCEL.md step 2.' } : {}),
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
    console.log(`   Astaara Pass paywall: ${pay.paywallEnabled() ? `on (₹${pay.PRICE_PAISE / 100} for ${Math.round(pay.PASS_DAYS / 365)} years, ₹${pay.LIFETIME_PRICE_PAISE / 100} lifetime)` : 'off: everything unlocked (set RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET)'}`);
  });
  process.once('SIGTERM', () => { flushLocal(); process.exit(0); });
  process.once('SIGINT', () => { flushLocal(); process.exit(0); });
}
