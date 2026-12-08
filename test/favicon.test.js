import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.VERCEL = '1';
const { default: app } = await import('../server.js');

const png = (f) => { const b = fs.readFileSync(f); assert.equal(b.slice(1, 4).toString(), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('the favicon is the Astaara mark in the sizes Google and browsers ask for, on every kind of page', async () => {
  // Google wants a square icon whose size is a multiple of 48px, plus the classic /favicon.ico.
  for (const s of [48, 96, 144]) assert.deepEqual(png(`public/icons/favicon-${s}.png`), [s, s]);
  assert.deepEqual(png('public/icons/favicon-32.png'), [32, 32]);
  const ico = fs.readFileSync('public/favicon.ico');
  assert.deepEqual([...ico.slice(0, 4)], [0, 0, 1, 0], 'a real ICO file');
  assert.ok(ico.readUInt16LE(4) >= 3, 'with 16, 32 and 48 inside');

  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const r = await fetch(`${base}/favicon.ico`);
    assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /icon/);
    for (const page of ['/', '/legal.html', '/horoscope-today/aries', '/panchang-today', '/free-kundli']) {
      const html = await (await fetch(base + page)).text();
      for (const want of ['href="/favicon.ico"', 'sizes="96x96" href="/icons/favicon-96.png"', 'sizes="48x48" href="/icons/favicon-48.png"']) assert.ok(html.includes(want), `${page} has ${want}`);
    }
    const robots = await (await fetch(`${base}/robots.txt`)).text();
    assert.ok(!/Disallow:\s*\/(icons|favicon)/.test(robots), 'robots.txt does not hide the icons from Google');
  } finally { server.close(); server.closeAllConnections?.(); }
});
