import test from 'node:test';
import assert from 'node:assert/strict';
import { cosmicCalendar, DECISIONS } from '../lib/timing.js';
import { birthChart, panchang } from '../lib/vedic.js';

const place = { lat: 28.61, lon: 77.21, tz: 330 };
const chart = birthChart({ date: '1998-03-14', time: '06:30', tz: 330, lat: 28.61, lon: 77.21 });
const me = { moonSign: chart.planets.Moon.sign, nakshatra: chart.planets.Moon.nakshatra.index, chart };
const now = new Date('2026-12-06T06:00:00Z');

test('Cosmic Calendar: deterministic, classical red flags respected', () => {
  for (const k of Object.keys(DECISIONS)) {
    const c = cosmicCalendar(k, me, { place, now });
    assert.equal(c.days.length, 45);
    assert.deepEqual(cosmicCalendar(k, me, { place, now }).days.map((d) => d.score), c.days.map((d) => d.score), 'same input, same answer');
    for (const d of c.days) {
      assert.ok(d.risk >= 0 && d.risk <= 100 && d.risk === 100 - d.score);
      if (d.chandrashtama) assert.equal(d.verdict, 'AVOID', 'Chandrashtama is never a go');
      if (d.best) {
        const pan = panchang(new Date(`${d.date}T04:30:00Z`), place.lat, place.lon, place.tz);
        const ms = (x) => new Date(x).getTime(); // Date.parse(DateObject) would drop the milliseconds
        const s = ms(d.best.from); const e = ms(d.best.to);
        assert.ok(!(s < ms(pan.rahuKaal.end) && e > ms(pan.rahuKaal.start)), `${d.date} slot avoids Rahu Kaal`);
        const localH = (x) => new Date(ms(x) + 330 * 60000).getUTCHours();
        assert.ok(localH(d.best.from) >= 8 && localH(d.best.to) <= 21 && localH(d.best.to) >= localH(d.best.from), `${d.date} slot is in daytime hours`);
      }
    }
    for (const b of c.best) assert.equal(b.verdict, 'GO');
    for (const a of c.avoid) assert.ok(a.from <= a.to);
  }
  const planned = cosmicCalendar('contract', me, { place, now, plannedDate: '2026-12-15' }).planned;
  assert.equal(planned.date, '2026-12-15');
});
