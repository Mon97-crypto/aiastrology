# Astaara: creators, SEO and the first 100 customers

Status: draft for the owner. Nothing here has been sent, posted or changed in the app. The owner sends every message by hand.
Drafted 15 December 2026. Anything marked ESTIMATE or PROPOSAL is a guess or an open decision, not a fact.

What I read first: CLAUDE.md, .claude/instagram/voice.md, the ig-dm and ig-profile skills, and the app's own routes in server.js, lib/seo.js, lib/seo-pages.js and public/app.js (line 35 reads `utm_source` or `ref` as the traffic source).

Two facts from the code that shape everything below:

1. The public SEO pages are served as English only (`<html lang="en-IN">`, no hreflang tags). Hindi, Kannada and Tamil pages do not exist yet. They need building (see Part 2), and I have not touched app code.
2. The public pages can be read without signing in. Only the app needs Google sign-in. So the safest first tap for a creator's audience is a public page, not the app.

---

## Part 1. Creator partnerships

### 1.1 Who to approach

Micro creators (roughly 5,000 to 50,000 followers) usually have a smaller, more trusting audience than large accounts. Prefer small and real over big and borrowed. These are starting categories, not a promise of results.

| Group | Why it fits | Language |
|---|---|---|
| Vedic astrology explainers (not predictors) | Their audience already likes rashifal, kundli, nakshatra | English, Hindi |
| Devotional and Shiva content (bhajan, temple visits, Mahadev reels) | Fits the Shiva sanctum and Jyotirlinga pages. Audience values sincerity | Hindi, Kannada, Tamil |
| Self-reflection and relationships (journaling, "know yourself", compatibility chat) | Fits Kundli matching and Guna Milan, framed as reflection | English, Hinglish |
| Regional-language creators | The four-language app is a real difference. Fewer competitors in Kannada and Tamil | Kannada, Tamil |
| Panchang and festival explainers | Daily habit content, matches the free panchang | Hindi, Kannada, Tamil |

### 1.2 What to look for (and what to skip)

Look for:
- Comments from real people who ask questions, not only emojis. Read 20 recent comments.
- A calm, non-fear tone. They explain; they do not scare.
- Posts about astrology that mention a source or method, or are openly "for reflection".
- Audience mostly in India and mostly 18 and over.
- They already use paid partnership or #ad labels on other posts. It shows they know the rules.
- A creator in the right language, even with a small following. A 4,000 follower Kannada account with active comments can beat a 60,000 account with dead ones.

Skip:
- Anyone selling guaranteed outcomes, remedies for fear (curses, "remove your bad luck"), health or death predictions, expensive gem or puja upsells. This is off limits in voice.md and would put the brand next to claims it refuses to make.
- Accounts with sudden follower jumps or generic comment spam (a sign of bought followers).
- Anyone who claims their astrologers or readings are "real astrologers" in a way Astaara would be seen to back. We do not make that claim.
- Political or communal accounts.
- Anyone who might be under 18 or whose audience is clearly mostly minors.

Do not guess engagement. Check it by looking at the account, and record what you saw in the tracking sheet. I have no data on any specific creator and none is named here.

### 1.3 How many to start with

ESTIMATE: 10 creators contacted in week 1, aiming for 3 to 5 to say yes, and 3 live posts by day 30. The reply rate is unknown for this brand; cold collab pitches often get few replies, so do not read a low rate as a failure of the app. If replies are very low, change the message, not the volume.

Suggested first 10:
- 2 Hindi astrology explainers
- 2 devotional and Shiva creators
- 2 relationships and self-reflection creators
- 2 Kannada creators
- 2 Tamil creators

Follow the ig-dm rule: no cold blasting. For two weeks before the first DM, the owner should comment genuinely (by hand) on each creator's posts, so the message has a real trigger. If the owner skips that step, the message below still works as a "warm approach" only if they truly have watched the work.

### 1.4 A fair offer, built on ?ref= tags

Each creator gets their own link: `https://www.astaaraastro.store/?ref=<creatorname>`. For public pages, use the same tag on the page that matches their content, for example `.../panchang-today?ref=<creatorname>` for a panchang creator. Add `utm_source=` only if the owner wants a second label; the app reads either.

