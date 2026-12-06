// The Cosmic Calendar: electional astrology (Muhurta) for real decisions.
//
// For a chosen decision, every day in the coming weeks gets a score from the person's own
// natal Moon, birth star and ruling planet against that day's sky, using classical rules:
// Tarabala, Chandrabala (incl. Chandrashtama), Rikta tithis, Amavasya, Bhadra (Vishti karana),
// the day's yoga, the weekday lord, and the decision's karaka planets (combust, retrograde,
// transit house). The output is deterministic: a 0–100 risk index per day, GO / CAUTION /
// AVOID, merged "avoid" ranges, the best days and the best hour slot on each good day.
import { panchang, grahas, currentDasha } from './vedic.js';
import { RASHIS, TARAS, GOCHARA_GOOD } from './knowledge.js';

export const DECISIONS = {
  resign: { label: 'Resign or change jobs', karakas: ['Saturn', 'Sun', 'Mercury'], days: ['Saturday', 'Sunday', 'Wednesday'] },
  interview: { label: 'Job interview, appraisal or meeting the boss', karakas: ['Sun', 'Mercury', 'Jupiter'], days: ['Sunday', 'Wednesday', 'Thursday'] },
  contract: { label: 'Sign a contract, launch or start a business', karakas: ['Mercury', 'Jupiter', 'Venus'], days: ['Wednesday', 'Thursday', 'Friday'], startsSomething: true },
  date: { label: 'First date, confess feelings or propose', karakas: ['Venus', 'Moon', 'Jupiter'], days: ['Friday', 'Monday', 'Thursday'] },
  conversation: { label: 'A difficult conversation or reconciliation', karakas: ['Mercury', 'Moon', 'Venus'], days: ['Wednesday', 'Monday', 'Friday'] },
  travel: { label: 'Travel or relocate', karakas: ['Moon', 'Mercury', 'Jupiter'], days: ['Monday', 'Wednesday', 'Thursday', 'Friday'] },
  property: { label: 'Buy property or a vehicle', karakas: ['Mars', 'Venus', 'Jupiter'], days: ['Thursday', 'Friday', 'Monday'], startsSomething: true },
  invest: { label: 'Invest or make a big purchase', karakas: ['Jupiter', 'Venus', 'Mercury'], days: ['Thursday', 'Wednesday', 'Friday'], startsSomething: true },
};

const COMBUST_ORB = { Mercury: 14, Venus: 10, Mars: 17, Jupiter: 11, Saturn: 15 };
const TARA_POINTS = { 'very good': 14, good: 8, mixed: -3, bad: -12, 'very bad': -20 };
const RIKTA = new Set([3, 8, 13, 18, 23, 28]); // Chaturthi, Navami, Chaturdashi of both pakshas (0-based)
const houseFrom = (from, sign) => ((sign - from + 12) % 12) + 1;
const angle = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const DAY = 86400000;
const iso = (t) => new Date(t).toISOString();

/** Local calendar date string for a UTC instant at a given offset (minutes). */
const localDate = (t, tz) => new Date(t + tz * 60000).toISOString().slice(0, 10);
/** UTC instant of a local wall-clock time. */
const atLocal = (dateStr, hh, mm, tz) => Date.UTC(+dateStr.slice(0, 4), +dateStr.slice(5, 7) - 1, +dateStr.slice(8, 10), hh, mm) - tz * 60000;

function combust(g, name) {
  const orb = COMBUST_ORB[name];
  if (!orb) return false;
  return angle(g[name].longitude, g.Sun.longitude) < (g[name].retrograde && (name === 'Mercury' || name === 'Venus') ? orb - 2 : orb);
}

