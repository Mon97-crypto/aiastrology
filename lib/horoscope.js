// Daily Rashifal engine: classical Gochara (transits from the natal Moon) with Vedha,
// Tarabala, Chandrabala/Chandrashtama, Sade Sati, Dasha and Panchang quality, turned
// into scores, guidance and remedies. Everything is rule-derived and reproducible.
import {
  PLANETS, RASHIS, GOCHARA_GOOD, VEDHA, VEDHA_EXEMPT, MOON_TRANSIT_HOUSE, SLOW_TRANSIT_THEMES,
  TARAS, HORA_USES, MAHADASHA_THEMES, SUBLIMINAL_CATEGORIES,
} from './knowledge.js';
import { grahas, panchang, currentDasha } from './vedic.js';

const houseFrom = (fromSign, sign) => ((sign - fromSign + 12) % 12) + 1;
const clamp = (x) => Math.max(5, Math.min(98, Math.round(x)));

const AFFIRMATIONS = {
  Sun: ['I am the light I was waiting for.', 'My confidence grows every time I show up.', 'I lead my life with clarity and courage.'],
  Moon: ['My mind is calm, like still water under the moon.', 'I feel safe in my body and at peace with my heart.', 'I give myself permission to rest.'],
  Mars: ['I have the energy to do what I set out to do.', 'I act with courage, not anger.', 'My body is strong and getting stronger.'],
  Mercury: ['I learn quickly and remember easily.', 'My words are clear, kind and powerful.', 'Ideas come to me effortlessly.'],
  Jupiter: ['Abundance finds me in expected and unexpected ways.', 'I am guided, protected and blessed.', 'Wisdom grows in me every day.'],
  Venus: ['I am magnetic; love and beauty flow to me.', 'I glow from within and it shows.', 'I deserve softness, pleasure and joy.'],
  Saturn: ['Small daily discipline builds my big dreams.', 'I am patient; my results are on their way.', 'I honour my commitments and they honour me.'],
  Rahu: ['I dream big and take grounded steps.', 'My ambition is aligned with my values.', 'The world is ready for what I create.'],
  Ketu: ['I trust my intuition.', 'I release what no longer serves me.', 'Stillness shows me the way.'],
};

function vedhaBlocked(planet, house, housesByPlanet) {
  const vHouse = VEDHA[planet]?.[house];
  if (!vHouse) return null;
  for (const [other, h] of Object.entries(housesByPlanet)) {
    if (other === planet || h !== vHouse) continue;
    if (VEDHA_EXEMPT.some(([a, b]) => (a === planet && b === other) || (b === planet && a === other))) continue;
    return other;
  }
  return null;
}

function festivals(p) {
  const out = [];
  const t = p.tithi;
  const k = t.index % 15;
  if (k === 10) out.push(`${t.paksha} Ekadashi — fasting day sacred to Lord Vishnu; ideal for mantra and subliminal practice.`);
  if (t.index === 14) out.push('Purnima (Full Moon) — emotions peak; powerful for gratitude, Satyanarayan puja and manifestation.');
  if (t.index === 29) out.push('Amavasya (New Moon) — honour ancestors (Pitru tarpan); set fresh intentions, avoid new launches.');
  if (k === 12) out.push('Trayodashi — Pradosh Vrat in the evening twilight, sacred to Lord Shiva.');
  if (t.index === 18) out.push('Sankashti Chaturthi — Lord Ganesha removes obstacles; fast till moonrise.');
  if (t.index === 3) out.push('Vinayaka Chaturthi — auspicious for Ganesha worship and fresh starts.');
  if (p.nakshatra.name === 'Pushya') {
    if (p.vara.english === 'Thursday') out.push('Guru Pushya Yoga — one of the most auspicious days of the year for buying gold, starting studies or investing.');
    else if (p.vara.english === 'Sunday') out.push('Ravi Pushya Yoga — highly auspicious for new beginnings and purchases.');
    else out.push('Pushya Nakshatra — the most nourishing star; good for purchases and learning.');
  }
  if (p.moonSign.index >= 10 && !(p.moonSign.index === 10 && p.nakshatra.name === 'Dhanishta' && p.nakshatra.pada <= 2)) {
    out.push('Panchak is running (Moon in Kumbha/Meena) — traditionally avoid southward travel, roofing and collecting wood.');
  }
  if (p.karana.isVishti) out.push('Bhadra (Vishti Karana) is active — postpone auspicious starts until it ends.');
  return out;
}

