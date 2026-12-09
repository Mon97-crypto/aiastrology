import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VERCEL = '1';
process.env.GOOGLE_CLIENT_ID = 'astaara-test.apps.googleusercontent.com';
process.env.ADMIN_PASSWORD = 'studio-pass-123';
const kv = await import('../lib/kv.js');
const accounts = await import('../lib/accounts.js');
const { default: app } = await import('../server.js');

test('guest login no longer exists, and old guest sessions are not accepted', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const json = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
  try {
    assert.ok([401, 404].includes((await json('/api/auth/guest', { method: 'POST', body: '{}' })).status), 'no guest route (anonymous callers now just get sign-in)');
    assert.equal('guest' in (await json('/api/meta')).data.auth, false, 'the app is no longer told to show a guest button');
    assert.ok([401, 404].includes((await json('/api/ping')).status));
    // A guest account created before removal: its saved session must not sign anyone in.
    await kv.setJSON('users', 'guest_old1', { id: 'guest_old1', guest: true, email: '', googleName: 'Guest', profile: { name: 'Old Guest' } });
    const session = accounts.issueSession('guest_old1');
    assert.equal((await json('/api/me', { headers: { 'x-astaara-session': session } })).status, 401);
    assert.equal((await json('/api/me/export', { headers: { 'x-astaara-session': session } })).status, 401);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('the Studio can delete the guest data that was collected before', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const json = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
  try {
    await kv.setJSON('users', 'guest_a', { id: 'guest_a', guest: true, profile: { name: 'A' } });
    await kv.setJSON('users', 'guest_b', { id: 'guest_b', guest: true, profile: { name: 'B' } });
    await kv.setJSON('users', 'g_keep', { id: 'g_keep', email: 'keep@me.in', profile: null });
    await kv.setJSON('people:guest_a', 'p1', { id: 'p1', name: 'Someone' });
    await kv.cmd('HSET', 'guest:asks', 'guest_a', '5');
    await kv.cmd('HSET', 'an:guests', 'total', '2');
    assert.equal((await json('/api/admin/guest-data/delete', { method: 'POST' })).status, 401, 'Studio only');
    const { token } = (await json('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'studio-pass-123' }) })).data;
    const auth = { Authorization: `Bearer ${token}` };
    assert.equal((await json('/api/admin/data-protection', { headers: auth })).data.guests >= 2, true);
    const d = (await json('/api/admin/guest-data/delete', { method: 'POST', headers: auth })).data;
    assert.equal(d.deleted >= 2, true);
    assert.equal(await kv.cmd('HGET', 'users', 'guest_a'), null);
    assert.equal(await kv.cmd('HLEN', 'people:guest_a'), 0);
    assert.equal(await kv.cmd('HLEN', 'guest:asks'), 0);
    assert.equal(await kv.cmd('HGET', 'an:guests', 'total'), null);
    assert.ok(await kv.cmd('HGET', 'users', 'g_keep'), 'real members are untouched');
    assert.equal((await json('/api/admin/data-protection', { headers: auth })).data.guests, 0);
  } finally { server.close(); server.closeAllConnections?.(); }
});
