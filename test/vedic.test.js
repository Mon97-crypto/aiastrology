import test from 'node:test';
import assert from 'node:assert/strict';
import { ayanamsa, tithiAt, nakshatraOf, siderealLongitude, panchang, fromLocal, birthChart, currentDasha, lagna, signIndex } from '../lib/vedic.js';
import { dailyReading } from '../lib/horoscope.js';

const IST = 330;
const DELHI = { lat: 28.6139, lon: 77.209, tz: IST };

test('Lahiri ayanamsa matches published values', () => {
  assert.ok(Math.abs(ayanamsa(new Date(Date.UTC(2000, 0, 1))) - 23.853) < 0.02);
  assert.ok(Math.abs(ayanamsa(new Date(Date.UTC(2024, 0, 1))) - 24.19) < 0.03);
});

test('Ram Mandir pran pratishtha (22 Jan 2024 12:29 IST): Mrigashira, Shukla Dwadashi', () => {
  const t = fromLocal('2024-01-22', '12:29', IST);
  assert.equal(nakshatraOf(siderealLongitude('Moon', t)).name, 'Mrigashira');
  const ti = tithiAt(t);
  assert.equal(ti.paksha, 'Shukla');
  assert.equal(ti.name, 'Dwadashi');
});

test('Diwali 2025 (21 Oct, noon IST) is Amavasya; Guru Purnima 2025 (10 Jul) is Purnima', () => {
  assert.equal(tithiAt(fromLocal('2025-10-21', '12:00', IST)).name, 'Amavasya');
  assert.equal(tithiAt(fromLocal('2025-07-10', '12:00', IST)).name, 'Purnima');
});

test('Delhi panchang has sane sunrise and Tuesday Rahu Kaal', () => {
  const p = panchang(fromLocal('2026-12-01', '12:00', IST), DELHI.lat, DELHI.lon, IST);
  assert.equal(p.vara.english, 'Tuesday');
  const rise = new Date(p.sunrise.getTime() + IST * 60000);
  assert.equal(rise.getUTCHours(), 6);
  const rk = new Date(p.rahuKaal.start.getTime() + IST * 60000);
  assert.ok(rk.getUTCHours() >= 14 && rk.getUTCHours() <= 15, 'Tuesday Rahu Kaal is mid-afternoon');
  assert.equal(p.horas.length, 24);
  assert.equal(p.horas[0].lord, 'Mars');
});

test('Lagna at sunrise is in the Sun sign', () => {
  const p = panchang(fromLocal('2026-06-15', '12:00', IST), DELHI.lat, DELHI.lon, IST);
  const t = new Date(p.sunrise.getTime() + 5 * 60000);
  assert.equal(signIndex(lagna(t, DELHI.lat, DELHI.lon)), signIndex(siderealLongitude('Sun', t)));
});

test('Vimshottari dasha covers 120 years in the right order', () => {
  const chart = birthChart({ date: '1995-08-15', time: '06:30', tz: IST, lat: 19.076, lon: 72.8777 });
  const years = chart.dasha.periods.slice(0, 9).reduce((s, p) => s + p.years, 0);
  assert.equal(years, 120);
  const d = currentDasha(chart.dasha, new Date('2026-12-01'));
  assert.ok(d.maha && d.antar);
  assert.ok(chart.lagna && chart.planets.Sun.house >= 1 && chart.planets.Sun.house <= 12);
});

test('daily reading produces bounded scores and flags Chandrashtama', () => {
  const now = fromLocal('2026-12-01', '12:00', IST);
  const moonSignNow = signIndex(siderealLongitude('Moon', now));
  const eighthFrom = (moonSignNow - 7 + 12) % 12; // Moon transiting 8th from this sign
  const r = dailyReading({ moonSign: eighthFrom, nakshatra: 5 }, DELHI, now);
  assert.equal(r.moon.house, 8);
  assert.ok(r.moon.chandrashtama);
  for (const v of Object.values(r.scores)) assert.ok(v >= 5 && v <= 98);
  assert.ok(r.remedy.mantra && r.affirmation && r.tara);
});

