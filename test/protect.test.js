import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VERCEL = '1';
process.env.DATA_KEY = 'a-long-random-test-key-0123456789abcdef';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.ADMIN_PASSWORD = 'studio-pass-123';
const { seal, open, isSealed, encryptionOn } = await import('../lib/protect.js');
const kv = await import('../lib/kv.js');
const accounts = await import('../lib/accounts.js');
const people = await import('../lib/people.js');
const { default: app } = await import('../server.js');

test('records are sealed with AES-GCM, bound to their place, and tamper-proof', () => {
  assert.ok(encryptionOn());
  const rec = { id: 'g_1', email: 'a@b.co', profile: { birth: '1996-07-22' } };
  const s = seal(rec, 'users:g_1');
  assert.ok(isSealed(s)); assert.ok(!JSON.stringify(s).includes('a@b.co'), 'nothing readable');
  assert.deepEqual(open(s, 'users:g_1'), rec);
  assert.throws(() => open(s, 'users:g_2'), /could not be decrypted/, 'cannot be moved to another record');
  const bad = { _enc: s._enc.slice(0, -3) + 'AAA' };
  assert.throws(() => open(bad, 'users:g_1'));
  assert.deepEqual(open(rec, 'users:g_1'), rec, 'older plaintext records still open');
  assert.notEqual(seal(rec, 'x')._enc, seal(rec, 'x')._enc, 'a fresh nonce every time');
});

test('a rotated key still opens old records', () => {
  const s = seal({ a: 1 }, 'k');
  const old = process.env.DATA_KEY;
  process.env.DATA_KEY = 'a-brand-new-random-key-9876543210zyxwv';
  assert.throws(() => open(s, 'k'));
  process.env.DATA_KEY_PREVIOUS = old;
  assert.deepEqual(open(s, 'k'), { a: 1 });
  process.env.DATA_KEY = old; delete process.env.DATA_KEY_PREVIOUS;
});

test('accounts and people are stored as ciphertext and read back as normal', async () => {
  await accounts.saveUser({ id: 'g_enc1', email: 'secret@person.in', googleName: 'Secret Person', profile: { name: 'Secret' } });
  const raw = await kv.cmd('HGET', 'users', 'g_enc1');
  assert.ok(!raw.includes('secret@person.in') && !raw.includes('Secret Person'), 'database holds no readable data');
  assert.equal((await accounts.getUser('g_enc1')).email, 'secret@person.in');
  const saved = await people.save('g_enc1', { id: 'p1', name: 'Rohan', relation: 'crush', notes: 'met at the cafe', date: '1995-03-02' });
  const praw = await kv.cmd('HGET', 'people:g_enc1', 'p1');
  assert.ok(!praw.includes('Rohan') && !praw.includes('cafe'));
  assert.equal((await people.get('g_enc1', 'p1')).notes, 'met at the cafe');
  assert.equal((await people.list('g_enc1'))[0].name, 'Rohan');
  assert.ok(saved.createdAt);
});

test('older plaintext data is sealed from the Studio, and members can download their data', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const json = (path, opts = {}) => fetch(base + path, opts).then(async (r) => ({ status: r.status, data: await r.json(), headers: r.headers }));
  try {
    // A record written before encryption was switched on.
    await kv.setJSON('users', 'g_old1', { id: 'g_old1', email: 'old@user.in', profile: null });
    await kv.setJSON('people:g_old1', 'p9', { id: 'p9', name: 'Meera', relation: 'friend' });
    const { token } = (await json('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'studio-pass-123' }) })).data;
    const auth = { Authorization: `Bearer ${token}` };
    assert.equal((await json('/api/admin/data-protection')).status, 401);
    const before = (await json('/api/admin/data-protection', { headers: auth })).data;
    assert.equal(before.on, true); assert.ok(before.users.sealed < before.users.total);
    const done = (await json('/api/admin/data-protection/encrypt', { method: 'POST', headers: auth })).data;
    assert.ok(done.encrypted >= 2);
    assert.equal(done.users.sealed, done.users.total); assert.equal(done.people.sealed, done.people.total);
    assert.ok(!(await kv.cmd('HGET', 'users', 'g_old1')).includes('old@user.in'));
    assert.equal((await accounts.getUser('g_old1')).email, 'old@user.in');
    assert.equal((await json('/api/health')).data.encryption, 'on');

    // "Download my data": a signed-in member gets their account, profile and saved people.
    assert.equal((await json('/api/me/export')).status, 401, 'needs sign-in');
    await accounts.saveUser({ id: 'g_exp1', email: 'member@astaara.in', googleName: 'Member', profile: null, persona: 'astaara' });
    const g = { session: accounts.issueSession('g_exp1'), user: { id: 'g_exp1' } };
    const h = { 'x-astaara-session': g.session, 'Content-Type': 'application/json' };
    await people.save(g.user.id, { id: 'pg1', name: 'Kiran', relation: 'friend', notes: 'college friend' });
    const ex = await json('/api/me/export', { headers: h });
    assert.equal(ex.status, 200);
    assert.equal(ex.data.account.id, g.user.id);
    assert.equal(ex.data.people[0].name, 'Kiran'); assert.equal(ex.data.people[0].notes, 'college friend');
    assert.match(ex.headers.get('content-disposition'), /astaara-my-data\.json/);
    assert.equal(ex.headers.get('cache-control'), 'no-store');
  } finally { server.close(); server.closeAllConnections?.(); }
});