/**
 * @param profile { moonSign: 0-11, nakshatra?: 0-26, lagnaSign?: 0-11, chart?: birthChart(), name? }
 * @param place { lat, lon, tz }
 */
export function dailyReading(profile, place, now = new Date()) {
  const pan = panchang(now, place.lat, place.lon, place.tz);
  const transits = grahas(now);
  const moonSign = profile.moonSign;
  const houses = {};
  for (const [name, g] of Object.entries(transits)) houses[name] = houseFrom(moonSign, g.sign);

  // --- Gochara ---
  const gochara = {};
  for (const [name, h] of Object.entries(houses)) {
    let good = GOCHARA_GOOD[name].includes(h);
    let blockedBy = null;
    if (good) {
      blockedBy = vedhaBlocked(name, h, houses);
      if (blockedBy) good = false;
    }
    gochara[name] = { house: h, favourable: good, blockedBy, sign: transits[name].rashi, longitude: transits[name].longitude, retrograde: transits[name].retrograde };
  }

  // --- Tarabala ---
  let tara = null;
  if (Number.isInteger(profile.nakshatra)) {
    const count = ((pan.nakshatra.index - profile.nakshatra + 27) % 27) + 1;
    tara = { count, ...TARAS[(count - 1) % 9] };
  }
  const taraScore = { 'very good': 18, good: 11, mixed: -3, bad: -12, 'very bad': -20 }[tara?.effect] ?? 0;

  const moonHouse = houses.Moon;
  const chandrashtama = moonHouse === 8;
  const g = (name, w) => (gochara[name].favourable ? w : -w);
  const yogaScore = pan.yoga.quality === 'good' ? 4 : -4;

  const scores = {
    overall: clamp(52 + g('Moon', 16) + taraScore + g('Sun', 4) + g('Mercury', 4) + g('Venus', 4) + g('Mars', 4)
      + g('Jupiter', 7) + g('Saturn', 7) + g('Rahu', 2) + yogaScore - (pan.karana.isVishti ? 4 : 0) - (chandrashtama ? 10 : 0)),
    love: clamp(50 + g('Venus', 15) + g('Moon', 9) + taraScore / 2 + ([5, 7, 11].includes(moonHouse) ? 8 : 0)
      - (chandrashtama ? 12 : 0) + (gochara.Mars.favourable ? 0 : -4) + g('Jupiter', 4)),
    career: clamp(50 + g('Sun', 12) + g('Saturn', 10) + g('Mercury', 6) + (moonHouse === 10 ? 12 : 0)
      + ([3, 6, 11].includes(moonHouse) ? 6 : 0) + taraScore / 2 - (chandrashtama ? 8 : 0)),
    money: clamp(50 + g('Jupiter', 14) + g('Venus', 6) + g('Mercury', 6) + (moonHouse === 11 ? 12 : 0)
      + ([2, 12].includes(moonHouse) ? -9 : 0) + (tara?.name === 'Sampat' ? 9 : taraScore / 3)),
    health: clamp(54 + g('Sun', 8) + g('Mars', 9) + g('Moon', 9) + g('Saturn', 6) + (moonHouse === 6 ? 6 : 0)
      + ([8, 12].includes(moonHouse) ? -9 : 0)),
    mind: clamp(50 + g('Moon', 15) + g('Mercury', 8) + ([4, 8].includes(moonHouse) ? -10 : 0)
      + taraScore / 2 + g('Ketu', 3) + (pan.tithi.index === 14 || pan.tithi.index === 29 ? -3 : 0)),
  };

  // --- Weakest and strongest planets today (for remedy and subliminal match) ---
  const weights = { Sun: 4, Moon: 16, Mars: 4, Mercury: 4, Jupiter: 7, Venus: 4, Saturn: 7, Rahu: 2, Ketu: 2 };
  const ranked = Object.keys(weights).sort((a, b) => g(b, weights[b]) - g(a, weights[a]));
  const strongest = ranked[0];
  const unfavourable = ranked.filter((p) => !gochara[p].favourable);
  const weakest = unfavourable.sort((a, b) => weights[b] - weights[a])[0] || 'Moon';

  // --- Dasha (if birth chart is known) ---
  let dasha = null;
  if (profile.chart?.dasha) {
    const d = currentDasha(profile.chart.dasha, now);
    if (d) dasha = {
      maha: d.maha.lord, antar: d.antar.lord, mahaEnds: d.maha.end, antarEnds: d.antar.end,
      nextAntar: d.nextAntar?.lord ?? null, theme: MAHADASHA_THEMES[d.maha.lord],
    };
  }

  // --- Slow transits / life season ---
  const saturnH = houses.Saturn;
  const sadeSati = [12, 1, 2].includes(saturnH)
    ? { active: true, phase: { 12: 'Rising (first 2.5 years)', 1: 'Peak (middle 2.5 years)', 2: 'Setting (last 2.5 years)' }[saturnH] }
    : { active: false };
  const season = {
    jupiter: SLOW_TRANSIT_THEMES.Jupiter[houses.Jupiter],
    saturn: SLOW_TRANSIT_THEMES.Saturn[saturnH],
    rahuKetu: `Rahu transits your ${ordinal(houses.Rahu)} house and Ketu your ${ordinal(houses.Ketu)} from the Moon — ${
      [3, 6, 11].includes(houses.Rahu) ? 'a supportive axis for bold moves.' : 'stay alert to illusions and impulsive choices in those areas.'}`,
    sadeSati,
  };

  // --- Guidance ---
  const dos = []; const donts = [];
  if (chandrashtama) { donts.push('Avoid arguments, big purchases, travel and launches (Chandrashtama).'); dos.push('Keep the day simple: routine work, rest, prayer.'); }
  if (moonHouse === 11 || moonHouse === 10) dos.push('Ask for what you want — a raise, a favour, a date. The Moon backs you.');
  if (moonHouse === 3 || moonHouse === 6) dos.push('Tackle the task you have been avoiding; you will win.');
  if (moonHouse === 12 || moonHouse === 2) donts.push('Do not lend money or impulse-shop today.');
  if (moonHouse === 4) dos.push('Spend time at home, call your mother, journal your feelings.');
  if (tara?.effect === 'very bad' || tara?.effect === 'bad') donts.push(`Do not start anything new — today is ${tara.name} tara for you.`);
  if (tara && ['good', 'very good'].includes(tara.effect)) dos.push(`${tara.name} tara favours you — start that important thing.`);
  if (pan.karana.isVishti) donts.push('Bhadra (Vishti karana) is active — delay auspicious beginnings.');
  donts.push(`Avoid starting key work during Rahu Kaal.`);
  dos.push(`Travel tip: avoid heading ${pan.dishaShool} today (Disha Shool).`);

  // --- Lucky elements ---
  const dayLord = pan.vara.lord;
  const lucky = {
    colour: PLANETS[dayLord].color.split(' / ')[0],
    powerColour: PLANETS[strongest].color.split(' / ')[0],
    number: PLANETS[RASHIS[moonSign].lord].number,
    planet: strongest,
    gem: PLANETS[RASHIS[moonSign].lord].gem,
  };

  const goalHoras = { love: 'Venus', career: 'Sun', money: 'Jupiter', study: 'Mercury', fitness: 'Mars' };
  const bestTimes = {};
  for (const [goal, planet] of Object.entries(goalHoras)) {
    const h = pan.horas.find((x) => x.lord === planet && x.end > now && x.day) || pan.horas.find((x) => x.lord === planet && x.end > now);
    if (h) bestTimes[goal] = { start: h.start, end: h.end, planet };
  }

  const remedy = { planet: weakest, ...pick(PLANETS[weakest], ['mantra', 'japa', 'charity', 'remedy', 'deity', 'day']) };
  const subliminalCategory = Object.entries(SUBLIMINAL_CATEGORIES).find(([, c]) => c.planet === weakest)?.[0]
    || Object.entries(SUBLIMINAL_CATEGORIES).find(([, c]) => c.planet === strongest)?.[0] || 'calm';
  const dayNum = Math.floor(now.getTime() / 86400000);
  const affirmation = AFFIRMATIONS[weakest][dayNum % 3];

  const headline = buildHeadline(scores.overall, moonHouse, tara, chandrashtama);

  return {
    date: pan.date,
    moonSign: RASHIS[moonSign],
    headline,
    scores,
    moon: { house: moonHouse, text: MOON_TRANSIT_HOUSE[moonHouse], chandrashtama, nextChange: pan.moonSign.end },
    tara,
    gochara,
    season,
    dasha,
    dos, donts,
    lucky,
    bestTimes,
    remedy,
    affirmation,
    subliminalCategory,
    festivals: festivals(pan),
    panchang: summarisePanchang(pan, now),
  };
}