What the creator gets (all of this is a PROPOSAL for the owner to decide):

1. A free Astaara Pass for the creator, so they can honestly try the product first. The free Pass is a "material connection" and must be disclosed in anything they post.
2. A commission PROPOSAL: a fixed amount per paying customer who arrived through their ref tag. Example for the owner to consider, not a recommendation: Rs 100 per first purchase of the Astaara Pass (Rs 599) and a larger fixed amount per lifetime plan (Rs 7,999). Open questions the owner must settle: whether the Rs 599 is before or after GST, payment gateway fees, refunds (pay commission only after the refund window), and the minimum payout. Ask an accountant before promising any number. Pay only for confirmed paid purchases, never for signups alone.
3. Optionally a small flat fee for a dedicated post or reel. PROPOSAL only, and only if the owner can afford it. Many micro creators will take a commission plus the free Pass for a first trial; some will want a flat fee. Let them say.
4. No exclusivity, no obligation to post positive things, and the freedom to say it was not for them.

Before any promise: confirm with whoever maintains the app how the Studio records `ref` over time. In particular, check that a person who taps the link, leaves, and signs up later still shows the creator's tag, and that purchases (not only signups) are attributable. I have not verified this from the code beyond line 35 of public/app.js. If attribution is weaker than assumed, say so honestly to creators. Do not promise a payout the Studio cannot prove.

Known friction to tell creators plainly: Instagram's in-app browser cannot sign in with Google. People must tap the three dots and choose "Open in browser" (Safari or Chrome). A creator who says "link in bio, sign in" with no warning will send people to a dead end. The creator brief below includes a line for this. Public pages (horoscope, panchang, Kundli explainer pages) can be read inside Instagram with no sign in, so use those as the first tap.

### 1.5 Tracking sheet layout

One Google Sheet, one row per creator. Columns:

| Column | Notes |
|---|---|
| Creator name and handle | |
| Category | astrology, devotional, relationships, regional, panchang |
| Language | |
| Followers (date checked) | Write the date; numbers go stale |
| What I checked | "20 comments read, real questions: yes/no" |
| Red flags | blank if none |
| Warmed up (comments left) | count and date started |
| Ref tag | the exact `?ref=` value, lowercase, no spaces |
| First message sent | date |
| Follow-up 1 sent (day +4) | date |
| Follow-up 2 sent (day +10) | date |
| Status | not contacted, contacted, replied, declined, agreed, posted, paused |
| Agreed terms | commission, flat fee, free Pass given (Y/N) |
| Disclosure confirmed | Y/N and date (brief sent, post checked) |
| Post link and date | |
| Studio: visits (ref) | copy from Studio weekly |
| Studio: signups (ref) | |
| Studio: paid (ref) | |
| Commission owed / paid | amount, date, payout method |
| Notes | |

Add a second tab "Do not contact" for anyone who said no. Respect it permanently.

### 1.6 First message (English)

Send only to creators you have genuinely followed. Fill in the bracketed lines with something real. Two to four sentences, no link, no pricing, no calendar (ig-dm rules).

```
Namaste {name}. I liked your {specific post, in your own words}, especially {one real detail}.

I work on Astaara, a Vedic astrology app that works out the day from the real sky and your own Moon sign, in English, Hindi, Kannada and Tamil. I would love to give you a free Pass to try it, no strings. If you like it and it suits your audience, I would like to talk about a small paid collaboration.

Shall I send details?
```

Characters: about 520. Instagram DMs have no tight limit, but keep it under a screen.

### 1.7 First message (Hindi)

Native review needed before sending. The owner should read it aloud and adjust to the creator's own register (formal "aap" is used throughout).

```
नमस्ते {नाम} जी। मुझे आपकी {पोस्ट का नाम या विषय} वाली पोस्ट बहुत अच्छी लगी, खासकर {एक असली बात}।

मैं Astaara पर काम करता/करती हूँ। यह एक वैदिक ज्योतिष ऐप है जो असली आकाश और आपकी अपनी चंद्र राशि से आज का दिन निकालता है, हिंदी, अंग्रेज़ी, कन्नड़ और तमिल में। मैं आपको एक Pass मुफ़्त में देना चाहूँगा/चाहूँगी, ताकि आप खुद देख सकें। अगर आपको पसंद आए और आपके दर्शकों के लिए ठीक लगे, तो हम एक छोटे सहयोग (collaboration) पर बात कर सकते हैं।

क्या मैं पूरी जानकारी भेज दूँ?
```

