import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.ADMIN_PASSWORD = 'studio-pass-123';
process.env.SESSION_SECRET = 'usage-test-secret-0123456789abcdef0123456789';
process.env.USD_INR = '100'; // round numbers
let n = 0; const statusOf = new Map();
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url.startsWith('/v1/')) {
      const body = JSON.parse(b);
      const text = body.system?.includes('You translate the interface') ? JSON.stringify(JSON.parse(body.messages[0].content.split('\n').slice(1).join('\n')).map((t) => `x:${t}`)) : 'Answer.\nNEXT: a? | b? | c?';
      res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 200 }, content: [{ type: 'text', text }] }));
    } else if (req.url === '/order/generate') { const id = `uro-${++n}`; statusOf.set(id, 'CREATED'); res.end(JSON.stringify({ status: 'success', data: { uroPayOrderId: id, upiString: 'upi://pay', qrCode: 'qr', amountInRupees: '599.00', orderStatus: 'CREATED' } })); }
    else if (req.url.startsWith('/order/status/')) res.end(JSON.stringify({ status: 'success', data: { orderStatus: statusOf.get(decodeURIComponent(req.url.split('/').pop())) } }));
    else res.end(JSON.stringify({ status: 'success', data: {} }));
  });
});
await new Promise((ok) => mock.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${mock.address().port}`;
process.env.UROPAY_API_URL = `http://localhost:${mock.address().port}`;
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
const { costInr, PRICES } = await import('../lib/usage.js');
test.after(() => { mock.close(); mock.closeAllConnections?.(); });

test('the Studio meters every AI call by feature and model, and counts revenue once', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const j = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
  try {
    await j('/api/meta');
    assert.equal((await j('/api/admin/ai-usage')).status, 401);
    const { token } = (await j('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'studio-pass-123' }) })).data;
    const admin = { Authorization: `Bearer ${token}` };
    const h = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'usage-pass', email: 'u@b.co' })) };

    // Four kinds of call: Shiva, the daily reading, an Ask question and a translation.
    await j('/api/shiva', { method: 'POST', headers: h, body: JSON.stringify({ text: 'hi', history: [{ r: 'her', t: 'Sit.' }, { r: 'me', t: 'hello' }, { r: 'her', t: 'Speak.' }] }) });
    await j('/api/today', { method: 'POST', headers: h, body: JSON.stringify({ ai: true, moonSign: 3, lang: 'english', name: 'U', place: { lat: 12.97, lon: 77.59, tz: 330 } }) });
    await j('/api/ask', { method: 'POST', headers: h, body: JSON.stringify({ question: 'When will I travel abroad?', moonSign: 3, deviceId: 'usagedevice123456789', place: { lat: 12.97, lon: 77.59, tz: 330 } }) });
    await j('/api/translate', { method: 'POST', body: JSON.stringify({ lang: 'kannada', texts: ['Your reading for today'] }) });

    const r = (await j('/api/admin/ai-usage', { headers: admin })).data;
    const by = Object.fromEntries(r.features.map((f) => [f.feature, f]));
    assert.deepEqual(Object.keys(by).sort(), ['ask', 'daily', 'shiva', 'translate']);
    const haiku = (1000 * PRICES['claude-haiku-5-5'][0] + 200 * PRICES['claude-haiku-5-5'][1]) / 1e6 * 100;
    const sonnet = (1000 * PRICES['claude-sonnet-5-5'][0] + 200 * PRICES['claude-sonnet-5-5'][1]) / 1e6 * 100;
    assert.ok(Math.abs(by.shiva.inr - haiku) < 1e-9); assert.equal(by.shiva.calls, 1);
    assert.ok(Math.abs(by.ask.inr - haiku) < 1e-9);
    assert.ok(Math.abs(by.daily.inr - sonnet) < 1e-9, 'the daily reading is priced as the middle model');
    assert.ok(Math.abs(costInr('claude-sonnet-5-5', 1000, 200) - sonnet) < 1e-9);
    assert.ok(Math.abs(r.today - (haiku * 3 + sonnet)) < 1e-9, 'today is the sum');
    assert.equal(r.days.length, 14);
    assert.equal(r.budget.usedPct, null, 'no payments yet, so no budget');

    // A paid Pass: counted once, spread over 36 months, budget = 10% after 18% GST.
    const o = (await j('/api/pass/upi/order', { method: 'POST', body: JSON.stringify({ product: 'pass', email: 'buyer@b.co', name: 'B' }) })).data;
    statusOf.set(o.orderId, 'COMPLETED');
    for (let i = 0; i < 3; i++) await j(`/api/pass/upi/status/${o.orderId}?claim=${o.claim}`);
    const r2 = (await j('/api/admin/ai-usage', { headers: admin })).data;
    assert.equal(r2.revenue.collected, 599, 'collected once, not three times');
    assert.ok(Math.abs(r2.revenue.recognisedGross - 599 / 36) < 1e-6);
    assert.ok(Math.abs(r2.revenue.recognisedNet - 599 / 36 / 1.18) < 1e-6);
    assert.ok(Math.abs(r2.budget.monthlyInr - 0.1 * 599 / 36 / 1.18) < 1e-6);
    assert.equal(r2.budget.pct, 10);
    assert.ok(r2.budget.usedPct > 0 && r2.budget.projected > 0);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('cached prompt reads cost a tenth of input and cache writes 1.25 times', async () => {
  const { costInr } = await import('../lib/usage.js');
  const base = costInr('claude-sonnet-5-5', 1000, 0);
  assert.ok(Math.abs(costInr('claude-sonnet-5-5', 0, 0, 1000, 0) - base * 0.1) < 1e-12);
  assert.ok(Math.abs(costInr('claude-sonnet-5-5', 0, 0, 0, 1000) - base * 1.25) < 1e-12);
});
