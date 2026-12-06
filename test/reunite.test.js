import test from 'node:test';
import assert from 'node:assert/strict';
import { reunionReading, reunionWindows } from '../lib/reunite.js';
import { personFrom } from '../lib/match.js';
import { birthChart } from '../lib/vedic.js';

test('reunion reading: real windows, honest wording', () => {
  const now = new Date('2026-12-06T06:00:00Z');
  const w = reunionWindows(9, now);
  for (const v of w.venus) {
    assert.ok([5, 7, 11].includes(v.house));
    assert.ok(v.from <= v.to && v.from >= '2026-12-06');
  }
  assert.ok(w.mercuryRetrograde.length >= 1, 'Mercury turns retrograde at least once in six months');
  const meIn = { date: '1998-03-14', time: '06:30', tz: 330 };
  const r = reunionReading(personFrom(meIn), personFrom({ date: '1997-08-21', time: '09:15', tz: 330 }), { chart: birthChart({ ...meIn, lat: 28.6, lon: 77.2 }), now });
  assert.ok(r.match.total >= 0 && r.match.total <= 36);
  assert.match(r.headline, /\/36/);
  assert.doesNotMatch(r.headline, /will (come back|return)/i, 'never promises a return');
  assert.ok(r.dasha && typeof r.dasha.loving === 'boolean');
});