Shorter Hinglish option if that is how the creator talks:

```
Namaste {name} ji. Aapki {post} wali post mujhe bahut pasand aayi. Main Astaara pe kaam karta/karti hoon, ek Vedic astrology app jo asli aasmaan aur aapki apni Moon sign se din nikalta hai. Aapko ek Pass free dena chahunga/chahungi, bina kisi shart ke. Pasand aaye to ek chhote collaboration pe baat kar sakte hain. Details bhej doon?
```

### 1.8 Follow-ups (two only, per ig-dm)

Day +4, add something new. Never "just bumping":

```
Hi {name}, one more thing in case it helps. Your {language} audience can read Astaara's daily horoscope and panchang in {language} with no sign in: {a public page link with their ?ref=}. You can judge it as a reader first. Happy to send the free Pass whenever you like.
```

Hindi version of the same:

```
नमस्ते {नाम} जी, एक बात और। आपके दर्शक आज का राशिफल और पंचांग बिना साइन इन के पढ़ सकते हैं। पहले आप खुद देख लीजिए: {public page link with ?ref=}। Pass जब चाहें, मैं भेज दूँगा/दूँगी।
```

(Only use the "in {language}" line once those language pages exist, see Part 2. Until then, say it truthfully: the app, once signed in, works in four languages.)

Day +10, close the loop:

```
Hi {name}, I will stop here so I do not crowd your inbox. If a free Pass or a collaboration ever makes sense, the door is open. Thank you for the work you do.
```

Hindi:

```
नमस्ते {नाम} जी, मैं यहीं रुकता/रुकती हूँ ताकि आपका इनबॉक्स न भरे। कभी Pass या साथ काम करना ठीक लगे, तो बस बता दीजिए। आपके काम के लिए धन्यवाद।
```

Then stop. Mark "declined or no reply" in the sheet.

### 1.9 Creator brief (to send once someone says yes)

Plain-language version the owner can paste. Ask the creator to show you the draft script or caption before it goes live, so disclosure can be checked, but let them keep their own voice.

**What Astaara is, in true terms they may use**
- A Vedic astrology app. Readings are calculated from the real sky using the Lahiri ayanamsa, Gochara with Vedha, tara bala and the day's panchang.
- 12 Moon signs, in English, Hindi, Kannada and Tamil.
- Free: daily horoscope, panchang, Kundli, Mulank, Guna Milan, the Shiva sanctum (milk abhishekam, chanting, Om music) and Shiva around India (the twelve Jyotirlingas).
- Paid: Astaara Pass (Rs 599 for 3 years, or Rs 7,999 lifetime) unlocks the personal daily reading, the premium birth chart, Rashifal 2027, The Secret and the chat with Shiva. Question packs are Rs 109. Check the app before quoting any price. Quote only what is true that day.
- The chat with Shiva is an AI inspired by Shaiva teachings. It is not Shiva himself.
- You sign in with Google. Birth details are private to the user.

**What they should do**
- Try the free parts and the Pass themselves before posting.
- Say it in their own words and be honest about what they liked and what they did not.
- Show the product on screen where possible (their own chart, panchang, the Shiva sanctum).
- Use their own link only: `https://www.astaaraastro.store/?ref=<creatorname>` (or the public page link we give them).
- Add this line near the link: "If the link opens inside Instagram and Google sign in fails, tap the three dots and choose Open in browser."
- Keep the tone calm. Astrology here is for reflection, not fear.

