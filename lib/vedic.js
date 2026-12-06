// Astronomical core for Astaara: sidereal (Lahiri) positions, Panchang, Muhurta windows,
// Lagna and Vimshottari Dasha. Planetary positions come from astronomy-engine
// (VSOP87 / ELP-based, arc-second accuracy) — computed live, never looked up from tables.
import { createRequire } from 'node:module';
// astronomy-engine's ES build is a .js file inside a CommonJS package, which only loads on Node
// versions that auto-detect module syntax (Vercel's runtime crashed with "Unexpected token
// 'export'"). Its CommonJS build loads everywhere, so use that explicitly.
const require = createRequire(import.meta.url);
const A = require('astronomy-engine');
import {
  RASHIS, NAKSHATRAS, TITHIS, TITHI_GROUP, YOGAS, KARANAS_MOVABLE, WEEKDAYS,
  RAHU_KAAL_PART, YAMAGANDA_PART, GULIKA_PART, DISHA_SHOOL, HORA_SEQUENCE, VIMSHOTTARI,
} from './knowledge.js';

const DAY = 86400000;
const NAK_SPAN = 360 / 27;
const BODIES = { Sun: A.Body.Sun, Moon: A.Body.Moon, Mars: A.Body.Mars, Mercury: A.Body.Mercury,
  Jupiter: A.Body.Jupiter, Venus: A.Body.Venus, Saturn: A.Body.Saturn };

export const norm = (x) => ((x % 360) + 360) % 360;
const signedDiff = (a, b) => { const d = norm(a - b); return d > 180 ? d - 360 : d; };
const daysSinceJ2000 = (date) => (date.getTime() - Date.UTC(2000, 0, 1, 12)) / DAY;

/** Lahiri (Chitrapaksha) ayanamsa in degrees — the Government of India standard. */
export function ayanamsa(date) {
  const years = daysSinceJ2000(date) / 365.25;
  // 23°51'11" at J2000 with precession of ~50.29"/yr (matches Lahiri tables to < 1').
  return 23.85306 + years * (50.2879 / 3600) + years * years * (0.000222 / 3600);
}

function tropicalLongitude(name, date) {
  if (name === 'Moon') return A.EclipticGeoMoon(date).lon;
  if (name === 'Sun') return A.SunPosition(date).elon;
  return A.Ecliptic(A.GeoVector(BODIES[name], date, true)).elon;
}

/** Mean lunar node (Rahu), tropical. Meeus ch. 47. */
function meanRahu(date) {
  const T = daysSinceJ2000(date) / 36525;
  return norm(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T);
}

export function siderealLongitude(name, date) {
  const ay = ayanamsa(date);
  if (name === 'Rahu') return norm(meanRahu(date) - ay);
  if (name === 'Ketu') return norm(meanRahu(date) + 180 - ay);
  return norm(tropicalLongitude(name, date) - ay);
}

export const signIndex = (lon) => Math.floor(norm(lon) / 30);
export function nakshatraOf(lon) {
  const l = norm(lon);
  const index = Math.floor(l / NAK_SPAN);
  const within = l - index * NAK_SPAN;
  return { index, ...NAKSHATRAS[index], pada: Math.floor(within / (NAK_SPAN / 4)) + 1, fraction: within / NAK_SPAN };
}

export function formatDegree(lon) {
  const inSign = norm(lon) % 30;
  const d = Math.floor(inSign);
  const m = Math.floor((inSign - d) * 60);
  return `${d}°${String(m).padStart(2, '0')}'`;
}

/** All nine grahas, sidereal, with sign, nakshatra and retrograde flag. */
export function grahas(date) {
  const out = {};
  for (const name of ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']) {
    const lon = siderealLongitude(name, date);
    let retrograde = name === 'Rahu' || name === 'Ketu';
    if (!retrograde && name !== 'Sun' && name !== 'Moon') {
      const before = siderealLongitude(name, new Date(date.getTime() - DAY / 2));
      const after = siderealLongitude(name, new Date(date.getTime() + DAY / 2));
      retrograde = signedDiff(after, before) < 0;
    }
    const s = signIndex(lon);
    out[name] = {
      longitude: lon, sign: s, rashi: RASHIS[s].name, english: RASHIS[s].english,
      degree: formatDegree(lon), nakshatra: nakshatraOf(lon), retrograde,
    };
  }
  return out;
}

/** Find the next time after `start` when fn(t) (an angle) crosses `target`. */
function nextCrossing(fn, target, start, stepHours = 2, maxDays = 40) {
  let t0 = start.getTime();
  let v0 = signedDiff(fn(new Date(t0)), target);
  const step = stepHours * 3600000;
  for (let t1 = t0 + step; t1 <= start.getTime() + maxDays * DAY; t1 += step) {
    const v1 = signedDiff(fn(new Date(t1)), target);
    if (v0 < 0 && v1 >= 0 && v1 - v0 < 90) {
      let lo = t0; let hi = t1;
      for (let i = 0; i < 40 && hi - lo > 1000; i++) {
        const mid = (lo + hi) / 2;
        if (signedDiff(fn(new Date(mid)), target) < 0) lo = mid; else hi = mid;
      }
      return new Date(hi);
    }
    t0 = t1; v0 = v1;
  }
  return null;
}

