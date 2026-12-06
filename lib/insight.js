// Question-specific chart insight for Ask Astaara: what a real astrologer looks at before
// answering. For the topic of the question it computes the relevant houses (sign, lord, where
// the lord sits, its dignity, occupants and aspects), the karaka planets, the coming Vimshottari
// antardashas with dates and whether each one activates the topic, the next two years of
// Jupiter / Saturn / Rahu sign changes and the houses they touch, and the windows where a
// supportive dasha and a supportive Jupiter overlap. The AI must answer from these facts.
import { grahas, currentDasha } from './vedic.js';
import { RASHIS } from './knowledge.js';

const TOPICS = [
  { key: 'marriage', label: 'love, relationships and marriage', re: /marr|wedd|spouse|husband|wife|partner|love|relationship|boyfriend|girlfriend|crush|soulmate|ex\b|break ?up|someone special|date|dating|shaadi|pyaar|propos/i, houses: [7, 5, 11, 2], karakas: ['Venus', 'Jupiter', 'Moon'] },
  { key: 'career', label: 'career and work', re: /job|career|work|boss|promotion|office|business|startup|interview|appraisal|naukri|profession|switch|resign|offer/i, houses: [10, 6, 11, 2], karakas: ['Sun', 'Saturn', 'Mercury', 'Jupiter'] },
  { key: 'money', label: 'money and wealth', re: /money|financ|wealth|income|salary|debt|loan|invest|rich|savings|paisa|stock|property/i, houses: [2, 11, 5, 9], karakas: ['Jupiter', 'Venus', 'Mercury'] },
  { key: 'study', label: 'studies and exams', re: /study|exam|college|degree|education|result|admission|course|neet|jee|upsc|cat\b/i, houses: [4, 5, 9], karakas: ['Mercury', 'Jupiter'] },
  { key: 'abroad', label: 'travel and settling abroad', re: /abroad|foreign|visa|travel|relocat|settle|move to|overseas|immigra|\bus\b|usa|canada|uk\b/i, houses: [12, 9, 3, 7], karakas: ['Rahu', 'Moon', 'Jupiter'] },
  { key: 'children', label: 'children', re: /child|baby|pregnan|conceive|son\b|daughter|kids/i, houses: [5, 9], karakas: ['Jupiter'] },
  { key: 'health', label: 'health and energy', re: /health|ill|disease|energy|tired|anxiety|stress|sleep|weight|fitness|body/i, houses: [1, 6, 8], karakas: ['Sun', 'Moon', 'Mars'] },
  { key: 'family', label: 'home and family', re: /family|mother|father|mom|dad|parents|home|house|sibling|brother|sister|in-?laws|ghar/i, houses: [4, 2, 9, 3], karakas: ['Moon', 'Sun'] },
  { key: 'spiritual', label: 'inner growth and purpose', re: /spiritual|purpose|soul|karma|meditat|past life|dharma|calling|meaning/i, houses: [12, 9, 5], karakas: ['Ketu', 'Jupiter', 'Saturn'] },
];
const GENERAL = { key: 'general', label: 'life direction right now', houses: [1, 10, 7, 9], karakas: ['Jupiter', 'Saturn'] };

const EXALT = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const ASPECTS = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10], Rahu: [5, 7, 9], Ketu: [5, 7, 9] };
const day = (t) => new Date(t).toISOString().slice(0, 10);
const month = (t) => new Date(t).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const houseOf = (from, sign) => ((sign - from + 12) % 12) + 1;
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

export function topicOf(question) {
  return TOPICS.find((t) => t.re.test(question)) || GENERAL;
}

function dignity(planet, sign) {
  if (EXALT[planet] === sign) return 'exalted';
  if (EXALT[planet] !== undefined && (EXALT[planet] + 6) % 12 === sign) return 'debilitated';
  if (RASHIS[sign].lord === planet) return 'own sign';
  return null;
}
/** Houses (counted from `from`) that a planet in house h aspects. */
const aspected = (planet, h) => (ASPECTS[planet] || [7]).map((a) => ((h + a - 2) % 12) + 1);
/** Houses a planet rules, counted from `from`. */
const ruled = (planet, from) => RASHIS.map((r, i) => (r.lord === planet ? houseOf(from, i) : null)).filter(Boolean);

/**
 * @param chart birthChart(...) result
 * @param question the user's question
 * @param now Date
 */