**Disclosure (ASCI, India). Must do**
The Advertising Standards Council of India's guidelines for influencer advertising, and the government's rules on endorsements (Central Consumer Protection Authority guidelines on misleading ads and endorsements), expect a clear disclosure of any paid or gifted relationship. In practice for this brief:
- Use a plain label such as #ad, #sponsored, #collaboration or #paidpartnership. Do not use vague tags like #sp, #collab alone, #thanks or #partner that can be missed. Using Instagram's own "Paid partnership" label as well is good practice.
- Place it where it cannot be missed: at the start of the caption (not buried after many hashtags or after "...more"), and for video, on screen and spoken at the start where possible.
- A free Pass counts as a benefit and needs the same disclosure, even if no money is paid. So does commission on sales.
- Disclose in each post, not only once on the profile. Stories need it on the story frame.
- The creator must have actually tried the product and must not describe an experience they did not have.
- Please check the current text of the ASCI influencer guidelines and the CCPA endorsement guidelines before launching. I am describing their general direction from memory and this is not legal advice. The owner or an adviser should confirm.

**What they must not say**
- No guarantees: no "will definitely", "100% accurate", "guaranteed", "this will fix your marriage, money or career".
- No fear hooks: no curses, doom, "bad luck", "last chance before something terrible".
- No predictions of death, illness, accidents or divorce. No medical, legal or money advice.
- No claim that real astrologers, pandits or scholars are involved or checked the readings, unless that becomes true and is named by the owner.
- Never say the Shiva chat is Shiva, or that Shiva is speaking to you. It is an AI inspired by Shaiva teachings.
- No claim that a mantra, gem or ritual will fix something, and no "pay to be blessed".
- No prices, offers or discounts that are not currently true in the app.
- Nothing that compares gods or communities, no politics.
- No invented testimonials, user numbers or results.
- Do not call the app free if they mean the Pass. Be clear about what is free and what is paid.

**Approvals and fairness**
- Ask to see the draft before posting, for disclosure and the "must not say" list only. Do not rewrite their voice.
- Agree the commission in writing (a plain message is fine) before they post: the amount, what counts as a sale, when it is paid.
- They can pause or stop at any time. Remove their link and stop commission for new sales if either side ends it.

---

## Part 2. SEO

### 2.1 What exists

Public pages already in the app:

- /horoscope-today and /horoscope-today/<sign> (12 signs)
- /panchang-today and /panchang-today/<city> (12 cities)
- /free-kundli
- /kundli-matching
- /rashifal-2027 and /rashifal-2027/<sign>
- /sitemap.xml and robots.txt are served by the app.

These are English only. There are no Hindi, Kannada or Tamil pages and no hreflang. The app itself supports four languages, but the search engines cannot see app screens behind sign in. That is the single biggest SEO opportunity and it needs developer work.

### 2.2 The next 20 pages, by search intent

Design rules for all of them:
- Each page must be useful before sign in. Real content on the page, not a sign in wall. A single clear button to the app, with the creator or source tag where relevant.
- Each page's main content should be calculated or written, not copied. One thing per page decides if it ranks (column "Must contain").
- Hindi, Kannada and Tamil pages should be real pages in the right script with their own URLs (for example /hi/..., /kn/..., /ta/...), the right `lang` attribute, hreflang links to each other, and each in the sitemap. Machine translation alone is risky. Have a native reader check every page. The Kannada, Tamil and Hindi text below is a draft for review; titles must be checked by a native speaker before going live.
- Titles are written to fit about 60 characters; descriptions are not drafted here. Check real length in a browser result preview.
- Brand rules apply to page copy too: no guarantees, no fear, no claim of real astrologers, Shiva chat is an AI.

**A. Daily utility pages (repeat visits, easiest to refresh)**

| # | URL | Intent | Title tag | H1 | Must contain |
|---|---|---|---|---|---|
| 1 | /nakshatra-today | Today's nakshatra | Today's Nakshatra and Moon Position | Today's Nakshatra | The current nakshatra with its pada and the exact time it ends, calculated daily |
| 2 | /rahu-kaal-today | Rahu Kaal now | Rahu Kaal Today: Time by City | Rahu Kaal Today | A start and end time for today for each of the 12 city pages, with the formula shown |
| 3 | /abhijit-muhurat-today | Auspicious midday window | Abhijit Muhurat Today by City | Abhijit Muhurat Today | The start and end time for today, with sunrise and sunset used |
| 4 | /tithi-today | Today's tithi | Today's Tithi, Paksha and End Time | Today's Tithi | The tithi, paksha, and the exact end time in IST |
| 5 | /weekly-horoscope | This week's horoscope | Weekly Horoscope by Moon Sign | Weekly Horoscope | A per sign line for each of the 12 signs, tied to where the Moon and key planets move that week |

