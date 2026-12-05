# Astaara · अस्तारा

**Reprogram your mind. Read your stars.**

*Astaara* (अस्तारा) blends *astro* with *taara* (तारा, star): global enough for anyone, unmistakably Indian in the double "aa". Astaara is also a persona: the Jyotishi who writes your morning reading and answers your questions, so people come back to talk to *her*, not to "an app". Tagline: *Your stars, every morning.* Astaara is a mobile-first web app with two parts:

1. **Subliminals:** a library where the creator posts subliminal audio (uploads or YouTube links), with an explainer that presents subliminals as the modern cousin of *mantra japa*. It also has a built-in **Cosmic Sound Bath** that generates a personal subliminal in the browser: a tanpura-style 136.1 Hz drone, a theta binaural beat, and affirmations whispered just below hearing.
2. **Vedic AI astrology:** daily Rashifal, Janma Kundli, Panchang and an AI Jyotishi. Every reading starts from real planetary positions computed live.

## Look and feel: "Sheesh Mahal at midnight"

Indian miniature paintings and palace ceilings showed the night sky as lapis-lazuli blue covered in gold leaf. Astaara uses that palette instead of a generic purple glow:

| Colour | Hex | Role |
|---|---|---|
| Lapis night | `#0A1230` | page background |
| Lapis | `#13204A` | panels |
| Gold leaf | `#D9B464` (foil gradient for type and buttons) | ornament and actions |
| Ivory | `#F1E9D8` | text |
| Sindoor | `#C2412D` | love and Match |
| Peacock | `#2F8F83` | sparing "good" signals |

- **Type:** Rozha One for display and Mukta for body text. Both cover Latin and Devanagari, so Hindi readings look native.
- **Signature element:** a gold **jharokha** (a cusped Mughal palace window) frames your live sky on Today, and it is the doorway you step through on the welcome screen.
- **Materials:** the background is lapis stone with gold pyrite flecks. Gold type and buttons are 24-carat foil whose highlight follows your finger or tilt, and drifts on its own otherwise. Panels are grained lacquer with filigree corners. A ruby sits at the tip of each score ring.
- **Floating elements** (`public/lux.js`):
  - gold-leaf flakes that tumble in 3D and flash when they face you,
  - a star lantern and a crescent with a bell, swaying on gold threads beside the window,
  - mirror-work that glints along the arch.
  All of it stops for reduced-motion users, and the moving light is throttled so it stays smooth on phones.
- **Details:** tab icons are gold line drawings (the Kundli icon is the North-Indian diamond chart, Ask is a diya). Panels have a gold hairline with an inner rule, like a manuscript border.

## How the astrology works

The app doesn't use canned horoscopes. Every reading is computed from the actual sky:

| Layer | What it does |
|---|---|
| `lib/vedic.js` | Computes sidereal positions of all 9 grahas (astronomy-engine plus the **Lahiri/Chitrapaksha ayanamsa**, the Indian government standard), the mean node for Rahu/Ketu, retrogression, Lagna, Tithi/Nakshatra/Yoga/Karana with end times, sunrise/sunset, Rahu Kaal, Yamaganda, Gulika, Abhijit, Brahma Muhurta, the Hora table and **Vimshottari Dasha** |
| `lib/horoscope.js` | Daily engine based on classical **Gochara** from the natal Moon (Phaladeepika ch. 26) with **Vedha** obstruction, **Tarabala**, **Chandrashtama**, **Sade Sati**, Ashtama/Kantaka Shani and Jupiter seasons. It also produces scores, lucky colour/number, Disha Shool, best horas per goal, a remedy with a beej mantra (108-count japa counter), an affirmation and a matching subliminal. It flags festivals such as Ekadashi, Purnima, Amavasya, Pradosh, Sankashti, Guru-Pushya, Panchak and Bhadra |
| `lib/knowledge.js` | The knowledge bank: rashis, 27 nakshatras, graha karakas, mantras, charities, gochara/vedha tables, transit results, dasha themes and taras |
| `lib/ai.js` | *Optional.* Claude turns the computed reading into a warm narrative (English, Hinglish or हिंदी) and answers "Ask the Jyotishi" questions. It is instructed to treat the computed data as ground truth, never to make fear-based predictions, and not to push paid remedies |

