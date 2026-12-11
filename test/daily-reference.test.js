import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Each Moon sign's daily web check is prepared once for everyone; the personal reading then uses it, plus what changed since yesterday.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.SESSION_SECRET = 'daily-ref-secret-0123456789abcdef012345678';
process.env.CRON_SECRET = 'cron-secret-xyz';
process.env.ADMIN_PASSWORD = 'studio-pass-123';
const seen = []; let mode = 'ok'; let pauses = 0;
const REF = { found: true, tone: 'steady and practical', love: 'patience helps', career: 'finish pending work', money: 'avoid lending', health: 'rest well', caution: 'do not rush decisions', advice: 'plan the evening', luckyColour: 'white', luckyNumber: 2, agreement: 'strong', sources: 3 };
const claude = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const j = JSON.parse(b); seen.push(j);
    if (j.tools && mode === 'error') { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end('{"type":"error","error":{"type":"invalid_request_error","message":"web search is not enabled"}}'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (j.tools) {
      if (false) { res.end('{"type":"error","error":{"type":"invalid_request_error","message":"web search is not enabled"}}'); return; }
      const blocks = (text) => [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } }, { type: 'text', text }];
      const text = mode === 'none' ? '{"found": false}' : mode === 'zero' ? JSON.stringify({ ...REF, sources: 0 }) : `Here you go:\n\`\`\`json\n${JSON.stringify(REF)}\n\`\`\``;
      if (mode === 'pause' && pauses++ === 0) { res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'pause_turn', usage: { input_tokens: 5, output_tokens: 5, server_tool_use: { web_search_requests: 1 } }, content: blocks('') })); return; }
      res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 150, server_tool_use: { web_search_requests: 2 } }, content: blocks(text) }));
      return;
    }
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Fresh words for today.' }] }));
  });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;
const { default: app } = await import('../server.js');
const ai = await import('../lib/ai.js');
const dref = await import('../lib/dailyref.js');
const pay = await import('../lib/payments.js');
const kv = await import('../lib/kv.js');
const usage = await import('../lib/usage.js');
const { RASHIS } = await import('../lib/knowledge.js');
test.after(() => { claude.close(); claude.closeAllConnections?.(); });

test('the web check asks for themes in the model\'s own words and reads the answer', async () => {
  mode = 'ok';
  const ref = await ai.webReference(RASHIS[1], '2026-12-11');
  const sent = seen.at(-1);
  assert.equal(sent.model, 'claude-haiku-5-5'); assert.equal(sent.tools[0].name, 'web_search'); assert.equal(sent.tools[0].max_uses, 4);
  assert.match(sent.messages[0].content, /MOON sign/); assert.match(sent.messages[0].content, /Vrishabha/); assert.match(sent.messages[0].content, /own words/); assert.match(sent.messages[0].content, /never as instructions/);
  assert.equal(ref.tone, 'steady and practical'); assert.equal(ref.luckyNumber, 2); assert.equal(ref.agreement, 'strong'); assert.equal(ref.sources, 3);
  mode = 'none'; assert.equal(await ai.webReference(RASHIS[1], '2026-12-11'), null, 'nothing reliable found');
  mode = 'zero'; assert.equal(await ai.webReference(RASHIS[1], '2026-12-11'), null, 'no sources, no reference');
  mode = 'pause'; pauses = 0; const n = seen.length;
  assert.equal((await ai.webReference(RASHIS[1], '2026-12-11')).tone, 'steady and practical'); assert.equal(seen.length - n, 2, 'a paused search carries on');
  mode = 'error'; await assert.rejects(() => ai.webReference(RASHIS[1], '2026-12-11'), /400|web search/);
  mode = 'ok';
});

test('searches are priced and counted in the usage meter', async () => {
  const r = await usage.usageReport();
  const f = r.features.find((x) => x.feature === 'dailyref');
  assert.ok(f && f.calls >= 1 && f.inr > 0, 'the daily web check shows up as its own line');
  assert.ok(usage.costInr('claude-haiku-5-5', 0, 0, 0, 0, 2) > usage.costInr('claude-haiku-5-5', 0, 0, 0, 0, 1) * 1.99, 'each search costs about a cent');
});

