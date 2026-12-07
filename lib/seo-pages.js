// Public, crawlable pages for the things people search every day, all rendered on the server from
// the real sky: Today's horoscope for each Moon sign, Today's Panchang for 12 cities, and two
// plain-English guides (Free Kundli, Kundli matching). Each daily page changes with the sky.
import { RASHIS, INDIAN_CITIES } from './knowledge.js';
import { dailyReading } from './horoscope.js';
import { panchang } from './vedic.js';
import { page, esc, BRAND, PUNCHLINE, EXTRA_URLS } from './seo.js';

export const signSlug = (i) => RASHIS[i].english.toLowerCase();
const slugOf = (r) => r.english.toLowerCase();
export const signIndexOf = (s) => RASHIS.findIndex((r) => slugOf(r) === String(s).toLowerCase() || r.name.toLowerCase() === String(s).toLowerCase());
const CITIES = INDIAN_CITIES.slice(0, 12);
const citySlug = (c) => c.name.toLowerCase().replace(/[^a-z]+/g, '-');
export const cityIndexOf = (s) => CITIES.findIndex((c) => citySlug(c) === String(s).toLowerCase());

const istDay = (now = new Date()) => new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
const niceDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const weekday = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });
const clock = (t) => (t ? new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toLowerCase() : '·');
const span = (w) => (w ? `${clock(w.start)} to ${clock(w.end)}` : '·');

EXTRA_URLS.push('/horoscope-today', ...RASHIS.map((r) => `/horoscope-today/${slugOf(r)}`), '/panchang-today', ...CITIES.map((c) => `/panchang-today/${citySlug(c)}`), '/free-kundli', '/kundli-matching');

const EXTRA_STYLE = `
.crumbs{font-size:.9rem;color:var(--mist);margin:22px 0 0}.crumbs a{color:var(--mist)}
table{width:100%;border-collapse:collapse;margin:10px 0}th,td{text-align:left;padding:9px 10px;border-bottom:1px solid rgba(230,184,92,.2);vertical-align:top}th{color:var(--gold);font-weight:600;width:42%}
.score{display:grid;grid-template-columns:90px 1fr 36px;gap:10px;align-items:center;margin:8px 0}.score i{display:block;height:8px;border-radius:99px;background:rgba(255,255,255,.1)}.score i b{display:block;height:100%;border-radius:99px;background:var(--gold)}
.card{border:1px solid rgba(230,184,92,.3);border-radius:14px;padding:4px 18px;margin:14px 0;background:rgba(255,255,255,.03)}
ul.clean{padding-left:20px}details{margin:10px 0}summary{cursor:pointer;color:var(--gold)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;padding:0;list-style:none}.grid a{display:block;padding:12px;border:1px solid rgba(230,184,92,.3);border-radius:12px;text-decoration:none}.grid small{display:block;color:var(--mist);margin-top:3px}`;

