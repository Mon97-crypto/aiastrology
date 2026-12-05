// Ashtakoota Guna Milan: the traditional 36-point compatibility check from the
// Moon signs and birth stars (nakshatras) of two people.
//
// Three kootas (Varna, Vashya and Gana) are traditionally scored with one person
// as the "groom" and the other as the "bride". So that the result never depends
// on gender, and so it works for every couple, Astaara scores both ways and
// averages. For classic boy-girl pairs the total stays within ±1.5 points of a
// one-directional calculation.
import { RASHIS, NAKSHATRAS } from './knowledge.js';
import { birthChart, fromLocal, siderealLongitude, nakshatraOf } from './vedic.js';

// ---- tables ----
const VARNA_OF_SIGN = [3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4]; // 4 Brahmin, 3 Kshatriya, 2 Vaishya, 1 Shudra
const VARNA_NAMES = { 4: 'Brahmin', 3: 'Kshatriya', 2: 'Vaishya', 1: 'Shudra' };

// Vashya groups: Chatushpada (four-legged), Manava (human), Jalachara (water), Vanachara (wild), Keeta (insect).
const VASHYA = ['Chatushpada', 'Manava', 'Jalachara', 'Vanachara', 'Keeta'];
function vashyaOf(sign, moonLon) {
  const inSecondHalf = moonLon != null && (moonLon % 30) >= 15;
  return [0, 0, 1, 2, 3, 1, 1, 4, inSecondHalf ? 0 : 1, inSecondHalf ? 2 : 0, 1, 2][sign];
}
const VASHYA_POINTS = [
  [2, 1, 1, 0.5, 1],
  [1, 2, 0.5, 0, 1],
  [1, 0.5, 2, 1, 1],
  [0.5, 0, 1, 2, 0],
  [1, 1, 1, 0, 2],
];

const YONI = ['Horse', 'Elephant', 'Sheep', 'Serpent', 'Dog', 'Cat', 'Rat', 'Cow', 'Buffalo', 'Tiger', 'Deer', 'Monkey', 'Mongoose', 'Lion'];
const YONI_OF_NAK = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
export const YONI_POINTS = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];

// Natural (Naisargika) friendships of the sign lords.
const FRIENDS = {
  Sun: { f: ['Moon', 'Mars', 'Jupiter'], e: ['Venus', 'Saturn'] },
  Moon: { f: ['Sun', 'Mercury'], e: [] },
  Mars: { f: ['Sun', 'Moon', 'Jupiter'], e: ['Mercury'] },
  Mercury: { f: ['Sun', 'Venus'], e: ['Moon'] },
  Jupiter: { f: ['Sun', 'Moon', 'Mars'], e: ['Mercury', 'Venus'] },
  Venus: { f: ['Mercury', 'Saturn'], e: ['Sun', 'Moon'] },
  Saturn: { f: ['Mercury', 'Venus'], e: ['Sun', 'Moon', 'Mars'] },
};
const rel = (a, b) => (FRIENDS[a].f.includes(b) ? 'F' : FRIENDS[a].e.includes(b) ? 'E' : 'N');
const MAITRI_POINTS = { FF: 5, FN: 4, NF: 4, NN: 3, FE: 1, EF: 1, NE: 0.5, EN: 0.5, EE: 0 };

const GANAS = ['Deva', 'Manushya', 'Rakshasa'];
const GANA_POINTS = [ // rows: "groom", cols: "bride"
  [6, 6, 1],
  [5, 6, 0],
  [1, 0, 6],
];

const NADIS = ['Adi (Vata)', 'Madhya (Pitta)', 'Antya (Kapha)'];
const nadiOf = (nak) => [0, 1, 2, 2, 1, 0][nak % 6];
const TARA_NAMES = ['Janma', 'Sampat', 'Vipat', 'Kshema', 'Pratyari', 'Sadhaka', 'Vadha', 'Mitra', 'Ati-Mitra'];

const avg = (a, b) => Math.round(((a + b) / 2) * 2) / 2; // keep to half points

