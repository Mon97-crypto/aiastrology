import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.GOSSIP_MONTHLY = '3';
process.env.SHIVA_DEEP_MONTHLY = '2';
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
const charter = (await import('node:fs')).readFileSync('docs/shiva/charter.md', 'utf8');

test('Shiva is Pass-only and cheap, with a monthly allowance and messages that never expire', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/shiva`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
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
    const sys = sent.system.map((b) => b.text).join('\n');
    assert.match(sys, /You are Shiva/); assert.match(sys, /Tele-MANAS 14416/); assert.match(sys, /first name is Ananya/);
    assert.ok(sys.includes(charter), 'the whole charter is sent as the instructions');
    assert.deepEqual(sent.system[0].cache_control, { type: 'ephemeral' }, 'the charter is cached');

    assert.equal((await post({ text: 'a second message' }, h)).status, 200);
    fail = true; assert.equal((await post({ text: 'hello?' }, h)).status, 502); fail = false;
    assert.equal((await fetch(`${base}/api/shiva/status`, { headers: h }).then((r) => r.json())).left, 1, 'a failed reply is not counted');
    assert.equal((await post({ text: 'last one' }, h)).data.left, 0);

    // Out of texts: the answer says so and lists the packs.
    const over = await post({ text: 'one more' }, h);
    assert.equal(over.status, 429); assert.equal(over.data.needTexts, true); assert.match(over.data.error, /messages/);
    assert.deepEqual(over.data.packs.map((p) => [p.texts, p.price]), [[100, 109], [200, 209], [400, 309]]);

    // Bought texts are used after the month's, and never expire.
    await kv.cmd('HINCRBY', 'gossip:credits', who, 2);
    const a = await post({ text: 'bought text' }, h);
    assert.equal(a.status, 200); assert.equal(a.data.bought, 1); assert.equal(a.data.left, 1);
    fail = true; assert.equal((await post({ text: 'fails' }, h)).status, 502); fail = false;
    assert.equal((await fetch(`${base}/api/shiva/status`, { headers: h }).then((r) => r.json())).bought, 1, 'a failed reply gives a bought text back');
    assert.equal((await post({ text: 'bought 2' }, h)).data.left, 0);
    assert.equal((await post({ text: 'none left' }, h)).status, 429);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('the charter module matches the master copy, and the reply always carries the helpline when someone writes about ending their life', async () => {
  const mod = (await import('../lib/shiva-charter.js')).default;
  assert.equal(mod, charter, 'lib/shiva-charter.js must be regenerated from docs/shiva/charter.md');
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/shiva`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'shiva-pass-2', email: 'c@b.co' }));
    const h = { 'x-astaara-pass': token };
    const calm = await post({ text: 'I want to die' }, h);
    assert.equal(calm.status, 200);
    assert.match(calm.data.reply, /14416/, 'the helpline is added when the AI did not include it');
    const fine = await post({ text: 'I want to cook dinner' }, h);
    assert.doesNotMatch(fine.data.reply, /14416/, 'ordinary messages are left alone');
    // No screenshots in Shiva: an attached image is ignored, not forwarded.
    const n = calls.length;
    await post({ text: 'hello', image: 'data:image/png;base64,AAAA' }, h);
    assert.ok(!JSON.stringify(calls.at(-1)).includes('base64'), 'images are never sent to the model');
    assert.equal(calls.length, n + 1);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('the stronger model answers the first reply and long heartfelt messages, within a monthly limit; failures give it back', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers) => fetch(`${base}/api/shiva`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  const model = () => calls.at(-1).model;
  const mid = [{ r: 'her', t: 'Come, sit.' }, { r: 'me', t: 'hello' }, { r: 'her', t: 'I am here.' }];
  const long = 'My father passed away last month and every night the house feels so empty that I cannot sleep, and everyone keeps telling me it will be fine.';
  try {
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'shiva-deep-1', email: 'd@b.co' }));
    const h = { 'x-astaara-pass': token };
    await kv.cmd('HINCRBY', 'gossip:credits', `p_${pay.verifyToken(token).id}`, 20);
    assert.equal((await post({ text: 'hello' }, h)).status, 200); assert.equal(model(), 'claude-sonnet-5-5', 'the first reply is the stronger model');
    assert.equal((await post({ text: 'ok', history: mid }, h)).status, 200); assert.equal(model(), 'claude-haiku-5-5', 'a short follow-up is the cheap model');
    assert.equal((await post({ text: long, history: mid }, h)).status, 200); assert.equal(model(), 'claude-sonnet-5-5', 'a long heartfelt message is the stronger model');
    assert.equal((await post({ text: long, history: mid }, h)).status, 200); assert.equal(model(), 'claude-haiku-5-5', 'after the monthly limit (2 here) it is the cheap model');
    assert.equal((await post({ text: 'hello again' }, h)).status, 200); assert.equal(model(), 'claude-haiku-5-5', 'even a first reply, once the limit is used');

    // A failed reply does not use up the allowance.
    const token2 = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'shiva-deep-2', email: 'e@b.co' }));
    const h2 = { 'x-astaara-pass': token2 };
    await kv.cmd('HINCRBY', 'gossip:credits', `p_${pay.verifyToken(token2).id}`, 20);
    fail = true; assert.equal((await post({ text: 'hello' }, h2)).status, 502); fail = false;
    assert.equal((await post({ text: 'hello' }, h2)).status, 200); assert.equal(model(), 'claude-sonnet-5-5', 'the failed try gave its stronger reply back');
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('each message carries only the library entries that fit it, after the cached charter', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers) => fetch(`${base}/api/shiva`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'shiva-lib-1', email: 'f@b.co' }));
    const h = { 'x-astaara-pass': token };
    await kv.cmd('HINCRBY', 'gossip:credits', `p_${pay.verifyToken(token).id}`, 20);
    await post({ text: 'My neighbour says Vishnu is greater than Shiva and laughed at me' }, h);
    const sys = calls.at(-1).system;
    assert.equal(sys.length, 3); assert.ok(sys[0].cache_control && !sys[1].cache_control, 'only the charter is cached; the entries change per message');
    assert.match(sys[1].text, /The endless pillar of light/); assert.match(sys[1].text, /Harihara/);
    assert.doesNotMatch(sys[1].text, /Ganga held in the matted hair/, 'unrelated entries are left out');
    assert.ok(sys[1].text.length < 7000, 'a handful of entries, not the whole library');
  } finally { server.close(); server.closeAllConnections?.(); }
});
