// ManoTara Vedic knowledge bank.
// Sources of the classical rules encoded here: Brihat Parashara Hora Shastra (BPHS),
// Phaladeepika (Mantreswara, ch. 26 on Gochara), Muhurta Chintamani, and the
// Panchang conventions used by Indian almanac makers (Lahiri / Chitrapaksha ayanamsa).

export const PLANETS = {
  Sun: {
    sanskrit: 'Surya', hindi: 'सूर्य', number: 1, color: 'Saffron / Ruby red', gem: 'Ruby (Manikya)',
    day: 'Sunday', deity: 'Lord Surya / Shiva', metal: 'Gold',
    karaka: 'soul, father, authority, confidence, government, vitality',
    mantra: 'Om Hraam Hreem Hraum Sah Suryaya Namah', japa: 7000,
    charity: 'wheat, jaggery, copper or red cloth on Sunday morning',
    remedy: 'Offer water (Arghya) to the rising Sun and recite Aditya Hridayam.',
    subliminalThemes: ['confidence', 'leadership', 'self-worth'],
  },
  Moon: {
    sanskrit: 'Chandra', hindi: 'चन्द्र', number: 2, color: 'White / Silver', gem: 'Pearl (Moti)',
    day: 'Monday', deity: 'Lord Shiva / Parvati', metal: 'Silver',
    karaka: 'mind, mother, emotions, sleep, nourishment, public image',
    mantra: 'Om Shraam Shreem Shraum Sah Chandraya Namah', japa: 11000,
    charity: 'rice, milk, white cloth or silver on Monday',
    remedy: 'Drink water from a silver glass, respect your mother, chant Om Namah Shivaya.',
    subliminalThemes: ['calm', 'sleep', 'emotional-healing'],
  },
  Mars: {
    sanskrit: 'Mangal', hindi: 'मंगल', number: 9, color: 'Red / Coral', gem: 'Red Coral (Moonga)',
    day: 'Tuesday', deity: 'Lord Hanuman / Kartikeya', metal: 'Copper',
    karaka: 'courage, energy, siblings, property, sport, surgery, conflict',
    mantra: 'Om Kraam Kreem Kraum Sah Bhaumaya Namah', japa: 10000,
    charity: 'red lentils (masoor dal), jaggery or red cloth on Tuesday',
    remedy: 'Recite Hanuman Chalisa on Tuesdays; channel energy into exercise.',
    subliminalThemes: ['fitness', 'courage', 'discipline'],
  },
  Mercury: {
    sanskrit: 'Budha', hindi: 'बुध', number: 5, color: 'Green', gem: 'Emerald (Panna)',
    day: 'Wednesday', deity: 'Lord Vishnu / Ganesha', metal: 'Bronze',
    karaka: 'intellect, speech, study, trade, writing, friends, skin',
    mantra: 'Om Braam Breem Braum Sah Budhaya Namah', japa: 9000,
    charity: 'green moong dal, green vegetables or books on Wednesday',
    remedy: 'Feed green grass to cows; chant Vishnu Sahasranama.',
    subliminalThemes: ['study', 'communication', 'focus'],
  },
  Jupiter: {
    sanskrit: 'Guru / Brihaspati', hindi: 'गुरु', number: 3, color: 'Yellow / Gold', gem: 'Yellow Sapphire (Pukhraj)',
    day: 'Thursday', deity: 'Lord Vishnu / Dakshinamurthy', metal: 'Gold',
    karaka: 'wisdom, teachers, children, wealth, dharma, marriage (for women), luck',
    mantra: 'Om Graam Greem Graum Sah Gurave Namah', japa: 19000,
    charity: 'chana dal, turmeric, bananas or yellow cloth on Thursday',
    remedy: 'Respect teachers and elders; apply a turmeric tilak on Thursdays.',
    subliminalThemes: ['wealth', 'wisdom', 'luck'],
  },
  Venus: {
    sanskrit: 'Shukra', hindi: 'शुक्र', number: 6, color: 'White / Pastel pink', gem: 'Diamond (Heera)',
    day: 'Friday', deity: 'Goddess Lakshmi', metal: 'Silver',
    karaka: 'love, beauty, marriage, luxury, art, music, comforts, vehicles',
    mantra: 'Om Draam Dreem Draum Sah Shukraya Namah', japa: 16000,
    charity: 'rice, curd, white sweets or perfume on Friday',
    remedy: 'Worship Lakshmi on Fridays; keep yourself and your home fragrant and clean.',
    subliminalThemes: ['glow-up', 'love', 'self-love', 'beauty'],
  },
  Saturn: {
    sanskrit: 'Shani', hindi: 'शनि', number: 8, color: 'Black / Dark blue', gem: 'Blue Sapphire (Neelam) — only after expert advice',
    day: 'Saturday', deity: 'Lord Shani / Hanuman', metal: 'Iron',
    karaka: 'discipline, karma, longevity, hard work, servants, delays, endurance',
    mantra: 'Om Praam Preem Praum Sah Shanaischaraya Namah', japa: 23000,
    charity: 'black sesame (til), mustard oil, iron or black blanket on Saturday',
    remedy: 'Light a mustard-oil diya under a Peepal tree on Saturday; serve workers and the elderly.',
    subliminalThemes: ['discipline', 'productivity', 'patience'],
  },
  Rahu: {
    sanskrit: 'Rahu', hindi: 'राहु', number: 4, color: 'Smoky grey / Electric blue', gem: 'Hessonite (Gomed)',
    day: 'Saturday', deity: 'Goddess Durga', metal: 'Lead',
    karaka: 'ambition, obsession, foreign lands, technology, fame, illusion',
    mantra: 'Om Bhraam Bhreem Bhraum Sah Rahave Namah', japa: 18000,
    charity: 'coconut, blue cloth or mustard on Saturday',
    remedy: 'Recite Durga Chalisa; avoid intoxicants and shortcuts.',
    subliminalThemes: ['fame', 'ambition', 'manifestation'],
  },
  Ketu: {
    sanskrit: 'Ketu', hindi: 'केतु', number: 7, color: 'Grey / Multi-colour', gem: "Cat's Eye (Lehsunia)",
    day: 'Tuesday', deity: 'Lord Ganesha', metal: 'Mixed',
    karaka: 'detachment, intuition, moksha, past-life skills, sudden events',
    mantra: 'Om Sraam Sreem Sraum Sah Ketave Namah', japa: 17000,
    charity: 'blankets, sesame or food to street dogs',
    remedy: 'Worship Lord Ganesha; meditate; feed dogs.',
    subliminalThemes: ['intuition', 'spirituality', 'letting-go'],
  },
};

