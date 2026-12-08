import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VERCEL = '1';
const { default: app } = await import('../server.js');

test('the Google Search Console verification file is served exactly', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const r = await fetch(`${base}/google7a2b1fa1df3bfd71.html`);
    assert.equal(r.status, 200);
    assert.equal((await r.text()).trim(), 'google-site-verification: google7a2b1fa1df3bfd71.html');
  } finally { server.close(); server.closeAllConnections?.(); }
});