/** Score one day for one decision. `me` = { moonSign, nakshatra, ruler }. */
export function scoreDay(decision, me, dateStr, place) {
  const d = DECISIONS[decision];
  const t = atLocal(dateStr, 10, 0, place.tz); // a typical decision hour
  const pan = panchang(new Date(t), place.lat, place.lon, place.tz);
  const g = grahas(new Date(t));
  const reasons = [];
  const add = (n, text) => { reasons.push({ impact: n, text }); return n; };
  let score = 70; // calibrated so an ordinary day sits in the CAUTION band and red flags push it down

  // Tarabala: today's Moon star counted from the birth star.
  if (Number.isInteger(me.nakshatra)) {
    const count = ((pan.nakshatra.index - me.nakshatra + 27) % 27) + 1;
    const tara = TARAS[(count - 1) % 9];
    score += add(TARA_POINTS[tara.effect] ?? 0, `${tara.name} tara (Moon in ${pan.nakshatra.name})`);
  }
  // Chandrabala: the Moon's house from your natal Moon.
  const mh = houseFrom(me.moonSign, g.Moon.sign);
  let chandrashtama = false;
  if (mh === 8) { chandrashtama = true; score += add(-28, 'Chandrashtama: the Moon is in your 8th, the most fragile day of the month'); }
  else if (GOCHARA_GOOD.Moon.includes(mh)) score += add(7, `Moon in your ${ord(mh)} supports you`);
  else if (mh === 4 || mh === 12) score += add(-7, `Moon in your ${ord(mh)} drains energy`);
  // Tithi, Bhadra, yoga
  if (pan.tithi.index === 29) score += add(-12, 'Amavasya (new Moon): low-energy day for new moves');
  else if (RIKTA.has(pan.tithi.index) && (d.startsSomething || decision === 'resign' || decision === 'date')) score += add(-10, `${pan.tithi.name} is a Rikta (empty) tithi: poor for beginnings`);
  else if (pan.tithi.index === 14 && (decision === 'date' || decision === 'conversation')) score += add(4, 'Purnima: feelings are full and expressive');
  if (pan.karana.isVishti) score += add(-14, 'Bhadra (Vishti karana) is active');
  score += add(pan.yoga.quality === 'good' ? 3 : -6, `${pan.yoga.name} yoga is ${pan.yoga.quality === 'good' ? 'supportive' : 'inauspicious'}`);
  if (d.days.includes(pan.vara.english)) score += add(5, `${pan.vara.english} is ruled by ${pan.vara.lord}, a good day for this`);
  if (pan.nakshatra.index === 7 && d.startsSomething) score += add(pan.vara.english === 'Thursday' ? 12 : 7, pan.vara.english === 'Thursday' ? 'Guru-Pushya yoga: one of the best muhurtas of the year' : 'Pushya nakshatra blesses new beginnings');

  // The decision's karaka planets
  for (const [i, k] of d.karakas.entries()) {
    const w = i === 0 ? 1 : 0.6;
    if (g[k].retrograde && k !== 'Rahu' && k !== 'Ketu') score += add(-Math.round((k === 'Mercury' && ['contract', 'conversation', 'interview', 'resign'].includes(decision) ? 15 : 10) * w), `${k} is retrograde`);
    if (combust(g, k)) score += add(-Math.round(12 * w), `${k} is combust (too close to the Sun)`);
    const h = houseFrom(me.moonSign, g[k].sign);
    if (k !== 'Moon') score += add(GOCHARA_GOOD[k].includes(h) ? Math.round(6 * w) : -Math.round(3 * w), `${k} transits your ${ord(h)}${GOCHARA_GOOD[k].includes(h) ? ' (favourable)' : ''}`);
  }
  // Your ruling planet
  if (me.ruler && combust(g, me.ruler)) score += add(-8, `Your ruling planet ${me.ruler} is combust`);

  score = Math.max(4, Math.min(97, Math.round(score)));
  const verdict = chandrashtama ? 'AVOID' : score >= 70 ? 'GO' : score >= 45 ? 'CAUTION' : 'AVOID';
  return {
    date: dateStr, score, risk: 100 - score, verdict, chandrashtama,
    moonNakshatra: pan.nakshatra.name, tithi: `${pan.tithi.paksha} ${pan.tithi.name}`, weekday: pan.vara.english,
    reasons: reasons.filter((r) => r.impact !== 0).sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)).slice(0, 5),
    best: verdict === 'AVOID' ? null : bestSlot(pan, d.karakas, place.tz),
  };
}

