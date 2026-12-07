import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.VERCEL = '1';
const { default: app } = await import('../server.js');

const ld = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);

test('daily horoscope, panchang and guide pages are real, unique and well formed', async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const get = (p, o) => fetch(base + p, { redirect: 'manual', ...o });
  try {
    const seen = new Map();
    const paths = ['/horoscope-today', '/horoscope-today/aries', '/horoscope-today/pisces', '/panchang-today', '/panchang-today/mumbai', '/free-kundli', '/kundli-matching'];
    for (const p of paths) {
      const r = await get(p); const html = await r.text();
      assert.equal(r.status, 200, p);
      assert.equal((html.match(/<h1[ >]/g) || []).length, 1, `${p}: exactly one h1`);
      const title = html.match(/<title>(.*?)<\/title>/)[1];
      assert.ok(title.length <= 72, `${p}: title too long (${title.length}): ${title}`);
      assert.match(html, new RegExp(`<link rel="canonical" href="http://localhost:\\d+${p}">`));
      assert.ok(html.match(/<meta name="description" content="[^"]{80,320}"/), `${p}: description`);
      assert.ok(ld(html)['@graph'] || ld(html)['@type'], `${p}: structured data parses`);
      assert.equal(html.includes('[Your') || /@yourdomain/.test(html), false);
      assert.ok(!/—|–/.test(html.replace(/<style>.*?<\/style>/s, '')), `${p}: no em or en dashes`);
      assert.equal(r.headers.get('content-security-policy')?.includes("default-src 'self'"), true);
      seen.set(p, html);
    }
    // Each sign gets its own day: scores differ between signs.
    assert.notEqual(seen.get('/horoscope-today/aries').match(/class="score"/g).length, 0);
    assert.notEqual(seen.get('/horoscope-today/aries'), seen.get('/horoscope-today/pisces'));
    assert.match(seen.get('/horoscope-today/aries'), /Aries \(Mesha\) Horoscope Today/);
    assert.match(seen.get('/panchang-today/mumbai'), /Rahu Kaal/); assert.match(seen.get('/panchang-today/mumbai'), /Mumbai/);
    assert.match(seen.get('/kundli-matching'), /Nadi \(8\)/);
    // Sanskrit names redirect to the English canonical address; unknown ones go to the index.
    const r1 = await get('/horoscope-today/mesha'); assert.equal(r1.status, 301); assert.equal(r1.headers.get('location'), '/horoscope-today/aries');
    assert.equal((await get('/horoscope-today/nonsense')).status, 301);
    assert.equal((await get('/panchang-today/atlantis')).status, 301);
    // The sitemap lists every new page, and the home page links to them.
    const sm = await (await get('/sitemap.xml')).text();
    for (const p of paths.concat(['/horoscope-today/taurus', '/panchang-today/chennai', '/rashifal-2027'])) assert.ok(sm.includes(`${base}${p}</loc>`), `sitemap has ${p}`);
    const home = fs.readFileSync('public/index.html', 'utf8');
    for (const p of ['/horoscope-today', '/panchang-today', '/free-kundli', '/kundli-matching']) assert.ok(home.includes(`href="${p}"`), `home links to ${p}`);
    const v = JSON.parse(fs.readFileSync('vercel.json', 'utf8')).rewrites.map((x) => x.source);
    for (const s of ['/horoscope-today/:sign', '/panchang-today/:city', '/free-kundli', '/kundli-matching']) assert.ok(v.includes(s), `vercel rewrite ${s}`);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('the legal pages carry no owner details', () => {
  const t = fs.readFileSync('public/legal.html', 'utf8');
  assert.doesNotMatch(t, /\[Your|\[Full|\[support|\[\+91|yourdomain|grievance officer/i);
  assert.match(t, /Instagram/);
  assert.match(t, /Contact Us and Grievance Redressal/);
});
