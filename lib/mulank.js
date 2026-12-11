// Mulank (root number) numerology: the birth DAY reduced to one digit, with its ruling planet.
// Bhagyank (destiny number) is the whole birth date reduced to one digit. Relations between numbers follow the
// natural friendships of their planets. It is for reflection, not prediction.

/** Adds the digits until one digit is left (1 to 9). */
export function reduce(n) {
  let x = Math.abs(Math.trunc(Number(n))) || 0;
  while (x > 9) x = String(x).split('').reduce((s, d) => s + Number(d), 0);
  return x;
}

export const mulankOf = (dateStr) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  return { mulank: reduce(d), bhagyank: reduce(`${y}${m[2]}${m[3]}`.split('').reduce((s, c) => s + Number(c), 0)), day: d };
};

/** The number of a calendar day (the day of the month, reduced). */
export const dayNumber = (dateStr) => mulankOf(dateStr)?.mulank ?? null;

const NAMES = { 1: 'Sun', 2: 'Moon', 3: 'Jupiter', 4: 'Rahu', 5: 'Mercury', 6: 'Venus', 7: 'Ketu', 8: 'Saturn', 9: 'Mars' };

// How each ruling planet naturally gets along with the others: friends, neutral, enemies (as numbers).
const FRIENDS = {
  1: { friend: [2, 3, 9], neutral: [5], hard: [4, 6, 7, 8] },
  2: { friend: [1, 5], neutral: [3, 6, 8, 9], hard: [4, 7] },
  3: { friend: [1, 2, 9], neutral: [8, 4, 7], hard: [5, 6] },
  4: { friend: [5, 6, 8], neutral: [3], hard: [1, 2, 9] },
  5: { friend: [1, 6, 4], neutral: [3, 8, 9, 7], hard: [2] },
  6: { friend: [5, 8, 4, 7], neutral: [3, 9], hard: [1, 2] },
  7: { friend: [9, 6, 8], neutral: [5, 3, 4], hard: [1, 2] },
  8: { friend: [5, 6, 4, 7], neutral: [3], hard: [1, 2, 9] },
  9: { friend: [1, 2, 3, 7], neutral: [6, 8, 4], hard: [5] },
};

/** How a person with number `a` gets along with number `b`. */
export function relation(a, b) {
  if (a === b) return 'same';
  const f = FRIENDS[a];
  return f.friend.includes(b) ? 'friend' : f.hard.includes(b) ? 'hard' : 'neutral';
}

export const RELATION_TEXT = {
  same: 'The same number: you understand each other without words, and you can also mirror each other\'s habits.',
  friend: 'A natural friend: things tend to flow, and you give each other energy.',
  neutral: 'Neutral: no pull either way, so it depends on the two of you and how you treat each other.',
  hard: 'It needs patience: you see the world differently, so listen first and go slowly in disagreements.',
};

export const TODAY_TEXT = {
  same: 'Today\'s number is your own: a day to be fully yourself. Notice if you slip into your usual habit of overdoing it.',
  friend: 'Today\'s number is a friend of yours: things flow with a little less effort. A good day to start or ask for something.',
  neutral: 'Today\'s number is neutral for you: a steady, ordinary day. What you put in is what you get.',
  hard: 'Today\'s number asks for patience from you: go slowly in discussions and finish rather than start.',
};

