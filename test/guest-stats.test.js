import test from 'node:test';
import assert from 'node:assert/strict';

// TEMPORARY feature: delete this file together with guest access.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.GOOGLE_CLIENT_ID = 'astaara-test.apps.googleusercontent.com';
process.env.ADMIN_PASSWORD = 'owner-secret-123';

test('Studio counts unique guests: sign-ins, daily actives (once each) and question use', async () => {
  const { default: app } = await import('../server.js');
  const { cmd } = await import('../lib/kv.js');
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const guests = [];
    for (let i = 0; i < 3; i++) guests.push(await fetch(`${base}/api/auth/guest`, { method: 'POST' }).then((r) => r.json()));
    // the first guest comes back several times; still one unique guest today
    for (let i = 0; i < 4; i++) await fetch(`${base}/api/me`, { headers: { 'x-astaara-session': guests[0].session } });
    // two guests have used questions; one has used all 20
    await cmd('HINCRBY', 'guest:asks', guests[0].user.id, 20);
    await cmd('HINCRBY', 'guest:asks', guests[1].user.id, 2);
    const { token } = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'owner-secret-123' }) }).then((r) => r.json());
    const a = await fetch(`${base}/api/admin/analytics`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
    assert.deepEqual(
      { total: a.guests.total, newToday: a.guests.newToday, activeToday: a.guests.activeToday, asked: a.guests.asked, questions: a.guests.questions, hitCap: a.guests.hitCap, cap: a.guests.cap },
      { total: 3, newToday: 3, activeToday: 3, asked: 2, questions: 22, hitCap: 1, cap: 20 },
    );
    assert.equal(a.guests.online, 3); assert.equal(a.guests.minutes, 10);
    // a guest last seen 11 minutes ago is no longer online
    await cmd('HSET', 'an:gseen', guests[2].user.id, String(Date.now() - 11 * 60000));
    const live = await fetch(`${base}/api/admin/guests-online`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
    assert.equal(live.online, 2);
    assert.equal((await fetch(`${base}/api/admin/guests-online`)).status, 401, 'only the Studio can see it');
    assert.equal((await fetch(`${base}/api/ping`)).status, 200);
    assert.equal(a.guests.series.length, 14);
    assert.equal(a.guests.series[13].active, 3);
    assert.ok(a.kpis, 'the rest of the dashboard is still there');
  } finally { server.close(); server.closeAllConnections?.(); }
});
