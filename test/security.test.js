import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

process.env.VERCEL = '1';
const { default: app } = await import('../server.js');
const { SECURITY_HEADERS, CSP } = await import('../lib/security.js');

test('every response carries the browser security headers, and API data is never cached', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    for (const url of ['/api/meta', '/api/health', '/robots.txt', '/rashifal-2027']) {
      const r = await fetch(base + url);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(r.headers.get(k), v, `${k} on ${url}`);
    }
    assert.equal((await fetch(`${base}/api/meta`)).headers.get('cache-control'), 'no-store');
    assert.equal((await fetch(base + '/rashifal-2027')).headers.get('cache-control')?.includes('public'), true, 'pages keep their own caching');
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('the CSP is strict: no inline script, no framing, no plugins', () => {
  assert.match(CSP, /script-src 'self' https:\/\/accounts\.google\.com/);
  assert.doesNotMatch(CSP.match(/script-src[^;]*/)[0], /unsafe-inline|unsafe-eval/);
  assert.match(CSP, /frame-ancestors 'none'/); assert.match(CSP, /object-src 'none'/); assert.match(CSP, /base-uri 'self'/);
});

test('vercel.json sends the same headers for the static files Vercel serves itself, and pins India', () => {
  const v = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  const all = v.headers.find((h) => h.source === '/(.*)');
  assert.ok(all, 'a catch-all headers rule');
  assert.deepEqual(Object.fromEntries(all.headers.map((h) => [h.key, h.value])), SECURITY_HEADERS);
  assert.deepEqual(v.regions, ['bom1']);
});

test('the app ships no inline event handlers (the CSP would block them)', () => {
  for (const f of ['public/app.js', 'public/index.html', 'public/legal.html', 'public/i18n.js', 'lib/seo.js']) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\son(click|load|error|submit|change|input)=["']/i, f);
  }
  assert.ok(fs.existsSync(path.resolve('public/app.js')));
});