const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([l, h]) => (h ? `<a href="${h}">${esc(l)}</a>` : esc(l))).join(' › ')}</nav>`;
const crumbLd = (origin, items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(href ? { item: origin + href } : {}) })) });
const author = { '@type': 'Organization', name: BRAND };
const publisher = (origin) => ({ '@type': 'Organization', name: BRAND, logo: { '@type': 'ImageObject', url: `${origin}/icons/icon-512.png` } });

// ---------- Today's horoscope ----------
const readCache = new Map();
function readingFor(sign, day) {
  const key = `${day}:${sign}`;
  if (readCache.has(key)) return readCache.get(key);
  if (readCache.size > 60) readCache.clear();
  const now = new Date(`${day}T06:30:00Z`); // morning, India time
  const r = dailyReading({ moonSign: sign }, { lat: 28.6139, lon: 77.209, tz: 330 }, now);
  readCache.set(key, r);
  return r;
}
const scoreBars = (sc) => [['Overall', 'overall'], ['Love', 'love'], ['Career', 'career'], ['Money', 'money'], ['Health', 'health'], ['Mind', 'mind']]
  .map(([l, k]) => `<div class="score"><span>${l}</span><i><b style="width:${sc[k]}%"></b></i><b>${sc[k]}</b></div>`).join('');
const horoscopeLinks = (current = -1) => `<ul class="grid">${RASHIS.map((r, i) => (i === current ? '' : `<li><a href="/horoscope-today/${slugOf(r)}">${r.symbol}︎ ${r.english} (${r.name})<small>Horoscope today</small></a></li>`)).join('')}</ul>`;

export function horoscopeIndexPage(origin, now = new Date()) {
  const day = istDay(now);
  const description = `Today's horoscope for all 12 Moon signs, ${niceDay(day)}: love, career, money and health scores, lucky colour and best times, calculated from the real sky with Vedic astrology.`;
  const rows = RASHIS.map((r, i) => { const x = readingFor(i, day); return `<tr><th><a href="/horoscope-today/${slugOf(r)}">${r.symbol}︎ ${r.english} (${r.name})</a></th><td>${esc(x.headline)} <span class="muted">Overall ${x.scores.overall}/100</span></td></tr>`; }).join('');
  return page({
    origin, path: '/horoscope-today', title: `Today's Horoscope, ${shortDay(day)}: All 12 Moon Signs | ${BRAND}`, description, extraStyle: EXTRA_STYLE,
    jsonld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: `Today's horoscope, ${niceDay(day)}`, description, url: `${origin}/horoscope-today`, dateModified: day }, crumbLd(origin, [[BRAND, '/'], ["Today's horoscope", null]])] },
    body: `${crumbs([[BRAND, '/'], ["Today's horoscope", null]])}
<h1>Today's horoscope for every Moon sign</h1>
<p class="lede">${weekday(day)}, ${niceDay(day)}. Your day, read from where the Moon and planets really are.</p>
<p>Vedic astrology reads your day from your <b>Moon sign (Rashi)</b>, not your Western Sun sign. Pick your sign for today's scores, best times, lucky colour and remedy. Do not know your Moon sign? ${BRAND} finds it from your date of birth.</p>
<table>${rows}</table>
<a class="cta" href="/">Get my horoscope from my own birth chart</a>
<h2>Today's panchang</h2><p><a href="/panchang-today">See today's tithi, nakshatra and Rahu Kaal</a>, and the <a href="/rashifal-2027">Rashifal 2027</a> for the year ahead.</p>`,
  });
}