export const PLANET_ORDER = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];

export const RASHIS = [
  { name: 'Mesha', english: 'Aries', hindi: 'मेष', symbol: '♈', lord: 'Mars', element: 'Fire', quality: 'Movable (Chara)',
    traits: 'pioneering, brave, impatient, direct', body: 'head', exalted: 'Sun', debilitated: 'Saturn' },
  { name: 'Vrishabha', english: 'Taurus', hindi: 'वृषभ', symbol: '♉', lord: 'Venus', element: 'Earth', quality: 'Fixed (Sthira)',
    traits: 'steady, sensual, loyal, stubborn', body: 'face & throat', exalted: 'Moon', debilitated: null },
  { name: 'Mithuna', english: 'Gemini', hindi: 'मिथुन', symbol: '♊', lord: 'Mercury', element: 'Air', quality: 'Dual (Dwiswabhava)',
    traits: 'curious, witty, restless, social', body: 'arms & shoulders', exalted: null, debilitated: null },
  { name: 'Karka', english: 'Cancer', hindi: 'कर्क', symbol: '♋', lord: 'Moon', element: 'Water', quality: 'Movable (Chara)',
    traits: 'nurturing, emotional, protective, moody', body: 'chest', exalted: 'Jupiter', debilitated: 'Mars' },
  { name: 'Simha', english: 'Leo', hindi: 'सिंह', symbol: '♌', lord: 'Sun', element: 'Fire', quality: 'Fixed (Sthira)',
    traits: 'regal, generous, proud, dramatic', body: 'heart & stomach', exalted: null, debilitated: null },
  { name: 'Kanya', english: 'Virgo', hindi: 'कन्या', symbol: '♍', lord: 'Mercury', element: 'Earth', quality: 'Dual (Dwiswabhava)',
    traits: 'analytical, service-minded, precise, anxious', body: 'intestines', exalted: 'Mercury', debilitated: 'Venus' },
  { name: 'Tula', english: 'Libra', hindi: 'तुला', symbol: '♎', lord: 'Venus', element: 'Air', quality: 'Movable (Chara)',
    traits: 'balanced, charming, diplomatic, indecisive', body: 'lower back & kidneys', exalted: 'Saturn', debilitated: 'Sun' },
  { name: 'Vrishchika', english: 'Scorpio', hindi: 'वृश्चिक', symbol: '♏', lord: 'Mars', element: 'Water', quality: 'Fixed (Sthira)',
    traits: 'intense, secretive, transformative, loyal', body: 'reproductive organs', exalted: null, debilitated: 'Moon' },
  { name: 'Dhanu', english: 'Sagittarius', hindi: 'धनु', symbol: '♐', lord: 'Jupiter', element: 'Fire', quality: 'Dual (Dwiswabhava)',
    traits: 'optimistic, philosophical, adventurous, blunt', body: 'hips & thighs', exalted: null, debilitated: null },
  { name: 'Makara', english: 'Capricorn', hindi: 'मकर', symbol: '♑', lord: 'Saturn', element: 'Earth', quality: 'Movable (Chara)',
    traits: 'ambitious, disciplined, practical, reserved', body: 'knees', exalted: 'Mars', debilitated: 'Jupiter' },
  { name: 'Kumbha', english: 'Aquarius', hindi: 'कुम्भ', symbol: '♒', lord: 'Saturn', element: 'Air', quality: 'Fixed (Sthira)',
    traits: 'humanitarian, original, detached, rebellious', body: 'calves & ankles', exalted: null, debilitated: null },
  { name: 'Meena', english: 'Pisces', hindi: 'मीन', symbol: '♓', lord: 'Jupiter', element: 'Water', quality: 'Dual (Dwiswabhava)',
    traits: 'compassionate, dreamy, intuitive, escapist', body: 'feet', exalted: 'Venus', debilitated: 'Mercury' },
];
// Rahu/Ketu exaltation varies by school; we follow the common Parashari view (Rahu in Vrishabha, Ketu in Vrishchika).

