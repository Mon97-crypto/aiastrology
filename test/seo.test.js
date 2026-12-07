import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VERCEL = '1';

test('search: robots, sitemap and a Rashifal 2027 page per sign, on whatever domain serves them', async () => {
  const { default: app } = await import('../server.js');
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  try {
    const robots = await fetch(`${base}/robots.txt`).then((r) => r.text());
    assert.match(robots, new RegExp(`Sitemap: ${base}/sitemap.xml`));
    const map = await fetch(`${base}/sitemap.xml`).then((r) => r.text());
    assert.equal((map.match(/<loc>/g) || []).length, 15 + 28, "home, legal, Rashifal 2027 (13) and 28 daily and guide pages");
    assert.match(map, /rashifal-2027\/kanya/);
    const r = await fetch(`${base}/rashifal-2027/kanya`);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.match(html, /<title>Kanya Rashifal 2027 \(Virgo Moon Sign\)/);
    assert.match(html, /<link rel="canonical" href="http:\/\/localhost:\d+\/rashifal-2027\/kanya">/);
    assert.match(html, /"@type":"Article"/);
    assert.match(html, /Total solar eclipse/);
    assert.match(html, /href="\/#year\?sign=5"/);
    assert.doesNotMatch(html, /[—–]/, 'no em or en dashes in public copy');
    assert.equal((await fetch(`${base}/rashifal-2027/virgo`)).status, 200, 'English names work too');
    const bad = await fetch(`${base}/rashifal-2027/pluto`, { redirect: 'manual' });
    assert.equal(bad.status, 301);
    assert.match(await fetch(`${base}/rashifal-2027`).then((x) => x.text()), /Rashifal 2027 for every Moon sign/);
  } finally { server.close(); server.closeAllConnections?.(); }
});
