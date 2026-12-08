import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Members get 20 questions a month and can buy more; Gossip packs are bought by UPI. Nothing bought expires.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.ASK_MONTHLY = '2';
process.env.SESSION_SECRET = 'allowances-test-secret-0123456789abcdef0123';
let fail = false; let n = 0; const statusOf = new Map();
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (req.url.startsWith('/v1/')) {
      if (fail) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"type":"error","error":{"type":"api_error","message":"down"}}'); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Answer.\nNEXT: a? | b? | c?' }] }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url === '/order/generate') { const id = `uro-${++n}`; statusOf.set(id, 'CREATED'); res.end(JSON.stringify({ status: 'success', data: { uroPayOrderId: id, upiString: 'upi://pay', qrCode: 'qr', amountInRupees: '109.00', orderStatus: 'CREATED' } })); }
    else if (req.url.startsWith('/order/status/')) res.end(JSON.stringify({ status: 'success', data: { orderStatus: statusOf.get(decodeURIComponent(req.url.split('/').pop())) } }));
    else res.end(JSON.stringify({ status: 'success', data: {} }));
  });
});
await new Promise((ok) => mock.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${mock.address().port}`;
process.env.UROPAY_API_URL = `http://localhost:${mock.address().port}`;
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
const credits = await import('../lib/credits.js');
const kv = await import('../lib/kv.js');
test.after(() => { mock.close(); mock.closeAllConnections?.(); });

test('members get a monthly allowance of questions, then use bought ones; packs are bigger for members', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const j = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'allow-pass-1', email: 'm@b.co' }));
    const wallet = credits.walletToken('allowwallet1');
    const h = { 'x-astaara-pass': token, 'x-astaara-wallet': wallet };
    const ask = () => j('/api/ask', { method: 'POST', headers: h, body: JSON.stringify({ question: 'When will I get married?', moonSign: 3, deviceId: 'allowdevice123456789', place: { lat: 12.97, lon: 77.59, tz: 330 } }) });

    assert.deepEqual((await j('/api/ask/balance', { headers: h })).data.monthLeft, 2);
    const a1 = await ask(); assert.equal(a1.status, 200); assert.equal(a1.data.paidWith, 'month'); assert.equal(a1.data.monthLeft, 1);
    fail = true; assert.equal((await ask()).status, 502); fail = false;
    assert.equal((await j('/api/ask/balance', { headers: h })).data.monthLeft, 1, 'a failed answer is not counted');
    assert.equal((await ask()).data.paidWith, 'month');
    const out = await ask();
    assert.equal(out.status, 402); assert.equal(out.data.pro, true); assert.match(out.data.error, /for this month/);

    // Bought questions are used next, and never expire (they live in the wallet, not in a month).
    await kv.cmd('HINCRBY', 'ask:credits', 'allowwallet1', 2);
    const w1 = await ask(); assert.equal(w1.data.paidWith, 'wallet'); assert.equal(w1.data.credits, 1);
    fail = true; assert.equal((await ask()).status, 502); fail = false;
    assert.equal((await j('/api/ask/balance', { headers: h })).data.credits, 1, 'a failed answer gives the bought question back');
    assert.equal((await ask()).data.paidWith, 'wallet'); assert.equal((await ask()).status, 402);

    // A member's pack is 20 questions, a non-member's is 5, for the same ₹109.
    const memberOrder = await j('/api/pass/upi/order', { method: 'POST', headers: h, body: JSON.stringify({ product: 'questions', email: 'm@b.co', name: 'M' }) });
    assert.equal(memberOrder.data.packSize, credits.PRO_PACK_SIZE);
    const guestOrder = await j('/api/pass/upi/order', { method: 'POST', body: JSON.stringify({ product: 'questions', email: 'g@b.co', name: 'G' }) });
    assert.equal(guestOrder.data.packSize, credits.PACK_SIZE);
    const orders = (await kv.allJSON('upi:orders'));
    assert.equal(orders.find((o) => o.uroPayOrderId === memberOrder.data.orderId).amountPaise, 10900);
    statusOf.set(memberOrder.data.orderId, 'COMPLETED');
    const done = await j(`/api/pass/upi/status/${memberOrder.data.orderId}?claim=${memberOrder.data.claim}`);
    assert.equal(done.data.credits, credits.PRO_PACK_SIZE, 'twenty questions delivered');
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('Gossip text packs are bought by UPI by members only, delivered once, and never expire', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const j = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const noPass = await j('/api/pass/upi/order', { method: 'POST', body: JSON.stringify({ product: 'gossip200', email: 'x@b.co', name: 'X' }) });
    assert.equal(noPass.status, 402); assert.equal(noPass.data.needPass, true);
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o2', paymentId: 'allow-pass-2', email: 'n@b.co' }));
    const h = { 'x-astaara-pass': token };
    const meta = (await j('/api/meta')).data;
    assert.deepEqual(meta.gossip.packs.map((p) => [p.id, p.texts, p.price]), [['gossip100', 100, 109], ['gossip200', 200, 209], ['gossip400', 400, 309]]);
    assert.equal(meta.gossip.monthly, 500); assert.equal(meta.ask.proPackSize, 20); assert.equal(meta.ask.monthly, 2); assert.equal(meta.ask.lifetimeMonthly, 200); assert.equal(meta.gossip.lifetimeDaily, 500);

    const o = await j('/api/pass/upi/order', { method: 'POST', headers: h, body: JSON.stringify({ product: 'gossip200', email: 'n@b.co', name: 'N' }) });
    assert.equal(o.status, 200); assert.equal(o.data.texts, 200);
    assert.equal((await kv.allJSON('upi:orders')).find((x) => x.uroPayOrderId === o.data.orderId).amountPaise, 20900);
    assert.equal((await j('/api/gossip/status', { headers: h })).data.bought, 0);
    // UroPay approves it later; the member's next visit settles it by itself (the 8-second check throttle is reset here).
    statusOf.set(o.data.orderId, 'COMPLETED');
    const row = (await kv.allJSON('upi:orders')).find((x) => x.uroPayOrderId === o.data.orderId);
    await kv.setJSON('upi:orders', row.uroPayOrderId, { ...row, checkedAt: 0 });
    const after = (await j('/api/gossip/status', { headers: h })).data;
    assert.equal(after.bought, 200); assert.equal(after.left, 500 + 200);
    // The phone then checks its own order: it is delivered, but never counted twice.
    const st = await j(`/api/pass/upi/status/${o.data.orderId}?claim=${o.data.claim}`);
    assert.equal(st.data.product, 'gossip'); assert.equal(st.data.texts, 200); assert.equal(st.data.bought, 200);
    assert.equal((await j('/api/gossip/status', { headers: h })).data.bought, 200);
  } finally { server.close(); server.closeAllConnections?.(); }
});