const elongation = (d) => norm(siderealLongitude('Moon', d) - siderealLongitude('Sun', d));
const yogaSum = (d) => norm(siderealLongitude('Moon', d) + siderealLongitude('Sun', d));
const moonLon = (d) => siderealLongitude('Moon', d);

export function tithiAt(date) {
  const e = elongation(date);
  const n = Math.floor(e / 12); // 0..29
  const paksha = n < 15 ? 'Shukla' : 'Krishna';
  const k = n % 15;
  let name = TITHIS[k] ?? '';
  if (n === 14) name = 'Purnima';
  if (n === 29) name = 'Amavasya';
  return { index: n, paksha, name, group: TITHI_GROUP[k % 5], end: nextCrossing(elongation, (n + 1) * 12, date) };
}

export function karanaAt(date) {
  const k = Math.floor(elongation(date) / 6); // 0..59
  let name;
  if (k === 0) name = 'Kimstughna';
  else if (k === 57) name = 'Shakuni';
  else if (k === 58) name = 'Chatushpada';
  else if (k === 59) name = 'Naga';
  else name = KARANAS_MOVABLE[(k - 1) % 7];
  return { index: k, name, isVishti: name.startsWith('Vishti') };
}

export function yogaAt(date) {
  const i = Math.floor(yogaSum(date) / NAK_SPAN);
  return { index: i, ...YOGAS[i], end: nextCrossing(yogaSum, (i + 1) * NAK_SPAN, date) };
}

export function nakshatraEnd(date) {
  const i = Math.floor(moonLon(date) / NAK_SPAN);
  return nextCrossing(moonLon, (i + 1) * NAK_SPAN, date);
}
export function moonSignEnd(date) {
  return nextCrossing(moonLon, (signIndex(moonLon(date)) + 1) * 30, date);
}

// ---------- Local time helpers (timezone given as minutes east of UTC; IST = 330) ----------
export function localParts(date, tz) {
  const d = new Date(date.getTime() + tz * 60000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay(), h: d.getUTCHours(), min: d.getUTCMinutes() };
}
export const localMidnight = (y, m, d, tz) => new Date(Date.UTC(y, m, d) - tz * 60000);
export function fromLocal(dateStr, timeStr, tz) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '12:00').split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - tz * 60000);
}

function sunEvents(midnight, lat, lon) {
  const obs = new A.Observer(lat, lon, 0);
  const rise = A.SearchRiseSet(A.Body.Sun, obs, +1, midnight, 1.2);
  const set = rise && A.SearchRiseSet(A.Body.Sun, obs, -1, rise.date, 1);
  const nextRise = set && A.SearchRiseSet(A.Body.Sun, obs, +1, set.date, 1);
  if (!rise || !set || !nextRise) return null; // polar day/night
  return { sunrise: rise.date, sunset: set.date, nextSunrise: nextRise.date };
}

function partWindow(start, end, part, parts = 8) {
  const len = (end - start) / parts;
  return { start: new Date(start.getTime() + (part - 1) * len), end: new Date(start.getTime() + part * len) };
}

/** Hora (planetary hour) table for a Vedic day. */
function horas(sun, dayLord) {
  const list = [];
  let idx = HORA_SEQUENCE.indexOf(dayLord);
  const dayLen = (sun.sunset - sun.sunrise) / 12;
  const nightLen = (sun.nextSunrise - sun.sunset) / 12;
  for (let i = 0; i < 24; i++) {
    const base = i < 12 ? sun.sunrise.getTime() + i * dayLen : sun.sunset.getTime() + (i - 12) * nightLen;
    const len = i < 12 ? dayLen : nightLen;
    list.push({ lord: HORA_SEQUENCE[idx % 7], start: new Date(base), end: new Date(base + len), day: i < 12 });
    idx++;
  }
  return list;
}

/**
 * Full Panchang + muhurta windows for the Vedic day containing `now`
 * (a Vedic day runs sunrise to sunrise).
 */