export const NAKSHATRAS = [
  { name: 'Ashwini', lord: 'Ketu', deity: 'Ashwini Kumaras', symbol: "Horse's head", gana: 'Deva', nature: 'Swift (Kshipra)', keyword: 'healing, speed, new beginnings' },
  { name: 'Bharani', lord: 'Venus', deity: 'Yama', symbol: 'Yoni', gana: 'Manushya', nature: 'Fierce (Ugra)', keyword: 'restraint, creativity, transformation' },
  { name: 'Krittika', lord: 'Sun', deity: 'Agni', symbol: 'Razor / flame', gana: 'Rakshasa', nature: 'Mixed (Mishra)', keyword: 'purification, sharp intellect, cutting through' },
  { name: 'Rohini', lord: 'Moon', deity: 'Brahma', symbol: 'Chariot', gana: 'Manushya', nature: 'Fixed (Dhruva)', keyword: 'growth, beauty, fertility, attraction' },
  { name: 'Mrigashira', lord: 'Mars', deity: 'Soma', symbol: "Deer's head", gana: 'Deva', nature: 'Soft (Mridu)', keyword: 'searching, curiosity, romance' },
  { name: 'Ardra', lord: 'Rahu', deity: 'Rudra', symbol: 'Teardrop', gana: 'Manushya', nature: 'Sharp (Tikshna)', keyword: 'storms that clear, effort, catharsis' },
  { name: 'Punarvasu', lord: 'Jupiter', deity: 'Aditi', symbol: 'Quiver of arrows', gana: 'Deva', nature: 'Movable (Chara)', keyword: 'renewal, return of light, optimism' },
  { name: 'Pushya', lord: 'Saturn', deity: 'Brihaspati', symbol: "Cow's udder", gana: 'Deva', nature: 'Swift (Kshipra)', keyword: 'nourishment, the most auspicious star, prosperity' },
  { name: 'Ashlesha', lord: 'Mercury', deity: 'Nagas', symbol: 'Coiled serpent', gana: 'Rakshasa', nature: 'Sharp (Tikshna)', keyword: 'hypnotic power, intuition, guarding secrets' },
  { name: 'Magha', lord: 'Ketu', deity: 'Pitrs (ancestors)', symbol: 'Royal throne', gana: 'Rakshasa', nature: 'Fierce (Ugra)', keyword: 'legacy, authority, ancestral blessing' },
  { name: 'Purva Phalguni', lord: 'Venus', deity: 'Bhaga', symbol: 'Front legs of a bed', gana: 'Manushya', nature: 'Fierce (Ugra)', keyword: 'pleasure, rest, romance, creativity' },
  { name: 'Uttara Phalguni', lord: 'Sun', deity: 'Aryaman', symbol: 'Back legs of a bed', gana: 'Manushya', nature: 'Fixed (Dhruva)', keyword: 'commitment, contracts, generosity' },
  { name: 'Hasta', lord: 'Moon', deity: 'Savitar', symbol: 'Open hand', gana: 'Deva', nature: 'Swift (Kshipra)', keyword: 'skill, craftsmanship, manifesting with your hands' },
  { name: 'Chitra', lord: 'Mars', deity: 'Vishwakarma', symbol: 'Shining pearl', gana: 'Rakshasa', nature: 'Soft (Mridu)', keyword: 'design, brilliance, glamour' },
  { name: 'Swati', lord: 'Rahu', deity: 'Vayu', symbol: 'Young shoot in the wind', gana: 'Deva', nature: 'Movable (Chara)', keyword: 'independence, trade, flexibility' },
  { name: 'Vishakha', lord: 'Jupiter', deity: 'Indra-Agni', symbol: 'Triumphal arch', gana: 'Rakshasa', nature: 'Mixed (Mishra)', keyword: 'goal-focus, determination, victory' },
  { name: 'Anuradha', lord: 'Saturn', deity: 'Mitra', symbol: 'Lotus', gana: 'Deva', nature: 'Soft (Mridu)', keyword: 'friendship, devotion, success abroad' },
  { name: 'Jyeshtha', lord: 'Mercury', deity: 'Indra', symbol: 'Earring / umbrella', gana: 'Rakshasa', nature: 'Sharp (Tikshna)', keyword: 'seniority, protection, power' },
  { name: 'Mula', lord: 'Ketu', deity: 'Nirriti', symbol: 'Bunch of roots', gana: 'Rakshasa', nature: 'Sharp (Tikshna)', keyword: 'getting to the root, research, uprooting' },
  { name: 'Purva Ashadha', lord: 'Venus', deity: 'Apas (waters)', symbol: 'Winnowing fan', gana: 'Manushya', nature: 'Fierce (Ugra)', keyword: 'invincibility, persuasion, purification' },
  { name: 'Uttara Ashadha', lord: 'Sun', deity: 'Vishvadevas', symbol: "Elephant's tusk", gana: 'Manushya', nature: 'Fixed (Dhruva)', keyword: 'final victory, ethics, lasting success' },
  { name: 'Shravana', lord: 'Moon', deity: 'Vishnu', symbol: 'Ear / three footprints', gana: 'Deva', nature: 'Movable (Chara)', keyword: 'listening, learning, connection' },
  { name: 'Dhanishta', lord: 'Mars', deity: 'Eight Vasus', symbol: 'Drum (damaru)', gana: 'Rakshasa', nature: 'Movable (Chara)', keyword: 'wealth, rhythm, music, fame' },
  { name: 'Shatabhisha', lord: 'Rahu', deity: 'Varuna', symbol: 'Empty circle', gana: 'Rakshasa', nature: 'Movable (Chara)', keyword: 'healing, mystery, a hundred physicians' },
  { name: 'Purva Bhadrapada', lord: 'Jupiter', deity: 'Aja Ekapada', symbol: 'Front of a funeral cot', gana: 'Manushya', nature: 'Fierce (Ugra)', keyword: 'intensity, idealism, tapas' },
  { name: 'Uttara Bhadrapada', lord: 'Saturn', deity: 'Ahir Budhnya', symbol: 'Back of a funeral cot', gana: 'Manushya', nature: 'Fixed (Dhruva)', keyword: 'depth, wisdom, calm control' },
  { name: 'Revati', lord: 'Mercury', deity: 'Pushan', symbol: 'Fish / drum', gana: 'Deva', nature: 'Soft (Mridu)', keyword: 'safe journeys, nurturing, completion' },
];

