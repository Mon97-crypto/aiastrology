import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.GOSSIP_TEXTS = '3';
process.env.GOSSIP_MONTHLY = '5';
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
test.after(() => { claude.close(); claude.closeAllConnections?.(); });
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('the gossip partner is Pass-only, cheap, friendly, and capped per day', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/gossip`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const n0 = calls.length;
    assert.equal((await post({ text: 'hi' })).status, 402);
    assert.equal(calls.length, n0, 'no AI call without a Pass');
    const h = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'gossip-pass-1', email: 'a@b.co' })) };

    assert.equal((await post({}, h)).status, 400);
    const r1 = await post({ text: 'my crush finally texted me', name: 'Ananya', lang: 'hindi', history: [{ r: 'her', t: 'hey you' }, { r: 'me', t: 'hi!' }, { r: 'her', t: 'tea?' }] }, h);
    assert.equal(r1.status, 200); assert.equal(r1.data.left, 2); assert.equal(r1.data.total, 3);
    assert.ok(!/[—–]/.test(r1.data.reply), 'no dashes');
    const sent = calls.at(-1);
    assert.equal(sent.model, 'claude-haiku-5-5', 'cheapest model');
    assert.ok(sent.max_tokens <= 400);
    assert.deepEqual(sent.thinking, { type: 'disabled' }, 'no thinking tokens for short friend texts');
    assert.ok(sent.messages.length <= 9, 'only the last 8 turns are sent');
    assert.equal(sent.messages[0].role, 'user', 'a leading friend message is dropped');
    assert.equal(sent.messages.at(-1).content, 'my crush finally texted me');
    assert.match(sent.system, /Amaayra/); assert.match(sent.system, /gossip partner/);
    assert.match(sent.system, /Tele-MANAS 14416/); assert.match(sent.system, /181/); assert.match(sent.system, /never graphic/); assert.match(sent.system, /Hindi, in Devanagari/);

    const r2 = await post({ text: 'see this chat', image: PNG }, h);
    assert.equal(r2.status, 200);
    assert.equal(calls.at(-1).messages.at(-1).content.find((c) => c.type === 'image').source.media_type, 'image/png');
    // A failed reply is not counted.
    fail = true; assert.equal((await post({ text: 'hello?' }, h)).status, 502); fail = false;
    const st = await fetch(`${base}/api/gossip/status`, { headers: h }).then((r) => r.json());
    assert.equal(st.left, 1);
    assert.equal((await post({ text: 'last one' }, h)).data.left, 0);
    const over = await post({ text: 'one more' }, h);
    assert.equal(over.status, 429); assert.match(over.data.error, /for today/);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('a monthly ceiling stops heavy use even when each day is under its limit', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers) => fetch(`${base}/api/gossip`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const h = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'o2', paymentId: 'gossip-pass-2', email: 'c@d.co' })) };
    // Simulate 4 earlier days: 4 texts used this month, none today.
    const { cmd } = await import('../lib/kv.js');
    const t = pay.verifyToken(h['x-astaara-pass']);
    const month = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7);
    await cmd('HINCRBY', `gossip:${month}`, `p_${t.id}`, 4);
    const first = await post({ text: 'hi' }, h);
    assert.equal(first.status, 200); assert.equal(first.data.left, 0, 'left is the smaller of today and this month');
    const over = await post({ text: 'again' }, h);
    assert.equal(over.status, 429); assert.match(over.data.error, /for this month/);
    // The refused text did not eat into today's allowance.
    assert.equal((await fetch(`${base}/api/gossip/status`, { headers: h }).then((r) => r.json())).left, 0);
  } finally { server.close(); server.closeAllConnections?.(); }
});
