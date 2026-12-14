// Measures the raw (uncalibrated) score distribution so the constants in lib/horoscope.js can be re-derived.
// Run: node scripts/calibrate-scores.mjs   (prints the CAL object to paste into lib/horoscope.js)
import { dailyReading } from '../lib/horoscope.js';
const place = { lat: 28.6139, lon: 77.209, tz: 330 };
const AREAS = ['overall', 'love', 'career', 'money', 'health', 'mind'];
const stat = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; const v = a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length; return [Number(m.toFixed(2)), Number(Math.sqrt(v).toFixed(2))]; };
function measure(withStar) {
  const acc = Object.fromEntries(AREAS.map((k) => [k, []]));
  for (let d = 0; d < 365; d += withStar ? 3 : 1) {
    const now = new Date(Date.UTC(2027, 0, 1, 6, 30) + d * 86400000);
    for (let s = 0; s < 12; s++) {
      for (let n = withStar ? 0 : -1; n < (withStar ? 27 : 0); n++) {
        const r = dailyReading(withStar ? { moonSign: s, nakshatra: n } : { moonSign: s }, place, now, { uncalibrated: true });
        for (const k of AREAS) acc[k].push(r.scores[k]);
      }
    }
  }
  return Object.fromEntries(AREAS.map((k) => [k, stat(acc[k])]));
}
console.log(JSON.stringify({ sign: measure(false), star: measure(true) }));
