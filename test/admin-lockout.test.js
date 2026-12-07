import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VERCEL = '1';
process.env.ADMIN_PASSWORD = 'owner-secret-123';

test('Studio login locks a network out after 10 wrong passwords', async () => {
  const { default: app } = await import('../server.js');
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const login = (password) => fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) }).then((r) => r.status);
  try {
    assert.equal(await login('owner-secret-123'), 200, 'the right password works');
    for (let i = 0; i < 10; i++) assert.equal(await login(`guess-${i}`), 401);
    assert.equal(await login('guess-11'), 429);
    assert.equal(await login('owner-secret-123'), 429, 'even the right password waits until tomorrow');
  } finally { server.close(); server.closeAllConnections?.(); }
});
