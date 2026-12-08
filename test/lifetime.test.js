import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// The ₹7,999 Lifetime tier: 200 questions a month and 500 Gossip texts a day (the 3-year Pass gets 20 and 500 a month).
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.SESSION_SECRET = 'lifetime-test-secret-0123456789abcdef0123';
process.env.ASK_MONTHLY = '2'; process.env.ASK_MONTHLY_LIFETIME = '4';
process.env.GOSSIP_MONTHLY = '2'; process.env.GOSSIP_DAILY_LIFETIME = '3';
let n = 0; const statusOf = new Map();
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (req.url.startsWith('/v1/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Answer.\nNEXT: a? | b? | c?' }] }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url === '/order/generate') { const id = `uro-${++n}`; statusOf.set(id, 'CREATED'); res.end(JSON.stringify({ status: 'success', data: { uroPayOrderId: id, upiString: 'upi://pay', qrCode: 'qr', amountInRupees: '7999.00', orderStatus: 'CREATED' } })); }
    else if (req.url.startsWith('/order/status/')) res.end(JSON.stringify({ status: 'success', data: { orderStatus: statusOf.get(decodeURIComponent(req.url.split('/').pop())) } }));
    else res.end(JSON.stringify({ status: 'success', data: {} }));
  });
});
await new Promise((ok) => mock.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${mock.address().port}`;
process.env.UROPAY_API_URL = `http://localhost:${mock.address().port}`;
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
const kv = await import('../lib/kv.js');
test.after(() => { mock.close(); mock.closeAllConnections?.(); });

test('Lifetime members get the bigger allowances, and the ₹7,999 order delivers a lifetime pass', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const j = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    await j('/api/meta'); // starts the server's secret
    const three = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'a', paymentId: 'tier-pass', email: 'p@b.co' })) };
    const life = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'b', paymentId: 'tier-life', email: 'l@b.co', tier: 'lifetime' })) };
    const ask = (h) => j('/api/ask/balance', { headers: h });
    assert.equal((await ask(three)).data.monthTotal, 2); assert.equal((await ask(three)).data.lifetime, false);
    assert.equal((await ask(life)).data.monthTotal, 4); assert.equal((await ask(life)).data.lifetime, true);

    // Gossip: the 3-year Pass counts per month, Lifetime per day.
    const g = (h) => j('/api/gossip/status', { headers: h });
    const a = (await g(three)).data; const b = (await g(life)).data;
    assert.equal(a.period, 'month'); assert.equal(a.total, 2); assert.equal(a.lifetime, false);
    assert.equal(b.period, 'day'); assert.equal(b.total, 3); assert.equal(b.lifetime, true);
    assert.equal(b.resets, new Date(Date.now() + 330 * 60000 + 86400000).toISOString().slice(0, 10), 'a lifetime day resets tomorrow');
    const say = (h) => j('/api/gossip', { method: 'POST', headers: h, body: JSON.stringify({ text: 'hello' }) });
    for (let i = 0; i < 3; i++) assert.equal((await say(life)).status, 200);
    const stop = await say(life); assert.equal(stop.status, 429); assert.match(stop.data.error, /for today/);
    for (let i = 0; i < 2; i++) assert.equal((await say(three)).status, 200);
    assert.match((await say(three)).data.error, /for this month/);

    // The Lifetime order: ₹7,999, delivered as a pass that never ends.
    const o = await j('/api/pass/upi/order', { method: 'POST', body: JSON.stringify({ product: 'lifetime', email: 'buyer@b.co', name: 'Buyer' }) });
    assert.equal(o.status, 200);
    assert.equal((await kv.allJSON('upi:orders')).find((x) => x.uroPayOrderId === o.data.orderId).amountPaise, 799900);
    statusOf.set(o.data.orderId, 'COMPLETED');
    const done = (await j(`/api/pass/upi/status/${o.data.orderId}?claim=${o.data.claim}`)).data;
    assert.equal(done.product, 'pass'); assert.equal(done.expiresAt, pay.LIFETIME_UNTIL);
    assert.equal(pay.verifyToken(done.token).expiresAt, pay.LIFETIME_UNTIL);
    const meta = (await j('/api/meta')).data.pass;
    assert.equal(meta.price, 599); assert.equal(meta.years, 3); assert.equal(meta.lifetimePrice, 7999);
  } finally { server.close(); server.closeAllConnections?.(); }
});
