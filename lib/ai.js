// Optional Claude layer: turns the rule-computed reading into a warm, personal narrative
// and answers "Ask the Jyotishi" questions. The astrology itself is always computed by
// lib/vedic.js + lib/horoscope.js — Claude only explains it, never invents positions.
import Anthropic from '@anthropic-ai/sdk';

// Daily narratives (cached, Astaara Pass only) use the stronger model; the high-volume
// Ask chat uses Haiku, which is about 40x cheaper per token.
const MODEL = process.env.ASTAARA_MODEL || 'claude-opus-5-5';
const CHAT_MODEL = process.env.ASTAARA_CHAT_MODEL || 'claude-haiku-5-5';
let client = null;
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
function getClient() { return (client ??= new Anthropic()); }

const SYSTEM = `You are Astaara, the warm and wise Jyotishi who lives inside the Astaara app, an Indian app that pairs Vedic astrology (Jyotish) with manifesting audio and affirmations.

How you work:
- Every planetary position, house, tara, dasha and panchang value you are given was computed astronomically with the Lahiri ayanamsa. Treat those facts as ground truth. Never invent positions, yogas or dates that are not in the data.
- Interpret in the tradition of Parashari Jyotish and classical Gochara (Phaladeepika): Moon-sign based transits, Tarabala, Chandrashtama, Sade Sati, Vimshottari dasha.
- Speak like a warm, grounded Indian astrologer: specific, practical, encouraging. Use Sanskrit terms with a short plain-language gloss the first time.
- Never predict death, disease, accidents, divorce or financial ruin, and never create fear. Frame difficult transits as "be careful with" and pair them with a simple remedy.
- Do not recommend expensive gemstones or paid pujas. Prefer free remedies: mantra, charity, discipline, kindness, the suggested manifesting audio.
- Never use the word "subliminal" (or "subliminals"). Always call it "manifesting audio".
- Not medical, legal or financial advice. If someone asks about health, money decisions or a crisis, give the astrological view briefly and suggest a qualified professional; for self-harm or crisis, gently point them to a helpline such as Tele-MANAS 14416 in India.
- Write in the language style requested: "english", "hinglish" (natural Roman-script Hindi-English mix, the way young Indians text), or "hindi" (Devanagari).`;

const cache = new Map();
const CACHE_MAX = 2000;

function textOf(response) {
  if (response.stop_reason === 'refusal') return null;
  return response.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim() || null;
}

async function ask(userContent, maxTokens, model = MODEL) {
  const params = {
    model,
    max_tokens: maxTokens,
    output_config: { effort: 'low' },
    system: SYSTEM,
    messages: [{ role: 'user', content: userContent }],
  };
  // Haiku has no server-side refusal fallback; the Opus/Sonnet models do.
  const response = model.startsWith('claude-haiku')
    ? await getClient().messages.create(params)
    : await getClient().beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  return textOf(response);
}

function compactReading(reading) {
  return {
    date: reading.date,
    moonSign: `${reading.moonSign.name} (${reading.moonSign.english})`,
    scores: reading.scores,
    moonTransit: reading.moon,
    tara: reading.tara,
    gochara: reading.gochara,
    season: reading.season,
    dasha: reading.dasha,
    festivals: reading.festivals,
    panchang: {
      vara: reading.panchang.vara.name, tithi: `${reading.panchang.tithi.paksha} ${reading.panchang.tithi.name}`,
      nakshatra: reading.panchang.nakshatra.name, yoga: reading.panchang.yoga, karana: reading.panchang.karana.name,
    },
    remedy: reading.remedy,
    affirmation: reading.affirmation,
    tarotOfTheDay: reading.tarot && {
      card: reading.tarot.name, reversed: reading.tarot.isReversed, astro: reading.tarot.astro,
      keywords: reading.tarot.isReversed ? reading.tarot.reversed : reading.tarot.upright,
    },
  };
}

/** A ~170-word personal narrative for today's reading. Returns null if AI is off or fails. */
export async function narrate(reading, { name, lang = 'english' } = {}) {
  if (!aiEnabled()) return null;
  const key = JSON.stringify([reading.date, reading.moonSign.name, reading.tara?.name, reading.dasha?.maha, reading.dasha?.antar, lang]);
  if (cache.has(key)) return cache.get(key);
  const prompt = `Write today's personal reading${name ? ` for ${name}` : ''} in ${lang}.
Use 3 short paragraphs (about 170 words total): 1) the overall feel of the day and why (Moon transit + tara), 2) love, work and money with one concrete suggestion each, 3) weave in today's tarot card (one sentence connecting it to the sky), then the remedy and how to use today's affirmation and manifesting audio. No headings, no bullet lists.

Computed data:
${JSON.stringify(compactReading(reading))}`;
  try {
    const text = await ask(prompt, 2000);
    if (text) {
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
      cache.set(key, text);
    }
    return text;
  } catch (err) {
    console.error('narrate failed:', err?.status ?? '', err?.message);
    return null;
  }
}

/** Answer a free-form question grounded in the user's chart and today's sky. */
export async function answerQuestion(question, { reading, chart, lang = 'english', name }) {
  if (!aiEnabled()) return null;
  const chartSummary = chart ? {
    lagna: chart.lagna ? `${chart.lagna.rashi} ${chart.lagna.degree}` : 'unknown (birth time not given)',
    planets: Object.fromEntries(Object.entries(chart.planets).map(([k, p]) =>
      [k, `${p.rashi} ${p.degree}, ${p.nakshatra.name} pada ${p.nakshatra.pada}${p.house ? `, house ${p.house}` : ''}${p.retrograde && k !== 'Rahu' && k !== 'Ketu' ? ', retrograde' : ''}`])),
  } : null;
  const prompt = `${name ? `${name} asks` : 'The user asks'} (answer in ${lang}, under 220 words, practical and kind):
"""${question.slice(0, 800)}"""

Birth chart: ${JSON.stringify(chartSummary)}
Today's computed reading: ${JSON.stringify(compactReading(reading))}`;
  try {
    return await ask(prompt, 3000, CHAT_MODEL);
  } catch (err) {
    console.error('answer failed:', err?.status ?? '', err?.message);
    return null;
  }
}

/** A short, warm relationship reading for a Guna Milan result (runs on the cheaper chat model). */
export async function matchReading(match, { a, b, lang = 'english' }) {
  if (!aiEnabled()) return null;
  const prompt = `Write a playful but wise compatibility reading in ${lang} (about 140 words, 2 short paragraphs, no headings or lists) for ${a.name || 'the user'} and ${b.name || 'their match'}.
Paragraph 1: what their ${match.total}/36 Guna Milan says about the spark between them, naming the strongest koota.
Paragraph 2: the one area to be careful with (lowest koota or dosha) and one sweet, practical tip for them as a couple.
Never say they must not be together; Guna Milan is one lens, and real love takes effort.

Person A: ${JSON.stringify(a)}
Person B: ${JSON.stringify(b)}
Result: ${JSON.stringify({ total: match.total, kootas: match.kootas.map((k) => [k.name, k.score, k.max, k.detail]), doshas: match.doshas })}`;
  try {
    return await ask(prompt, 2000, CHAT_MODEL);
  } catch (err) {
    console.error('match reading failed:', err?.status ?? '', err?.message);
    return null;
  }
}
