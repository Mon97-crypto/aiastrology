// The premium birth chart (Astaara Pass): what a seasoned Jyotishi reads beyond the basic chart.
//   - Navamsa (D9), the chart of marriage, dharma and inner strength
//   - Chara karakas: Atmakaraka (soul), Amatyakaraka (career guide), Darakaraka (spouse)
//   - Yogas detected by classical rules (Raja, Dhana, Pancha Mahapurusha, Gajakesari …)
//   - Planet strength from dignity, directional strength, combustion and retrogression
//   - All twelve houses: sign, lord, where the lord sits, who occupies it, what it means
import { RASHIS } from './knowledge.js';

const SEVEN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const KENDRA = [1, 4, 7, 10], TRIKONA = [1, 5, 9], DUSTHANA = [6, 8, 12];
const DIG_BALA = { Sun: 10, Mars: 10, Jupiter: 1, Mercury: 1, Moon: 4, Venus: 4, Saturn: 7 };
const COMBUST = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const houseFrom = (from, sign) => ((sign - from + 12) % 12) + 1;
const angle = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

export const HOUSES = {
  1: { name: 'Self', area: 'your body, personality and how life meets you' },
  2: { name: 'Wealth & family', area: 'savings, family, speech and food' },
  3: { name: 'Courage', area: 'effort, siblings, skills, short journeys and self-made success' },
  4: { name: 'Home & heart', area: 'mother, home, property, vehicles and inner peace' },
  5: { name: 'Love & creativity', area: 'romance, children, intelligence, creativity and past-life merit' },
  6: { name: 'Work & health', area: 'daily work, service, health, competition and debts' },
  7: { name: 'Marriage & partners', area: 'spouse, marriage, business partners and public dealings' },
  8: { name: 'Transformation', area: 'sudden change, secrets, research, inheritance and longevity' },
  9: { name: 'Fortune & dharma', area: 'luck, father, gurus, faith, higher learning and long travel' },
  10: { name: 'Career & status', area: 'career, reputation, authority and your work in the world' },
  11: { name: 'Gains & dreams', area: 'income, gains, friends, networks and wishes fulfilled' },
  12: { name: 'Moksha & foreign lands', area: 'foreign lands, spending, sleep, retreat and spiritual liberation' },
};
const LINK = {
  1: 'through your own effort and personality', 2: 'through family, savings and the way you speak', 3: 'through courage, skills and your own initiative',
  4: 'through home, property and emotional security', 5: 'through creativity, romance and intelligence', 6: 'through hard work, service and overcoming rivals',
  7: 'through partnerships and marriage', 8: 'through sudden turns, research and hidden resources', 9: 'through luck, mentors, faith and long journeys',
  10: 'through career and public standing', 11: 'through gains, friends and large networks', 12: 'through foreign lands, spirituality or work behind the scenes',
};

function dignity(planet, sign) {
  const r = RASHIS[sign];
  if (r.exalted === planet) return 'exalted';
  if (r.debilitated === planet) return 'debilitated';
  if (r.lord === planet) return 'own sign';
  return null;
}
/** The planet that rules a sign. */
const lordOf = (sign) => RASHIS[sign].lord;

