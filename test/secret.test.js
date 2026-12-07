import test from 'node:test';
import assert from 'node:assert/strict';
import { SECRET_TOPICS, secretFor } from '../lib/secret.js';

process.env.VERCEL = '1';
process.env.ADMIN_PASSWORD = 'owner-secret-123';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';

test('The Secret: 9 topics, 10 present-tense affirmations each, never the word "subliminal"', () => {
  assert.deepEqual(SECRET_TOPICS.map((t) => t.title), ['Business success', 'Beauty', 'Love', 'Money', 'Luck', 'Fame', 'Removing evil eye', 'Get a new job', 'Get a desired gadget']);
  for (const t of SECRET_TOPICS) {
    assert.equal(t.lines.length, 10, t.title);
    assert.ok(t.scene.length > 40, `${t.title} has a scene to feel`);
    for (const l of t.lines) assert.doesNotMatch(l, /\bI will\b|subliminal/i, l);
    assert.match(t.lines[9], /It is done\.$/);
  }
  assert.ok(SECRET_TOPICS.find((t) => t.key === 'gadget').lines.every((l) => l.includes('{gadget}') || /beautiful things/.test(l)));
});

test('only pass holders receive the affirmations; everyone else gets one sample per topic', async () => {
  const locked = secretFor(false);
  assert.ok(locked.every((t) => t.sample && t.locked === 9 && !t.lines && !t.scene));
  const { default: app } = await import('../server.js');
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
  const free = await fetch(`${base}/api/secret`).then((r) => r.json());
  assert.equal(free.premium, false);
  assert.ok(free.topics.every((t) => !t.lines));
  assert.doesNotMatch(JSON.stringify(free), /My bank balance grows every single day/); // the second Money line stays on the server
  const { token } = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'owner-secret-123' }) }).then((r) => r.json());
  const full = await fetch(`${base}/api/secret`, { headers: { 'x-astaara-admin': token } }).then((r) => r.json());
  assert.equal(full.premium, true);
  assert.equal(full.topics.reduce((n, t) => n + t.lines.length, 0), 90);
  } finally { server.close(); server.closeAllConnections?.(); }
});
