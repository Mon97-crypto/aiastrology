import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.VERCEL = '1';
process.env.ANTHROPIC_API_KEY = 'test';
const calls = [];
// A stand-in for Claude: "translates" by prefixing, and answers questions plainly.
const claude = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const body = JSON.parse(b); calls.push(body);
    const text = body.system.includes('You translate the interface')
      ? JSON.stringify(JSON.parse(body.messages[0].content.split('\n').slice(1).join('\n')).map((t) => `ಕ:${t}`))
      : 'ನಿಮ್ಮ ಉತ್ತರ.\nNEXT: a? | b? | c?';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text }] }));
  });
});
await new Promise((ok) => claude.listen(0, ok));
process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;

const { default: app } = await import('../server.js');
const { needsTranslation, LANG_LIST } = await import('../public/i18n.js');
const { mirrorLang, langName, LANGS } = await import('../lib/ai.js');
test.after(() => { claude.close(); claude.closeAllConnections?.(); });

test('interface strings are translated once per language, then served from the store', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const post = (body) => fetch(`${base}/api/translate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  try {
    const before = calls.length;
    const a = await post({ lang: 'kannada', texts: ['Your daily reading', 'Your <b>Moon</b> sign'] });
    assert.equal(a.status, 200);
    assert.deepEqual(a.data.translations, ['ಕ:Your daily reading', 'ಕ:Your <b>Moon</b> sign']);
    assert.equal(calls.length, before + 1);
    assert.match(calls.at(-1).system, /Kannada/);
    const b = await post({ lang: 'kannada', texts: ['Your daily reading'] });
    assert.deepEqual(b.data.translations, ['ಕ:Your daily reading']);
    assert.equal(calls.length, before + 1, 'second time comes from the store, no AI call');
    assert.equal((await post({ lang: 'klingon', texts: ['x'] })).status, 400);
    assert.deepEqual((await post({ lang: 'tamil', texts: [] })).data.translations, []);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('chat answers mirror the language and script the person typed in', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const r = await fetch(`${base}/api/ask`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.9.9' },
      body: JSON.stringify({ question: 'nanna maduve yavaga aagutte?', lang: 'kannada', moonSign: 3, deviceId: 'i18ndevice12345678', place: { lat: 12.97, lon: 77.59, tz: 330 } }),
    });
    const data = await r.json();
    assert.equal(r.status, 200, JSON.stringify(data));
    const prompt = calls.at(-1).messages[0].content;
    assert.match(prompt, /same language AND the same script/);
    assert.match(prompt, /English letters/);
    assert.match(prompt, /Too short to tell: use Kannada/);
    assert.equal(data.answer, 'ನಿಮ್ಮ ಉತ್ತರ.');
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('language helpers', () => {
  assert.deepEqual(LANG_LIST.map((l) => l.id), ['english', 'hindi', 'kannada', 'tamil']);
  for (const id of ['hindi', 'kannada', 'tamil']) assert.ok(LANGS.includes(id));
  assert.match(langName('tamil'), /Tamil script/);
  assert.match(mirrorLang('hindi'), /use Hindi, in Devanagari/);
  assert.equal(needsTranslation('Your stars, on your side.'), true);
  assert.equal(needsTranslation('Astaara'), false);
  assert.equal(needsTranslation('3h 20m · 74%'), false);
  assert.equal(needsTranslation('ನಿಮ್ಮ ಇಂದಿನ ಭವಿಷ್ಯ: Rahu ಕಾಲ'), false);
});