export const TITHIS = [
  'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami',
  'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi',
];
// Tithi groups (Nanda, Bhadra, Jaya, Rikta, Purna) — Muhurta Chintamani.
export const TITHI_GROUP = ['Nanda (joy)', 'Bhadra (good for work)', 'Jaya (victory)', 'Rikta (empty — avoid new starts)', 'Purna (fullness)'];

export const YOGAS = [
  ['Vishkambha', 'bad'], ['Priti', 'good'], ['Ayushman', 'good'], ['Saubhagya', 'good'], ['Shobhana', 'good'],
  ['Atiganda', 'bad'], ['Sukarma', 'good'], ['Dhriti', 'good'], ['Shula', 'bad'], ['Ganda', 'bad'],
  ['Vriddhi', 'good'], ['Dhruva', 'good'], ['Vyaghata', 'bad'], ['Harshana', 'good'], ['Vajra', 'bad'],
  ['Siddhi', 'good'], ['Vyatipata', 'bad'], ['Variyana', 'good'], ['Parigha', 'bad'], ['Shiva', 'good'],
  ['Siddha', 'good'], ['Sadhya', 'good'], ['Shubha', 'good'], ['Shukla', 'good'], ['Brahma', 'good'],
  ['Indra', 'good'], ['Vaidhriti', 'bad'],
].map(([name, quality]) => ({ name, quality }));