Tests (`npm test`) check the engine against real almanac dates: the Ram Mandir muhurat (Mrigashira, Shukla Dwadashi), Diwali 2025 (Amavasya), Guru Purnima 2025 (Purnima), Delhi sunrise and Rahu Kaal, Lagna at sunrise, and Dasha totals.

## Tarot, tanpura and your constellation

- **Tarot of the Day** (`lib/tarot.js`): all 78 cards, with Rider–Waite meanings and each card's Golden Dawn correspondence translated into Jyotish (for example, The Tower = Mars/Mangal). Your card is drawn from a hash of the date and your birth details. You get one card a day; it stays the same every time you open the app that day, changes at local midnight, and is reversed about 30% of the time. The card art is original SVG. The AI reading weaves the card into the day's sky.
- **Ambient tanpura** (`public/sound.js`): synthesised live with Web Audio in the classic Pa–Sa–Sa–Sa cycle at Sa = 136.1 Hz, with a sweeping band-pass for the *jawari* buzz and a generated reverb. Nothing to download. It starts when you enter the portal, and the equaliser button in the top bar mutes it.
- **Birth-chart constellation:** your nine grahas (plus the Lagna) placed by real sidereal longitude, joined in zodiac order and named after your Janma Nakshatra. You can download it as a 1080×1350 PNG for Instagram or WhatsApp.

## Astaara Pass (₹599 / 30 days)

| Free forever | Astaara Pass |
|---|---|
| Daily score, panchang, dos and don'ts, lucky items, best times | Everything free, plus: |
| Tarot card and its upright/reversed meaning | Tarot for love, career and advice |
| Kundli and constellation | Vimshottari dasha timeline, Manglik, Sade Sati |
| Free subliminals; 5-minute Sound Bath | Premium subliminals; Sound Bath up to 30 minutes |
| 1 Ask-the-Jyotishi question a day | Personal AI reading every day, plus 30 questions a day |

Payments are one-time Razorpay orders: no auto-debit, verified by signature on the server, and restorable with email and payment ID. The paywall only switches on when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set. **See [DEPLOY.md](DEPLOY.md) for hosting, domain and Razorpay activation.** Policy pages are at `/legal.html`; fill in your details before going live.

## Match 💞 (Guna Milan)

`lib/match.js` computes the classical **Ashtakoota Guna Milan** (36 points) from both Moon signs and birth stars:

| Koota | Points | Meaning |
|---|---|---|
| Varna | 1 | Values |
| Vashya | 2 | Attraction |
| Tara | 3 | Wellbeing |
| Yoni | 4 | Chemistry |
| Graha Maitri | 5 | Friendship |
| Gana | 6 | Temperament |
| Bhakoot | 7 | Love, family and money |
| Nadi | 8 | Health and harmony |

It also checks Nadi and Bhakoot doshas and their traditional cancellations.
- **Every couple:** the three directional kootas are scored both ways and averaged, so the result never depends on gender.
- **Birth time optional:** people can enter a birth date (time optional) or Rashi and star. If the Moon changed star that day, the app says so.
- **Viral loop:** **Share our score** makes a 1080×1350 story image. **Send my match link** shares `/#match?w=…`, which carries only your name, sign and star. Your friend enters their details and sees your match instantly, with no signup.
- **Pass holders** also get Astaara's AI reading for the couple.

## Analytics (Studio → 📈 Growth)

First-party and anonymous (`lib/analytics.js`). Each device gets a random ID; there are no cookies, IPs or third parties. The Studio dashboard shows:
- active and new devices, and passes sold,
- D1 / D7 / D30 retention by first day,
- the funnel (open → set up → tarot → saw pass → bought),
- where new people come from: tag links with `?utm_source=instagram` or `?ref=creator`,
- the notes opt-in rate and Match virality.

## App stores