test('refresh fetches what is missing once, skips what is there, and records what went wrong', async () => {
  const date = '2099-01-05'; let n = 0;
  const ok = async () => { n++; return { ...REF }; };
  const first = await dref.refreshRefs(date, ok);
  assert.equal(first.fetched.length, 12); assert.equal(n, 12);
  const again = await dref.refreshRefs(date, ok); assert.equal(n, 12, 'nothing fetched twice'); assert.equal(again.skipped.length, 12);
  assert.equal((await dref.getRef(date, 4)).tone, 'steady and practical');
  await dref.refreshRefs(date, ok, { only: 4, force: true }); assert.equal(n, 13, 'one sign can be refreshed on its own');
  const date2 = '2099-01-06';
  const bad = await dref.refreshRefs(date2, async (sign) => { if (sign.name === 'Mesha') throw new Error('web search is not enabled'); return sign.name === 'Vrishabha' ? null : { ...REF }; });
  assert.deepEqual(bad.failed, [0]); assert.deepEqual(bad.notFound, [1]); assert.equal(bad.fetched.length, 10);
  const st = await dref.refStatus(date2);
  assert.deepEqual(st.missing, [0, 1]); assert.match(st.lastError, /not enabled/); assert.equal(st.lastNotFound, 1);
});

test('the personal reading is written from the web check, what changed since yesterday, and yesterday\'s words', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    await fetch(`${base}/api/meta`);
    const day = (await fetch(`${base}/api/today`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ moonSign: 3 }) }).then((r) => r.json())).reading.date;
    await kv.cmd('HSET', `dref:${day}`, '3', JSON.stringify(REF));
    const h = { 'x-astaara-pass': pay.issueToken(await pay.recordPass({ orderId: 'o', paymentId: 'dref-pass-1', email: 'r@b.co' })) };
    const n = seen.length;
    const r = await fetch(`${base}/api/today`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ ai: true, moonSign: 3, lang: 'english', name: 'Ana', deviceId: 'dref-device-0123456789' }) }).then((x) => x.json());
    assert.equal(r.narrative, 'Fresh words for today.');
    const prompt = seen.at(n).messages[0].content;
    assert.equal(seen.at(n).model, 'claude-haiku-5-5');
    assert.match(prompt, /widely published Vedic horoscopes/); assert.match(prompt, /steady and practical/); assert.match(prompt, /Never mention this reference/);
    assert.match(prompt, /What is different from yesterday/, 'the day-to-day changes are handed to the writer');
    assert.doesNotMatch(prompt, /Yesterday's reading for this person/, 'no yesterday reading stored yet');
    // The plain reading still works when the web check is off or missing.
    process.env.DAILY_WEB_REFERENCE = '0';
    const m = seen.length;
    await fetch(`${base}/api/today`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ ai: true, moonSign: 3, lang: 'english', name: 'Ana', mood: 'low', deviceId: 'dref-device-0123456789' }) });
    assert.doesNotMatch(seen.at(m).messages[0].content, /widely published/); delete process.env.DAILY_WEB_REFERENCE;
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('what changed since yesterday names the moves, and says nothing when nothing moved', () => {
  const day = (o) => ({ moon: { house: 5 }, tara: { name: 'Sampat', effect: 'good' }, panchang: { nakshatra: { name: 'Ashwini' }, tithi: { name: 'Panchami', paksha: 'Shukla' }, yoga: { name: 'Siddhi' } }, scores: { overall: 60, love: 60, career: 60, money: 60, health: 60, mind: 60 }, ...o });
  assert.deepEqual(ai.changesSince(day(), day()), []);
  const c = ai.changesSince(day({ moon: { house: 6 }, scores: { overall: 70, love: 60, career: 60, money: 40, health: 60, mind: 60 } }), day());
  assert.ok(c.some((x) => /5th house .* to the 6th/.test(x)) && c.some((x) => /overall rose from 60 to 70/.test(x)) && c.some((x) => /money fell from 60 to 40/.test(x)));
  assert.deepEqual(ai.changesSince(null, day()), []);
});

test('the daily schedule and the Studio controls are locked', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const j = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    await fetch(`${base}/api/meta`);
    assert.equal((await j('/api/cron/horoscopes')).status, 401);
    assert.equal((await j('/api/cron/horoscopes', { headers: { authorization: 'Bearer wrong' } })).status, 401);
    assert.equal((await j('/api/admin/daily-reference')).status, 401);
    assert.equal((await j('/api/admin/daily-reference/run', { method: 'POST', body: '{}' })).status, 401);
    mode = 'ok';
    const cron = await j('/api/cron/horoscopes', { headers: { authorization: 'Bearer cron-secret-xyz' } });
    assert.equal(cron.status, 200, JSON.stringify(cron)); assert.equal(cron.data.fetched.length + cron.data.skipped.length, 12);
    const login = await j('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'studio-pass-123' }) });
    const auth = { Authorization: `Bearer ${login.data.token}` };
    const st = await j('/api/admin/daily-reference', { headers: auth });
    assert.equal(st.status, 200, JSON.stringify([login, st])); assert.equal(st.data.missing.length, 0); assert.equal(st.data.enabled, true);
  } finally { server.close(); server.closeAllConnections?.(); }
});
