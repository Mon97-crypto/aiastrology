# Astaara · अस्तारा

**Your stars, on your side.** Vedic astrology that knows you by name.

*Astaara* (अस्तारा) blends *astro* with *taara* (तारा, star): global enough for anyone, unmistakably Indian in the double "aa". Astaara is also a persona: the Jyotishi who writes your morning reading and answers your questions, so people come back to talk to *her*, not to "an app". Tagline: *Your stars, on your side.* Headline: *Vedic astrology that knows you by name.* Astaara is a mobile-first web app for Vedic astrology:

- **Vedic AI astrology:** daily Rashifal, Janma Kundli, Panchang and an AI Jyotishi. Every reading starts from real planetary positions computed live.

## Look and feel: "Sheesh Mahal at midnight"

Brand palette: **Celestial Midnight & Gold**, with one dusty-rose accent kept for love. Indian miniature paintings showed the night sky as deep indigo covered in gold leaf, and the palette follows that: one dark ground, one precious metal, one warm white.

| Colour | Hex | Role |
|---|---|---|
| Midnight | `#0B1026` | page background, top and tab bars |
| Plum-indigo | `#231942` | raised panels, selected states, the stone texture |
| Warm gold | `#E6B85C` (24k foil gradient for type and buttons) | ornament, headings and actions; the only metal |
| Starlight ivory | `#F7F4EB` | body text |
| Lavender mist | `#B8A9D9` | secondary text |
| Dusty rose | `#D99B9B` | romance only: People, Match, Reunite |
| Peacock / sindoor | `#3AA694` / `#C8553D` | GO / AVOID signals in the Cosmic Calendar |

The tokens are at the end of `public/styles.css` (`--midnight`, `--plum`, `--gold`, `--ivory`, `--mist`, `--rose`).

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
| `lib/horoscope.js` | Daily engine based on classical **Gochara** from the natal Moon (Phaladeepika ch. 26) with **Vedha** obstruction, **Tarabala**, **Chandrashtama**, **Sade Sati**, Ashtama/Kantaka Shani and Jupiter seasons. It also produces scores, lucky colour/number, Disha Shool, best horas per goal, a remedy with a beej mantra (108-count japa counter), and an affirmation. It flags festivals such as Ekadashi, Purnima, Amavasya, Pradosh, Sankashti, Guru-Pushya, Panchak and Bhadra |
| `lib/knowledge.js` | The knowledge bank: rashis, 27 nakshatras, graha karakas, mantras, charities, gochara/vedha tables, transit results, dasha themes and taras |
| `lib/ai.js` | *Optional.* Claude turns the computed reading into a warm narrative (English, Hinglish or हिंदी) and answers "Ask the Jyotishi" questions. It is instructed to treat the computed data as ground truth, never to make fear-based predictions, and not to push paid remedies |

Tests (`npm test`) check the engine against real almanac dates: the Ram Mandir muhurat (Mrigashira, Shukla Dwadashi), Diwali 2025 (Amavasya), Guru Purnima 2025 (Purnima), Delhi sunrise and Rahu Kaal, Lagna at sunrise, and Dasha totals.

## Tarot, flute music and your constellation

- **Tarot of the Day** (`lib/tarot.js`): all 78 cards, with Rider–Waite meanings and each card's Golden Dawn correspondence translated into Jyotish (for example, The Tower = Mars/Mangal). Your card is drawn from a hash of the date and your birth details. You get one card a day; it stays the same every time you open the app that day, changes at local midnight, and is reversed about 30% of the time. The card art is original SVG. The AI reading weaves the card into the day's sky.
- **Background music** (`public/sound.js`): bansuri flute only, synthesised live with Web Audio, so there are no audio files and no licensing. A lead flute improvises phrases in the raga of the hour, gliding between notes (meend) with vibrato on long notes, and a lower flute answers every few phrases, in a long reverb with a soft courtyard echo. The raga follows the time of day: Bhairav at dawn, Bhimpalasi in the afternoon, Yaman in the evening, Malkauns at night. It fades out when the app is in the background. The equaliser button in the top bar mutes it.
- **Birth-chart constellation:** your nine grahas (plus the Lagna) placed by real sidereal longitude, joined in zodiac order and named after your Janma Nakshatra. You can download it as a 1080×1350 PNG for Instagram or WhatsApp.

## Astaara Pass (₹599; lifetime if bought by 31 December 2026, then 30 days)

| Free forever | Astaara Pass |
|---|---|
| Daily score, panchang, dos and don'ts, lucky items, best times | Everything free, plus: |
| Tarot card and its upright/reversed meaning | Tarot for love, career and advice |
| Kundli and constellation | Vimshottari dasha timeline, Manglik, Sade Sati |
| 1 free Ask Astaara question per phone, then **5 questions for ₹109** | Personal AI reading every day, plus 30 questions a day |