export function panchang(now, lat, lon, tz) {
  let p = localParts(now, tz);
  let sun = sunEvents(localMidnight(p.y, p.m, p.d, tz), lat, lon);
  if (!sun) throw new Error('Sunrise/sunset not defined at this latitude today');
  if (now < sun.sunrise) {
    const prev = new Date(now.getTime() - DAY);
    p = localParts(prev, tz);
    sun = sunEvents(localMidnight(p.y, p.m, p.d, tz), lat, lon);
  }
  const dow = localParts(sun.sunrise, tz).dow;
  const vara = WEEKDAYS[dow];
  const dayLen = sun.sunset - sun.sunrise;
  const noon = new Date(sun.sunrise.getTime() + dayLen / 2);
  const muhurta = dayLen / 15;
  const horaList = horas(sun, vara.lord);
  const currentHora = horaList.find((h) => now >= h.start && now < h.end) || horaList[0];
  const moon = siderealLongitude('Moon', now);

  return {
    date: `${p.y}-${String(p.m + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`,
    vara,
    sunrise: sun.sunrise, sunset: sun.sunset, nextSunrise: sun.nextSunrise,
    tithi: tithiAt(now),
    nakshatra: { ...nakshatraOf(moon), end: nakshatraEnd(now) },
    yoga: yogaAt(now),
    karana: karanaAt(now),
    moonSign: { index: signIndex(moon), ...RASHIS[signIndex(moon)], end: moonSignEnd(now) },
    sunSign: RASHIS[signIndex(siderealLongitude('Sun', now))],
    ayanamsa: ayanamsa(now),
    rahuKaal: partWindow(sun.sunrise, sun.sunset, RAHU_KAAL_PART[dow]),
    yamaganda: partWindow(sun.sunrise, sun.sunset, YAMAGANDA_PART[dow]),
    gulika: partWindow(sun.sunrise, sun.sunset, GULIKA_PART[dow]),
    abhijit: { start: new Date(noon.getTime() - muhurta / 2), end: new Date(noon.getTime() + muhurta / 2), avoid: dow === 3 },
    brahmaMuhurta: { start: new Date(sun.sunrise.getTime() - 96 * 60000), end: new Date(sun.sunrise.getTime() - 48 * 60000) },
    dishaShool: DISHA_SHOOL[dow],
    horas: horaList,
    currentHora,
  };
}

// ---------- Natal chart ----------

function obliquity(date) {
  const T = daysSinceJ2000(date) / 36525;
  return 23.4392911 - 0.0130042 * T;
}

/** Sidereal ascendant (Lagna). */
export function lagna(date, lat, lon) {
  const ramc = norm(A.SiderealTime(date) * 15 + lon) * Math.PI / 180;
  const eps = obliquity(date) * Math.PI / 180;
  const phi = lat * Math.PI / 180;
  const asc = Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps)));
  return norm(asc * 180 / Math.PI - ayanamsa(date));
}

const YEAR_MS = 365.25 * DAY;

/** Vimshottari Mahadasha + Antardasha timeline from the Moon's nakshatra at birth. */
export function vimshottari(birth, moonLongitude, until = 120) {
  const nak = nakshatraOf(moonLongitude);
  let i = nak.index % 9;
  const [firstLord, firstYears] = VIMSHOTTARI[i];
  const balance = firstYears * (1 - nak.fraction);
  // Start of the first mahadasha (before birth) so sub-periods line up correctly.
  let start = birth.getTime() - (firstYears - balance) * YEAR_MS;
  const periods = [];
  while (start < birth.getTime() + until * YEAR_MS) {
    const [lord, years] = VIMSHOTTARI[i % 9];
    const end = start + years * YEAR_MS;
    const antar = [];
    let s = start;
    for (let j = 0; j < 9; j++) {
      const [sub, subYears] = VIMSHOTTARI[(i + j) % 9];
      const len = (years * subYears / 120) * YEAR_MS;
      antar.push({ lord: sub, start: new Date(s), end: new Date(s + len) });
      s += len;
    }
    periods.push({ lord, years, start: new Date(start), end: new Date(end), antar });
    start = end;
    i++;
  }
  return { firstLord, balanceYears: balance, periods };
}

export function currentDasha(dasha, now = new Date()) {
  const maha = dasha.periods.find((p) => now >= p.start && now < p.end);
  if (!maha) return null;
  const antar = maha.antar.find((p) => now >= p.start && now < p.end);
  const next = maha.antar[maha.antar.indexOf(antar) + 1] || null;
  return { maha, antar, nextAntar: next };
}

/**
 * Birth chart. If time is unknown, lagna/houses are omitted and the Moon sign is
 * flagged uncertain when it changes sign during the birth date.
 */
export function birthChart({ date, time, tz = 330, lat, lon, timeKnown = true }) {
  const birth = fromLocal(date, timeKnown ? time : '12:00', tz);
  const planets = grahas(birth);
  let asc = null;
  if (timeKnown && Number.isFinite(lat) && Number.isFinite(lon)) {
    const l = lagna(birth, lat, lon);
    const s = signIndex(l);
    asc = { longitude: l, sign: s, rashi: RASHIS[s].name, english: RASHIS[s].english, degree: formatDegree(l), nakshatra: nakshatraOf(l) };
    for (const p of Object.values(planets)) p.house = ((p.sign - s + 12) % 12) + 1;
  }
  let moonUncertain = false;
  if (!timeKnown) {
    const start = fromLocal(date, '00:00', tz);
    const end = fromLocal(date, '23:59', tz);
    moonUncertain = signIndex(siderealLongitude('Moon', start)) !== signIndex(siderealLongitude('Moon', end));
  }
  const dasha = vimshottari(birth, planets.Moon.longitude);
  return { birth, timeKnown, lagna: asc, planets, moonUncertain, dasha };
}

/** Western (tropical) sun sign, for the "your real Vedic sign" comparison. */
export function westernSunSign(date) {
  return RASHIS[signIndex(A.SunPosition(date).elon)].english;
}
