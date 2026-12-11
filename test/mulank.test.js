import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.SESSION_SECRET = 'mulank-test-secret-0123456789abcdef0123456';
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
const m = await import('../lib/mulank.js');

test('Mulank is the birth day reduced to one digit; Bhagyank is the whole date', () => {
  assert.deepEqual([1, 9, 10, 19, 28, 29, 31].map(m.reduce), [1, 9, 1, 1, 1, 2, 4]);
  assert.equal(m.mulankOf('1996-07-22').mulank, 4);   // 2 + 2
  assert.equal(m.mulankOf('1996-07-22').bhagyank, 9); // 1+9+9+6+0+7+2+2 = 36 = 9
  assert.equal(m.mulankOf('1998-03-14').mulank, 5);
  assert.equal(m.mulankOf('2000-01-01').mulank, 1);
  assert.equal(m.mulankOf('1990-12-29').mulank, 2);   // 2 + 9 = 11 = 2
  for (const bad of ['', 'abc', '1996-13-01', '1996-00-10', '1996-07-32', '1800-01-01', null]) assert.equal(m.mulankOf(bad), null, String(bad));
});

test('every number has a full, gentle reading', () => {
  for (let n = 1; n <= 9; n++) {
    const x = m.NUMBERS[n];
    for (const k of ['planet', 'essence', 'traits', 'strengths', 'watch', 'love', 'career', 'health', 'colours', 'day', 'gem', 'dates', 'mantra']) assert.ok(x[k] && x[k].length, `${n} ${k}`);
    assert.ok(x.dates.every((d) => m.reduce(d) === n), `${n}: lucky dates reduce to the number`);
    const f = m.full(n); assert.equal(Object.keys(f.getsAlong).length, 9); assert.equal(f.getsAlong[n], 'same');
    assert.ok(!/[—–]/.test(JSON.stringify(x)), 'no dashes');
    assert.ok(!/\b(unlucky|doomed|cursed|bad luck|dangerous)\b/i.test(JSON.stringify(x)), 'gentle wording');
  }
  assert.match(m.full(8).note, /None is needed/);
});

test('relations follow the planets\' natural friendships', () => {
  assert.equal(m.relation(1, 2), 'friend');   // Sun and Moon
  assert.equal(m.relation(1, 8), 'hard');     // Sun and Saturn
  assert.equal(m.relation(2, 5), 'friend');   // Moon and Mercury
  assert.equal(m.relation(5, 2), 'hard');     // Mercury and Moon
  assert.equal(m.relation(6, 6), 'same');
  assert.equal(m.relation(3, 8), 'neutral');  // Jupiter and Saturn
  assert.equal(m.relation(9, 5), 'hard');     // Mars and Mercury
});

test('the number is free; the full reading, today\'s meaning for you, and everything else is for the Pass', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/mulank`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    assert.equal((await post({})).status, 400, 'needs a date of birth');
    const free = await post({ date: '1998-03-14' });
    assert.equal(free.status, 200); assert.equal(free.data.number, 5); assert.equal(free.data.planet, 'Mercury'); assert.equal(free.data.full, null, 'the full reading is locked');
    assert.equal(free.data.today.relation, undefined, 'what today means for you is for the Pass');
    assert.ok(free.data.essence && free.data.traits.length && free.data.colours && free.data.day);
    const other = await post({ date: '1998-03-14', other: '1990-12-29' });
    assert.equal(other.data.other.number, 2); assert.equal(other.data.other.relation, 'hard'); assert.ok(other.data.other.text);
    assert.equal((await post({ date: '1998-03-14', other: 'nope' })).status, 400);
    const h = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'mulank-pass-1', email: 'm@b.co' })) };
    const pro = await post({ date: '1998-03-14' }, h);
    assert.equal(pro.data.premium, true); assert.ok(pro.data.full.strengths.length >= 3); assert.ok(pro.data.today.text); assert.ok(['same', 'friend', 'neutral', 'hard'].includes(pro.data.today.relation));
  } finally { server.close(); server.closeAllConnections?.(); }
});
