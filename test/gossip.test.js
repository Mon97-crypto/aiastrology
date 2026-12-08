import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.GOSSIP_MONTHLY = '3';
const calls = []; let fail = false;
const claude = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    calls.push(JSON.parse(b));
    if (fail) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"type":"error","error":{"type":"api_error","message":"down"}}'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'wait WHAT, tell me everything — who said that?' }] }));
  });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
const kv = await import('../lib/kv.js');
test.after(() => { claude.close(); claude.closeAllConnections?.(); });
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('Amaayra is Pass-only, cheap and friendly, with a monthly allowance and texts that never expire', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/gossip`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const n0 = calls.length;
    assert.equal((await post({ text: 'hi' })).status, 402);
    assert.equal(calls.length, n0, 'no AI call without a Pass');
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'gossip-pass-1', email: 'a@b.co' }));
    const h = { 'x-astaara-pass': token };
    const who = `p_${pay.verifyToken(token).id}`;

    assert.equal((await post({}, h)).status, 400);
    const r1 = await post({ text: 'my crush finally texted me', name: 'Ananya', lang: 'hindi', history: [{ r: 'her', t: 'hey you' }, { r: 'me', t: 'hi!' }, { r: 'her', t: 'tea?' }] }, h);
    assert.equal(r1.status, 200); assert.equal(r1.data.left, 2); assert.equal(r1.data.total, 3);
    assert.ok(!/[—–]/.test(r1.data.reply), 'no dashes');
    const sent = calls.at(-1);
    assert.equal(sent.model, 'claude-haiku-5-5', 'cheapest model');
    assert.deepEqual(sent.thinking, { type: 'disabled' });
    assert.ok(sent.messages.length <= 9, 'only the last 8 turns are sent');
    assert.match(sent.system, /Amaayra/); assert.match(sent.system, /Tele-MANAS 14416/);

    assert.equal((await post({ text: 'see this chat', image: PNG }, h)).status, 200);
    fail = true; assert.equal((await post({ text: 'hello?' }, h)).status, 502); fail = false;
    assert.equal((await fetch(`${base}/api/gossip/status`, { headers: h }).then((r) => r.json())).left, 1, 'a failed reply is not counted');
    assert.equal((await post({ text: 'last one' }, h)).data.left, 0);

    // Out of texts: the answer says so and lists the packs.
    const over = await post({ text: 'one more' }, h);
    assert.equal(over.status, 429); assert.equal(over.data.needTexts, true);
    assert.deepEqual(over.data.packs.map((p) => [p.texts, p.price]), [[100, 109], [200, 209], [400, 309]]);

    // Bought texts are used after the month's, and never expire.
    await kv.cmd('HINCRBY', 'gossip:credits', who, 2);
    const a = await post({ text: 'bought text' }, h);
    assert.equal(a.status, 200); assert.equal(a.data.bought, 1); assert.equal(a.data.left, 1);
    fail = true; assert.equal((await post({ text: 'fails' }, h)).status, 502); fail = false;
    assert.equal((await fetch(`${base}/api/gossip/status`, { headers: h }).then((r) => r.json())).bought, 1, 'a failed reply gives a bought text back');
    assert.equal((await post({ text: 'bought 2' }, h)).data.left, 0);
    assert.equal((await post({ text: 'none left' }, h)).status, 429);
  } finally { server.close(); server.closeAllConnections?.(); }
});