**B. Tools (calculators earn links and repeat use)**

| # | URL | Intent | Title tag | H1 | Must contain |
|---|---|---|---|---|---|
| 6 | /moon-sign-calculator | "What is my rashi" | Moon Sign (Rashi) Calculator | Find Your Moon Sign | A working form (date, time, place) returning the sign. Ayanamsa stated as Lahiri |
| 7 | /nakshatra-calculator | "What is my nakshatra" | Birth Nakshatra Calculator | Find Your Birth Nakshatra | A working form returning nakshatra and pada, with a short plain explanation |
| 8 | /mulank-calculator | Mulank and Bhagyank | Mulank and Bhagyank Calculator | Your Mulank Number | A working form from date of birth only, with a one paragraph meaning per number 1 to 9 |
| 9 | /sade-sati-calculator | "Am I in Sade Sati" | Sade Sati Calculator by Moon Sign | Check Your Sade Sati Period | Dates computed from Saturn's transit for each sign, written calmly, as a period for reflection and not a threat |

**C. Evergreen and seasonal**

| # | URL | Intent | Title tag | H1 | Must contain |
|---|---|---|---|---|---|
| 10 | /hindu-festivals-2027 | Festival dates | Hindu Festival Dates 2027 with Tithi | Hindu Festivals 2027 | A dated table of major festivals including Maha Shivratri, with tithi. Dates must be computed by the app and checked against a trusted panchang before publishing, not typed from memory |
| 11 | /jyotirlingas | Shiva temples | The 12 Jyotirlingas: Places and Meaning | The Twelve Jyotirlingas | All twelve with state, town and one short, respectful paragraph each, matching the in app "Shiva around India" |

**D. Hindi** (device and search users in Hindi are the largest audience; Devanagari titles)

| # | URL | Intent | Title tag | H1 | Must contain |
|---|---|---|---|---|---|
| 12 | /hi/aaj-ka-rashifal | आज का राशिफल | आज का राशिफल: सभी 12 राशियाँ | आज का राशिफल | All 12 signs' readings in Hindi, generated from the same real sky data as the English page |
| 13 | /hi/aaj-ka-panchang | आज का पंचांग | आज का पंचांग: तिथि, नक्षत्र, राहु काल | आज का पंचांग | Tithi, nakshatra, Rahu Kaal and Abhijit Muhurat in Hindi, for a default city and a city picker |
| 14 | /hi/free-janam-kundli | मुफ़्त जन्म कुंडली | मुफ़्त जन्म कुंडली बनाएँ | मुफ़्त जन्म कुंडली | A working Kundli form in Hindi that shows a real chart with no sign in for the basic chart |
| 15 | /hi/kundli-milan | कुंडली मिलान | कुंडली मिलान: गुण मिलान ऑनलाइन | कुंडली मिलान | A working Guna Milan form with the 8 kootas explained in Hindi and the score shown, framed as a conversation, not a verdict on a marriage |

**E. Kannada** (draft text, native review essential)

| # | URL | Intent | Title tag | H1 | Must contain |
|---|---|---|---|---|---|
| 16 | /kn/dina-bhavishya | ದಿನ ಭವಿಷ್ಯ | ಇಂದಿನ ದಿನ ಭವಿಷ್ಯ: 12 ರಾಶಿಗಳು | ಇಂದಿನ ದಿನ ಭವಿಷ್ಯ | All 12 rashi readings in Kannada |
| 17 | /kn/panchanga-indu | ಇಂದಿನ ಪಂಚಾಂಗ | ಇಂದಿನ ಪಂಚಾಂಗ: ತಿಥಿ, ನಕ್ಷತ್ರ, ರಾಹುಕಾಲ | ಇಂದಿನ ಪಂಚಾಂಗ | Tithi, nakshatra, Rahu Kaal in Kannada with Bengaluru as the default city |
| 18 | /kn/ucita-jataka | ಉಚಿತ ಜಾತಕ | ಉಚಿತ ಜಾತಕ ಆನ್‌ಲೈನ್ | ಉಚಿತ ಜಾತಕ | A working free Kundli form in Kannada |

