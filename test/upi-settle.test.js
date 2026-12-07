import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// A question pack approved in UroPay after the phone stopped waiting must still arrive.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.ADMIN_PASSWORD = 'studio-pass-123';
const statusOf = new Map();
let n = 0;
const uro = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url === '/order/generate') {
      const id = `uro-${++n}`; statusOf.set(id, 'CREATED');
      res.end(JSON.stringify({ status: 'success', data: { uroPayOrderId: id, upiString: 'upi://pay', qrCode: 'qr', amountInRupees: '109.00', orderStatus: 'CREATED' } }));
    } else if (req.url.startsWith('/order/status/')) {
      res.end(JSON.stringify({ status: 'success', data: { orderStatus: statusOf.get(decodeURIComponent(req.url.split('/').pop())) } }));
    } else res.end(JSON.stringify({ status: 'success', data: {} }));
  });
});
await new Promise((ok) => uro.listen(0, ok));
process.env.UROPAY_API_URL = `http://localhost:${uro.address().port}`;
const { default: app } = await import('../server.js');
const credits = await import('../lib/credits.js');
test.after(() => { uro.close(); uro.closeAllConnections?.(); });

test('approved UPI question packs are delivered later, automatically or by hand from the Studio', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const json = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const buy = (walletToken) => json('/api/pass/upi/order', { method: 'POST', body: JSON.stringify({ product: 'questions', email: 'a@b.co', name: 'Ana', walletToken }) }).then((r) => r.data);
    // 1) A pack UroPay never marks paid: the owner sees it in the Studio and delivers it by hand.
    const o1 = await buy();
    assert.equal((await json('/api/admin/upi-orders')).status, 401);
    const { token } = (await json('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'studio-pass-123' }) })).data;
    const auth = { Authorization: `Bearer ${token}` };
    assert.equal((await json('/api/admin/upi-orders', { headers: auth })).data.orders.find((o) => o.id === o1.orderId).status, 'CREATED');
    const d = await json(`/api/admin/upi-orders/${o1.orderId}/deliver`, { method: 'POST', headers: auth });
    assert.equal(d.data.credits, credits.PACK_SIZE);
    assert.equal((await json(`/api/admin/upi-orders/${o1.orderId}/deliver`, { method: 'POST', headers: auth })).data.credits, credits.PACK_SIZE, 'never doubled');
    // The phone collects it with its claim code the next time it opens.
    const st = (await json(`/api/pass/upi/status/${o1.orderId}?claim=${o1.claim}`)).data;
    assert.equal(st.status, 'COMPLETED'); assert.equal(st.credits, credits.PACK_SIZE);
    const wallet = st.walletToken;

    // 2) A top-up approved in UroPay after the phone stopped waiting arrives on the next check by itself.
    const o2 = await buy(wallet);
    statusOf.set(o2.orderId, 'COMPLETED');
    const bal = await json('/api/ask/balance', { headers: { 'x-astaara-wallet': wallet } });
    assert.equal(bal.data.credits, credits.PACK_SIZE * 2);
    assert.equal((await json('/api/admin/upi-orders', { headers: auth })).data.orders.find((o) => o.id === o2.orderId).status, 'COMPLETED');
  } finally { server.close(); server.closeAllConnections?.(); }
});