/** Person = { name?, sign 0-11, nak 0-26, moonLon? (degrees, for the Sagittarius/Capricorn Vashya split) } */
export function gunaMilan(A, B) {
  const kootas = [];
  const add = (key, name, max, score, what, detail) => kootas.push({ key, name, max, score, what, detail });

  // 1. Varna — ego and spiritual temperament
  const va = VARNA_OF_SIGN[A.sign], vb = VARNA_OF_SIGN[B.sign];
  add('varna', 'Varna', 1, avg(va >= vb ? 1 : 0, vb >= va ? 1 : 0), 'How your egos and values sit together',
    `${VARNA_NAMES[va]} & ${VARNA_NAMES[vb]}`);

  // 2. Vashya — attraction and who leads
  const wa = vashyaOf(A.sign, A.moonLon), wb = vashyaOf(B.sign, B.moonLon);
  add('vashya', 'Vashya', 2, avg(VASHYA_POINTS[wa][wb], VASHYA_POINTS[wb][wa]), 'Magnetic pull and who leads',
    `${VASHYA[wa]} & ${VASHYA[wb]}`);

  // 3. Tara — destiny and wellbeing (counted both ways)
  const taraFrom = (from, to) => ((to - from + 27) % 27) % 9; // 0 = Janma … 8 = Ati-Mitra
  const ta = taraFrom(A.nak, B.nak), tb = taraFrom(B.nak, A.nak);
  const good = (t) => ![2, 4, 6].includes(t);
  add('tara', 'Tara', 3, (good(ta) ? 1.5 : 0) + (good(tb) ? 1.5 : 0), 'Luck and wellbeing you bring each other',
    `${TARA_NAMES[ta]} & ${TARA_NAMES[tb]}`);

  // 4. Yoni — physical and intimate chemistry
  const ya = YONI_OF_NAK[A.nak], yb = YONI_OF_NAK[B.nak];
  add('yoni', 'Yoni', 4, YONI_POINTS[ya][yb], 'Physical chemistry and intimacy', `${YONI[ya]} & ${YONI[yb]}`);

  // 5. Graha Maitri — mental friendship (sign lords)
  const la = RASHIS[A.sign].lord, lb = RASHIS[B.sign].lord;
  add('maitri', 'Graha Maitri', 5, la === lb ? 5 : MAITRI_POINTS[rel(la, lb) + rel(lb, la)], 'Friendship and how your minds click',
    `${la} & ${lb}`);

  // 6. Gana — temperament
  const ga = GANAS.indexOf(NAKSHATRAS[A.nak].gana), gb = GANAS.indexOf(NAKSHATRAS[B.nak].gana);
  add('gana', 'Gana', 6, avg(GANA_POINTS[ga][gb], GANA_POINTS[gb][ga]), 'Temperament: how you fight and make up',
    `${GANAS[ga]} & ${GANAS[gb]}`);

  // 7. Bhakoot — love, family and money (Moon-sign distance)
  const d = ((B.sign - A.sign + 12) % 12) + 1;
  const bhakootBad = [2, 12, 5, 9, 6, 8].includes(d);
  add('bhakoot', 'Bhakoot', 7, bhakootBad ? 0 : 7, 'Love, family life and money together',
    `${d}/${((A.sign - B.sign + 12) % 12) + 1} from each other`);

  // 8. Nadi — health and the deepest compatibility
  const na = nadiOf(A.nak), nb = nadiOf(B.nak);
  add('nadi', 'Nadi', 8, na === nb ? 0 : 8, 'Health, energy and long-term harmony', `${NADIS[na]} & ${NADIS[nb]}`);

  const total = kootas.reduce((s, k) => s + k.score, 0);
  const doshas = [];
  if (na === nb) {
    const cancelled = (A.sign === B.sign && A.nak !== B.nak) || (A.nak === B.nak && A.sign !== B.sign);
    doshas.push({ name: 'Nadi Dosha', cancelled, note: cancelled
      ? 'Same Nadi, but traditionally cancelled because your Moon signs or birth stars differ.'
      : 'You share the same Nadi. Astrologers usually look at the full charts before deciding anything.' });
  }
  if (bhakootBad) {
    const cancelled = la === lb || rel(la, lb) === 'F' && rel(lb, la) === 'F';
    doshas.push({ name: 'Bhakoot Dosha', cancelled, note: cancelled
      ? 'Your Moon signs sit in a tricky angle, but their lords are friends, which traditionally cancels it.'
      : `Your Moon signs are ${d}/${((A.sign - B.sign + 12) % 12) + 1} apart, a traditionally tricky angle for family life and money.` });
  }

  return { total, max: 36, kootas, doshas, verdict: verdict(total) };
}

function verdict(total) {
  if (total >= 32) return { label: 'Made in the stars', emoji: '💫', text: 'A rare, beautiful match. Your temperaments, chemistry and luck flow together.' };
  if (total >= 25) return { label: 'Wonderful match', emoji: '💞', text: 'Strong harmony in most areas. Small differences only add spice.' };
  if (total >= 18) return { label: 'Good match', emoji: '💛', text: 'The classic threshold is met. Real effort and understanding will make this shine.' };
  if (total >= 12) return { label: 'Opposites attract', emoji: '🌗', text: 'Below the traditional 18, so you will need patience, but plenty of happy couples score here.' };
  return { label: 'A karmic lesson', emoji: '🔥', text: 'A challenging score on paper. Big attraction, big lessons. Go slowly and talk a lot.' };
}

/**
 * Turn a person from the API (birth details, or moonSign + nakshatra) into { sign, nak, moonLon }.
 * With a birth date but no time, the Moon may change star during the day, so we flag it.
 */
export function personFrom(p) {
  if (p?.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date)) {
    const timeKnown = p.timeKnown !== false && /^\d{2}:\d{2}$/.test(p.time || '');
    const tz = Number.isFinite(Number(p.tz)) ? Number(p.tz) : 330;
    const chart = birthChart({ date: p.date, time: timeKnown ? p.time : '12:00', tz, timeKnown });
    const moon = chart.planets.Moon;
    let uncertain = false;
    if (!timeKnown) {
      const a = nakshatraOf(siderealLongitude('Moon', fromLocal(p.date, '00:00', tz))).index;
      const b = nakshatraOf(siderealLongitude('Moon', fromLocal(p.date, '23:59', tz))).index;
      uncertain = a !== b;
    }
    return { name: p.name, sign: moon.sign, nak: moon.nakshatra.index, moonLon: moon.longitude, uncertain };
  }
  const sign = Number(p?.moonSign), nak = Number(p?.nakshatra);
  if (!Number.isInteger(sign) || sign < 0 || sign > 11 || !Number.isInteger(nak) || nak < 0 || nak > 26) return null;
  // A birth star fixes the sign unless it straddles two signs; trust the given sign only if it fits.
  const start = (nak * 40) / 3, end = ((nak + 1) * 40) / 3 - 1e-6; // each star spans 13°20'
  const fits = Math.floor(start / 30) === sign || Math.floor(end / 30) === sign;
  return { name: p.name, sign: fits ? sign : Math.floor((start + 20 / 3) / 30), nak, moonLon: null, uncertain: false };
}

export const describe = (p) => ({
  name: p.name || null, rashi: RASHIS[p.sign].name, english: RASHIS[p.sign].english, symbol: RASHIS[p.sign].symbol,
  nakshatra: NAKSHATRAS[p.nak].name, uncertain: p.uncertain,
});