export const NUMBERS = {
  1: {
    planet: 'Sun', essence: 'The leader: independent, confident and proud, with a need to stand on your own feet.',
    traits: ['independent', 'confident', 'determined', 'proud'],
    strengths: ['You start things others only talk about', 'Clear about what you want, and brave enough to say it', 'Steady self-belief when others waver'],
    watch: ['Pride can turn into stubbornness', 'You may take on everything instead of accepting help', 'Impatience with slower people'],
    love: 'Loyal and generous once you commit. You need to feel admired, and love grows when you also listen as well as lead.',
    career: 'Leadership, your own business, management, government, politics, performance or any work where you decide.',
    health: 'Heart, spine, eyes and blood pressure are the places stress shows. Rest is not weakness.',
    colours: 'Gold, orange, saffron', day: 'Sunday', gem: 'Ruby', dates: [1, 10, 19, 28], mantra: 'Om Suryaya Namah',
  },
  2: {
    planet: 'Moon', essence: 'The feeler: sensitive, caring and intuitive, a natural peacemaker.',
    traits: ['sensitive', 'caring', 'intuitive', 'imaginative'],
    strengths: ['You sense what others feel before they say it', 'Gentle, patient, good at bringing people together', 'Imagination and a taste for beauty'],
    watch: ['Moods that rise and fall with the people around you', 'Hurt feelings kept inside', 'Putting off decisions to keep the peace'],
    love: 'Devoted, romantic and attentive. You thrive with tenderness and reassurance, and you need a partner who is kind about your sensitivity.',
    career: 'Counselling, teaching, nursing, the arts, hospitality, writing, anything that involves care or imagination.',
    health: 'Mind, sleep and digestion are connected for you. A calm evening routine helps more than you expect.',
    colours: 'White, cream, silver', day: 'Monday', gem: 'Pearl', dates: [2, 11, 20, 29], mantra: 'Om Chandraya Namah',
  },
  3: {
    planet: 'Jupiter', essence: 'The teacher: optimistic, wise and expressive, with a love of learning and sharing.',
    traits: ['optimistic', 'wise', 'generous', 'expressive'],
    strengths: ['You see the bigger picture and encourage others', 'Natural gift for teaching, advising and storytelling', 'Generous with time and ideas'],
    watch: ['Spreading yourself across too many things', 'Giving advice nobody asked for', 'Overconfidence when things go well'],
    love: 'Warm, loyal and growth-minded. You love someone you can learn with, and you need honesty more than flattery.',
    career: 'Teaching, law, advising, finance, writing, publishing, spirituality, or anything that shares knowledge.',
    health: 'Weight, the liver and sugar respond to how much you indulge. Moderation keeps your energy bright.',
    colours: 'Yellow, saffron, gold', day: 'Thursday', gem: 'Yellow sapphire', dates: [3, 12, 21, 30], mantra: 'Om Gurave Namah',
  },
  4: {
    planet: 'Rahu', essence: 'The builder and rebel: practical, hardworking and original, often seeing what others miss.',
    traits: ['practical', 'original', 'hardworking', 'unconventional'],
    strengths: ['Patient, systematic and persistent when you commit', 'You think differently and find new ways', 'Loyal to the few people you trust'],
    watch: ['Restlessness and sudden changes of direction', 'Feeling misunderstood, so keeping things to yourself', 'Rigid views when you feel unsafe'],
    love: 'Faithful but guarded. You open slowly and prefer deeds to words, so tell the people you love what they mean to you.',
    career: 'Technology, engineering, research, real estate, investigation, politics, or work that breaks a pattern.',
    health: 'Nerves, anxiety and sleep. Walks, routine and less late-night scrolling help.',
    colours: 'Blue, grey, electric shades', day: 'Saturday', gem: 'Hessonite (gomed)', dates: [4, 13, 22, 31], mantra: 'Om Rahave Namah',
  },
  5: {
    planet: 'Mercury', essence: 'The communicator: quick, curious and adaptable, always learning and connecting.',
    traits: ['curious', 'witty', 'adaptable', 'enterprising'],
    strengths: ['Fast learner who can explain things simply', 'Good with money in motion: trading, selling, networking', 'Makes friends everywhere'],
    watch: ['Nervous energy and a restless mind', 'Fear of being tied down', 'Starting more than you finish'],
    love: 'Playful, talkative and fun. You need conversation and variety, and you grow when you stay when things get serious.',
    career: 'Business, sales, media, writing, accounting, travel, technology, teaching, or any role with variety.',
    health: 'Nerves, skin and lungs. Breathing practice and screen breaks help your mind settle.',
    colours: 'Green, light green', day: 'Wednesday', gem: 'Emerald', dates: [5, 14, 23], mantra: 'Om Budhaya Namah',
  },
  6: {
    planet: 'Venus', essence: 'The harmoniser: loving, artistic and family-minded, drawn to beauty and comfort.',
    traits: ['loving', 'artistic', 'charming', 'loyal'],
    strengths: ['You make a place feel like a home', 'Eye for beauty, style and balance', 'Generous and devoted to family and friends'],
    watch: ['Indulgence in comfort, food or spending', 'Jealousy, or pleasing others at your own cost', 'Avoiding hard conversations'],
    love: 'Romantic and devoted. Love is the centre of your life, so choose partners who give as much as they receive.',
    career: 'Design, fashion, art, music, hospitality, beauty, media, luxury trades, counselling, or caring professions.',
    health: 'Throat, kidneys and sugar. Moderate sweets and keep moving to stay at ease.',
    colours: 'White, pink, soft pastels', day: 'Friday', gem: 'Diamond or white sapphire', dates: [6, 15, 24], mantra: 'Om Shukraya Namah',
  },
  7: {
    planet: 'Ketu', essence: 'The seeker: thoughtful, spiritual and analytical, comfortable with silence and depth.',
    traits: ['thoughtful', 'private', 'analytical', 'spiritual'],
    strengths: ['You go deeper than most people into any subject', 'Strong intuition and an inner life', 'Calm in situations that scare others'],
    watch: ['Withdrawing when you need people', 'Overthinking, and doubt that slows you down', 'Seeming aloof when you are only quiet'],
    love: 'Deep and loyal, but you need time alone. Tell your partner that space is not distance, and let them in.',
    career: 'Research, science, analysis, writing, spirituality, healing, data, or any work that rewards focus.',
    health: 'Nervous system, digestion and sleep. Quiet time outdoors and regular meals help.',
    colours: 'Sea-green, grey, light shades', day: 'Monday', gem: 'Cat\'s eye', dates: [7, 16, 25], mantra: 'Om Ketave Namah',
  },
  8: {
    planet: 'Saturn', essence: 'The achiever: disciplined, patient and resilient, building slowly what lasts.',
    traits: ['disciplined', 'patient', 'resilient', 'responsible'],
    strengths: ['You keep going when others give up', 'Sound judgement about work, money and time', 'Deeply responsible towards people who depend on you'],
    watch: ['Overwork and carrying too much alone', 'Slow to trust and slow to rest', 'Feeling that nothing comes easily'],
    love: 'Slow to open but steady forever. Show your tenderness in words as well as actions, and give yourself permission to be cared for.',
    career: 'Administration, law, finance, construction, industry, public service, or building something over years.',
    health: 'Bones, joints, teeth and tiredness. Rest, sunlight and gentle stretching protect you.',
    colours: 'Dark blue, black, grey', day: 'Saturday', gem: 'Blue sapphire (only with proper advice)', dates: [8, 17, 26], mantra: 'Om Shanaishcharaya Namah',
  },
  9: {
    planet: 'Mars', essence: 'The warrior: energetic, brave and passionate, protective of the people and causes you love.',
    traits: ['energetic', 'brave', 'passionate', 'protective'],
    strengths: ['Courage to act and defend what matters', 'Honest and direct, with a big heart', 'Energy that lifts a team'],
    watch: ['A short temper, and words said in heat', 'Impulsiveness and burnout', 'Taking on every fight'],
    love: 'Passionate and protective. You love with your whole self, so give disagreements a pause before they become arguments.',
    career: 'Sports, the armed forces, police, medicine and surgery, engineering, entrepreneurship, or any work that needs courage.',
    health: 'Blood pressure, muscles and accidents when rushing. Exercise is your friend, and so is slowing down.',
    colours: 'Red, maroon, coral', day: 'Tuesday', gem: 'Red coral', dates: [9, 18, 27], mantra: 'Om Mangalaya Namah',
  },
};

export const planetOf = (n) => NAMES[n];

/** The free part: the number and what it stands for. */
export function brief(n) {
  const x = NUMBERS[n];
  return { number: n, planet: x.planet, essence: x.essence, traits: x.traits, colours: x.colours, day: x.day };
}

/** The full reading, for the Pass. */
export function full(n) {
  const x = NUMBERS[n];
  const rel = {};
  for (let m = 1; m <= 9; m++) rel[m] = relation(n, m);
  return {
    strengths: x.strengths, watch: x.watch, love: x.love, career: x.career, health: x.health,
    gem: x.gem, dates: x.dates, mantra: x.mantra, getsAlong: rel, relationText: RELATION_TEXT,
    note: 'Gems and mantras are traditional associations for reflection. None is needed, and none is promised to change what happens.',
  };
}