export function horoscopeSignPage(sign, origin, now = new Date()) {
  const day = istDay(now); const r = RASHIS[sign]; const x = readingFor(sign, day); const pan = x.panchang;
  const path = `/horoscope-today/${slugOf(r)}`;
  const title = `${r.english} Horoscope Today, ${shortDay(day)} (${r.name} Rashi) | ${BRAND}`;
  const description = `${x.headline} ${r.english} (${r.name}) horoscope for ${niceDay(day)}: love, career, money and health scores, lucky colour, best times and a remedy.`.slice(0, 300);
  const times = Object.entries(x.bestTimes || {}).map(([k, w]) => `<li><b>${k[0].toUpperCase() + k.slice(1)}:</b> ${span(w)} <span class="muted">(${w.planet} hora)</span></li>`).join('');
  const list = (a) => (a?.length ? `<ul class="clean">${a.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
  const items = [[BRAND, '/'], ["Today's horoscope", '/horoscope-today'], [`${r.english} horoscope`, null]];
  return page({
    origin, path, title, description, extraStyle: EXTRA_STYLE,
    jsonld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Article', headline: `${r.english} (${r.name}) horoscope today, ${niceDay(day)}`, description, inLanguage: 'en-IN', datePublished: day, dateModified: day, mainEntityOfPage: `${origin}${path}`, image: `${origin}/brand/og.jpg`, author, publisher: publisher(origin) },
      crumbLd(origin, items)] },
    body: `${crumbs(items)}
<h1>${r.english} (${r.name}) Horoscope Today</h1>
<p class="muted">${weekday(day)}, ${niceDay(day)} · for people whose Moon is in ${r.english} (${r.hindi})</p>
<p class="lede">${esc(x.headline)}</p>
<div class="card"><h2>Today's scores</h2>${scoreBars(x.scores)}</div>
<h2>The Moon today</h2>
<p>The Moon is moving through <b>${esc(pan.moonSign.name)} (${esc(pan.moonSign.english)})</b>, which is the <b>${x.moon.house}${['st', 'nd', 'rd'][x.moon.house - 1] || 'th'} house</b> from your Moon sign. ${esc(x.moon.text)}</p>
${x.festivals?.length ? `<h2>Festivals and observances</h2><ul class="clean">${x.festivals.map((f) => `<li>${esc(typeof f === 'string' ? f : f.name || '')}</li>`).join('')}</ul>` : ''}
${x.dos?.length ? `<h2>Do</h2>${list(x.dos)}` : ''}${x.donts?.length ? `<h2>Avoid</h2>${list(x.donts)}` : ''}
<h2>Lucky for ${r.english} today</h2>
<ul class="clean"><li><b>Lucky colour:</b> ${esc(x.lucky.colour)}</li><li><b>Lucky number:</b> ${x.lucky.number}</li><li><b>Ruling planet of the day:</b> ${esc(x.lucky.planet)}</li></ul>
${times ? `<h2>Best times today (India time)</h2><ul class="clean">${times}</ul>` : ''}
<h2>Remedy for the day</h2>
<p>${esc(x.remedy.remedy)} Mantra: <i>${esc(x.remedy.mantra)}</i>. Charity: ${esc(x.remedy.charity)}. Deity: ${esc(x.remedy.deity)}.</p>
<p class="lede">${esc(x.affirmation)}</p>
<h2>The bigger picture for ${r.english}</h2>
<p>${esc(x.season.jupiter)}</p><p>${esc(x.season.saturn)}</p><p>${esc(x.season.rahuKetu)}</p>
<h2>Today's panchang</h2>
<p>${esc(pan.vara.english)}, ${esc(pan.tithi.paksha)} paksha ${esc(pan.tithi.name)}, ${esc(pan.nakshatra.name)} nakshatra. <a href="/panchang-today">Full panchang with Rahu Kaal and Abhijit Muhurta</a>.</p>
<a class="cta" href="/">Get my reading from my own birth chart</a>
<h2>How this horoscope is made</h2>
<p>Every number and date here is calculated from the real positions of the planets using the Lahiri ayanamsa, then read the Vedic way: by the house each planet occupies counted from your Moon sign (Gochara), with the day's Panchang. It is the same for everyone born with the Moon in ${r.english}. For a reading built on <i>your</i> birth date, time and place, ${BRAND} uses your full Kundli. For reflection and guidance, not a guarantee of any outcome.</p>
<h2>Other Moon signs</h2>${horoscopeLinks(sign)}
<p><a href="/rashifal-2027/${slugOf(r)}">${r.english} Rashifal 2027</a> · <a href="/horoscope-today">All signs today</a></p>`,
  });
}

// ---------- Today's panchang ----------
const panCache = new Map();
function panFor(ci, day) {
  const key = `${day}:${ci}`;
  if (panCache.has(key)) return panCache.get(key);
  if (panCache.size > 60) panCache.clear();
  const c = CITIES[ci];
  const p = panchang(new Date(`${day}T06:30:00Z`), c.lat, c.lon, 330);
  panCache.set(key, p);
  return p;
}
const cityLinks = (cur = -1) => `<ul class="grid">${CITIES.map((c, i) => (i === cur ? '' : `<li><a href="/panchang-today/${citySlug(c)}">${esc(c.name)}<small>Panchang today</small></a></li>`)).join('')}</ul>`;

export function panchangPage(ci, origin, isIndex = false, now = new Date()) {
  const day = istDay(now); const c = CITIES[ci]; const p = panFor(ci, day);
  const path = isIndex ? '/panchang-today' : `/panchang-today/${citySlug(c)}`;
  const title = `Today's Panchang ${c.name}, ${shortDay(day)}: Tithi, Rahu Kaal | ${BRAND}`;
  const description = `Panchang for ${c.name} on ${weekday(day)}, ${niceDay(day)}: ${p.tithi.paksha} ${p.tithi.name}, ${p.nakshatra.name} nakshatra, Rahu Kaal ${span(p.rahuKaal)}, sunrise ${clock(p.sunrise)} and Abhijit Muhurta.`;
  const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  const dayHoras = (p.horas || []).filter((h) => h.day).map((h) => `<li>${esc(h.lord)}: ${span(h)}</li>`).join('');
  const items = isIndex ? [[BRAND, '/'], ["Today's panchang", null]] : [[BRAND, '/'], ["Today's panchang", '/panchang-today'], [c.name, null]];
  return page({
    origin, path, title, description, extraStyle: EXTRA_STYLE,
    jsonld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Article', headline: `Today's Panchang for ${c.name}, ${niceDay(day)}`, description, inLanguage: 'en-IN', datePublished: day, dateModified: day, mainEntityOfPage: `${origin}${path}`, image: `${origin}/brand/og.jpg`, author, publisher: publisher(origin) },
      crumbLd(origin, items)] },
    body: `${crumbs(items)}
<h1>Today's Panchang for ${esc(c.name)}</h1>
<p class="muted">${esc(p.vara.name)} (${esc(p.vara.english)}), ${niceDay(day)} · all times are India time for ${esc(c.name)}</p>
<p class="lede">${esc(p.tithi.paksha)} paksha ${esc(p.tithi.name)}, ${esc(p.nakshatra.name)} nakshatra. ${esc(p.tithi.group)}.</p>
<table>
${row('Vara (weekday)', `${esc(p.vara.name)} (${esc(p.vara.english)}), ruled by ${esc(p.vara.lord)}`)}
${row('Tithi', `${esc(p.tithi.paksha)} ${esc(p.tithi.name)} until ${clock(p.tithi.end)}`)}
${row('Nakshatra', `${esc(p.nakshatra.name)}, pada ${p.nakshatra.pada}, until ${clock(p.nakshatra.end)}<br><span class="muted">Ruled by ${esc(p.nakshatra.lord)}, deity ${esc(p.nakshatra.deity)}: ${esc(p.nakshatra.keyword)}</span>`)}
${row('Yoga', `${esc(p.yoga.name)} (${esc(p.yoga.quality)}) until ${clock(p.yoga.end)}`)}
${row('Karana', esc(p.karana.name) + (p.karana.isVishti ? ' (Vishti / Bhadra: avoid new starts)' : ''))}
${row('Moon sign (Chandra Rashi)', `${esc(p.moonSign.name)} (${esc(p.moonSign.english)})`)}
${row('Sun sign (Surya Rashi)', `${esc(p.sunSign.name)} (${esc(p.sunSign.english)})`)}
${row('Sunrise', clock(p.sunrise))}${row('Sunset', clock(p.sunset))}
${row('Rahu Kaal', span(p.rahuKaal))}${row('Yamaganda', span(p.yamaganda))}${row('Gulika Kaal', span(p.gulika))}
${row('Abhijit Muhurta', span(p.abhijit) + (p.abhijit?.avoid ? ' (not favourable today)' : ''))}
${row('Brahma Muhurta', span(p.brahmaMuhurta))}
${row('Disha Shool', `Avoid travelling ${esc(p.dishaShool)} today`)}
</table>
<a class="cta" href="/">See what today means for my birth chart</a>
${dayHoras ? `<h2>Daytime horas</h2><ul class="clean">${dayHoras}</ul>` : ''}
<h2>What these mean</h2>
<details open><summary>Tithi and nakshatra</summary><p>The tithi is the lunar day, the Moon's angle from the Sun in 12 degree steps. The nakshatra is the star group the Moon is passing through. Together with the weekday, yoga and karana they make the five limbs (Pancha Anga) of the Panchang.</p></details>
<details><summary>Rahu Kaal, Yamaganda and Gulika</summary><p>Daily windows of about 90 minutes that traditional practice treats as unfavourable for starting something new. Their timing depends on the weekday and on sunrise and sunset in your city.</p></details>
<details><summary>Abhijit Muhurta</summary><p>A short window around local midday that is widely regarded as auspicious for beginnings, except on Wednesdays by some traditions.</p></details>
<details><summary>Brahma Muhurta</summary><p>The pre-dawn window about 96 minutes before sunrise, traditionally kept for prayer, meditation and study.</p></details>
<h2>Panchang for other cities</h2>${cityLinks(ci)}
<p><a href="/horoscope-today">Today's horoscope for every Moon sign</a></p>
<p class="muted">Calculated for ${esc(c.name)} from the real positions of the Sun and Moon with the Lahiri ayanamsa. Times can differ by a few minutes between sources and by city.</p>`,
  });
}

// ---------- Guides ----------
const FAQ = (qa) => ({ '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const faqHtml = (qa) => qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');

export function freeKundliPage(origin) {
  const path = '/free-kundli';
  const description = 'Make your free Kundli (Janma Kundli) online: Lagna, Moon sign, birth star and planetary positions from your exact date, time and place of birth, calculated with the Lahiri ayanamsa.';
  const qa = [
    ['Is the Kundli free?', `Yes. Your Lagna, Moon sign (Rashi), birth star (Nakshatra) and planetary positions are free in ${BRAND}. The Astaara Pass adds the Dasha timeline, Manglik and Sade Sati checks, the Navamsa chart and a downloadable report.`],
    ['What do I need to make a Kundli?', 'Your date of birth, your time of birth and your place of birth. The time matters most: the Lagna (rising sign) changes about every two hours.'],
    ['What if I do not know my birth time?', `You can still get your Moon sign and birth star, which change far more slowly. ${BRAND} marks the Lagna as unknown rather than guessing it.`],
    ['Is a Vedic Kundli different from a Western birth chart?', 'Yes. Vedic astrology uses the sidereal zodiac (Lahiri ayanamsa), about 24 degrees behind the tropical zodiac, so your Moon sign and often your Sun sign differ from the Western ones.'],
  ];
  const items = [[BRAND, '/'], ['Free Kundli', null]];
  return page({
    origin, path, title: `Free Kundli Online: Janma Kundli by Birth Details | ${BRAND}`, description, extraStyle: EXTRA_STYLE,
    jsonld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: 'Free Kundli online', description, inLanguage: 'en-IN', mainEntityOfPage: `${origin}${path}`, author, publisher: publisher(origin) }, FAQ(qa), crumbLd(origin, items)] },
    body: `${crumbs(items)}
<h1>Free Kundli online</h1>
<p class="lede">Your Janma Kundli is a map of the sky at the moment you were born. ${BRAND} calculates it from your exact date, time and place, the Vedic way.</p>
<a class="cta" href="/#kundli">Make my free Kundli</a>
<h2>What your Kundli shows</h2>
<ul class="clean"><li><b>Lagna (Ascendant):</b> the sign rising on the eastern horizon when you were born. It sets your 12 houses.</li><li><b>Moon sign (Rashi):</b> the sign your Moon was in. Vedic astrology reads daily horoscopes and transits from it.</li><li><b>Janma Nakshatra:</b> your birth star and its pada, one of 27 star groups.</li><li><b>Planetary positions:</b> where the Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu and Ketu stood, and in which house.</li></ul>
<p>With the Astaara Pass you also get the Vimshottari Dasha timeline (the planetary periods of your life), Manglik and Sade Sati checks, your Navamsa (D9) chart, yogas and a 4-page downloadable report.</p>
<h2>How it is calculated</h2>
<p>${BRAND} computes the real planetary positions astronomically and converts them to the sidereal zodiac with the Lahiri ayanamsa, the standard used by most Indian astrologers. Nothing is guessed: if you do not know your birth time, the Lagna is shown as unknown.</p>
<h2>Questions</h2>${faqHtml(qa)}
<p><a href="/kundli-matching">Kundli matching (Guna Milan)</a> · <a href="/horoscope-today">Today's horoscope</a> · <a href="/rashifal-2027">Rashifal 2027</a></p>`,
  });
}

export function kundliMatchingPage(origin) {
  const path = '/kundli-matching';
  const description = 'Kundli matching (Guna Milan) explained: the 8 kootas, their 36 points, what Nadi and Bhakoot dosha mean, and how to read the score. Check your match free.';
  const KOOTAS = [['Varna', 1, 'Spiritual compatibility and ego'], ['Vashya', 2, 'Mutual attraction and control'], ['Tara', 3, 'Health and well-being together'], ['Yoni', 4, 'Physical and instinctive compatibility'], ['Graha Maitri', 5, 'Mental wavelength and friendship of the Moon-sign lords'], ['Gana', 6, 'Temperament: Deva, Manushya or Rakshasa'], ['Bhakoot', 7, 'Emotional bond, prosperity and family life'], ['Nadi', 8, 'Health and genetic compatibility']];
  const qa = [
    ['How many points are needed in Guna Milan?', 'Out of 36, traditional guidance treats under 18 as not recommended, 18 to 24 as average, 25 to 32 as good and above 32 as excellent. Many families look for at least 18.'],
    ['What is Nadi dosha?', 'Nadi carries the most points (8). Nadi dosha arises when both people share the same Nadi (Adi, Madhya or Antya). Traditions differ on its weight, and some cancellations apply.'],
    ['Is a low score the end of the match?', 'No. Guna Milan is one lens. Real compatibility also depends on both charts, the dashas, values and effort, which is why a number alone should never decide a relationship.'],
  ];
  const items = [[BRAND, '/'], ['Kundli matching', null]];
  return page({
    origin, path, title: `Kundli Matching (Guna Milan): 36 Points Explained | ${BRAND}`, description, extraStyle: EXTRA_STYLE,
    jsonld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: 'Kundli matching (Guna Milan) explained', description, inLanguage: 'en-IN', mainEntityOfPage: `${origin}${path}`, author, publisher: publisher(origin) }, FAQ(qa), crumbLd(origin, items)] },
    body: `${crumbs(items)}
<h1>Kundli matching (Guna Milan)</h1>
<p class="lede">Ashtakoota Guna Milan scores a couple out of 36 points across eight areas of life, read from the Moon sign and birth star of each person.</p>
<a class="cta" href="/#match">Check my match free</a>
<h2>The 8 kootas and their points</h2>
<table>${KOOTAS.map(([n, pts, m]) => `<tr><th>${n} (${pts})</th><td>${m}</td></tr>`).join('')}<tr><th>Total (36)</th><td>The sum of all eight</td></tr></table>
<h2>How to read the score</h2>
<ul class="clean"><li><b>Below 18:</b> traditionally not recommended without a closer look.</li><li><b>18 to 24:</b> average, workable with understanding.</li><li><b>25 to 32:</b> good.</li><li><b>Above 32:</b> excellent.</li></ul>
<p>Two kootas get extra attention: <b>Nadi</b> (8 points) and <b>Bhakoot</b> (7 points). A low score in either is called a dosha, and classical texts also list conditions that cancel it.</p>
<h2>Questions</h2>${faqHtml(qa)}
<p>${BRAND} calculates all eight kootas, shows the reason behind each score and explains it in plain language. Guna Milan is one lens, and real love takes effort.</p>
<p><a href="/free-kundli">Free Kundli</a> · <a href="/horoscope-today">Today's horoscope</a></p>`,
  });
}
