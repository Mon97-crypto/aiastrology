import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyReading } from '../lib/horoscope.js';
import { snapshot } from '../lib/people.js';

const place = { lat: 28.6139, lon: 77.209, tz: 330 };

test('daily scores are centred so a typical day is not a low one', () => {
  const all = []; const heads = {};
  for (let d = 0; d < 120; d++) {
    for (let s = 0; s < 12; s++) {
      const r = dailyReading({ moonSign: s }, place, new Date(Date.UTC(2027, 0, 1, 6, 30) + d * 3 * 86400000));
      all.push(r.scores.overall); heads[r.headline] = (heads[r.headline] || 0) + 1;
    }
  }
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  assert.ok(mean > 52 && mean < 63, `mean ${mean}`);
  assert.ok(all.filter((x) => x <= 22).length / all.length < 0.02, 'almost no near-zero days');
  assert.ok(all.filter((x) => x >= 75).length / all.length > 0.08, 'some genuinely bright days');
  assert.ok(Math.min(...all) >= 12 && Math.max(...all) <= 97);
  const top = Math.max(...Object.values(heads)) / all.length;
  assert.ok(top < 0.2, `one headline covers ${Math.round(top * 100)}% of days`);
});

test('the same Moon sign and star give the same score on the Today page and the People page', () => {
  const me = { moonSign: 4, nakshatra: 11 };
  const person = { name: 'Asha', relation: 'friend', moonSign: 4, nakshatra: 11 };
  const mine = dailyReading(me, place).scores.overall;
  const snap = snapshot(me, person, { place, date: new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10) });
  assert.equal(snap.mine.overall, mine);
});

test('raw scores can still be read for calibration', () => {
  const r = dailyReading({ moonSign: 2 }, place, new Date('2027-03-03T06:30:00Z'), { uncalibrated: true });
  assert.equal(typeof r.scores.overall, 'number');
});