export const KARANAS_MOVABLE = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Garaja', 'Vanija', 'Vishti (Bhadra)'];

export const WEEKDAYS = [
  { name: 'Ravivara', english: 'Sunday', lord: 'Sun' },
  { name: 'Somavara', english: 'Monday', lord: 'Moon' },
  { name: 'Mangalavara', english: 'Tuesday', lord: 'Mars' },
  { name: 'Budhavara', english: 'Wednesday', lord: 'Mercury' },
  { name: 'Guruvara', english: 'Thursday', lord: 'Jupiter' },
  { name: 'Shukravara', english: 'Friday', lord: 'Venus' },
  { name: 'Shanivara', english: 'Saturday', lord: 'Saturn' },
];

// 1-indexed eighth of daylight, by weekday (Sun..Sat).
export const RAHU_KAAL_PART = [8, 2, 7, 5, 6, 4, 3];
export const YAMAGANDA_PART = [5, 4, 3, 2, 1, 7, 6];
export const GULIKA_PART = [7, 6, 5, 4, 3, 2, 1];
// Disha Shool — direction to avoid travelling towards, by weekday.
export const DISHA_SHOOL = ['West', 'East', 'North', 'North', 'South', 'West', 'East'];

// Chaldean order used for Hora (planetary hours).
export const HORA_SEQUENCE = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'];
export const HORA_USES = {
  Sun: 'meeting bosses, government work, asserting yourself',
  Moon: 'family time, travel, creative and emotional work',
  Mars: 'workouts, debates, property, bold moves',
  Mercury: 'study, writing, calls, trading, signing documents',
  Jupiter: 'learning, finance, prayer, meeting mentors — the best all-round hora',
  Venus: 'dates, shopping, beauty, art, making peace',
  Saturn: 'clearing backlog, routine hard work — avoid starting new things',
};

