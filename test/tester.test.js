import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.ADMIN_PASSWORD = 'owner-secret-123';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
const claude = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: JSON.parse(b).model, stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Test answer.\nNEXT: a? | b? | c?' }] })); });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;
const { default: app } = await import('../server.js');
const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
const post = (path, body, headers = {}) => fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
const askBody = { question: 'When will I get married?', birth: { date: '1998-03-14', time: '06:30', timeKnown: true, tz: 330, lat: 28.61, lon: 77.21 }, place: { lat: 28.61, lon: 77.21, tz: 330 }, deviceId: 'testerdevice123456' };

test('tester mode: the Studio token makes questions free; nothing else does', async () => {
  assert.equal((await post('/api/admin/login', { password: 'wrong' })).status, 401);
  const { data: { token } } = await post('/api/admin/login', { password: 'owner-secret-123' });
  const admin = { 'x-astaara-admin': token };
  for (let i = 0; i < 4; i++) {
    const r = await post('/api/ask', askBody, admin);
    assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.paidWith, 'tester'); assert.equal(r.data.premium, true);
  }
  const st = await fetch(`${base}/api/pass/status`, { headers: admin }).then((r) => r.json());
  assert.equal(st.tester, true); assert.equal(st.premium, true);
  // An ordinary visitor: one free question, then the paywall.
  const other = { ...askBody, deviceId: 'ordinarydevice12345' };
  assert.equal((await post('/api/ask', other)).data.paidWith, 'free');
  assert.equal((await post('/api/ask', other)).status, 402);
  // A forged or tampered token is worthless.
  assert.equal((await post('/api/ask', other, { 'x-astaara-admin': `${Date.now() + 1e9}.${'0'.repeat(64)}` })).status, 402);
  assert.equal((await post('/api/ask', other, { 'x-astaara-admin': token.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')) })).status, 402);
  server.close(); claude.close();
});