export function chartInsight(chart, question, now = new Date()) {
  if (!chart?.planets) return null;
  const topic = topicOf(question);
  const useLagna = chart.timeKnown && chart.lagna;
  const from = useLagna ? chart.lagna.sign : chart.planets.Moon.sign;
  const reference = useLagna ? `Lagna (ascendant) ${chart.lagna.rashi}` : `Moon sign ${chart.planets.Moon.rashi} (birth time unknown, so houses are counted from the Moon)`;
  const P = chart.planets;
  const houseIn = (k) => houseOf(from, P[k].sign);

  const describe = (k) => {
    const p = P[k]; const dg = dignity(k, p.sign);
    return `${p.rashi} ${p.degree}, ${ord(houseIn(k))} house${dg ? `, ${dg}` : ''}${p.retrograde && k !== 'Rahu' && k !== 'Ketu' ? ', retrograde' : ''}, ${p.nakshatra.name}`;
  };

  const houses = topic.houses.map((h) => {
    const sign = (from + h - 1) % 12; const lord = RASHIS[sign].lord;
    const occupants = Object.keys(P).filter((k) => houseIn(k) === h);
    const aspectedBy = Object.keys(P).filter((k) => !occupants.includes(k) && aspected(k, houseIn(k)).includes(h));
    return { house: h, sign: RASHIS[sign].name, lord, lordPlacement: describe(lord), occupants, aspectedBy };
  });
  const topicHouseSet = new Set(topic.houses);
  const karakas = Object.fromEntries(topic.karakas.map((k) => [k, describe(k)]));

  // ---- Vimshottari timeline: the next ~8 antardashas with dates ----
  // How strongly a planet connects to the topic: the main house (e.g. the 7th for marriage)
  // counts double; other topic houses and the natural significator count once.
  const primary = topic.houses[0];
  const link = (lord) => {
    const why = []; let score = 0;
    for (const h of ruled(lord, from).filter((x) => topicHouseSet.has(x))) { score += h === primary ? 2 : 1; why.push(`rules your ${ord(h)}`); }
    const at = houseIn(lord);
    if (topicHouseSet.has(at)) { score += at === primary ? 2 : 1; why.push(`sits in your ${ord(at)}`); }
    if (topic.karakas.includes(lord)) { score += 1; why.push('is the natural significator'); }
    return { score, why: why.map((w) => `${lord} ${w}`) };
  };
  const timeline = [];
  if (chart.dasha?.periods) {
    const t0 = now.getTime();
    for (const maha of chart.dasha.periods) {
      const m = link(maha.lord);
      for (const a of maha.antar || []) {
        if (Date.parse(a.end) < t0) continue;
        const x = link(a.lord);
        // The sub-period's own planet decides the timing; the main period only adds weight.
        const strength = Math.min(3, x.score + (x.score && m.score ? 1 : 0));
        timeline.push({ period: `${maha.lord}–${a.lord}`, from: day(Math.max(Date.parse(a.start), t0)), to: day(a.end), strength, why: [...x.why, ...m.why] });
        if (timeline.length >= 8) break;
      }
      if (timeline.length >= 8) break;
    }
  }
  const cur = chart.dasha ? currentDasha(chart.dasha, now) : null;

  // ---- Slow transits for the next 24 months ----
  const transits = [];
  const moonSign = P.Moon.sign;
  for (const planet of ['Jupiter', 'Saturn', 'Rahu']) {
    let prev = null; let start = now.getTime();
    for (let i = 0; i <= 730; i += 3) {
      const t = now.getTime() + i * 86400000;
      const g = grahas(new Date(t))[planet];
      if (prev === null) prev = g.sign;
      if (g.sign !== prev || i + 3 > 730) {
        const h = houseOf(from, prev);
        const touch = [h, ...aspected(planet, h)].filter((x) => topicHouseSet.has(x));
        transits.push({ planet, sign: RASHIS[prev].name, from: day(start), to: day(t), house: h, houseFromMoon: houseOf(moonSign, prev), aspects: aspected(planet, h), touchesTopicHouses: touch });
        prev = g.sign; start = t;
      }
    }
  }

  // ---- Strongest windows: a dasha that activates the topic while Jupiter touches a topic house ----
  const windows = [];
  for (const d of timeline.filter((x) => x.strength >= 2)) {
    for (const j of transits.filter((x) => x.planet === 'Jupiter' && x.touchesTopicHouses.length)) {
      const a = Math.max(Date.parse(d.from), Date.parse(j.from)); const b = Math.min(Date.parse(d.to), Date.parse(j.to));
      if (b - a > 20 * 86400000) windows.push({ from: month(a), to: month(b), strength: d.strength + (j.touchesTopicHouses.includes(primary) ? 1 : 0), because: `${d.period} period (${d.why[0]}) + Jupiter in your ${ord(j.house)} touching your ${j.touchesTopicHouses.map(ord).join(' & ')}` });
    }
  }

  return {
    topic: topic.label,
    reference,
    topicHouses: houses,
    karakas,
    currentDasha: cur && { mahadasha: cur.maha?.lord, until: cur.maha && day(cur.maha.end), antardasha: cur.antar?.lord, antarUntil: cur.antar && day(cur.antar.end) },
    dashaTimeline: timeline,
    slowTransits: transits,
    strongestWindows: windows.sort((a, b) => b.strength - a.strength).slice(0, 4),
    note: 'dashaTimeline.strength: 0 = no link to this topic, 3 = strong. Windows need a strong period and a supportive Jupiter at once.',
  };
}
