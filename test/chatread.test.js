import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
const prompts = [];
let reply = JSON.stringify({ verdict: 'gossip_partner', romantic: 22, gossip: 84, talksMore: 'you', headline: 'Rohan enjoys chatting with you, but it is not romantic.',
  signals: [{ kind: 'gossip', title: 'Talks about everyone else', detail: 'Most messages are about friends and office drama.' }, { kind: 'bogus', title: 'Never plans to meet', detail: 'Your offer got "haha sure sometime".' }, { kind: 'green', title: '', detail: 'dropped: no title' }],
  next: 'Ask him directly for a coffee on Saturday.', followUps: ['Should I ask him out?', 'Is he shy?', 'What if he says no?'] });
const claude = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    prompts.push(JSON.parse(b));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: reply }] }));
  });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;
const { default: app } = await import('../server.js');
const pay = await import('../lib/payments.js');
test.after(() => { claude.close(); claude.closeAllConnections?.(); });

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('the Chat Reader is for Pass holders only and returns a clean, structured reading', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/chatread`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const before = prompts.length;
    const free = await post({ images: [PNG] });
    assert.equal(free.status, 402); assert.equal(free.data.needPass, true);
    assert.equal(prompts.length, before, 'no AI call for non-pass users');

    const token = pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'chat-pass-1', email: 'a@b.co' }));
    const h = { 'x-astaara-pass': token };
    assert.equal((await post({}, h)).status, 400, 'needs a screenshot');
    assert.equal((await post({ images: ['data:text/html;base64,AAAA'] }, h)).status, 400, 'only images');

    const ok = await post({ images: [PNG, PNG], them: 'Rohan', relation: 'A crush', note: 'Is he into me?', lang: 'hindi', deviceId: 'chatdevice123456789' }, h);
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal(ok.data.verdict, 'gossip_partner'); assert.equal(ok.data.gossip, 84); assert.equal(ok.data.talksMore, 'you');
    assert.equal(ok.data.signals.length, 2, 'signals without a title are dropped');
    assert.equal(ok.data.signals[1].kind, 'amber', 'unknown kinds fall back to amber');
    assert.equal(ok.data.followUps.length, 3);
    const sent = prompts.at(-1).messages[0].content;
    assert.equal(sent.filter((c) => c.type === 'image').length, 2);
    const text = sent.find((c) => c.type === 'text').text;
    assert.match(text, /Rohan/); assert.match(text, /gossip partner/); assert.match(text, /Hindi, in Devanagari/); assert.match(text, /never repeat phone numbers/);

    // A garbled model answer is refunded, never shown as a half-reading.
    reply = 'I cannot help with that';
    const bad = await post({ images: [PNG] }, h);
    assert.equal(bad.status, 502);
  } finally { server.close(); server.closeAllConnections?.(); }
});
