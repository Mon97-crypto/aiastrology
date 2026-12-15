# February "born in" reel (follow-up to January)

Status: DRAFT for the owner. Nothing posted, queued or committed. Reel is faceless voiceover, about 38 seconds in English at 140 wpm (ESTIMATE; Hindi will run a little longer, about 40 to 42 seconds, ESTIMATE).

## 1. Computed data

Method: `grahas(date)` and `siderealLongitude` from `lib/vedic.js` (sidereal, Lahiri, astronomy-engine). A scan stepped through time (1 hour for the Sun, 6 hours for Jupiter), and every change of `.sign` or `.retrograde` was bisected down to one minute. Times are IST (UTC+5:30). The script is a scratch file and is not in the repo.

### Sun
| Event | Computed (IST) |
|---|---|
| Dhanu to Makara (January reel) | 14 Jan 2027, 21:00 |
| **Makara to Kumbha** | **13 Feb 2027, 09:59** |

Spot checks: 1 Feb 2027 Sun at 17°38' Makara. 14 Feb 2027 (00:00 UTC) Sun at 0°49' Kumbha.

### Jupiter, sign changes (all IST)
| Date | Change |
|---|---|
| 31 Oct 2026, 10:56 | Karka to Simha |
| **25 Jan 2027, 02:57** | Simha to Karka (retrograde re-entry) |
| **26 Jun 2027, 04:13** | Karka to Simha |
| **26 Nov 2027, 17:15** | Simha to Kanya |
| 28 Feb 2028, 21:07 | Kanya back to Simha (retrograde, for context) |

Verified against your brief: Simha until about 25 Jan, Karka between, Simha again from 26 Jun, Kanya from late Nov. One difference: the engine gives **26 Nov** (17:15 IST), the January reel said **27 Nov**. See section 8.

### Jupiter, retrograde phases
| Event | Computed (IST) |
|---|---|
| Turns retrograde | 13 Dec 2026, 06:12 (already in effect today) |
| **Turns direct** | **13 Apr 2027, 08:01** |
| Next retrograde | 12 Jan 2028, 14:01 |

So the 25 Jan 2027 move into Karka is made while Jupiter is retrograde. It is direct from 13 Apr onward, and it enters Simha on 26 Jun while direct.

### House of Jupiter from each Sun sign
House = (jupiterSign - sunSign + 12) % 12 + 1. Makara = 9, Kumbha = 10, Karka = 3, Simha = 4, Kanya = 5 (0 = Mesha).

| 2027 stretch | Jupiter in | Group A: Sun Makara (born 1 to 12 Feb) | Group B: Sun Kumbha (born 14 to 28 Feb) |
|---|---|---|---|
| 1 Jan to 25 Jan | Simha | 8th | 7th (before the ingress, not relevant for Feb births) |
| **25 Jan to 26 Jun** | Karka | **7th, good** | 6th |
| **26 Jun to 26 Nov** | Simha | 8th | **7th, good** |
| 26 Nov to 31 Dec (and on to 28 Feb 2028) | Kanya | **9th, good** | 8th |

Check on January, same formula: Dhanu (8) with Simha is 9th, and Makara (9) with Karka is 7th. This matches the January reel exactly.

