import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Run the real server in memory mode, with UroPay configured so the free-tier limit applies,
// and a stand-in for Claude that records what it was sent.
process.env.VERCEL = '1';
process.env.GOOGLE_CLIENT_ID = 'astaara-test.apps.googleusercontent.com';
process.env.UROPAY_API_KEY = 'test-key';
process.env.UROPAY_SECRET = 'test-secret';
process.env.UROPAY_VPA = 'astaara@upi';
process.env.ANTHROPIC_API_KEY = 'test';
let sentToClaude = null;
const claude = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; });
  req.on('end', () => {
    sentToClaude = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: sentToClaude.model, stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'text', text: 'His Moon was in his 8th yesterday.\nNEXT: When should I text him? | Is he still interested? | What does he need?' }] }));
  });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;

const { default: app } = await import('../server.js');
const people = await import('../lib/people.js');
const accounts = await import('../lib/accounts.js');
const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
await fetch(`${base}/api/meta`); // runs start-up (signing secret)

const { user } = await accounts.upsertGoogleUser({ sub: 'vault-1', email: 'vault@example.com', name: 'Vault' });
const session = accounts.issueSession(user.id);
const call = (path, method = 'GET', body) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', 'x-astaara-session': session }, body: body && JSON.stringify(body) })
  .then(async (r) => ({ status: r.status, data: await r.json() }));
const me = { birth: { date: '1998-03-14', time: '06:30', timeKnown: true, tz: 330, lat: 28.61, lon: 77.21 }, place: { lat: 28.61, lon: 77.21, tz: 330 }, deviceId: 'device1234567890' };

test('person validation', () => {
  assert.ok(people.cleanPerson({ relation: 'crush' }).error);
  assert.ok(people.cleanPerson({ name: 'Rohan' }).error);
  assert.ok(people.cleanPerson({ name: 'Rohan', moonSign: 3, nakshatra: 40 }).error);
  const { person } = people.cleanPerson({ name: '  Rohan ', relation: 'nonsense', date: '1997-08-21' });
  assert.equal(person.name, 'Rohan'); assert.equal(person.relation, 'friend'); assert.equal(person.timeKnown, false);
});

test('snapshot reads their sky on the chosen day', () => {
  const { person } = people.cleanPerson({ name: 'Rohan', relation: 'crush', date: '1997-08-21', time: '09:15' });
  const s = people.snapshot({ date: '1998-03-14', time: '06:30', timeKnown: true, tz: 330 }, person, { place: me.place, date: '2026-12-05' });
  assert.equal(s.date, '2026-12-05'); assert.equal(s.bond.kind, 'romantic'); assert.equal(s.bond.max, 36);
  assert.ok(s.theirs.moonHouse >= 1 && s.theirs.moonHouse <= 12);
  if (s.theirs.chandrashtama) assert.match(s.signals[0], /Chandrashtama/);
  const boss = people.snapshot({ moonSign: 3, nakshatra: 7 }, { ...person, relation: 'boss' }, { place: me.place });
  assert.equal(boss.bond.kind, 'working'); assert.equal(boss.bond.max, 14);
});

test('People Vault API: sign-in, free limit, snapshot and a paid question with a screenshot', async () => {
  const anon = await fetch(`${base}/api/people`);
  assert.equal(anon.status, 401);
  const first = await call('/api/people', 'POST', { person: { name: 'Rohan', relation: 'crush', date: '1997-08-21', time: '09:15' } });
  assert.equal(first.status, 200);
  const id = first.data.person.id;
  const second = await call('/api/people', 'POST', { person: { name: 'Mr Mehta', relation: 'boss', moonSign: 9, nakshatra: 21 } });
  assert.equal(second.status, 402); assert.ok(second.data.needPass);
  const list = await call('/api/people');
  assert.equal(list.data.people.length, 1); assert.equal(list.data.limit, 1);

  const pl = await call('/api/people/pulse', 'POST', me);
  assert.equal(pl.status, 200); assert.ok(Array.isArray(pl.data.pulse));
  const snap = await call(`/api/people/${id}/snapshot`, 'POST', { ...me, date: '2026-12-05' });
  assert.equal(snap.status, 200); assert.equal(snap.data.person.name, 'Rohan');

  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const ask = await call(`/api/people/${id}/ask`, 'POST', { ...me, name: 'Ananya', focus: ['love'], relationship: 'dating', mood: 'anxious', date: '2026-12-05', question: 'Why did he go quiet yesterday?', image: pixel });
  assert.equal(ask.status, 200, JSON.stringify(ask.data));
  assert.equal(ask.data.paidWith, 'free'); assert.equal(ask.data.followUps.length, 3);
  const content = sentToClaude.messages[0].content;
  assert.equal(content[0].type, 'image'); assert.match(content[1].text, /Rohan/);
  assert.equal(sentToClaude.model, 'claude-haiku-5-5');
  // Astaara remembers who is asking: name, mood, relationship and their people.
  assert.match(sentToClaude.system, /best friend/); assert.match(sentToClaude.system, /anxious/); assert.match(sentToClaude.system, /Rohan \(crush\)/); assert.match(sentToClaude.system, /dating/);

  const again = await call(`/api/people/${id}/ask`, 'POST', { ...me, question: 'And today?' });
  assert.equal(again.status, 402); assert.ok(again.data.needQuestions);
  const bad = await call(`/api/people/${id}/ask`, 'POST', { ...me, question: 'x?', image: 'data:text/html;base64,AAAA' });
  assert.equal(bad.status, 400);

  // Someone else's session cannot see this vault.
  const other = accounts.issueSession((await accounts.upsertGoogleUser({ sub: 'vault-2', email: 'o@example.com' })).user.id);
  const peek = await fetch(`${base}/api/people/${id}/snapshot`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-astaara-session': other }, body: JSON.stringify(me) });
  assert.equal(peek.status, 404);

  assert.equal((await call(`/api/people/${id}`, 'DELETE')).status, 200);
  assert.equal((await call('/api/people')).data.people.length, 0);
  server.close(); claude.close();
});
