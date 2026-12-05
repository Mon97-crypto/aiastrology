import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'astaara-push-'));
const { compose, welcome, SLOTS, CADENCES } = await import('../lib/friend.js');
const { dailyReading } = await import('../lib/horoscope.js');
const notify = await import('../lib/notify.js');
const kv = await import('../lib/kv.js');
await notify.init();

const place = { lat: 28.61, lon: 77.21, tz: 330 };
const now = new Date('2026-12-05T02:00:00Z'); // 7:30 am IST

test('every slot produces a short personal note in English and Hinglish', () => {
  const reading = dailyReading({ moonSign: 3, nakshatra: 7 }, place, now);
  for (const lang of ['english', 'hinglish']) {
    for (const slot of Object.keys(SLOTS)) {
      for (const openedToday of [true, false]) {
        const n = compose(slot, { name: 'Ananya', lang, streak: 5, openedToday, reading, tz: 330, seed: 'x', now });
        assert.ok(n.title && n.body, `${slot}/${lang}`);
        assert.ok(n.title.length <= 60 && n.body.length <= 180, `${slot}/${lang} too long: ${n.title} | ${n.body}`);
        assert.match(n.url, /^\/#/);
      }
    }
  }
  const missed = compose('night', { name: 'A', streak: 9, openedToday: false, reading, tz: 330, seed: 'x', now });
  assert.match(missed.body, /9-day streak/);
  assert.match(welcome({ name: 'Ravi', lang: 'english' }).title, /Ravi/);
});

test('subscriptions are validated and slots fire once, in the person\'s local time', async () => {
  await assert.rejects(() => notify.upsert({ subscription: { endpoint: 'http://insecure' } }));
  const sub = await notify.upsert({
    subscription: { endpoint: 'https://push.example.test/abc', keys: { p256dh: 'p', auth: 'a' } },
    name: 'Meera', lang: 'english', place, moonSign: 5, cadence: 'gentle', streak: 3,
  });
  assert.deepEqual(CADENCES[sub.cadence], ['morning', 'night']);
  const note = notify.noteFor(sub, 'morning', now);
  assert.match(note.title, /Meera/);
  await kv.setJSON('push', sub.id, { ...sub, jitter: 0, sent: {} });
  // 7:30 IST → morning is due; sending fails (fake endpoint) but the slot is marked so it never repeats.
  assert.equal(await notify.tick(now), 1);
  assert.equal(await notify.tick(new Date(now.getTime() + 10 * 60000)), 0);
  // 1:00 pm IST: gentle cadence has no midday note.
  assert.equal(await notify.tick(new Date('2026-12-05T07:30:00Z')), 0);
  assert.ok(await notify.remove('https://push.example.test/abc'));
});

test('evening Venus-hour tip only points to the next few hours', () => {
  const evening = new Date('2026-12-05T13:05:00Z');
  for (let i = 0; i < 40; i++) {
    const reading = dailyReading({ moonSign: i % 12 }, place, evening);
    const n = compose('evening', { name: 'A', reading, tz: 330, seed: `s${i}`, now: evening });
    if (/hora/.test(n.body)) assert.ok(new Date(reading.bestTimes.love.start) - evening < 3 * 3600e3);
  }
});