function buildHeadline(score, moonHouse, tara, chandrashtama) {
  if (chandrashtama) return 'A sensitive Chandrashtama day — move slowly, protect your peace.';
  if (score >= 80) return 'A power day — the stars are lined up in your favour.';
  if (score >= 65) return moonHouse === 11 ? 'Wishes come within reach today.' : 'Good momentum — act on your plans.';
  if (score >= 50) return 'A balanced day — steady effort brings quiet wins.';
  if (score >= 35) return tara?.effect?.includes('bad') ? 'Obstacles in the sky — keep it low-key and patient.' : 'Mixed energies — focus on routine, not risk.';
  return 'A day for rest and remedies — tomorrow the Moon moves on.';
}

export function summarisePanchang(pan, now = new Date()) {
  return {
    date: pan.date,
    vara: pan.vara,
    sunrise: pan.sunrise, sunset: pan.sunset,
    tithi: { name: pan.tithi.name, paksha: pan.tithi.paksha, group: pan.tithi.group, end: pan.tithi.end },
    nakshatra: { name: pan.nakshatra.name, pada: pan.nakshatra.pada, lord: pan.nakshatra.lord, deity: pan.nakshatra.deity, keyword: pan.nakshatra.keyword, end: pan.nakshatra.end },
    yoga: { name: pan.yoga.name, quality: pan.yoga.quality, end: pan.yoga.end },
    karana: pan.karana,
    moonSign: { name: pan.moonSign.name, english: pan.moonSign.english, end: pan.moonSign.end },
    sunSign: { name: pan.sunSign.name, english: pan.sunSign.english },
    ayanamsa: pan.ayanamsa,
    rahuKaal: pan.rahuKaal, yamaganda: pan.yamaganda, gulika: pan.gulika,
    abhijit: pan.abhijit, brahmaMuhurta: pan.brahmaMuhurta,
    dishaShool: pan.dishaShool,
    currentHora: { ...pan.currentHora, use: HORA_USES[pan.currentHora.lord] },
    horas: pan.horas.map((h) => ({ ...h, use: HORA_USES[h.lord] })),
    festivals: festivals(pan),
  };
}

function pick(obj, keys) { return Object.fromEntries(keys.map((k) => [k, obj[k]])); }
function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th'); }