// Gochara: favourable houses counted from the natal Moon (Phaladeepika 26).
export const GOCHARA_GOOD = {
  Sun: [3, 6, 10, 11],
  Moon: [1, 3, 6, 7, 10, 11],
  Mars: [3, 6, 11],
  Mercury: [2, 4, 6, 8, 10, 11],
  Jupiter: [2, 5, 7, 9, 11],
  Venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  Saturn: [3, 6, 11],
  Rahu: [3, 6, 11],
  Ketu: [3, 6, 11],
};

// Vedha (obstruction) pairs: a good transit house is cancelled if another planet
// (except the father-son exceptions Sun–Saturn, Moon–Mercury) occupies its vedha house.
export const VEDHA = {
  Sun: { 3: 9, 6: 12, 10: 4, 11: 5 },
  Moon: { 1: 5, 3: 9, 6: 12, 7: 2, 10: 4, 11: 8 },
  Mars: { 3: 12, 6: 9, 11: 5 },
  Mercury: { 2: 5, 4: 3, 6: 9, 8: 1, 10: 8, 11: 12 },
  Jupiter: { 2: 12, 5: 4, 7: 3, 9: 10, 11: 8 },
  Venus: { 1: 8, 2: 7, 3: 1, 4: 10, 5: 9, 8: 5, 9: 11, 11: 6, 12: 3 },
  Saturn: { 3: 12, 6: 9, 11: 5 },
  Rahu: { 3: 12, 6: 9, 11: 5 },
  Ketu: { 3: 12, 6: 9, 11: 5 },
};
export const VEDHA_EXEMPT = [['Sun', 'Saturn'], ['Moon', 'Mercury']];

// What the transiting Moon brings, by house from the natal Moon (classical results, plain language).
export const MOON_TRANSIT_HOUSE = {
  1: 'Comfort, good food and a sense of being yourself again. People notice you.',
  2: 'Money can slip through your fingers and words can sting — watch spending and speech.',
  3: 'Courage and quick wins. Short trips, messages and siblings bring good news.',
  4: 'Restless mind and home-front worries. Slow down; avoid big emotional decisions.',
  5: 'Plans hit small obstacles and the mind wanders. Keep expectations modest in love and studies.',
  6: 'Victory over rivals and good health. Clear pending tasks, debts and disputes.',
  7: 'Warmth with partner and good company. Meetings, dates and deals go smoothly.',
  8: 'Chandrashtama — the most sensitive day of the month. Avoid risks, arguments, travel and big launches.',
  9: 'Fatigue and delays; luck feels distant. Seek blessings from elders and teachers.',
  10: 'Work recognition and things getting done. Ask, pitch and push forward.',
  11: 'Gains, fulfilled wishes and friends who help. One of the luckiest days of the cycle.',
  12: 'Expenses and low energy. Rest, sleep well, meditate and give to charity.',
};