**F. Tamil** (draft text, native review essential)

| # | URL | Intent | Title tag | H1 | Must contain |
|---|---|---|---|---|---|
| 19 | /ta/indraya-rasi-palan | இன்றைய ராசி பலன் | இன்றைய ராசி பலன்: 12 ராசிகள் | இன்றைய ராசி பலன் | All 12 rasi readings in Tamil |
| 20 | /ta/indraya-panchangam | இன்றைய பஞ்சாங்கம் | இன்றைய பஞ்சாங்கம்: திதி, நட்சத்திரம், ராகு காலம் | இன்றைய பஞ்சாங்கம் | Tithi, nakshatra and Rahu Kaal in Tamil with Chennai as the default city |

If the owner wants a free Tamil Kundli page too (இலவச ஜாதகம்), swap it for #9 or #4, but do not go over about 20 pages for a new site. Fewer, better pages beat many thin ones.

Priority order, if time is short: 12, 13, 6, 1, 2, 14, 7, 16, 19, then the rest. Daily pages (1 to 5 and 12, 13, 16, 17, 19, 20) need to update automatically every day, and the existing /horoscope-today and /panchang-today caching (`dailyCache`) is the pattern to copy.

### 2.3 Technical basics the developer should confirm (not done by me)

- Each page: unique title and meta description, one H1, a canonical tag (the app already adds canonical), structured data where it fits (BreadcrumbList is already used in seo-pages.js).
- hreflang between each English page and its Hindi, Kannada and Tamil twin, and `lang` set correctly (hi, kn, ta).
- Add all new URLs to /sitemap.xml and submit it in Google Search Console (a google verification file already exists in public/).
- Internal links: every new page links to 3 or more related pages and to the app button. The sign pages already cross link; copy that.
- Mobile speed. Most visitors will be on phones and many on slow data.
- Pages must work with and without the in app browser. Reading must not require sign in.
- Add `?ref=` pass through on the CTA button so that a creator's tag survives from the public page to the app. Confirm this with the developer before telling creators it works.

### 2.4 Realistic expectations for a new domain

- A new domain usually takes months to build trust with search engines. Expect nothing meaningful in the first 30 days. Do not report it as failure. Indexing can take days to weeks. The first real data (impressions in Search Console) may appear in the first month; clicks come later. These are ESTIMATES from general experience, not measured for this site.
- Astrology is a very competitive field in India with strong established sites. Winning "today's horoscope" for the head term is unlikely soon. The better chance is long tail and regional language pages, where competition is thinner: city panchang, Kannada and Tamil daily pages, calculators.
- Quality matters: pages with real, daily changing content that is correct beat thin pages. Wrong panchang times will hurt trust. Test against a reputable published panchang for a few days before launch.

### 2.5 Out of the owner's control (say this plainly to yourself and to others)

- Whether and when Google indexes and ranks any page, and how fast.
- Google algorithm changes, and how it treats astrology or "YMYL like" content.
- Other sites linking to Astaara. You can encourage links (creators, directories, a press note) but cannot force them.
- Competitor activity and the strength of older domains.
- Instagram's in app browser behaviour (people leaving at the sign in step). The mitigation is the public pages and the "open in browser" line, not a fix.
- Search Console data lag; numbers lag by a few days.

What the owner does control: page quality and correctness, publishing consistently, internal links, speed, honest copy, submitting the sitemap, and checking Search Console weekly.

---

## Part 3. First 30 days to the first 100 paying customers (one page)

Read this first: 100 paying customers in 30 days for a new app with no paid ads is an ambitious target. I have no data on the app's current traffic, sign up rate or purchase rate, so I cannot forecast it. Every number below is either arithmetic or an ESTIMATE marked as such. Treat the checklist as a way to learn what works fast, not as a promise.

