import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// TEMPORARY feature: delete this file together with guest access.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.GOOGLE_CLIENT_ID = 'astaara-test.apps.googleusercontent.com';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.GUEST_QUESTIONS = '3';
let fail = false;
const claude = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (fail) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"type":"error","error":{"type":"api_error","message":"down"}}'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: JSON.parse(b).model, stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Answer.\nNEXT: a? | b? | c?' }] }));
  });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;

test('guests get a fixed number of questions in total; failed answers do not count', async () => {
  const { default: app } = await import('../server.js');
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const g = await fetch(`${base}/api/auth/guest`, { method: 'POST' }).then((r) => r.json());
    const h = { 'x-astaara-session': g.session, 'Content-Type': 'application/json' };
    const body = JSON.stringify({ question: 'When will I get married?', birth: { date: '1996-07-22', time: '08:15', timeKnown: true, tz: 330, lat: 19.07, lon: 72.88 }, place: { lat: 19.07, lon: 72.88, tz: 330 }, deviceId: 'guestdevice1234567' });
    const ask = () => fetch(`${base}/api/ask`, { method: 'POST', headers: h, body }).then(async (r) => ({ status: r.status, data: await r.json() }));
    let bal = await fetch(`${base}/api/ask/balance`, { headers: h }).then((r) => r.json());
    assert.equal(bal.guestLeft, 3); assert.equal(bal.guestTotal, 3); assert.equal(bal.free, 0);
    // a failed answer gives the question back
    fail = true; assert.equal((await ask()).status, 502); fail = false;
    assert.equal((await fetch(`${base}/api/ask/balance`, { headers: h }).then((r) => r.json())).guestLeft, 3);
    for (let i = 3; i >= 1; i--) {
      const r = await ask();
      assert.equal(r.status, 200); assert.equal(r.data.paidWith, 'guest'); assert.equal(r.data.guestLeft, i - 1);
    }
    const over = await ask();
    assert.equal(over.status, 402); assert.match(over.data.error, /all 3 guest questions/);
    bal = await fetch(`${base}/api/ask/balance`, { headers: h }).then((r) => r.json());
    assert.equal(bal.guestLeft, 0); assert.equal(bal.premium, false);
    // the rest of Pro stays unlocked for the guest
    assert.equal((await fetch(`${base}/api/secret`, { headers: h }).then((r) => r.json())).premium, true);
  } finally { server.close(); server.closeAllConnections?.(); claude.close(); }
});
