import test from 'node:test';
import assert from 'node:assert/strict';

// Every feature needs an account. Only sign-in itself, the language bar, health, webhooks, cron and the Studio login stay open.
process.env.VERCEL = '1';
process.env.GOOGLE_CLIENT_ID = 'astaara-test.apps.googleusercontent.com';
process.env.SESSION_SECRET = 'signin-required-test-secret-0123456789abcdef';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
const { default: app } = await import('../server.js');
const accounts = await import('../lib/accounts.js');
const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
await fetch(`${base}/api/meta`);
test.after(() => { server.close(); server.closeAllConnections?.(); });

const call = (path, method = 'GET', headers = {}, body) => fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));

test('without an account every feature route says sign in', async () => {
  const routes = [
    ['POST', '/api/chart'], ['POST', '/api/today'], ['GET', '/api/panchang'], ['GET', '/api/rashifal'], ['GET', '/api/ask/balance'], ['POST', '/api/ask'],
    ['GET', '/api/timing/decisions'], ['POST', '/api/timing'], ['POST', '/api/timing/brief'], ['POST', '/api/chart/premium'], ['GET', '/api/year/aries'], ['GET', '/api/secret'],
    ['POST', '/api/reunite'], ['GET', '/api/people'], ['POST', '/api/people'], ['POST', '/api/match'], ['POST', '/api/gossip'], ['GET', '/api/gossip/status'], ['POST', '/api/chatread'],
    ['POST', '/api/pass/upi/order'], ['POST', '/api/pass/upi/utr'], ['POST', '/api/pass/restore'], ['GET', '/api/pass/status'], ['POST', '/api/push/subscribe'],
  ];
  for (const [m, p] of routes) {
    const r = await call(p, m, {}, m === 'POST' ? {} : undefined);
    assert.equal(r.status, 401, `${m} ${p} should need sign-in, got ${r.status}`);
    assert.equal(r.data?.signIn, true, `${m} ${p} should tell the app to show sign-in`);
  }
});

test('a made-up or tester header does not replace an account', async () => {
  assert.equal((await call('/api/panchang', 'GET', { 'x-astaara-session': 'not-a-real-session' })).status, 401);
  assert.equal((await call('/api/today', 'POST', { 'x-astaara-admin': 'whatever', 'x-astaara-pass': 'whatever' }, {})).status, 401);
});

test('sign-in, language bar, health and the Studio login stay open', async () => {
  assert.equal((await call('/api/meta')).status, 200);
  assert.equal((await call('/api/health')).status, 200);
  assert.notEqual((await call('/api/auth/google', 'POST', {}, {})).data?.signIn, true);
  assert.notEqual((await call('/api/translate', 'POST', {}, { lang: 'hindi', texts: [] })).data?.signIn, true);
  assert.notEqual((await call('/api/admin/login', 'POST', {}, {})).data?.signIn, true);
  assert.notEqual((await call('/api/pass/upi/webhook', 'POST', {}, {})).data?.signIn, true);
});

test('a signed-in account gets through; the public search pages stay readable', async () => {
  const { user } = await accounts.upsertGoogleUser({ sub: 'req-1', email: 'req@example.com', name: 'Req' });
  const h = { 'x-astaara-session': accounts.issueSession(user.id) };
  assert.equal((await call('/api/panchang', 'GET', h)).status, 200);
  assert.equal((await call('/api/timing/decisions', 'GET', h)).status, 200);
  assert.equal((await call('/api/me', 'GET', h)).status, 200);
  const page = await fetch(`${base}/horoscope-today`);
  assert.equal(page.status, 200);
});
