import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// What has to keep working at 100,000 members: no request loads every order, and rate limits are shared.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.ADMIN_PASSWORD = 'studio-pass-123';
process.env.SESSION_SECRET = 'scale-test-secret-0123456789abcdef0123456789';
process.env.LEGACY_ORDER_SCAN_MAX = '0'; // no table scans at all: indexes only
let n = 0; const statusOf = new Map();
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url === '/order/generate') { const id = `uro-${++n}`; statusOf.set(id, 'CREATED'); res.end(JSON.stringify({ status: 'success', data: { uroPayOrderId: id, upiString: 'upi://pay', qrCode: 'qr', amountInRupees: '209.00', orderStatus: 'CREATED' } })); }
    else if (req.url.startsWith('/order/status/')) res.end(JSON.stringify({ status: 'success', data: { orderStatus: statusOf.get(decodeURIComponent(req.url.split('/').pop())) } }));
    else if (req.url === '/order/update') { statusOf.set(JSON.parse(b).uroPayOrderId, 'UTR_SUBMITTED'); res.end(JSON.stringify({ status: 'success', data: { orderStatus: 'UTR_SUBMITTED' } })); }
    else res.end(JSON.stringify({ status: 'success', data: {} }));
  });
});
await new Promise((ok) => mock.listen(0, ok));
process.env.UROPAY_API_URL = `http://localhost:${mock.address().port}`;
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
const kv = await import('../lib/kv.js');
const { limited, hits } = await import('../lib/ratelimit.js');
test.after(() => { mock.close(); mock.closeAllConnections?.(); });

const j = (base) => (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));

test('orders are found through indexes, never by loading every order', async () => {
  const server = app.listen(0); const api = j(`http://localhost:${server.address().port}`);
  try {
    await api('/api/meta');
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'scale-pass', email: 's@b.co' }));
    const h = { 'x-astaara-pass': token };
    const who = `p_${pay.verifyToken(token).id}`;
    const day = new Date().toISOString().slice(0, 10);

    // A normal order is indexed for its owner, its email and its day.
    const o = (await api('/api/pass/upi/order', { method: 'POST', headers: h, body: JSON.stringify({ product: 'gossip200', email: 's@b.co', name: 'S' }) })).data;
    assert.ok(await kv.cmd('HGET', `upi:open:${who}`, o.orderId), 'open index');
    assert.ok(await kv.cmd('HGET', `upi:day:${day}`, o.orderId), 'day index');
    // An old-style order written without any index is not found: nothing scans the table.
    await kv.setJSON('upi:orders', 'legacy-1', { uroPayOrderId: 'legacy-1', product: 'gossip400', texts: 400, gossipWho: who, status: 'CREATED', createdAt: Date.now() - 1000, email: 's@b.co', amountPaise: 30900 });
    statusOf.set('legacy-1', 'COMPLETED');

    // UroPay approves the indexed order later: the member's next visit delivers it, and only it.
    statusOf.set(o.orderId, 'COMPLETED');
    const row = await kv.getJSON('upi:orders', o.orderId); await kv.setJSON('upi:orders', o.orderId, { ...row, checkedAt: 0 });
    const st = (await api('/api/gossip/status', { headers: h })).data;
    assert.equal(st.bought, 200, 'the indexed order is delivered, the unindexed one is not touched');
    assert.equal(await kv.cmd('HGET', `upi:open:${who}`, o.orderId), null, 'a delivered order leaves the open index');

    // The Studio list comes from the day index: the new order, not the unindexed one.
    const { token: admin } = (await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'studio-pass-123' }) })).data;
    const list = (await api('/api/admin/upi-orders', { headers: { Authorization: `Bearer ${admin}` } })).data.orders;
    assert.ok(list.some((x) => x.id === o.orderId)); assert.ok(!list.some((x) => x.id === 'legacy-1'));

    // Restoring a payment by email also goes through its index.
    const p = (await api('/api/pass/upi/order', { method: 'POST', body: JSON.stringify({ product: 'pass', email: 'r@b.co', name: 'R' }) })).data;
    const r = await api('/api/pass/restore', { method: 'POST', body: JSON.stringify({ email: 'r@b.co', paymentId: '412345678901' }) });
    assert.equal(r.status, 200); assert.equal(r.data.pending, true); assert.equal(r.data.orderId, p.orderId);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('rate limits are shared across server instances and never store an IP address', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const hit = (ip) => fetch(`${base}/api/pass/restore`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify({ email: 'x@y.co', paymentId: 'nothing' }) }).then((r) => r.status);
    for (let i = 0; i < 30; i++) assert.notEqual(await hit('198.51.100.7'), 429);
    assert.equal(await hit('198.51.100.7'), 429, 'the 31st attempt from one network is refused');
    assert.notEqual(await hit('203.0.113.9'), 429, 'another network is unaffected');
    // The count lives in storage (so any instance sees it) under a keyed hash, not the address.
    const all = Object.entries(kv.toObject(await kv.cmd('HGETALL', `rl:${day}:restore`)));
    assert.ok(all.length >= 2, 'one entry per network');
    for (const [field] of all) assert.match(field, /^[0-9a-f]{20}$/);
    assert.ok(!JSON.stringify(all).includes('198.51.100.7'));
    assert.equal(Math.max(...all.map(([, v]) => Number(v))), 31);
  } finally { server.close(); server.closeAllConnections?.(); }

  // Very busy routes sync with storage once per N hits, so the shared count stays global but cheap.
  const req = { ip: '192.0.2.44' };
  for (let i = 0; i < 45; i++) await limited(req, 'busy-test', 1000, { every: 20 });
  const synced = Object.values(kv.toObject(await kv.cmd('HGETALL', `rl:${day}:busy-test`))).map(Number);
  assert.deepEqual(synced, [40]);
  assert.equal(await limited(req, 'cap-test', 2), false); await limited(req, 'cap-test', 2); assert.equal(await limited(req, 'cap-test', 2), true);
  assert.equal(await hits(req, 'sum-test', 5), 5);
});
