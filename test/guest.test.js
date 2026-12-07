import test from 'node:test';
import assert from 'node:assert/strict';

// TEMPORARY feature: delete this file together with guest access.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.GOOGLE_CLIENT_ID = 'astaara-test.apps.googleusercontent.com';

test('guest access unlocks everything, and GUEST_ACCESS=off closes it and re-locks guests', async () => {
  const { default: app } = await import('../server.js');
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const meta = await fetch(`${base}/api/meta`).then((r) => r.json());
    assert.equal(meta.auth.guest, true);
    const g = await fetch(`${base}/api/auth/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => r.json());
    assert.ok(g.session && g.user.guest);
    const h = { 'x-astaara-session': g.session };
    const secret = await fetch(`${base}/api/secret`, { headers: h }).then((r) => r.json());
    assert.equal(secret.premium, true);
    assert.equal(secret.topics.reduce((n, t) => n + t.lines.length, 0), 90);
    const year = await fetch(`${base}/api/year/3`, { headers: h }).then((r) => r.json());
    assert.ok(!year.locked && year.keyDates.length > 5);
    // Guests must give their birth time
    const put = (birth) => fetch(`${base}/api/me/profile`, { method: 'PUT', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: { name: 'Riya', birth: { date: '1996-07-22', lat: 19.07, lon: 72.88, tz: 330, ...birth }, place: { lat: 19.07, lon: 72.88, tz: 330, name: 'Mumbai' } } }) });
    const noTime = await put({ timeKnown: false });
    assert.equal(noTime.status, 400); assert.match((await noTime.json()).error, /time of birth/);
    assert.equal((await put({ time: '08:15', timeKnown: true })).status, 200);
    // Without a session nothing is unlocked
    assert.equal((await fetch(`${base}/api/secret`).then((r) => r.json())).premium, false);

    process.env.GUEST_ACCESS = 'off';
    assert.equal((await fetch(`${base}/api/meta`).then((r) => r.json())).auth.guest, false);
    assert.equal((await fetch(`${base}/api/auth/guest`, { method: 'POST' })).status, 403);
    assert.equal((await fetch(`${base}/api/secret`, { headers: h }).then((r) => r.json())).premium, false, 'existing guests lose Pro');
  } finally { delete process.env.GUEST_ACCESS; server.close(); server.closeAllConnections?.(); }
});
