// "Your 2027": a year forecast for each Moon sign (Rashi), computed from the real sky of 2027.
// Every day of the year is stepped through to find when Jupiter, Saturn, Rahu and Ketu change
// sign, when Mercury, Jupiter and Saturn turn retrograde, and the eclipses. Each month is scored
// for love, career and money from the classical Gochara rules (houses counted from the Moon).
import { createRequire } from 'node:module';
import { grahas } from './vedic.js';
import { RASHIS, GOCHARA_GOOD } from './knowledge.js';

const A = createRequire(import.meta.url)('astronomy-engine');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const houseFrom = (from, sign) => ((sign - from + 12) % 12) + 1;
const day = (t) => new Date(t).toISOString().slice(0, 10);
const nice = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const clamp = (x) => Math.max(5, Math.min(98, Math.round(x)));

const JUPITER_THEME = {
  1: 'a fresh start: confidence, health and a new direction', 2: 'money and family: savings grow and your words carry weight',
  3: 'courage and self-made wins, though rewards need effort', 4: 'home and heart: property, comfort and inner peace',
  5: 'love, creativity and children, one of the luckiest Jupiter years', 6: 'hard work and service; a year to clear debts and beat rivals',
  7: 'marriage and partnerships, the classic year for commitment', 8: 'deep transformation and hidden gains; patience pays',
  9: 'fortune and blessings: luck, travel, gurus and faith', 10: 'career and status; work pressure that builds your name',
  11: 'gains and wishes fulfilled, one of the best Jupiter positions of all', 12: 'spiritual growth, foreign links and letting go; spend wisely',
};
const SATURN_NOTE = {
  1: 'Saturn over your Moon is the peak of Sade Sati: discipline now becomes lifelong strength.', 2: 'Saturn in your 2nd is the last phase of Sade Sati: finances steady as the weight lifts.',
  3: 'Saturn in your 3rd is one of its best positions: effort turns into solid, lasting results.', 4: 'Saturn in your 4th (Kantaka Shani) asks for patience at home; look after your mother and your peace.',
  5: 'Saturn in your 5th slows romance and speculation; commitment beats impulse.', 6: 'Saturn in your 6th is excellent: you outwork competition and clear old debts.',
  7: 'Saturn in your 7th (Kantaka Shani) tests relationships; maturity makes them unbreakable.', 8: 'Saturn in your 8th (Ashtama Shani) is a year to stay cautious with health, risk and secrets.',
  9: 'Saturn in your 9th asks you to earn your luck; mentors appear after effort.', 10: 'Saturn in your 10th brings heavy responsibility and, with it, authority.',
  11: 'Saturn in your 11th rewards years of effort with steady gains.', 12: 'Saturn in your 12th begins Sade Sati: simplify, save and slow down.',
};

let cache = new Map();

