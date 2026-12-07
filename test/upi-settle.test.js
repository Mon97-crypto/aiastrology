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
    } else if (req.url === '/order/update') {
      // UroPay checks the reference against the bank: a made-up one is refused.
      const { uroPayOrderId, referenceNumber } = JSON.parse(b);
      if (referenceNumber === '999999999999') { res.end(JSON.stringify({ status: 'error', message: 'Invalid UTR' })); return; }
      statusOf.set(uroPayOrderId, 'UTR_SUBMITTED');
      res.end(JSON.stringify({ status: 'success', data: { orderStatus: 'UTR_SUBMITTED' } }));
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

test('a customer on a new phone restores with email and UTR, even if they never typed the UTR in the app', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const json = (path, body) => fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.7.7.7' }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const pay = await import('../lib/payments.js');
    // Pays for a pass, closes the app before typing the UTR, then loses the phone.
    const o = (await json('/api/pass/upi/order', { email: 'ravi@b.co', name: 'Ravi' })).data;
    assert.equal((await json('/api/pass/restore', { email: 'ravi@b.co', paymentId: '999999999999' })).status, 404, 'a made-up UTR unlocks nothing');
    assert.equal((await json('/api/pass/restore', { email: 'other@b.co', paymentId: '412345678901' })).status, 404, 'wrong email finds nothing');
    const first = await json('/api/pass/restore', { email: 'ravi@b.co', paymentId: '4123 4567 8901' });
    assert.equal(first.status, 200);
    assert.equal(first.data.pending, true, 'found and sent to UroPay; waiting for the bank');
    assert.equal(first.data.orderId, o.orderId);
    assert.ok(first.data.claim, 'the new phone can wait for it with this claim code');
    // The bank confirms; trying again now unlocks the pass.
    statusOf.set(o.orderId, 'COMPLETED');
    const st = (await json('/api/pass/restore', { email: 'ravi@b.co', paymentId: '412345678901' })).data;
    assert.ok(st.token);
    // Restoring again later (another phone) gives the same pass, never a second one.
    const before = (await pay.stats()).total;
    const again = await json('/api/pass/restore', { email: 'ravi@b.co', paymentId: '412345678901' });
    assert.equal(again.status, 200); assert.ok(again.data.token); assert.equal(again.data.expiresAt, st.expiresAt);
    assert.equal((await pay.stats()).total, before);
    // The same UTR cannot be used for anyone else's order.
    await json('/api/pass/upi/order', { email: 'sam@b.co', name: 'Sam' });
    assert.equal((await json('/api/pass/restore', { email: 'sam@b.co', paymentId: '412345678901' })).status, 404);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('a pass delivered by hand with its UTR can be restored by the customer', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const json = (path, body, headers = {}) => fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.8.8.8', ...headers }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const o = (await json('/api/pass/upi/order', { email: 'meera@b.co', name: 'Meera' })).data;
    const { token } = (await json('/api/admin/login', { password: 'studio-pass-123' })).data;
    const auth = { Authorization: `Bearer ${token}` };
    assert.equal((await json(`/api/admin/upi-orders/${o.orderId}/deliver`, { utr: '12345' }, auth)).status, 400);
    const d = await json(`/api/admin/upi-orders/${o.orderId}/deliver`, { utr: '512345678901' }, auth);
    assert.equal(d.status, 200); assert.equal(d.data.order.utr, '512345678901');
    const r = await json('/api/pass/restore', { email: 'meera@b.co', paymentId: '512345678901' });
    assert.equal(r.status, 200); assert.ok(r.data.token);
  } finally { server.close(); server.closeAllConnections?.(); }
});
