// Tarot of the day. Meanings follow the Rider–Waite–Smith tradition; astrological
// correspondences follow the Hermetic Order of the Golden Dawn, mapped to Jyotish names.
// The daily draw is one card per person per day (a classic single-card pull): seeded by
// the date and the person, so reopening the app shows the same card until tomorrow.
import crypto from 'node:crypto';

const MAJORS = [
  { n: 'The Fool', sym: '✧', astro: 'Air (Vayu)', up: 'new beginnings, faith, spontaneity, a leap into the unknown', rev: 'recklessness, hesitation, fear of the first step',
    meaning: 'A fresh chapter opens. Trust the path even before you can see all of it.', love: 'Let something new surprise you; drop the script.', career: 'Say yes to the unfamiliar project or idea.', advice: 'Take the first step with an open heart — but look where you put your feet.' },
  { n: 'The Magician', sym: '∞', astro: 'Mercury (Budha)', up: 'manifestation, skill, willpower, resourcefulness', rev: 'scattered focus, manipulation, untapped talent',
    meaning: 'Everything you need is already in your hands. Intention plus action makes it real.', love: 'Speak your feelings clearly — your words carry power today.', career: 'Pitch, present, launch. Your skills are visible.', advice: 'Pair your affirmation with one concrete action today.' },
  { n: 'The High Priestess', sym: '☽', astro: 'Moon (Chandra)', up: 'intuition, inner knowing, mystery, the subconscious', rev: 'ignored intuition, secrets, disconnection from self',
    meaning: 'The answer is within, beneath the noise. Listen more than you speak.', love: 'Feel what is unsaid; not everything needs to be explained yet.', career: 'Gather information quietly before you act.', advice: 'Meditate or sit with your breath for a few minutes before an important decision.' },
  { n: 'The Empress', sym: '♀', astro: 'Venus (Shukra)', up: 'abundance, nurturing, beauty, fertility, creativity', rev: 'creative block, dependence, neglecting self-care',
    meaning: 'A season of growth and sweetness. Nourish what you love and it will flourish.', love: 'Warmth, affection and being cared for.', career: 'Creative work and patient nurturing pay off.', advice: 'Treat your body and space with love today — beauty attracts abundance.' },
  { n: 'The Emperor', sym: '♈', astro: 'Mesha (Aries)', up: 'structure, authority, stability, leadership', rev: 'rigidity, control, misuse of power',
    meaning: 'Build order and take charge. Discipline is a form of self-respect.', love: 'Offer stability and clear commitment.', career: 'Lead, set boundaries, make the plan.', advice: 'Decide your rules for the day and keep them.' },
  { n: 'The Hierophant', sym: '♉', astro: 'Vrishabha (Taurus)', up: 'tradition, guidance, teachers, spiritual wisdom', rev: 'rebellion, unconventional paths, questioning dogma',
    meaning: 'Seek a guru, mentor or proven method. Tradition holds wisdom for you now.', love: 'Commitment, family blessings, traditional steps.', career: 'Learn from seniors; follow the established process.', advice: 'Ask an elder or teacher for their view.' },
  { n: 'The Lovers', sym: '♊', astro: 'Mithuna (Gemini)', up: 'love, union, alignment of values, choices', rev: 'disharmony, imbalance, misaligned values',
    meaning: 'A meaningful choice or connection. Choose what aligns with who you truly are.', love: 'Deep connection and harmony — or a choice of the heart.', career: 'Partnerships and decisions guided by your values.', advice: 'Let your choice reflect your values, not fear.' },
  { n: 'The Chariot', sym: '♋', astro: 'Karka (Cancer)', up: 'willpower, determination, victory, momentum', rev: 'lack of direction, aggression, scattered energy',
    meaning: 'Victory through focus. Hold the reins of opposing forces and move forward.', love: 'Take the initiative; move things forward.', career: 'Push through obstacles — you will win.', advice: 'Pick one direction and commit fully.' },
  { n: 'Strength', sym: '♌', astro: 'Simha (Leo)', up: 'inner strength, courage, compassion, patience', rev: 'self-doubt, low energy, raw emotion',
    meaning: 'True power is gentle. Courage and compassion tame every lion.', love: 'Patience and softness strengthen the bond.', career: 'Calm confidence wins over force.', advice: 'Respond gently to what provokes you today.' },
  { n: 'The Hermit', sym: '♍', astro: 'Kanya (Virgo)', up: 'introspection, solitude, inner guidance, wisdom', rev: 'isolation, loneliness, withdrawal',
    meaning: 'Step back from the crowd. Your inner lamp lights the way.', love: 'Time alone clarifies what you really want.', career: 'Deep work, study and research.', advice: 'Take a quiet walk or journal before reacting.' },
  { n: 'Wheel of Fortune', sym: '☸', astro: 'Jupiter (Guru)', up: 'cycles, luck, destiny, turning points', rev: 'bad luck, resistance to change, breaking cycles',
    meaning: 'The wheel turns in your favour. Karma is in motion — ride the change.', love: 'Destined meetings and positive shifts.', career: 'Unexpected opportunities; timing is on your side.', advice: 'Say yes to the turn of events instead of resisting.' },
  { n: 'Justice', sym: '⚖', astro: 'Tula (Libra)', up: 'fairness, truth, cause and effect, law', rev: 'unfairness, dishonesty, avoiding accountability',
    meaning: 'What you sow, you reap. Truth and balance prevail.', love: 'Honest conversations restore balance.', career: 'Contracts, legal matters and fair outcomes.', advice: 'Act as if every choice is being recorded — because karma does.' },
  { n: 'The Hanged Man', sym: '♆', astro: 'Water (Jala)', up: 'surrender, pause, new perspective, letting go', rev: 'stalling, resistance, indecision',
    meaning: 'Pause. Seeing from a new angle reveals the answer.', love: 'Let go of control and see the other side.', career: 'A delay that brings a better view.', advice: 'Wait one day before the big decision.' },
  { n: 'Death', sym: '♏', astro: 'Vrishchika (Scorpio)', up: 'endings, transformation, transition, renewal', rev: 'resisting change, stagnation, fear of endings',
    meaning: 'Not physical death — transformation. An old chapter closes so a new one can begin.', love: 'An old pattern ends; renewal follows.', career: 'Clear out what no longer works.', advice: 'Release one habit, item or thought that keeps you stuck.' },
  { n: 'Temperance', sym: '♐', astro: 'Dhanu (Sagittarius)', up: 'balance, moderation, patience, harmony', rev: 'excess, imbalance, impatience',
    meaning: 'Blend opposites with patience. The middle path brings healing.', love: 'Harmony through give-and-take.', career: 'Steady, balanced progress.', advice: 'Moderation in food, words and spending today.' },
  { n: 'The Devil', sym: '♑', astro: 'Makara (Capricorn)', up: 'attachment, temptation, shadow self, materialism', rev: 'release, breaking free, reclaiming power',
    meaning: 'Notice what binds you. The chains are looser than they look.', love: 'Check for obsession or unhealthy attachment.', career: 'Beware of greed or toxic environments.', advice: 'Name one craving and choose freedom over it.' },
  { n: 'The Tower', sym: '♂', astro: 'Mars (Mangal)', up: 'sudden change, upheaval, revelation, awakening', rev: 'avoiding disaster, fear of change, delayed upheaval',
    meaning: 'What was built on shaky ground falls, making space for truth.', love: 'A revelation clears the air.', career: 'Unexpected shake-ups lead to a stronger foundation.', advice: 'Stay calm and flexible; rebuild on truth.' },
  { n: 'The Star', sym: '✶', astro: 'Kumbha (Aquarius)', up: 'hope, renewal, inspiration, healing', rev: 'despair, disconnection, lack of faith',
    meaning: 'After the storm, the stars. Hope and healing pour in.', love: 'Renewed faith and gentle healing.', career: 'Inspiration and recognition of your true gifts.', advice: 'Make a wish tonight and write it down.' },
  { n: 'The Moon', sym: '♓', astro: 'Meena (Pisces)', up: 'illusion, intuition, dreams, the unknown', rev: 'confusion lifting, release of fear, truth revealed',
    meaning: 'Not everything is as it seems. Trust intuition through the fog.', love: 'Avoid assumptions; ask instead of imagining.', career: 'Wait for clarity before signing anything.', advice: 'Pay attention to your dreams tonight.' },
  { n: 'The Sun', sym: '☉', astro: 'Sun (Surya)', up: 'joy, success, vitality, positivity', rev: 'temporary sadness, over-optimism',
    meaning: 'The brightest card in the deck. Joy, clarity and success shine on you.', love: 'Happiness, warmth and celebration.', career: 'Success, recognition and confidence.', advice: 'Offer water to the morning Sun and let yourself shine.' },
  { n: 'Judgement', sym: '♇', astro: 'Fire (Agni)', up: 'awakening, rebirth, inner calling, absolution', rev: 'self-doubt, ignoring the call',
    meaning: 'A wake-up call. Rise to your higher purpose and forgive the past.', love: 'Second chances and honest reflection.', career: 'A calling becomes clear.', advice: 'Forgive yourself for one past mistake.' },
  { n: 'The World', sym: '♄', astro: 'Saturn (Shani)', up: 'completion, fulfilment, integration, travel', rev: 'incompletion, lack of closure, shortcuts',
    meaning: 'A cycle completes beautifully. Celebrate how far you have come.', love: 'Wholeness and fulfilment together.', career: 'Goals achieved; global or travel opportunities.', advice: 'Finish what you started, then celebrate.' },
];

