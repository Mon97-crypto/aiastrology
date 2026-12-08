import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.VERCEL = '1';
process.env.CANONICAL_HOST = 'www.astaaraastro.store';
const { default: app } = await import('../server.js');

test('every other address redirects to the one canonical host, but APIs and local work are left alone', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const get = (p, host) => fetch(base + p, { redirect: 'manual', headers: host ? { 'x-forwarded-host': host } : {} });
  try {
    for (const host of ['astaaraastro.store', 'astaara-app.vercel.app']) {
      const r = await get('/horoscope-today/aries?x=1', host);
      assert.equal(r.status, 301, host);
      assert.equal(r.headers.get('location'), 'https://www.astaaraastro.store/horoscope-today/aries?x=1');
    }
    assert.equal((await get('/', 'www.astaaraastro.store')).status, 200, 'the canonical host is served');
    assert.equal((await get('/api/meta', 'astaaraastro.store')).status, 200, 'API calls are not redirected');
    assert.equal((await get('/sitemap.xml')).status, 200, 'local requests are served');
    // Pages built for the canonical host name it in their links.
    const sm = await (await get('/sitemap.xml', 'www.astaaraastro.store')).text();
    assert.ok(sm.includes('<loc>https://www.astaaraastro.store/horoscope-today</loc>'), 'sitemap uses the canonical host');
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('the home page names the new domain for sharing and search', () => {
  const h = fs.readFileSync('public/index.html', 'utf8');
  assert.match(h, /rel="canonical" href="https:\/\/www\.astaaraastro\.store\/"/);
  assert.match(h, /og:image" content="https:\/\/www\.astaaraastro\.store\/brand\/og\.jpg"/);
  assert.match(h, /twitter:image" content="https:\/\/www\.astaaraastro\.store\/brand\/og\.jpg"/);
  assert.doesNotMatch(h, /hello@astaara/);
});