See **[STORES.md](STORES.md)**: Google Play via a Trusted Web Activity (the app serves `/.well-known/assetlinks.json` from `ANDROID_PACKAGE` and `ANDROID_CERT_SHA256`), and when to do the App Store. Store builds open with `?src=play` or `?src=ios`, which hides the website checkout as store rules require.

## Home screen first

Astaara is a web app (hosted on Render) that people install to their home screen. The browser version keeps nudging them to install:
- **A slim install bar** above the tabs. ✕ hides it only until the next visit.
- **A full install sheet** right after the first tarot flip, then at most once a day. It gives step-by-step help for iPhone Safari and Chrome, a one-tap native install on Android, and a "can't install here → Open in Chrome / copy link" path for Instagram, Facebook and other in-app browsers.
- **Perks for installing:** Astaara's notes, a weekly 🔥 streak saver (one missed day a week won't break the streak), and full-screen launch. The manifest has screenshots, so Android shows its richer install dialog.
- **The Studio dashboard** shows the install funnel: browser opens → saw the sheet → tapped install → opened from the home screen.

## Astaara, your friend (home-screen notes)

When someone adds Astaara to their home screen, the Today page asks: *"Can I send you little notes? 🥺"*. If they say yes, Astaara sends Web Push notifications in their own time zone (`lib/friend.js`, `lib/notify.js`):

| When (local) | What |
|---|---|
| ~7:30 am | Good morning with their actual sky: Chandrashtama warnings, festivals, a bright or slow day, and "your tarot card is waiting" |
| ~12:45 pm | Today's affirmation as a love note, or a Rahu Kaal heads-up before it starts |
| ~6:30 pm | A cute check-in (water, breathing, Sound Bath), or "Venus hour at 7:10 pm, text someone you like 😉" |
| ~9:30 pm | Goodnight and "proud of you" if they visited today; otherwise "Astaara missed you 🥺", and their 🔥 streak ends at midnight |

- Each person gets a random 0–25 minute offset, so notes feel human and the load is spread out. Lines vary day to day, in English or Hinglish (Hindi readers get Hinglish).
- "Gentle" mode sends only the morning and goodnight notes. Notes can be changed or switched off in ☸.
- They are free for everyone, because they are the habit that keeps people coming back to the Astaara Pass.
- Phones: Android (Chrome) works anywhere. iPhone needs iOS 16.4+ and the app opened from the home screen.
- VAPID keys are generated once into `DATA_DIR/.vapid.json`. Keep that disk, or every subscription breaks. Set `VAPID_SUBJECT` to your real email.

## Engagement loop

Daily 🔥 streak with milestones (3, 7, 27 nakshatras, 108 = a full mala) · cosmic score ring · live countdowns (Moon's next sign change, the current hora) · japa counter · "Everyone's day" grid for checking on friends · WhatsApp-ready share card · a daily subliminal matched to the planet you need · installable as an app (PWA).

## Run it

```bash
npm install
```

```bash
ADMIN_PASSWORD=your-password ANTHROPIC_API_KEY=sk-ant-... npm start
```

Open http://localhost:3000. To deploy, see **[DEPLOY.md](DEPLOY.md)**. Post subliminals at **http://localhost:3000/#studio**. Without `ANTHROPIC_API_KEY`, everything still works except the AI narrative and the Ask tab. See `.env.example` for all settings.

## Before production

- Posts and audio are stored in `data/` as a JSON file plus uploads. Mount a persistent disk, or move to Postgres and S3/R2 once you grow.
- Put it behind HTTPS (Render, Railway and Fly.io all work; set `DATA_DIR` to the persistent volume).
- AI narratives run only for Astaara Pass holders and are cached per sign, star, dasha and day. Ask is limited to 1 question a day for free users and 30 a day for pass holders.
- **AI costs:** the daily narrative uses `claude-opus-5-5` but is cached, so you pay once per sign, nakshatra and dasha combination per day, not once per user. The Ask chat uses `claude-haiku-5-5` ($0.10 / $0.50 per million input/output tokens), roughly ₹0.05 per answer, so even a pass holder who asks 30 questions every day costs about ₹45 a month. Override with `ASTAARA_MODEL` / `ASTAARA_CHAT_MODEL`.