**Ask Astaara** (`lib/credits.js`) is sold in packs:
- **The free question:** each phone gets one free question.
- **Packs:** 5 more cost ₹109 by UPI and never expire. Credits sit in a signed wallet on the phone and can be restored with email plus UTR.
- **Fair use:** pass holders can ask up to 30 questions a day.
- **Failed answers:** they refund their question.
- **Answers:** each ends with a curiosity hook from the person's own chart and three tappable follow-up questions, and follow-ups remember the conversation.

**Will we reunite?** (`lib/reunite.js`, `#reunite`) answers the internet's most-asked astrology question, "will my ex come back?", honestly:
- **Free:** Guna Milan between the two charts, plus the coming windows that traditionally favour reconnection (Venus in the 5th, 7th or 11th house from the Moon sign, and Mercury retrograde) with real dates.
- **Full reading:** costs one question (the free question works). It covers the bond, the timing, and whether to wait, reach out or move on.
- **Guardrails:** it never promises the ex will return, never sells vashikaran or pujas, and may gently say "move on".
- **Follow-ups:** they continue in Ask Astaara with the reading as context.

Payments are one-time, with no auto-debit. **UroPay** (`lib/uropay.js`) takes UPI straight to your bank: a UPI link or QR code, then the customer's 12-digit UTR, confirmed by UroPay's companion app or a signed webhook. Razorpay remains as an alternative. The paywall switches on when `UROPAY_API_KEY` + `UROPAY_SECRET` (or the Razorpay keys) are set. A pass can be restored with email plus UTR (or Razorpay payment ID). **See [DEPLOY.md](DEPLOY.md) for hosting, domain and Razorpay activation.** Policy pages are at `/legal.html`; fill in your details before going live.

## Your best friend in the stars 🌙

Astaara remembers each person and talks like a friend who knows them (`lib/bestie.js`, the top of Today).

- **Daily check-in card on Today:**
  - A greeting for the time of day, with their name.
  - A line that remembers them: yesterday's mood ("Yesterday felt heavy. Good news: today's sky is kinder."), a gap since their last visit ("I missed you! It's been 4 days."), their streak, or their first visit.
  - A five-emoji mood check. The reply comes from their own sky (Chandrashtama, a hard tara, their strongest area of the day), not from a generic list.
  - A tip for their first focus area, shaped by relationship status or work (single vs in a relationship, student vs job hunting).
  - A birthday card with confetti on their birthday.
- **Your people today:** one line per saved person. Birthdays today or in the next 7 days come first, then tender days ("Rohan is having a sensitive day. Short replies aren't about you; be gentle.") and open days.
- **Every AI answer remembers them:** name, gender (for Hindi/Hinglish grammar), relationship, work, focus areas, today's mood, streak and the people in their vault. All of it goes into the system prompt with instructions to use it naturally, acknowledge today's mood first, and never recite it like a form.
- **Ask suggestions** come from their life ("When will I meet someone special?" for single people, "When will I get a good job offer?" for job seekers, "What does Rohan need from me right now?").
- **Mood history** stays on the phone (last 30 days).

## Premium birth chart and Your 2027 (Astaara Pass)

**Premium chart** (`lib/premium.js`, `POST /api/chart/premium`), shown inside Kundli:
- **Soul planet:** the Atmakaraka (the planet furthest through its sign), with the career (Amatyakaraka) and partner (Darakaraka) planets, in a gold medallion.
- **Navamsa (D9):** beside the birth chart, with vargottama planets named.
- **Yogas found by classical rules:** Pancha Mahapurusha (Ruchaka, Bhadra, Hamsa, Malavya, Shasha), Yogakaraka, Raja, Dhana, Lakshmi, Saraswati, Gajakesari, Budhaditya, Chandra-Mangala, Amala, Parivartana, Vipreet Raja and Neecha Bhanga. Kemadruma is shown as a challenge, with its remedy. Rare yogas are marked with a ruby. Checked against 140 sample charts, about half have at least one rare yoga.
- **Planet strength:** from dignity, directional strength, combustion, retrogression and vargottama.
- **All twelve houses:** sign, lord, where the lord sits and who occupies the house, in plain words.
- **Free users** get the real counts only ("Your chart holds 4 yogas, and 2 of them are rare"), never the names.