### Verdict
- **Group A (Sun in Makara):** a clean main window, **25 Jan to 26 Jun 2027, Jupiter in the 7th**. A second, shorter one starts **26 Nov 2027, Jupiter in the 9th**, which only gets about five weeks of 2027 but runs on into Feb 2028. The 8th-house stretch (26 Jun to 26 Nov) is the weak one and the reel does not mention it.
- **Group B (Sun in Kumbha):** one clean window, **26 Jun to 26 Nov 2027, Jupiter in the 7th**. Nothing else in 2027 is on the classical good list (2nd, 5th, 7th, 9th, 11th). The first half of the year is the 6th house and from 26 Nov it is the 8th. I would not invent a second window. The reel says "only 26 June" and keeps the focus on the one real window.
- Neither group has a 2nd, 5th or 11th house window this year.
- Honest caveat for group A: the first 2.5 months of its window (25 Jan to 13 Apr) are with Jupiter retrograde. Fine to keep, but the caption says "from 25 Jan" and the owner may prefer to hold the strongest wording for after 13 Apr.
- Honest caveat on repetition: the dates 25 Jan to 26 Jun and 26 Jun to 26 Nov are the same two windows as in January, just handed to different Sun signs. Viewers who saw January will notice. This is a real feature (the windows are Jupiter's, the sign decides which one is yours). If you want fresh dates, the only other real option is the 26 Nov start for group A, which is a sign for a later "2028" reel.

Counting from the Sun sign is the January reel's logic. Classical gochara counts from the Moon sign, so every line carries a one-sentence Moon sign note.

## 2. Hook options (scored with `hookscore.py`)

Spoken lines, all run together:

| Score | Rating | Hook | On screen |
|---|---|---|---|
| **80.8** | STRONG | "Late February? Your window opens only 26 June." (final) | LATE FEB? 26 JUN |
| 62.6 | OK | "Born in February? Not the same window." | SAME MONTH, 2 WINDOWS |
| 59.0 | OK | "Born February? Same month, not the same Jupiter window." | 2 WINDOWS |

Earlier drafts scored 46 to 58 because STAKES was 20. Words like "only" and "not" lift that without any fear. Winner is the first: concrete date, speaks to the viewer, nothing frightening. Weak spot: it speaks first to group B. Group A gets its line within five seconds. The scorer flags 3.4 seconds against 3, which is its estimate; the line is 8 short words.

## 3. Final English voiceover (human score 88, PASS)

```
Late February? Your window opens only 26 June.
The Sun changes sign on 13 February, so the month splits in two.
Born 1 to 12 February? Sun in Makara.
Jupiter sits in your 7th house from 25 January to 26 June.
That's love and partnerships.
Born 14 to 28 February? Sun in Kumbha.
Jupiter reaches your 7th house on 26 June, and that window runs to 26 November.
It's counted from your Sun sign, and your Moon sign adds more.
Find your window in Astaara. Link in bio.
```

88 words. No dashes, no guarantees, no fear. "Window" echoes the hook for the loop.

## 4. Hindi voiceover (Devanagari, numbers as spoken)

```
देर फरवरी में जन्म? आपकी विंडो छब्बीस जून से ही खुलेगी।
तेरह फरवरी को सूर्य राशि बदलता है, इसलिए महीना दो हिस्सों में बँट जाता है।
एक से बारह फरवरी में जन्म? सूर्य मकर में।
बृहस्पति आपके सातवें भाव में रहेगा, पच्चीस जनवरी से छब्बीस जून तक।
यह प्यार और साझेदारी का समय है।
चौदह से अट्ठाईस फरवरी में जन्म? सूर्य कुंभ में।
बृहस्पति छब्बीस जून को आपके सातवें भाव में आता है, और यह विंडो छब्बीस नवंबर तक चलती है।
यह गिनती सूर्य राशि से है, और चंद्र राशि से तस्वीर और साफ़ होती है।
अपनी विंडो अस्तारा में देखिए। लिंक बायो में।
```

Roman transliteration:

```
Der February mein janm? Aapki window chhabbees June se hi khulegi.
Terah February ko Surya rashi badalta hai, isliye mahina do hisson mein bant jaata hai.
Ek se barah February mein janm? Surya Makar mein.
Brihaspati aapke saatwein bhaav mein rahega, pachchees January se chhabbees June tak.
Yeh pyaar aur saajhedaari ka samay hai.
Chaudah se atthaaees February mein janm? Surya Kumbh mein.
Brihaspati chhabbees June ko aapke saatwein bhaav mein aata hai, aur yeh window chhabbees November tak chalti hai.
Yeh ginti Surya rashi se hai, aur Chandra rashi se tasveer aur saaf hoti hai.
Apni window Astaara mein dekhiye. Link bio mein.
```

Hindi has not been checked by a native speaker: have one read it before recording (ESTIMATE for timing).

## 5. Beat sheet (`beats.py`, 140 wpm, target 35 s; ran 37.7 s)

```
0:00.0  3.4s  HOOK  Late February? Your window opens only 26 June.
0:03.4  5.6s        The Sun changes sign on 13 February, so the month splits in two.
0:09.0  3.4s        Born 1 to 12 February? Sun in Makara.
0:12.4  5.1s        Jupiter sits in your 7th house from 25 January to 26 June.
0:17.6  1.7s  MID   That's love and partnerships.
0:19.3  3.4s        Born 14 to 28 February? Sun in Kumbha.
0:22.7  6.4s        Jupiter reaches your 7th house on 26 June, and that window runs to 26 November.
0:29.1  5.1s        It's counted from your Sun sign, and your Moon sign adds more.
0:34.3  3.4s  CTA   Find your window in Astaara. Link in bio.
```

Tool flags and my handling: the hook is 3.4 s against 3 (kept, the line is 8 short words and scored STRONG). Beats 2, 4, 7 and 8 run past 4 s, so each gets a visual change halfway, as the card list below shows. Loop is detected ("window"). Frames: a slow sky or zodiac wheel for the Sun beats, a Jupiter on a timeline bar (25 Jan to 26 Jun, then 26 Jun to 26 Nov) for the windows, never a face. Safe zone: nothing above y=230 or below y=1440, right 230 px clear.

## 6. On-screen cards (6 words or fewer each)

| Time | English | Hindi |
|---|---|---|
| 0:00 | LATE FEB? 26 JUN | देर फरवरी? छब्बीस जून |
| 0:03 | SUN CHANGES SIGN 13 FEB | तेरह फरवरी: सूर्य राशि बदली |
| 0:06 | TWO GROUPS | दो समूह |
| 0:09 | FEB 1 TO 12: MAKARA | 1 से 12 फरवरी: मकर |
| 0:12 | JUPITER IN 7TH HOUSE | बृहस्पति सातवें भाव में |
| 0:15 | 25 JAN TO 26 JUN | 25 जनवरी से 26 जून |
| 0:17 | LOVE, PARTNERSHIPS | प्यार, साझेदारी |
| 0:19 | FEB 14 TO 28: KUMBHA | 14 से 28 फरवरी: कुंभ |
| 0:22 | JUPITER IN 7TH HOUSE | बृहस्पति सातवें भाव में |
| 0:25 | 26 JUN TO 26 NOV | 26 जून से 26 नवंबर |
| 0:29 | COUNTED FROM VEDIC SUN SIGN | सूर्य राशि से गिनती |
| 0:32 | MOON SIGN ADDS MORE | चंद्र राशि और बताती है |
| 0:34 | FIND YOUR WINDOW | अपनी विंडो खोजें |
| 0:36 | www.astaaraastro.store | www.astaaraastro.store |

Cards are on screen text, so digits are fine there (the Hindi voiceover spells numbers out; the cards show digits for fast reading).

## 7. Captions

English:

```
Born in February? The month splits in two for your Jupiter window.

Feb 1 to 12: Sun in Makara. Jupiter in your 7th house from 25 Jan to 26 Jun 2027.
Feb 14 to 28: Sun in Kumbha. Jupiter in your 7th house from 26 Jun to 26 Nov 2027.
Feb 13: it depends on the hour, so check your chart in the app.

Counted from the Vedic Sun sign. Your Moon sign and full chart add more detail. This is for reflection, not a promise. Dates are IST.

Your chart and your day, free to start: www.astaaraastro.store
```
(Human score 63 in the first draft; fine for a caption, I would trim "Dates are IST" if too stiff. No dashes. One emoji allowed, none used.)

Hindi:

```
फरवरी में जन्म? आपकी बृहस्पति विंडो के लिए महीना दो हिस्सों में बँटता है।

1 से 12 फरवरी: सूर्य मकर में। बृहस्पति 25 जनवरी से 26 जून 2027 तक आपके सातवें भाव में।
14 से 28 फरवरी: सूर्य कुंभ में। बृहस्पति 26 जून से 26 नवंबर 2027 तक आपके सातवें भाव में।
13 फरवरी: यह समय पर निर्भर है, इसलिए ऐप में अपनी कुंडली देखें।

यह वैदिक सूर्य राशि से गिनी गई है। चंद्र राशि और पूरी कुंडली और विस्तार देती है। यह सोच के लिए है, कोई वादा नहीं। तारीखें IST में हैं।

आपकी कुंडली और आपका दिन, शुरू करना मुफ़्त: www.astaaraastro.store
```

Roman: "Farvari mein janm? Aapki Brihaspati window ke liye mahina do hisson mein bantta hai. ... Ek se barah Farvari: Surya Makar mein. ... Chaudah se atthaaees Farvari: Surya Kumbh mein. ... Terah Farvari: yeh samay par nirbhar hai, isliye app mein apni kundli dekhein. ..."

## 8. Owner must verify against a panchang before posting

1. **Sun ingress into Kumbha.** Engine says 13 Feb 2027, 09:59 IST (ESTIMATE of one to a few minutes, depends on the ayanamsa the panchang uses; a different ayanamsa may shift the time). Check the Kumbha Sankranti date and time in a trusted panchang. The reel splits "1 to 12" and "14 to 28" so the 13th is left to the caption. If your panchang puts the ingress on the 12th or 14th, change the numbers in voice, cards and caption.
2. **Jupiter into Karka, 25 Jan 2027 (02:57 IST), and into Simha, 26 Jun 2027 (04:13 IST).** Confirm both dates and the retrograde dates (direct 13 Apr 2027).
3. **Jupiter into Kanya, 26 Nov 2027 (17:15 IST).** The January reel said 27 Nov. A panchang with a different ayanamsa could give 27 Nov. Only 26 Nov is used in this reel. Use the same date as the panchang, and if the two reels disagree, say so in a pinned comment or edit January's caption rather than leave a visible mismatch.
4. **Dates shift with time zone.** All dates are IST. The 25 Jan ingress is at 02:57 IST, so it is still 24 Jan in the US and Europe evenings.
5. **Houses.** Recount the 7th house from Makara (Karka) and Kumbha (Simha) with the app's own chart or a calculator.
6. **Sun sign counting.** Gochara is classically counted from the Moon sign. The reel states it counts from the Sun sign and adds a Moon note. Decide whether that wording is comfortable.
7. **Hindi.** Native speaker read, especially "देर फरवरी", the number words and the `सूर्य राशि बदलता है` line.
8. **Copy rules.** No guarantee wording, no "real astrologers", no price. The reel points to the free app. Posting itself goes through the owner in the Studio queue; nothing here is queued.

## 9. Open decision for the owner

Group B has only one real window, and it overlaps in dates with January's Dhanu group. Options: ship as written (my pick), or lead with group A only and save group B's window for a short story. I would not claim a second window for B.