import { DECK, dailyCard, publicCard } from '../lib/tarot.js';
import crypto from 'node:crypto';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

test('tarot deck has 78 unique cards and a stable daily draw', () => {
  assert.equal(DECK.length, 78);
  assert.equal(new Set(DECK.map((c) => c.name)).size, 78);
  const a = dailyCard('1998-03-14T08:20@19.08,72.88', '2026-12-04');
  const b = dailyCard('1998-03-14T08:20@19.08,72.88', '2026-12-04');
  assert.deepEqual(a, b);
  const week = new Set(['05', '06', '07', '08', '09', '10', '11'].map((d) => dailyCard('x', `2026-12-${d}`).name));
  assert.ok(week.size >= 4, 'cards vary from day to day');
  const locked = publicCard(a, false);
  assert.ok(locked.locked && !locked.love && locked.meaning);
});

test('Razorpay signature check and pass tokens', async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'astaara-pay-'));
  const { verifyCheckoutSignature, issueToken, verifyToken, init, recordPass, restorePass, LIFETIME_UNTIL } = await import('../lib/payments.js');
  await init();
  const secret = 'test_secret';
  const sig = crypto.createHmac('sha256', secret).update('order_1|pay_1').digest('hex');
  assert.ok(verifyCheckoutSignature('order_1', 'pay_1', sig, secret));
  assert.ok(!verifyCheckoutSignature('order_1', 'pay_2', sig, secret));
  const token = issueToken({ id: 'abc', expiresAt: Date.now() + 60000 });
  assert.equal(verifyToken(token).id, 'abc');
  assert.equal(verifyToken(token.replace(/.$/, (c) => (c === '0' ? '1' : '0'))), null);
  // Older 30-day passes were sold as lifetime offers and stay lifetime
  const { PASS_DAYS, PRICE_PAISE, LIFETIME_PRICE_PAISE } = await import('../lib/payments.js');
  const day = 86400000;
  const legacy = verifyToken(issueToken({ id: 'early', expiresAt: Date.now() - day }));
  assert.equal(legacy.id, 'early'); assert.equal(legacy.expiresAt, LIFETIME_UNTIL);
  // A 3-year pass expires normally
  assert.equal(PASS_DAYS, 1095);
  const future = Date.now() + PASS_DAYS * day;
  assert.equal(verifyToken(issueToken({ id: 'new', expiresAt: future })).expiresAt, future);

  // The Pass: three years, stored and restorable by email + payment ID.
  const first = await recordPass({ orderId: 'o1', paymentId: 'pay_A', email: 'Meera@Example.com' });
  assert.ok(Math.abs(first.expiresAt - (Date.now() + PASS_DAYS * day)) < 5000);
  assert.equal(first.lifetime, false); assert.equal(first.tier, 'pass'); assert.equal(first.amount, PRICE_PAISE);
  assert.equal(await recordPass({ orderId: 'o1', paymentId: 'pay_A', email: 'meera@example.com' }).then((p) => p.id), first.id);
  assert.equal((await restorePass('meera@example.com', 'pay_A')).id, first.id);
  assert.equal(await restorePass('someone@else.com', 'pay_A'), null);
  // Renewing early adds three more years on top
  const again = await recordPass({ orderId: 'o3', paymentId: 'pay_A2', email: 'meera@example.com' });
  assert.ok(Math.abs(again.expiresAt - (first.expiresAt + PASS_DAYS * day)) < 5000);
  // Lifetime: one payment, no expiry
  const life = await recordPass({ orderId: 'o2', paymentId: 'pay_L', email: 'ravi@example.com', tier: 'lifetime' });
  assert.equal(life.expiresAt, LIFETIME_UNTIL); assert.equal(life.lifetime, true); assert.equal(life.amount, LIFETIME_PRICE_PAISE);
  assert.equal((await restorePass('ravi@example.com', 'pay_L')).expiresAt, LIFETIME_UNTIL);
});