const SUITS = {
  Wands: { element: 'Fire (Agni)', domain: 'passion, ambition, creativity and action', rashis: 'Mesha, Simha, Dhanu' },
  Cups: { element: 'Water (Jala)', domain: 'emotions, love, relationships and intuition', rashis: 'Karka, Vrishchika, Meena' },
  Swords: { element: 'Air (Vayu)', domain: 'thoughts, truth, conflict and communication', rashis: 'Mithuna, Tula, Kumbha' },
  Pentacles: { element: 'Earth (Prithvi)', domain: 'money, work, body and material security', rashis: 'Vrishabha, Kanya, Makara' },
};
const RANKS = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Page', 'Knight', 'Queen', 'King'];
const MINOR_KEYS = {
  Wands: [
    ['inspiration, a new venture, creative spark', 'delays, lack of motivation'], ['planning, future vision, bold decisions', 'fear of change, playing it safe'],
    ['expansion, foresight, progress', 'obstacles, delays in plans'], ['celebration, harmony, homecoming', 'transition, lack of support'],
    ['competition, conflict, rivalry', 'avoiding conflict, tension released'], ['victory, recognition, public success', 'ego, fall from grace'],
    ['standing your ground, perseverance', 'overwhelm, giving up'], ['swift action, movement, quick news', 'delays, frustration'],
    ['resilience, persistence, the last stretch', 'exhaustion, defensiveness'], ['burden, responsibility, hard work', 'letting go of burdens'],
    ['enthusiasm, exploration, good news', 'scattered energy, setbacks'], ['passion, adventure, bold moves', 'haste, recklessness'],
    ['confidence, courage, warmth', 'jealousy, insecurity'], ['leadership, vision, entrepreneurship', 'impulsiveness, being overbearing'],
  ],
  Cups: [
    ['new love, compassion, an emotional beginning', 'blocked or bottled-up emotions'], ['partnership, mutual attraction, unity', 'imbalance, a strained bond'],
    ['friendship, celebration, community', 'overindulgence, gossip'], ['apathy, contemplation, re-evaluation', 'new awareness, acceptance'],
    ['loss, regret, grief', 'moving on, forgiveness'], ['nostalgia, sweet memories, innocence', 'living in the past'],
    ['choices, illusions, daydreams', 'clarity, alignment'], ['walking away, seeking deeper meaning', 'fear of change, stagnation'],
    ['contentment, a wish fulfilled', 'inner dissatisfaction, excess'], ['harmony, family happiness, fulfilment', 'family strife, broken dreams'],
    ['an intuitive message, creative opportunity', 'emotional immaturity'], ['romance, charm, following the heart', 'moodiness, unrealistic expectations'],
    ['compassion, emotional security, intuition', 'codependency, feeling overwhelmed'], ['emotional balance, diplomacy, generosity', 'manipulation, volatility'],
  ],
  Swords: [
    ['clarity, breakthrough, truth', 'confusion, clouded judgement'], ['indecision, stalemate, a difficult choice', 'information overload, release'],
    ['heartbreak, sorrow, a painful truth', 'recovery, forgiveness'], ['rest, recovery, contemplation', 'burnout, restlessness'],
    ['conflict, defeat, winning at all costs', 'reconciliation, making amends'], ['transition, moving on, calmer waters', 'unfinished business, resistance'],
    ['strategy, secrecy, deception', 'coming clean, conscience'], ['restriction, feeling trapped, self-imposed limits', 'release, a new perspective'],
    ['anxiety, worry, sleepless nights', 'hope, reaching out for help'], ['a painful ending, rock bottom', 'recovery, regeneration'],
    ['curiosity, new ideas, vigilance', 'gossip, hasty words'], ['ambition, fast action, drive', 'impulsiveness, burnout'],
    ['clear boundaries, independence, honesty', 'coldness, bitterness'], ['intellect, authority, truth', 'misuse of power, manipulation'],
  ],
  Pentacles: [
    ['a new financial opportunity, prosperity', 'a missed opportunity, poor planning'], ['balance, adaptability, juggling priorities', 'overwhelm, disorganisation'],
    ['teamwork, skill, collaboration', 'poor teamwork, mediocrity'], ['saving, security, control', 'greed, loosening control'],
    ['hardship, insecurity, feeling left out', 'recovery, help arriving'], ['generosity, giving and receiving', 'debt, one-sided giving'],
    ['patience, long-term investment', 'impatience, poor returns'], ['mastery, diligence, skill-building', 'perfectionism, lack of focus'],
    ['abundance, independence, self-sufficiency', 'overwork, financial setbacks'], ['wealth, legacy, family security', 'financial loss, family disputes'],
    ['ambition, study, manifestation', 'procrastination, slow progress'], ['hard work, routine, reliability', 'boredom, laziness'],
    ['nurturing, practicality, comfort at home', 'work-home imbalance'], ['wealth, business acumen, security', 'greed, materialism'],
  ],
};