**Arithmetic only (no forecast).** 100 customers on the Rs 599 Pass is Rs 59,900 gross before gateway fees, GST (check whether the price includes it) and creator commission. Each stage below needs a number. Fill the "my numbers" column from the Studio each Sunday. The needed visitors depend on your real rates:

| Stage | My numbers (fill in) |
|---|---|
| Visitors to the site | |
| Signed in (Google) | |
| Used a free feature | |
| Bought Pass or pack | |
| Visitors needed = 100 / (sign in rate x purchase rate) | compute once you have the rates |

For example, if (illustration only, not a prediction) 20 percent of visitors signed in and 5 percent of those paid, you would need 10,000 visitors for 100 customers. If your real rates differ, the answer changes a lot. Measure first.

**Days 1 to 3: fix the leaks before sending anyone**
- [ ] Test the full path on an Android phone and an iPhone: Instagram bio link, in app browser, Google sign in fails, three dots, open in browser, sign in, free horoscope, buy. Note every step where a person could quit.
- [ ] Put one sentence about "open in browser" next to the bio link and in every creator brief.
- [ ] Confirm the Studio shows `?ref=` and `utm_source` counts, and how it handles a person who returns later (see 1.4).
- [ ] Confirm one real test purchase works end to end for Pass, lifetime and a question pack, and that refunds and receipts are handled.
- [ ] Check prices shown in the app match what any post says.
- [ ] Set up Google Search Console and submit /sitemap.xml.
- [ ] Run /ig-profile on the Instagram profile (name field, bio, link, pinned three, highlights) and apply the fixes by hand.

**Days 4 to 7: launch the channels you control**
- [ ] Owner comments genuinely on 10 chosen creators (this is the warm up for Part 1).
- [ ] Plan the first week of posts with /ig-plan and put drafts in the approval queue (`node tools/ig-queue.mjs add ...`). Nothing posts until the owner approves in Studio.
- [ ] Post only content that does not break voice.md: daily sky reels, panchang explainers, "same sign, different day" explainers.
- [ ] Share the app personally with people the owner knows, honestly, asking for feedback (not testimonials unless a real person agrees in writing).
- [ ] Build SEO pages 12, 13, 6 first (a developer task).

**Days 8 to 14: creators and first learning**
- [ ] Send the first 10 creator messages by hand (not all on one day; 2 to 3 a day).
- [ ] Day +4 follow ups, then day +10 close the loop, only as in Part 1.
- [ ] Give free Passes to creators who agree. Collect the brief acknowledgement and disclosure confirmation.
- [ ] Look at the Studio: where do people drop (visit, sign in, free use, buy)? Fix the biggest drop first.
- [ ] Review Instagram insights with /ig-audit after the first posts. Keep what got saves and shares.

**Days 15 to 21: scale what works**
- [ ] If creators are live: check each post has a clear #ad or #sponsored style disclosure in the first lines. Ask for a fix right away if not.
- [ ] Publish Hindi, Kannada and Tamil pages as they get native review. Do not publish unreviewed text.
- [ ] Ask early users (through the app or a story poll) what almost stopped them buying. Do not DM strangers.
- [ ] Repeat the best performing post format.

**Days 22 to 30: close the loop**
- [ ] Pay or record commission only for confirmed paid purchases, after the refund window.
- [ ] Write down the real funnel numbers. Compare to the table above.
- [ ] Decide with real data: more creators, more SEO pages, a paid test, or fixing the product first.
- [ ] Count paying customers honestly, by source (Instagram organic, creator ref, direct, search).
- [ ] Thank every creator, including those who did not post.

**Do not do**
- Do not buy followers, fake reviews or fake testimonials.
- Do not DM or comment in bulk or with tools that send for you. This is against Instagram's rules and the project rules (the account is managed for planning and posting only).
- Do not claim real astrologers, guaranteed outcomes, or that the Shiva chat is Shiva.
- Do not quote user counts or revenue publicly (voice.md).
- Do not offer a discount or pack that the app does not actually show.

**What I cannot tell you:** whether people will pay for the Pass at this price, how many creators will reply, how fast Google will index the pages, or whether 100 in 30 days is realistic. The numbers from your own first two weeks will answer it better than any estimate here.