// What slow planets mean as "life seasons" by house from Moon.
export const SLOW_TRANSIT_THEMES = {
  Jupiter: {
    1: 'Jupiter over your Moon: growth comes with a few relocations or changes of mind.',
    2: 'Jupiter in 2nd: savings, family harmony and sweet speech grow. A strong money year.',
    3: 'Jupiter in 3rd: effort without matching reward; keep learning, avoid shortcuts.',
    4: 'Jupiter in 4th: home and peace of mind need care; property matters move slowly.',
    5: 'Jupiter in 5th: children, romance, creativity and education are blessed.',
    6: 'Jupiter in 6th: watch health and debt; competition is tougher than usual.',
    7: 'Jupiter in 7th: marriage, partnerships and travel are highly favoured.',
    8: 'Jupiter in 8th: hidden worries and sudden expenses; deepen spiritual study.',
    9: 'Jupiter in 9th: fortune, pilgrimages, mentors and higher learning — a lucky season.',
    10: 'Jupiter in 10th: career changes; keep ego in check at work.',
    11: 'Jupiter in 11th: gains, promotions and wishes fulfilled — the best Jupiter position.',
    12: 'Jupiter in 12th: spending on good causes, foreign links, spiritual retreat.',
  },
  Saturn: {
    1: 'Sade Sati peak (Saturn on your Moon): pressure that builds lasting character. Be patient and disciplined.',
    2: 'Sade Sati final phase: family and money need careful handling; relief is coming.',
    3: 'Saturn in 3rd: hard work finally pays; courage and stability rise.',
    4: 'Ardhashtama Shani (Saturn in 4th): home and mental peace are tested; take care of your mother and vehicle.',
    5: 'Saturn in 5th: delays in plans, studies or children matters; keep investing steadily.',
    6: 'Saturn in 6th: victory over enemies and illness — an excellent Saturn period.',
    7: 'Kantaka Shani (Saturn in 7th): relationships require maturity and patience.',
    8: 'Ashtama Shani (Saturn in 8th): the toughest test — avoid risk, keep health and habits strict.',
    9: 'Saturn in 9th: luck feels slow; duty and seva open doors.',
    10: 'Kantaka Shani (Saturn in 10th): heavy workload and responsibility; integrity is rewarded.',
    11: 'Saturn in 11th: steady gains and long-awaited rewards — one of the best Saturn periods.',
    12: 'Sade Sati first phase (Saturn in 12th): expenses and sleep disturbances; cut waste, keep faith.',
  },
};

export const VIMSHOTTARI = [
  ['Ketu', 7], ['Venus', 20], ['Sun', 6], ['Moon', 10], ['Mars', 7],
  ['Rahu', 18], ['Jupiter', 16], ['Saturn', 19], ['Mercury', 17],
];

export const MAHADASHA_THEMES = {
  Sun: 'authority, recognition, father, government and finding your purpose',
  Moon: 'emotions, home, mother, public popularity and mental peace',
  Mars: 'energy, property, courage, siblings and competition',
  Rahu: 'big ambitions, sudden rises, foreign links, technology and some confusion',
  Jupiter: 'wisdom, wealth, children, marriage and spiritual growth',
  Saturn: 'hard work, discipline, karmic lessons and slow but solid success',
  Mercury: 'learning, business, communication and networking',
  Ketu: 'detachment, spirituality, research and unexpected turns',
  Venus: 'love, marriage, luxury, creativity and comforts',
};

// Taras (Navatara) counted from birth nakshatra — Tarabala.
export const TARAS = [
  { name: 'Janma', effect: 'mixed', meaning: 'Your birth star returns — be mindful of health and ego.' },
  { name: 'Sampat', effect: 'good', meaning: 'Wealth tara — money and opportunities flow.' },
  { name: 'Vipat', effect: 'bad', meaning: 'Danger tara — postpone risky actions and travel.' },
  { name: 'Kshema', effect: 'good', meaning: 'Well-being tara — comfort, safety and support.' },
  { name: 'Pratyari', effect: 'bad', meaning: 'Obstacle tara — opposition appears; stay low-key.' },
  { name: 'Sadhana', effect: 'good', meaning: 'Achievement tara — efforts succeed. Great for starting things.' },
  { name: 'Naidhana', effect: 'very bad', meaning: 'Vadha tara — the weakest day; avoid new beginnings entirely.' },
  { name: 'Mitra', effect: 'good', meaning: 'Friend tara — helpful people and good news.' },
  { name: 'Parama Mitra', effect: 'very good', meaning: 'Best-friend tara — excellent for important work.' },
];

