# ManoTara · मनोतारा

**Reprogram your mind. Read your stars.**

*Mano* (मन, mind) + *Tara* (तारा, star). ManoTara is a mobile-first web app with two parts:

1. **Subliminals:** a library where the creator posts subliminal audio (uploads or YouTube links), with an explainer that presents subliminals as the modern cousin of *mantra japa*. It also has a built-in **Cosmic Sound Bath** that generates a personal subliminal in the browser: a tanpura-style 136.1 Hz drone, a theta binaural beat, and affirmations whispered just below hearing.
2. **Vedic AI astrology:** daily Rashifal, Janma Kundli, Panchang and an AI Jyotishi. Every reading starts from real planetary positions computed live.

## How the astrology works

The app doesn't use canned horoscopes. Every reading is computed from the actual sky:

| Layer | What it does |
|---|---|
| `lib/vedic.js` | Computes sidereal positions of all 9 grahas (astronomy-engine plus the **Lahiri/Chitrapaksha ayanamsa**, the Indian government standard), the mean node for Rahu/Ketu, retrogression, Lagna, Tithi/Nakshatra/Yoga/Karana with end times, sunrise/sunset, Rahu Kaal, Yamaganda, Gulika, Abhijit, Brahma Muhurta, the Hora table and **Vimshottari Dasha** |
| `lib/horoscope.js` | Daily engine based on classical **Gochara** from the natal Moon (Phaladeepika ch. 26) with **Vedha** obstruction, **Tarabala**, **Chandrashtama**, **Sade Sati**, Ashtama/Kantaka Shani and Jupiter seasons. It also produces scores, lucky colour/number, Disha Shool, best horas per goal, a remedy with a beej mantra (108-count japa counter), an affirmation and a matching subliminal. It flags festivals such as Ekadashi, Purnima, Amavasya, Pradosh, Sankashti, Guru-Pushya, Panchak and Bhadra |
| `lib/knowledge.js` | The knowledge bank: rashis, 27 nakshatras, graha karakas, mantras, charities, gochara/vedha tables, transit results, dasha themes and taras |
| `lib/ai.js` | *Optional.* Claude turns the computed reading into a warm narrative (English, Hinglish or हिंदी) and answers "Ask the Jyotishi" questions. It is instructed to treat the computed data as ground truth, never to make fear-based predictions, and not to push paid remedies |

Tests (`npm test`) check the engine against real almanac dates: the Ram Mandir muhurat (Mrigashira, Shukla Dwadashi), Diwali 2025 (Amavasya), Guru Purnima 2025 (Purnima), Delhi sunrise and Rahu Kaal, Lagna at sunrise, and Dasha totals.

## Engagement loop

Daily 🔥 streak with milestones (3, 7, 27 nakshatras, 108 = a full mala) · cosmic score ring · live countdowns (Moon's next sign change, the current hora) · japa counter · "Everyone's day" grid for checking on friends · WhatsApp-ready share card · a daily subliminal matched to the planet you need · installable as an app (PWA).

## Run it

```bash
npm install
```

```bash
ADMIN_PASSWORD=your-password ANTHROPIC_API_KEY=sk-ant-... npm start
```

Open http://localhost:3000. Post subliminals at **http://localhost:3000/#studio**. Without `ANTHROPIC_API_KEY`, everything still works except the AI narrative and the Ask tab. See `.env.example` for all settings.

## Before production

- Posts and audio are stored in `data/` as a JSON file plus uploads. Mount a persistent disk, or move to Postgres and S3/R2 once you grow.
- Put it behind HTTPS (Render, Railway and Fly.io all work; set `DATA_DIR` to the persistent volume).
- AI calls are capped per IP per day in memory (20 narratives, 15 questions). Narratives are cached per sign, star and day, so cost stays proportional to distinct charts rather than to page views.