export function premiumChart(chart) {
  const P = chart.planets;
  const useLagna = Boolean(chart.timeKnown && chart.lagna);
  const L = useLagna ? chart.lagna.sign : P.Moon.sign;
  const ref = useLagna ? 'Lagna' : 'Moon';
  const hIn = (k) => houseFrom(L, P[k].sign);
  const lordOfHouse = (h) => lordOf((L + h - 1) % 12);
  const ruledHouses = (planet) => Array.from({ length: 12 }, (_, i) => i + 1).filter((h) => lordOfHouse(h) === planet);

  // ---- Navamsa (D9): each sign in nine parts of 3°20', counted on continuously ----
  const d9 = (lon) => Math.floor((((lon % 360) + 360) % 360) / (30 / 9)) % 12;
  const navamsa = {
    lagna: useLagna ? d9(chart.lagna.longitude) : null,
    planets: Object.fromEntries(Object.entries(P).map(([k, p]) => [k, { sign: d9(p.longitude), rashi: RASHIS[d9(p.longitude)].name, vargottama: d9(p.longitude) === p.sign }])),
  };

  // ---- Chara karakas (Jaimini): ranked by degrees travelled within their sign ----
  const ranked = SEVEN.map((k) => ({ k, deg: P[k].longitude % 30 })).sort((a, b) => b.deg - a.deg);
  const karakas = { atmakaraka: ranked[0].k, amatyakaraka: ranked[1].k, darakaraka: ranked[6].k };

  // ---- Strength ----
  const strengths = SEVEN.map((k) => {
    const dg = dignity(k, P[k].sign);
    let s = dg === 'exalted' ? 92 : dg === 'own sign' ? 82 : dg === 'debilitated' ? 28 : 58;
    const notes = dg ? [dg] : [];
    if (useLagna && DIG_BALA[k] === hIn(k)) { s += 10; notes.push('directional strength'); }
    if (KENDRA.includes(hIn(k))) s += 4;
    if (DUSTHANA.includes(hIn(k))) s -= 6;
    if (k !== 'Sun' && COMBUST[k] && angle(P[k].longitude, P.Sun.longitude) < COMBUST[k]) { s -= 14; notes.push('combust'); }
    if (P[k].retrograde && k !== 'Sun' && k !== 'Moon') { s += 4; notes.push('retrograde'); }
    if (navamsa.planets[k].vargottama) { s += 8; notes.push('vargottama'); }
    return { planet: k, score: Math.max(8, Math.min(100, s)), notes };
  }).sort((a, b) => b.score - a.score);

  // ---- Yogas ----
  const yogas = [];
  const add = (name, kind, rare, text) => yogas.push({ name, kind, rare, text });
  const same = (a, b) => P[a].sign === P[b].sign;
  const fromMoon = (k) => houseFrom(P.Moon.sign, P[k].sign);

  if (KENDRA.includes(fromMoon('Jupiter'))) add('Gajakesari Yoga', 'fame', false, `Jupiter sits in a kendra (${ord(fromMoon('Jupiter'))}) from your Moon. Classical texts promise wisdom, a good name and the respect of others that grows with age.`);
  if (same('Sun', 'Mercury') && angle(P.Sun.longitude, P.Mercury.longitude) > COMBUST.Mercury) add('Budhaditya Yoga', 'intellect', false, `The Sun and Mercury together in ${P.Sun.rashi} give a sharp, articulate mind and success in work that uses intelligence and communication.`);
  if (same('Moon', 'Mars')) add('Chandra-Mangala Yoga', 'wealth', false, `The Moon and Mars together in ${P.Moon.rashi} give drive and an instinct for earning: money comes through your own enterprise.`);
  const MAHA = { Mars: 'Ruchaka', Mercury: 'Bhadra', Jupiter: 'Hamsa', Venus: 'Malavya', Saturn: 'Shasha' };
  const MAHA_TEXT = { Mars: 'courage, leadership and command', Mercury: 'brilliance, eloquence and business sense', Jupiter: 'wisdom, virtue and a blessed, respected life', Venus: 'beauty, luxury, art and a pleasure-filled life', Saturn: 'authority over many people, endurance and power that builds with time' };
  for (const [k, n] of Object.entries(MAHA)) {
    const dg = dignity(k, P[k].sign);
    if ((dg === 'exalted' || dg === 'own sign') && KENDRA.includes(hIn(k))) add(`${n} Yoga`, 'mahapurusha', true, `One of the five Pancha Mahapurusha yogas, the "great person" combinations: ${k} is ${dg} in your ${ord(hIn(k))} house. It blesses you with ${MAHA_TEXT[k]}.`);
  }
  // Raja yoga: a kendra lord joined with a trikona lord (or one planet ruling both)
  const kendraLords = new Set([4, 7, 10, 1].map(lordOfHouse));
  const trikonaLords = new Set([5, 9].map(lordOfHouse));
  const yogakaraka = SEVEN.find((k) => k !== lordOfHouse(1) && [4, 7, 10].some((h) => lordOfHouse(h) === k) && [5, 9].some((h) => lordOfHouse(h) === k));
  if (yogakaraka) add('Yogakaraka', 'power', true, `${yogakaraka} rules both a kendra and a trikona from your ${ref}, which makes it your yogakaraka: the single planet that can raise you highest. Its dasha and transits are your power periods.`);
  const rajaPairs = [];
  for (const a of kendraLords) for (const b of trikonaLords) if (a !== b && same(a, b) && !rajaPairs.some(([x, y]) => (x === b && y === a))) rajaPairs.push([a, b]);
  if (rajaPairs.length) add('Raja Yoga', 'power', rajaPairs.length > 1, `${rajaPairs.map(([a, b]) => `${a} (lord of a kendra) joins ${b} (lord of a trikona) in ${P[a].rashi}`).join('; ')}. This is the classic combination for rise in status, authority and recognition, strongest in their dashas.`);
  // Dhana yoga
  const dhana = [];
  for (const a of new Set([2, 11].map(lordOfHouse))) for (const b of new Set([5, 9].map(lordOfHouse))) if (a !== b && same(a, b)) dhana.push([a, b]);
  if (dhana.length) add('Dhana Yoga', 'wealth', false, `${dhana.map(([a, b]) => `${a} (wealth lord) joins ${b} (fortune lord)`).join('; ')} in your chart: a classical signature of accumulating wealth.`);
  // Lakshmi yoga: 9th lord strong in a kendra or trikona
  const l9 = lordOfHouse(9); const dg9 = dignity(l9, P[l9].sign);
  if ((dg9 === 'exalted' || dg9 === 'own sign') && [...KENDRA, ...TRIKONA].includes(hIn(l9))) add('Lakshmi Yoga', 'wealth', true, `Your 9th lord ${l9} is ${dg9} in your ${ord(hIn(l9))} house. Named after the goddess of wealth, it brings prosperity, grace and a fortunate life.`);
  // Vipreet raja yoga
  const vr = [6, 8, 12].map((h) => [h, lordOfHouse(h)]).filter(([, k]) => DUSTHANA.includes(hIn(k)));
  if (vr.length >= 2) add('Vipreet Raja Yoga', 'power', false, `${vr.map(([h, k]) => `Your ${ord(h)} lord ${k} sits in your ${ord(hIn(k))}`).join('; ')}. "Success through reversal": difficulties turn into your rise, often suddenly.`);
  // Saraswati yoga
  const good = [...KENDRA, ...TRIKONA, 2];
  if (['Jupiter', 'Venus', 'Mercury'].every((k) => good.includes(hIn(k)))) add('Saraswati Yoga', 'intellect', true, 'Jupiter, Venus and Mercury all sit in strong houses: the yoga of the goddess of learning, bringing a gifted mind, artistic talent and eloquence.');
  // Amala yoga
  const tenth = SEVEN.filter((k) => ['Jupiter', 'Venus', 'Mercury'].includes(k) && hIn(k) === 10);
  if (tenth.length) add('Amala Yoga', 'fame', false, `${tenth.join(' and ')} in your 10th house gives a spotless reputation and a career that earns lasting respect.`);
  // Parivartana (exchange)
  const seen = new Set();
  for (const a of SEVEN) for (const b of SEVEN) {
    if (a < b && lordOf(P[a].sign) === b && lordOf(P[b].sign) === a && !seen.has(a + b)) { seen.add(a + b); add('Parivartana Yoga', 'power', false, `${a} and ${b} sit in each other's signs, an exchange that binds your ${ord(hIn(a))} and ${ord(hIn(b))} houses so each strengthens the other.`); }
  }
  // Neecha bhanga: a debilitated planet whose dispositor is in a kendra
  for (const k of SEVEN) {
    if (dignity(k, P[k].sign) === 'debilitated') {
      const disp = lordOf(P[k].sign);
      if (KENDRA.includes(hIn(disp)) && disp !== k) add('Neecha Bhanga Raja Yoga', 'power', false, `${k} is debilitated, but its sign lord ${disp} sits in a kendra, which cancels the weakness. Classical texts say such people rise from humble or hard beginnings to great heights.`);
    }
  }
  // Kemadruma (a challenge, shown with its remedy)
  const nearMoon = SEVEN.filter((k) => !['Sun', 'Moon'].includes(k) && [2, 12, 1].includes(fromMoon(k)));
  if (!nearMoon.length) add('Kemadruma Yoga', 'challenge', false, 'No planet stands beside your Moon on either side, which can bring phases of feeling alone or unsupported. It is softened when planets are in kendras; the classical remedy is to honour the Moon: Monday fasts, white flowers, and time with your mother.');

  // ---- Houses ----
  const houses = Array.from({ length: 12 }, (_, i) => {
    const h = i + 1; const sign = (L + i) % 12; const lord = lordOf(sign); const lh = hIn(lord);
    const occupants = Object.keys(P).filter((k) => hIn(k) === h);
    return {
      house: h, name: HOUSES[h].name, sign: RASHIS[sign].name, lord, lordHouse: lh, lordDignity: dignity(lord, P[lord].sign), occupants,
      reading: `${HOUSES[h].area[0].toUpperCase()}${HOUSES[h].area.slice(1)}. Its lord ${lord} sits in your ${ord(lh)}${dignity(lord, P[lord].sign) ? ` (${dignity(lord, P[lord].sign)})` : ''}, so this part of life unfolds ${LINK[lh]}.${occupants.length ? ` ${occupants.join(', ')} ${occupants.length > 1 ? 'live' : 'lives'} here and colour it strongly.` : ''}`,
    };
  });

  const ak = karakas.atmakaraka;
  return {
    reference: ref, navamsa, karakas,
    soul: {
      planet: ak, sign: P[ak].rashi, house: hIn(ak), houseName: HOUSES[hIn(ak)].name,
      text: `Of all your planets, ${ak} has travelled furthest through its sign, which makes it your Atmakaraka: the planet of your soul's purpose in this life. It sits in ${P[ak].rashi}, in your ${ord(hIn(ak))} house of ${HOUSES[hIn(ak)].name.toLowerCase()}.`,
      career: `${karakas.amatyakaraka} is your Amatyakaraka, the minister of your soul, guiding your career and how you earn.`,
      spouse: `${karakas.darakaraka} is your Darakaraka, describing the partner you are drawn to and who is drawn to you.`,
    },
    strengths, yogas, houses,
  };
}

/** What a free user may see: real counts, no names. */
export function premiumTeaser(p) {
  return { locked: true, yogaCount: p.yogas.filter((y) => y.kind !== 'challenge').length, rareCount: p.yogas.filter((y) => y.rare).length, vargottama: Object.values(p.navamsa.planets).filter((x) => x.vargottama).length };
}