/** The best hour on a day: a karaka's hora (in order), between 8:00 and 21:00, clear of Rahu Kaal, Yamaganda and Gulika. */
function bestSlot(pan, karakas, tz) {
  const bad = [pan.rahuKaal, pan.yamaganda, pan.gulika].filter(Boolean);
  const clash = (h) => bad.some((b) => new Date(h.start) < new Date(b.end) && new Date(h.end) > new Date(b.start));
  const hourOf = (x) => new Date(new Date(x).getTime() + tz * 60000).getUTCHours();
  for (const k of karakas) {
    const h = pan.horas.find((x) => x.lord === k && hourOf(x.start) >= 8 && hourOf(x.end) <= 21 && hourOf(x.end) >= hourOf(x.start) && !clash(x));
    if (h) return { from: iso(h.start), to: iso(h.end), planet: k, why: `${k} hora, clear of Rahu Kaal` };
  }
  if (pan.abhijit && !pan.abhijit.avoid) return { from: iso(pan.abhijit.start), to: iso(pan.abhijit.end), planet: 'Sun', why: 'Abhijit muhurta (midday)' };
  return null;
}

/**
 * The calendar for a decision.
 * @param profile { moonSign, nakshatra, chart? } from the person's birth details
 * @param opts { days = 45, from = today, plannedDate?, place }
 */
export function cosmicCalendar(decision, profile, { days = 45, now = new Date(), plannedDate = null, place }) {
  if (!DECISIONS[decision]) throw new Error('Unknown decision');
  const lagnaSign = profile.chart?.lagna?.sign;
  const ruler = RASHIS[Number.isInteger(lagnaSign) ? lagnaSign : profile.moonSign].lord;
  const me = { moonSign: profile.moonSign, nakshatra: profile.nakshatra, ruler };
  const start = localDate(now.getTime(), place.tz);
  const list = [];
  for (let i = 0; i < days; i++) list.push(scoreDay(decision, me, localDate(Date.parse(`${start}T12:00:00Z`) + i * DAY, 0), place));

  const avoid = [];
  for (const dd of list) {
    const last = avoid[avoid.length - 1];
    if (dd.verdict === 'AVOID') {
      if (last && Date.parse(dd.date) - Date.parse(last.to) === DAY) { last.to = dd.date; last.reasons.add(dd.reasons[0]?.text); }
      else avoid.push({ from: dd.date, to: dd.date, reasons: new Set([dd.reasons.find((r) => r.impact < 0)?.text].filter(Boolean)) });
    }
  }
  const best = list.filter((x) => x.verdict === 'GO').sort((a, b) => b.score - a.score).slice(0, 3).sort((a, b) => a.date.localeCompare(b.date));
  let dasha = null;
  if (profile.chart?.dasha) {
    const d = currentDasha(profile.chart.dasha, now);
    if (d) dasha = { maha: d.maha?.lord, antar: d.antar?.lord, supportive: DECISIONS[decision].karakas.includes(d.antar?.lord) || DECISIONS[decision].karakas.includes(d.maha?.lord) };
  }
  const next14 = list.slice(0, 14);
  const planned = plannedDate ? (list.find((x) => x.date === plannedDate) || scoreDay(decision, me, plannedDate, place)) : null;
  return {
    decision, label: DECISIONS[decision].label, ruler, karakas: DECISIONS[decision].karakas, dasha,
    riskIndex: Math.round(next14.reduce((s, x) => s + x.risk, 0) / next14.length),
    planned, best, avoid: avoid.map((a) => ({ ...a, reasons: [...a.reasons].slice(0, 2) })).slice(0, 6),
    days: list,
  };
}

function ord(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