export const DECK = [
  ...MAJORS.map((m, i) => ({
    id: i, arcana: 'major', number: i, name: m.n, symbol: m.sym, astro: m.astro,
    upright: m.up, reversed: m.rev, meaning: m.meaning, love: m.love, career: m.career, advice: m.advice,
  })),
  ...Object.entries(MINOR_KEYS).flatMap(([suit, list], si) => list.map(([up, rev], ri) => {
    const s = SUITS[suit];
    const court = ri >= 10;
    return {
      id: 22 + si * 14 + ri, arcana: 'minor', suit, rank: RANKS[ri], number: ri + 1,
      name: `${RANKS[ri]} of ${suit}`, astro: `${s.element} · ${s.rashis}`, upright: up, reversed: rev,
      meaning: court
        ? `A ${RANKS[ri].toLowerCase()} of ${suit.toLowerCase()} — a person or a side of you embodying ${up.split(',')[0]} in matters of ${s.domain}.`
        : `${suit} speak of ${s.domain}. Today this card brings ${up}.`,
      love: suit === 'Cups' ? `Emotionally, expect ${up.split(',')[0]}.` : `In love, bring the energy of ${up.split(',')[0]} to your connections.`,
      career: suit === 'Pentacles' || suit === 'Wands' ? `At work and with money: ${up}.` : `At work, apply ${up.split(',')[0]} to how you think and communicate.`,
      advice: `Channel ${s.element.split(' ')[0].toLowerCase()} energy wisely: lean into ${up.split(',')[0]}.`,
    };
  })),
];

/** Deterministic daily card for a person on a local date (YYYY-MM-DD). */
export function dailyCard(personSeed, dateStr) {
  const h = crypto.createHash('sha256').update(`astaara-tarot|${dateStr}|${personSeed}`).digest();
  const card = DECK[h.readUInt32BE(0) % DECK.length];
  const isReversed = h[4] < 77; // ~30% reversed
  return { ...card, isReversed, date: dateStr };
}

/** Free users see the card and its headline; Astaara Pass unlocks the full reading. */
export function publicCard(card, premium) {
  if (premium) return { ...card, locked: false };
  const { love, career, advice, ...rest } = card;
  return { ...rest, locked: true };
}