/** Sign changes and retrograde turns for one planet through the year. */
function stations(year) {
  const events = [];
  let prev = null;
  for (let t = Date.UTC(year, 0, 1, 6); t < Date.UTC(year + 1, 0, 1); t += 86400000) {
    const g = grahas(new Date(t));
    if (prev) {
      for (const k of ['Jupiter', 'Saturn', 'Rahu', 'Mars', 'Venus']) {
        if (g[k].sign !== prev[k].sign && (k !== 'Mars' && k !== 'Venus')) events.push({ date: day(t), kind: 'ingress', planet: k, sign: g[k].sign });
      }
      for (const k of ['Mercury', 'Jupiter', 'Saturn']) {
        if (g[k].retrograde !== prev[k].retrograde) events.push({ date: day(t), kind: g[k].retrograde ? 'retro' : 'direct', planet: k, sign: g[k].sign });
      }
    }
    prev = g;
  }
  let e = A.SearchGlobalSolarEclipse(new Date(Date.UTC(year, 0, 1)));
  while (e.peak.date.getUTCFullYear() === year) { events.push({ date: day(e.peak.date), kind: 'solar-eclipse', eclipse: e.kind }); e = A.NextGlobalSolarEclipse(e.peak); }
  let l = A.SearchLunarEclipse(new Date(Date.UTC(year, 0, 1)));
  while (l.peak.date.getUTCFullYear() === year) { events.push({ date: day(l.peak.date), kind: 'lunar-eclipse', eclipse: l.kind }); l = A.NextLunarEclipse(l.peak); }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

function skyByMonth(year) {
  return MONTHS.map((_, m) => {
    const days = [5, 15, 25].map((d) => grahas(new Date(Date.UTC(year, m, d, 6))));
    return days;
  });
}

export function yearForecast(moonSign, year = 2027) {
  const key = `${year}:${moonSign}`;
  if (cache.has(key)) return cache.get(key);
  const shared = cache.get(`sky:${year}`) || { events: stations(year), months: skyByMonth(year) };
  cache.set(`sky:${year}`, shared);
  const H = (sign) => houseFrom(moonSign, sign);
  const good = (k, sign) => GOCHARA_GOOD[k].includes(H(sign));

  const months = shared.months.map((samples, m) => {
    const avg = (fn) => samples.reduce((s, g) => s + fn(g), 0) / samples.length;
    const sadeSati = avg((g) => [12, 1, 2].includes(H(g.Saturn.sign)) ? 1 : 0) > 0.5;
    const love = clamp(48 + avg((g) => (good('Venus', g.Venus.sign) ? 14 : -6) + (good('Jupiter', g.Jupiter.sign) ? 9 : -2) + ([5, 7].includes(H(g.Venus.sign)) ? 10 : 0) + ([5, 7].includes(H(g.Jupiter.sign)) ? 6 : 0) + (good('Mars', g.Mars.sign) ? 4 : [7, 8].includes(H(g.Mars.sign)) ? -8 : 0) + (good('Moon', g.Sun.sign) ? 0 : 0) - (g.Venus.retrograde ? 8 : 0)));
    const career = clamp(48 + avg((g) => (good('Sun', g.Sun.sign) ? 12 : -4) + (good('Saturn', g.Saturn.sign) ? 10 : -5) + (good('Jupiter', g.Jupiter.sign) ? 8 : -2) + (good('Mars', g.Mars.sign) ? 7 : -2) + (good('Mercury', g.Mercury.sign) ? 4 : -2) + (H(g.Jupiter.sign) === 10 ? 6 : 0) - (g.Mercury.retrograde ? 5 : 0)));
    const money = clamp(48 + avg((g) => (good('Jupiter', g.Jupiter.sign) ? 14 : -4) + ([2, 11].includes(H(g.Jupiter.sign)) ? 8 : 0) + (good('Venus', g.Venus.sign) ? 6 : -2) + (good('Saturn', g.Saturn.sign) ? 6 : -3) + (good('Mercury', g.Mercury.sign) ? 5 : -2) + (H(g.Sun.sign) === 11 ? 6 : 0) - ([12].includes(H(g.Saturn.sign)) ? 4 : 0)));
    const overall = clamp((love + career + money) / 3 - (sadeSati ? 4 : 0));
    const mid = samples[1];
    return { month: MONTHS[m], index: m, overall, love, career, money, sunHouse: H(mid.Sun.sign), jupiterHouse: H(mid.Jupiter.sign), saturnHouse: H(mid.Saturn.sign), venusHouse: H(mid.Venus.sign), marsHouse: H(mid.Mars.sign), mercuryRetro: samples.some((g) => g.Mercury.retrograde), sadeSati };
  });

  // Key dates, phrased for this sign
  const keyDates = shared.events.filter((e) => e.kind !== 'ingress' || ['Jupiter', 'Saturn', 'Rahu'].includes(e.planet)).map((e) => {
    if (e.kind === 'ingress' && e.planet === 'Rahu') return { date: e.date, title: `Rahu enters ${RASHIS[e.sign].name}`, text: `Rahu moves into your ${ord(H(e.sign))} house and Ketu into your ${ord(H((e.sign + 6) % 12))}: a new 18-month chapter of ambition and release.`, tone: [3, 6, 11].includes(H(e.sign)) ? 'good' : 'watch' };
    if (e.kind === 'ingress') return { date: e.date, title: `${e.planet} enters ${RASHIS[e.sign].name}`, text: e.planet === 'Jupiter' ? `Jupiter moves into your ${ord(H(e.sign))} house: ${JUPITER_THEME[H(e.sign)]}.` : SATURN_NOTE[H(e.sign)], tone: GOCHARA_GOOD[e.planet].includes(H(e.sign)) ? 'good' : 'watch' };
    if (e.kind === 'retro') return { date: e.date, title: `${e.planet} turns retrograde`, text: e.planet === 'Mercury' ? 'Three weeks to review, not to sign: double-check contracts, travel plans and messages. Old friends and exes resurface.' : `${e.planet} slows down in your ${ord(H(e.sign))} house: a time to revisit, not to rush.`, tone: 'watch' };
    if (e.kind === 'direct') return { date: e.date, title: `${e.planet} turns direct`, text: e.planet === 'Mercury' ? 'Green light again for signing, launching and saying what you mean.' : `${e.planet} moves forward again; delayed matters start to move.`, tone: 'good' };
    if (e.kind === 'solar-eclipse') return { date: e.date, title: `${e.eclipse[0].toUpperCase()}${e.eclipse.slice(1)} solar eclipse`, text: 'A powerful new-Moon reset. Traditionally a day for prayer and quiet, not for beginnings; set your intentions the day after.', tone: 'watch' };
    return { date: e.date, title: `${e.eclipse[0].toUpperCase()}${e.eclipse.slice(1)} lunar eclipse`, text: 'A full-Moon release: let go of what you have outgrown. Avoid big decisions on the day itself.', tone: 'watch' };
  }).filter((x) => x.date.startsWith(String(year)));

  const best = (k) => [...months].sort((a, b) => b[k] - a[k]).slice(0, 2).map((m) => m.month);
  const hardest = [...months].sort((a, b) => a.overall - b.overall)[0].month;
  // Jupiter's main home this year: where it spends the most months
  const jCount = {}; months.forEach((m) => { jCount[m.jupiterHouse] = (jCount[m.jupiterHouse] || 0) + 1; });
  const jHouse = Number(Object.entries(jCount).sort((a, b) => b[1] - a[1])[0][0]);
  const sCount = {}; months.forEach((m) => { sCount[m.saturnHouse] = (sCount[m.saturnHouse] || 0) + 1; });
  const sHouse = Number(Object.entries(sCount).sort((a, b) => b[1] - a[1])[0][0]);
  const avg = Math.round(months.reduce((s, m) => s + m.overall, 0) / 12);
  const quarters = [0, 3, 6, 9].map((q) => {
    const ms = months.slice(q, q + 3); const top = [...ms].sort((a, b) => b.overall - a.overall)[0];
    const area = ['love', 'career', 'money'].sort((a, b) => ms.reduce((s, m) => s + m[b], 0) - ms.reduce((s, m) => s + m[a], 0))[0];
    const label = { love: 'love and relationships', career: 'career and recognition', money: 'money and gains' }[area];
    const tone = top.overall >= 62 ? 'a strong stretch' : top.overall >= 48 ? 'a steady stretch' : 'a stretch for patience';
    return { name: `${MONTHS[q]} to ${MONTHS[q + 2]}`, text: `${tone[0].toUpperCase()}${tone.slice(1)}, with the most momentum in ${label}. ${top.month} is the high point: ${top.jupiterHouse === jHouse ? '' : `Jupiter is in your ${ord(top.jupiterHouse)} and `}the Sun lights your ${ord(top.sunHouse)} house of ${['', 'self', 'wealth', 'courage', 'home', 'love', 'work', 'partnership', 'change', 'fortune', 'career', 'gains', 'retreat'][top.sunHouse]}.` };
  });
  const r = RASHIS[moonSign];
  const result = {
    year, sign: moonSign, rashi: r.name, english: r.english, symbol: r.symbol,
    theme: `${year} is your year of ${JUPITER_THEME[jHouse]}.`,
    word: { 1: 'Rebirth', 2: 'Abundance', 3: 'Courage', 4: 'Sanctuary', 5: 'Romance', 6: 'Discipline', 7: 'Union', 8: 'Transformation', 9: 'Blessings', 10: 'Ascent', 11: 'Fulfilment', 12: 'Surrender' }[jHouse],
    saturn: SATURN_NOTE[sHouse], score: avg,
    best: { love: best('love'), career: best('career'), money: best('money') }, hardest,
    months, keyDates, quarters,
  };
  cache.set(key, result);
  return result;
}

/** What a free user sees: the year's word, theme and the shape of the wheel, nothing more. */
export function yearTeaser(f) {
  return { locked: true, year: f.year, sign: f.sign, rashi: f.rashi, english: f.english, symbol: f.symbol, word: f.word, theme: f.theme, score: f.score, months: f.months.map((m) => ({ month: m.month, overall: m.overall })), keyDateCount: f.keyDates.length };
}