export const INDIAN_CITIES = [
  ['New Delhi', 28.6139, 77.209], ['Mumbai', 19.076, 72.8777], ['Bengaluru', 12.9716, 77.5946],
  ['Chennai', 13.0827, 80.2707], ['Kolkata', 22.5726, 88.3639], ['Hyderabad', 17.385, 78.4867],
  ['Pune', 18.5204, 73.8567], ['Ahmedabad', 23.0225, 72.5714], ['Jaipur', 26.9124, 75.7873],
  ['Lucknow', 26.8467, 80.9462], ['Kanpur', 26.4499, 80.3319], ['Nagpur', 21.1458, 79.0882],
  ['Indore', 22.7196, 75.8577], ['Bhopal', 23.2599, 77.4126], ['Patna', 25.5941, 85.1376],
  ['Varanasi', 25.3176, 82.9739], ['Chandigarh', 30.7333, 76.7794], ['Amritsar', 31.634, 74.8723],
  ['Dehradun', 30.3165, 78.0322], ['Guwahati', 26.1445, 91.7362], ['Bhubaneswar', 20.2961, 85.8245],
  ['Ranchi', 23.3441, 85.3096], ['Raipur', 21.2514, 81.6296], ['Surat', 21.1702, 72.8311],
  ['Vadodara', 22.3072, 73.1812], ['Kochi', 9.9312, 76.2673], ['Thiruvananthapuram', 8.5241, 76.9366],
  ['Coimbatore', 11.0168, 76.9558], ['Madurai', 9.9252, 78.1198], ['Visakhapatnam', 17.6868, 83.2185],
  ['Vijayawada', 16.5062, 80.648], ['Mysuru', 12.2958, 76.6394], ['Mangaluru', 12.9141, 74.856],
  ['Goa (Panaji)', 15.4909, 73.8278], ['Srinagar', 34.0837, 74.7973], ['Jammu', 32.7266, 74.857],
  ['Shimla', 31.1048, 77.1734], ['Udaipur', 24.5854, 73.7125], ['Jodhpur', 26.2389, 73.0243],
  ['Agra', 27.1767, 78.0081], ['Prayagraj', 25.4358, 81.8463], ['Ujjain', 23.1765, 75.7885],
  ['Nashik', 19.9975, 73.7898], ['Aurangabad', 19.8762, 75.3433], ['Tiruchirappalli', 10.7905, 78.7047],
  ['Puducherry', 11.9416, 79.8083], ['Siliguri', 26.7271, 88.3953], ['Imphal', 24.817, 93.9368],
  ['Kathmandu', 27.7172, 85.324], ['Dubai', 25.2048, 55.2708], ['London', 51.5072, -0.1276],
  ['New York', 40.7128, -74.006], ['Singapore', 1.3521, 103.8198], ['Toronto', 43.6532, -79.3832],
].map(([name, lat, lon]) => ({ name, lat, lon }));

export const SUBLIMINAL_CATEGORIES = {
  'glow-up': { label: 'Glow-up & Beauty', planet: 'Venus' },
  'self-love': { label: 'Self-love', planet: 'Venus' },
  love: { label: 'Love & Relationships', planet: 'Venus' },
  confidence: { label: 'Confidence', planet: 'Sun' },
  wealth: { label: 'Wealth & Abundance', planet: 'Jupiter' },
  luck: { label: 'Luck & Opportunities', planet: 'Jupiter' },
  study: { label: 'Study & Exams', planet: 'Mercury' },
  communication: { label: 'Speech & Charisma', planet: 'Mercury' },
  fitness: { label: 'Fitness & Energy', planet: 'Mars' },
  discipline: { label: 'Discipline & Focus', planet: 'Saturn' },
  calm: { label: 'Calm & Anxiety Relief', planet: 'Moon' },
  sleep: { label: 'Deep Sleep', planet: 'Moon' },
  manifestation: { label: 'Manifestation & Fame', planet: 'Rahu' },
  spirituality: { label: 'Intuition & Spirituality', planet: 'Ketu' },
};
