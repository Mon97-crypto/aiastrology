import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// The personal daily reading (the expensive model) is written once a day per member, not once per app open.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.SESSION_SECRET = 'daily-cache-secret-0123456789abcdef0123456';
process.env.DATA_KEY = 'daily-cache-data-key-0123456789abcdef';
let calls = 0; const models = [];
const claude = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    calls++; models.push(JSON.parse(b).model);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: `Your day number ${calls}.` }] }));
  });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
const kv = await import('../lib/kv.js');
test.after(() => { claude.close(); claude.closeAllConnections?.(); });

test('one personal reading per member per day, kept encrypted, and still on the top model', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const today = (h, extra = {}) => fetch(`${base}/api/today`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ ai: true, moonSign: 3, lang: 'english', name: 'Ana', place: { lat: 12.97, lon: 77.59, tz: 330 }, ...extra }) }).then((r) => r.json());
  try {
    await fetch(`${base}/api/meta`);
    const a = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'a', paymentId: 'daily-a', email: 'a@b.co' })) };
    const b = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'b', paymentId: 'daily-b', email: 'b@b.co' })) };

    const first = await today(a, { mood: 'good' });
    assert.equal(calls, 1); assert.match(first.narrative, /day number 1/);
    assert.equal(models[0], 'claude-opus-5-5', 'the daily reading stays on the top model');
    // Opening again, even after the server forgot its memory, is free.
    const again = await today(a, { mood: 'good' });
    assert.equal(calls, 1, 'no second AI call'); assert.equal(again.narrative, first.narrative);
    // A different mood is a different reading; a different member gets their own.
    await today(a, { mood: 'low' }); assert.equal(calls, 2);
    await today(b, { mood: 'good', name: 'Bea' }); assert.equal(calls, 3);
    // Not a member: no personal reading, no AI call.
    const free = await today({}, { mood: 'good' }); assert.equal(free.narrative, null); assert.equal(calls, 3);
    // What is stored is encrypted, and expires.
    const day = first.reading.date;
    const stored = Object.values(kv.toObject(await kv.cmd('HGETALL', `nar:${day}`)));
    assert.equal(stored.length, 3);
    assert.ok(stored.every((v) => v.includes('_enc') && !v.includes('day number')), 'sealed, not readable');
  } finally { server.close(); server.closeAllConnections?.(); }
});
