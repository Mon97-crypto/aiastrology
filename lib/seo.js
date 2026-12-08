// Public, crawlable pages for search: robots.txt, sitemap.xml and one "Rashifal 2027" page per
// Moon sign, rendered on the server from the real 2027 forecast. Each page gives the year's
// theme and the big dates, then leads into the app for the month-by-month forecast.
import { RASHIS } from './knowledge.js';
import { yearForecast } from './year.js';

export const BRAND = 'Astaara';
export const PUNCHLINE = 'Your stars, on your side.';
export const HEADLINE = 'Vedic astrology that knows you by name.';
const slug = (r) => r.name.toLowerCase();
export const signFromSlug = (s) => RASHIS.findIndex((r) => slug(r) === String(s).toLowerCase() || r.english.toLowerCase() === String(s).toLowerCase());
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nice = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** The site's address, from the request (works on any domain or preview URL). */
export const originOf = (req) => (process.env.CANONICAL_HOST ? `https://${process.env.CANONICAL_HOST.trim()}` : `${(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0]}://${req.get('x-forwarded-host') || req.get('host')}`);

export function robots(origin) {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nAllow: /api/meta\n\nSitemap: ${origin}/sitemap.xml\n`;
}

/** Other public pages (daily horoscope, panchang, guides), filled in by lib/seo-pages.js. */
export const EXTRA_URLS = [];
export function sitemap(origin) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [`${origin}/`, ...EXTRA_URLS.map((u) => origin + u), `${origin}/rashifal-2027`, ...RASHIS.map((r) => `${origin}/rashifal-2027/${slug(r)}`), `${origin}/legal.html`];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

const STYLE = `
:root{--mid:#0b1026;--plum:#231942;--gold:#e6b85c;--ivory:#f7f4eb;--mist:#b8a9d9}
*{box-sizing:border-box}html{background:#0b1026}body{margin:0;background:#0b1026 radial-gradient(circle at 50% 0,#2a1f4f,#0b1026 700px) no-repeat;color:var(--ivory);font:17px/1.7 Mukta,system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:28px 20px 60px}a{color:var(--gold)}
.brand{display:flex;gap:10px;align-items:center;text-decoration:none;color:var(--ivory);font:400 1.5rem 'Rozha One',Georgia,serif}.brand img{width:40px;height:40px;border-radius:50%}
h1{font:400 clamp(2rem,7vw,3rem)/1.1 'Rozha One',Georgia,serif;margin:36px 0 10px;color:var(--gold)}
h2{font:400 1.5rem/1.2 'Rozha One',Georgia,serif;margin:36px 0 10px}
.lede{font:400 1.35rem/1.5 'Rozha One',Georgia,serif;color:var(--ivory)}.muted{color:var(--mist)}
.cta{display:inline-block;margin:22px 0;padding:14px 26px;border-radius:99px;background:linear-gradient(115deg,#c3923a,#f7e4a8 40%,#d6ab50);color:#1a1033;font-weight:700;text-decoration:none}
ol.dates{list-style:none;padding:0;border-left:1px solid rgba(230,184,92,.4)}ol.dates li{padding:8px 0 10px 16px}ol.dates b{color:var(--gold)}
.signs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;padding:0;list-style:none}.signs a{display:block;padding:10px 12px;border:1px solid rgba(230,184,92,.3);border-radius:14px;text-decoration:none;color:var(--ivory)}
footer{margin-top:44px;color:var(--mist);font-size:.9rem}`;

export function page({ origin, path, title, description, body, jsonld, extraStyle = '' }) {
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${origin}${path}">
<meta name="theme-color" content="#0b1026">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="48x48" href="/icons/favicon-48.png">
<link rel="icon" type="image/png" sizes="96x96" href="/icons/favicon-96.png">
<link rel="icon" type="image/png" sizes="144x144" href="/icons/favicon-144.png">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<meta property="og:type" content="article"><meta property="og:site_name" content="${BRAND}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${origin}${path}"><meta property="og:image" content="${origin}/brand/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Mukta:wght@400;700&display=swap" rel="stylesheet">
<style>${STYLE}${extraStyle}</style>
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
</head>
<body><main>
<a class="brand" href="/"><img src="/brand/mark-96.png" alt="" width="40" height="40">${BRAND}</a>
${body}
<footer><p>${BRAND}. ${PUNCHLINE} Computed from the real sky with the Lahiri ayanamsa. For reflection and guidance, not medical, legal or financial advice.</p></footer>
</main></body></html>`;
}

const signLinks = (current = -1) => `<ul class="signs">${RASHIS.map((r, i) => (i === current ? '' : `<li><a href="/rashifal-2027/${slug(r)}">${r.symbol}︎ ${r.name} 2027 <span class="muted">(${r.english})</span></a></li>`)).join('')}</ul>`;

export function yearIndexPage(origin) {
  const description = 'Rashifal 2027 for every Moon sign: the theme of your year, when Jupiter and Saturn move, the eclipses and your best months, from the real sky of 2027.';
  return page({
    origin, path: '/rashifal-2027', title: `Rashifal 2027: Yearly Horoscope for All 12 Moon Signs | ${BRAND}`, description,
    jsonld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Rashifal 2027', description, url: `${origin}/rashifal-2027` },
    body: `<h1>Rashifal 2027 for every Moon sign</h1>
<p class="lede">What 2027 holds for you, read from the real sky: Jupiter, Saturn, Rahu and the eclipses, sign by sign.</p>
<p>Vedic astrology reads the year from your Moon sign (Rashi), not your Western Sun sign. Choose yours below. If you do not know it, ${BRAND} finds it from your date of birth.</p>
${signLinks()}
<a class="cta" href="/#year">Find my Moon sign and my 2027</a>`,
  });
}

export function yearSignPage(sign, origin) {
  const f = yearForecast(sign, 2027); const r = RASHIS[sign];
  const path = `/rashifal-2027/${slug(r)}`;
  // The headline events: Jupiter, Saturn and Rahu changing sign, and the solar eclipses
  const big = f.keyDates.filter((d) => /enters|solar eclipse/.test(d.title)).slice(0, 8);
  const title = `${r.name} Rashifal 2027 (${r.english} Moon Sign): Yearly Horoscope | ${BRAND}`;
  const description = `${f.theme} The ${r.name} (${r.english}) Moon sign forecast for 2027: Jupiter, Saturn, the eclipses and your best months.`;
  return page({
    origin, path, title, description,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'Article', headline: `${r.name} Rashifal 2027: the year of ${f.word}`, description,
      inLanguage: 'en-IN', mainEntityOfPage: `${origin}${path}`, image: `${origin}/brand/og.jpg`,
      author: { '@type': 'Organization', name: BRAND }, publisher: { '@type': 'Organization', name: BRAND, logo: { '@type': 'ImageObject', url: `${origin}/icons/icon-512.png` } },
    },
    body: `<h1>${r.name} Rashifal 2027: the year of ${esc(f.word)}</h1>
<p class="lede">${esc(f.theme)}</p>
<p>${esc(f.saturn)}</p>
<p class="muted">For people born with the Moon in ${r.name} (${r.english}, ${r.hindi}). ${r.name} is a ${r.element.toLowerCase()} sign ruled by ${r.lord}: ${r.traits}.</p>
<h2>The big dates of 2027 for ${r.name}</h2>
<ol class="dates">${big.map((d) => `<li><b>${nice(d.date)}</b>: ${esc(d.title)}. ${esc(d.text)}</li>`).join('')}</ol>
<h2>Your best months, month by month</h2>
<p>Your love, career and money scores for all twelve months, your best and hardest stretches, and every date that matters for ${r.name} are in your 2027 inside ${BRAND}, alongside your own birth chart.</p>
<a class="cta" href="/#year?sign=${sign}">See my 2027 month by month</a>
<h2>Rashifal 2027 for other signs</h2>
${signLinks(sign)}`,
  });
}
