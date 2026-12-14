// Place search for birth places and "where you live": every Indian town of 1,000+ people and the world's cities of 40,000+.
// Offline (no third-party lookup, so a birth place never leaves our server), with the IANA timezone name from the coordinates.
// The phone turns the timezone name into the historical UTC offset for the exact birth date, so old births get the right time.
import { createRequire } from 'node:module';
import ROWS from './places-data.js'; // [name, state, country, lat, lon, population]
const require = createRequire(import.meta.url);
const tzLookup = require('tz-lookup');
const REGION = new Intl.DisplayNames(['en'], { type: 'region' });

export const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Old and new spellings people actually type for the same place.
const PAIRS = [['mysuru', 'mysore'], ['kochi', 'cochin'], ['kalaburagi', 'gulbarga'], ['dehradun', 'dehra dun'], ['howrah', 'haora'], ['bangalore', 'bengaluru'],
  ['bombay', 'mumbai'], ['calcutta', 'kolkata'], ['madras', 'chennai'], ['trivandrum', 'thiruvananthapuram'], ['poona', 'pune'], ['benares', 'varanasi'], ['banaras', 'varanasi'],
  ['baroda', 'vadodara'], ['mangaluru', 'mangalore'], ['belagavi', 'belgaum'], ['vijayapura', 'bijapur'], ['shivamogga', 'shimoga'], ['tumakuru', 'tumkur'], ['ballari', 'bellary'],
  ['hubballi', 'hubli'], ['pondicherry', 'puducherry'], ['allahabad', 'prayagraj'], ['gurugram', 'gurgaon'], ['faizabad', 'ayodhya'], ['vizag', 'visakhapatnam'], ['tanjore', 'thanjavur'],
  ['trichy', 'tiruchirappalli'], ['ooty', 'udagamandalam'], ['bhubaneshwar', 'bhubaneswar'], ['kanpur', 'cawnpore'], ['panjim', 'panaji'], ['nasik', 'nashik'], ['cuddapah', 'kadapa'],
  ['tirupati', 'tirupathi'], ['thrissur', 'trichur'], ['alappuzha', 'alleppey'], ['kozhikode', 'calicut'], ['palakkad', 'palghat'], ['kollam', 'quilon'], ['ujjain', 'ujain']];
const ALIAS = new Map();
for (const [a, b] of PAIRS) { (ALIAS.get(a) || ALIAS.set(a, []).get(a)).push(b); (ALIAS.get(b) || ALIAS.set(b, []).get(b)).push(a); }

const INDEX = ROWS.map((r) => ({ r, key: fold(r[0]), words: fold(r[0]).split(' ') }));

/** Up to `limit` matches for what the person has typed so far. */
export function searchPlaces(query, limit = 8) {
  const q = fold(query);
  if (q.length < 2) return [];
  const wanted = [q, ...(ALIAS.get(q) || [])];
  const hits = [];
  for (const x of INDEX) {
    let rank = 0;
    for (const w of wanted) {
      if (x.key === w) rank = Math.max(rank, 4);
      else if (x.key.startsWith(w)) rank = Math.max(rank, 3);
      else if (x.words.some((t) => t.startsWith(w))) rank = Math.max(rank, 2);
    }
    if (!rank) continue;
    hits.push({ x, rank, score: rank * 1e9 + x.r[5] * (x.r[2] === 'IN' ? 3 : 1) });
  }
  hits.sort((a, b) => b.score - a.score);
  const out = []; const seen = new Set();
  for (const { x } of hits) {
    const [name, state, cc, lat, lon] = x.r;
    const label = `${name}${state ? `, ${state}` : ''}, ${cc === 'IN' ? 'India' : (REGION.of(cc) || cc)}`;
    if (seen.has(label)) continue; seen.add(label);
    let tz = null; try { tz = tzLookup(lat, lon); } catch { /* ocean or poles */ }
    if (!tz) continue;
    out.push({ name, label, lat, lon, tz });
    if (out.length >= limit) break;
  }
  return out;
}
