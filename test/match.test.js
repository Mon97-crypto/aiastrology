import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'astaara-an-'));
const { gunaMilan, personFrom, YONI_POINTS } = await import('../lib/match.js');
const analytics = await import('../lib/analytics.js');

test('Guna Milan follows the classical tables', () => {
  // Yoni matrix is symmetric, and the seven sworn-enemy pairs score 0.
  for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) assert.equal(YONI_POINTS[i][j], YONI_POINTS[j][i]);
  for (const [x, y] of [[0, 8], [1, 13], [2, 11], [3, 12], [4, 10], [5, 6], [7, 9]]) assert.equal(YONI_POINTS[x][y], 0);

  // Same star, same sign: the textbook 28/36 with Nadi Dosha (not cancelled).
  const rohini = personFrom({ moonSign: 1, nakshatra: 3 });
  const same = gunaMilan(rohini, rohini);
  assert.equal(same.total, 28);
  assert.equal(same.kootas.find((k) => k.key === 'nadi').score, 0);
  assert.ok(same.doshas.some((d) => d.name === 'Nadi Dosha' && !d.cancelled));

  // Order never changes the score, and totals stay within 0..36 for every pair of stars.
  for (let a = 0; a < 27; a++) {
    for (let b = 0; b < 27; b += 4) {
      const A = personFrom({ moonSign: Math.floor((a * 40 + 20) / 3 / 30), nakshatra: a });
      const B = personFrom({ moonSign: Math.floor((b * 40 + 20) / 3 / 30), nakshatra: b });
      const x = gunaMilan(A, B); const y = gunaMilan(B, A);
      assert.equal(x.total, y.total);
      assert.ok(x.total >= 0 && x.total <= 36);
    }
  }
});

test('people can be given by birth date or by Rashi and star', () => {
  const p = personFrom({ date: '1998-03-14', time: '06:30', tz: 330 });
  assert.ok(Number.isInteger(p.sign) && Number.isInteger(p.nak) && p.uncertain === false);
  assert.equal(personFrom({ moonSign: 4 }), null);           // star is required
  assert.equal(personFrom({ moonSign: 0, nakshatra: 20 }).sign, 9); // Uttara Ashadha cannot be in Mesha → fixed
});

test('analytics counts devices, sources and next-day retention', async () => {
  const d0 = new Date('2026-12-01T06:00:00Z'); const d1 = new Date('2026-12-02T06:00:00Z');
  assert.equal(await analytics.track('bad id!', 'app_open'), false);
  assert.equal(await analytics.track('aaaaaaaaaaaaaaaa', 'not_an_event'), false);
  await analytics.track('aaaaaaaaaaaaaaaa', 'app_open', { k: 'browser', source: 'instagram' }, d0);
  await analytics.track('aaaaaaaaaaaaaaaa', 'app_open', { k: 'browser' }, d0);
  await analytics.track('bbbbbbbbbbbbbbbb', 'app_open', { source: 'whatsapp' }, d0);
  await analytics.track('aaaaaaaaaaaaaaaa', 'tarot_flip', {}, d1);
  const r = await analytics.report(new Date('2026-12-02T10:00:00Z'));
  const day0 = r.series.find((d) => d.date === '2026-12-01');
  assert.equal(day0.active, 2);
  assert.equal(day0.newUsers, 2);
  assert.deepEqual(Object.fromEntries(r.sources), { instagram: 1, whatsapp: 1 });
  assert.equal(r.cohorts.find((c) => c.date === '2026-12-01').d1, 50);
});
