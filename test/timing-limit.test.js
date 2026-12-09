import test from 'node:test';
import assert from 'node:assert/strict';

// Free members get one timing check for good; Pass members check as often as they like.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.SESSION_SECRET = 'timing-limit-test-secret-0123456789abcdef01';
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');

test('one free timing check, then the Pass; Pass members are not limited', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/timing`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ moonSign: 3, place: { lat: 12.97, lon: 77.59, tz: 330 }, ...body }) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const dev = { deviceId: 'timingdevice1234567890' };
    const first = await post({ ...dev, decision: 'resign' });
    assert.equal(first.status, 200, JSON.stringify(first.data));
    // Same decision again (a refresh, or a planned day on it) is still the same check.
    assert.equal((await post({ ...dev, decision: 'resign', plannedDate: '2027-02-10' })).status, 200);
    // A different decision is a second check: needs the Pass.
    const second = await post({ ...dev, decision: 'travel' });
    assert.equal(second.status, 402); assert.equal(second.data.needPass, true);
    // Another phone still gets its own free check.
    assert.equal((await post({ deviceId: 'timingdevice0987654321', decision: 'travel' })).status, 200);
    // Pass holders check everything, any number of times.
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'timing-pass-1', email: 't@b.co' }));
    for (const decision of ['resign', 'travel', 'property', 'invest']) assert.equal((await post({ ...dev, decision }, { 'x-astaara-pass': token })).status, 200, decision);
  } finally { server.close(); server.closeAllConnections?.(); }
});