**Your 2027** (`lib/year.js`, `GET /api/year/:sign`, `/#year`):
- **The real sky of 2027, stepped day by day:** Jupiter, Saturn and Rahu changing signs; Mercury, Jupiter and Saturn stations; the eclipses, including the 2 August total solar eclipse.
- **Every month scored** for love, career and money for each Moon sign, using Gochara rules.
- **The Year Wheel:** a 12-month dial whose arcs swell with each month's strength, with sign changes and eclipses marked on the rim. Around it: the year's word, the theme, best months, seasons and every key date.
- **Free users** see the wheel's shape and the theme.

## The Secret 🗝️ (Astaara Pass)

A members-only tab (`lib/secret.js`, `GET /api/secret`): 90 affirmations across 9 desires (business success, beauty, love, money, luck, fame, removing the evil eye, a new job, a desired gadget), written in Neville Goddard's style, present tense and "living in the end", each topic with a scene to feel.

- **The ritual:** pick up to three affirmations, then a 3·6·9 counter for 21 days: 3 in the morning, 6 in the evening, 9 at night in the drowsy state before sleep. A 21-day grid tracks the days.
- **Gadget topic:** the person types what they want ("iPhone 17 Pro") and it's woven into every line.
- **Free users:** one affirmation per topic, nine blurred, the full method, and unlock buttons into the Pass. The other 81 affirmations are only ever sent to pass holders.
- **Storage:** progress stays on the phone.

## People Vault 👥

Saved people for partner, crush, ex, spouse, boss, colleague, business partner, family and friends (`lib/people.js`, routes under `/api/people`). It needs Google sign-in, because people are stored with the account (hash `people:<userId>`).

- **Free per person:** the bond between you and them (full Guna Milan for romantic relations, and Graha Maitri, Gana and Tara "working chemistry" for everyone else). Plus *their* sky on yesterday, today, tomorrow or any date: their Moon house, Chandrashtama, tara and Sade Sati, next to yours. This answers "why was he distant yesterday?" from his chart, not yours.
- **Ask about them:** costs one question (pass, pack or the free one). It can include a chat or dating-profile screenshot, which the phone shrinks to 1280 px JPEG, Claude reads once, and is never stored. The chosen persona answers, and the answer ends with follow-ups about that person.
- **Paywall hook:** free accounts keep 1 person (`FREE_PEOPLE`). The Astaara Pass unlocks unlimited people. If a pass lapses, everyone past the first is locked, not deleted.
- **Tab bar:** Today · Timing · People · Ask · Kundli. Match and "Will we reunite?" open from People.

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
| ~6:30 pm | A cute check-in (water, breathing, a one-minute mantra), or "Venus hour at 7:10 pm, text someone you like 😉" |
| ~9:30 pm | Goodnight and "proud of you" if they visited today; otherwise "Astaara missed you 🥺", and their 🔥 streak ends at midnight |

- Each person gets a random 0–25 minute offset, so notes feel human and the load is spread out. Lines vary day to day, in English or Hinglish (Hindi readers get Hinglish).
- "Gentle" mode sends only the morning and goodnight notes. Notes can be changed or switched off in ☸.
- They are free for everyone, because they are the habit that keeps people coming back to the Astaara Pass.
- Phones: Android (Chrome) works anywhere. iPhone needs iOS 16.4+ and the app opened from the home screen.
- VAPID keys are generated once into `DATA_DIR/.vapid.json`. Keep that disk, or every subscription breaks. Set `VAPID_SUBJECT` to your real email.

## Engagement loop

Daily 🔥 streak with milestones (3, 7, 27 nakshatras, 108 = a full mala) · cosmic score ring · live countdowns (Moon's next sign change, the current hora) · japa counter · "Everyone's day" grid for checking on friends · WhatsApp-ready share card · installable as an app (PWA).

## Run it

```bash
npm install
```

```bash
ADMIN_PASSWORD=your-password ANTHROPIC_API_KEY=sk-ant-... npm start
```

Open http://localhost:3000. To deploy, see **[DEPLOY.md](DEPLOY.md)**. Your growth dashboard is at **http://localhost:3000/#studio**. Without `ANTHROPIC_API_KEY`, everything still works except the AI narrative and the Ask tab. See `.env.example` for all settings.

## Before production

- **Hosting:** **Vercel** (see [VERCEL.md](VERCEL.md): Neon or Upstash + a 10-minute call for notes), or **Render** with a persistent disk (see [DEPLOY.md](DEPLOY.md)).
- **Storage:** everything that must persist goes through `lib/kv.js`: passes, notification subscribers, analytics and shared keys. It uses Neon Postgres or Upstash Redis on Vercel (`lib/kv-postgres.js` turns the same commands into SQL), and a local file (`DATA_DIR/kv.json`) elsewhere. To test the Postgres backend locally, run `TEST_PG_URL=postgres://… npm test`.
