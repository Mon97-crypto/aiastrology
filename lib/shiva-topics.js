// Picks the few library entries that fit what the person wrote, so Shiva is only handed what he needs.
// Keywords work in English, Hinglish and the Hindi, Kannada and Tamil scripts. Latin words match whole words;
// words in other scripts match anywhere. The library can grow without making each message cost more.
import TEACHINGS from './shiva-teachings.js';

export const TOPIC_WORDS = {
  anger: ['angry', 'anger', 'furious', 'rage', 'hate', 'hatred', 'revenge', 'cheated', 'betrayed', 'insulted', 'humiliated', 'gussa', 'gussey', 'nafrat', 'badla', 'गुस्सा', 'क्रोध', 'नफरत', 'नफ़रत', 'बदला', 'अपमान', 'ಕೋಪ', 'ದ್ವೇಷ', 'ಸೇಡು', 'ಅವಮಾನ', 'கோபம்', 'வெறுப்பு', 'பழி', 'அவமானம்'],
  grief: ['died', 'death', 'passed away', 'passed on', 'funeral', 'grief', 'mourning', 'miscarriage', 'lost my', 'no longer with us', 'maut', 'guzar gaye', 'guzar gayi', 'nidhan', 'मृत्यु', 'मौत', 'गुज़र', 'गुजर', 'निधन', 'ತೀರಿಕೊಂಡ', 'ಸಾವು', 'ನಿಧನ', 'இறந்த', 'மரணம்', 'இழந்த'],
  heartbreak: ['breakup', 'break up', 'broke up', 'left me', 'my ex', 'divorce', 'affair', 'cheating', 'unfaithful', 'heartbroken', 'chhod diya', 'dhoka', 'ब्रेकअप', 'छोड़ दिया', 'धोखा', 'तलाक', 'ಬ್ರೇಕಪ್', 'ಮೋಸ', 'ವಿಚ್ಛೇದನ', 'பிரேக்கப்', 'ஏமாற்று', 'விவாகரத்து'],
  loneliness: ['lonely', 'alone', 'nobody', 'no friends', 'isolated', 'akela', 'akeli', 'tanha', 'अकेला', 'अकेली', 'तन्हा', 'ಒಂಟಿ', 'தனிமை', 'தனியா'],
  fear: ['anxious', 'anxiety', 'panic', 'scared', 'afraid', 'fear', 'worried', 'worry', 'overthinking', 'nightmare', "can't sleep", 'cannot sleep', 'dar lagta', 'ghabrahat', 'chinta', 'neend nahi', 'डर', 'घबराहट', 'चिंता', 'ಭಯ', 'ಆತಂಕ', 'ಚಿಂತೆ', 'பயம்', 'கவலை', 'பதற்றம்'],
  failure: ['job', 'laid off', 'fired', 'exam', 'failed', 'failure', 'career', 'money', 'debt', 'loan', 'business', 'salary', 'naukri', 'paise', 'karz', 'नौकरी', 'परीक्षा', 'कर्ज', 'पैसे', 'ಕೆಲಸ', 'ಪರೀಕ್ಷೆ', 'ಸಾಲ', 'ಹಣ', 'வேலை', 'தேர்வு', 'கடன்', 'பணம்'],
  family: ['mother', 'father', 'parents', 'family', 'marriage', 'married', 'wife', 'husband', 'in-laws', 'brother', 'sister', 'son', 'daughter', 'shaadi', 'maa', 'papa', 'ghar', 'शादी', 'माँ', 'मां', 'पिता', 'परिवार', 'पति', 'पत्नी', 'ಮದುವೆ', 'ಅಮ್ಮ', 'ಅಪ್ಪ', 'ಕುಟುಂಬ', 'ಗಂಡ', 'ಹೆಂಡತಿ', 'கல்யாணம்', 'திருமணம்', 'அம்மா', 'அப்பா', 'குடும்பம்', 'கணவர்', 'மனைவி'],
  love: ['love', 'crush', 'partner', 'boyfriend', 'girlfriend', 'relationship', 'pyaar', 'pyar', 'प्यार', 'प्रेम', 'ಪ್ರೀತಿ', 'காதல்'],
  shame: ['ashamed', 'shame', 'worthless', 'useless', 'hate myself', 'not good enough', 'failure', 'sharm', 'शर्म', 'बेकार', 'ನಾಚಿಕೆ', 'வெட்கம்', 'அவமானம்'],
  communal: ['vishnu', 'greater than', 'which god', 'religion', 'hindu', 'muslim', 'community', 'caste', 'temple', 'dharm', 'jaati', 'धर्म', 'जाति', 'ಧರ್ಮ', 'ಜಾತಿ', 'மதம்', 'சாதி'],
  illness: ['cancer', 'illness', 'sick', 'hospital', 'surgery', 'dying', 'disease', 'diagnosed', 'bimari', 'बीमारी', 'कैंसर', 'ಕಾಯಿಲೆ', 'ಕ್ಯಾನ್ಸರ್', 'நோய்', 'புற்றுநோய்'],
  guilt: ['puja', 'pooja', 'ritual', 'offering', 'sin', 'guilty', 'guilt', 'karma', "god's will", 'gods will', 'punishment', 'paap', 'पूजा', 'पाप', 'ಪೂಜೆ', 'ಪಾಪ', 'பூஜை', 'பாவம்'],
  confusion: ['confused', 'confusion', 'decide', 'decision', 'choice', 'choose', 'which one', 'uljhan', 'उलझन', 'ಗೊಂದಲ', 'குழப்பம்'],
};

/** Feelings outrank the settings they happen in: a father's death is grief first, family second. */
const TOPIC_WEIGHT = { family: 0.5, love: 0.5, failure: 0.7 };

/** Entries to give Shiva when nothing in the message points to a topic. */
export const FALLBACK_IDS = ['vijnana-bhairava-breath', 'dakshinamurthy-silence', 'nataraja-dance'];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (text, w) => (/^[\x20-\x7e]+$/.test(w) ? new RegExp(`(^|[^a-z])${escape(w)}([^a-z]|$)`).test(text) : text.includes(w));

/** Which topics the text touches, with how many of their words it used. */
export function topicsIn(text) {
  const t = String(text || '').toLowerCase();
  const found = {};
  for (const [topic, words] of Object.entries(TOPIC_WORDS)) {
    const n = words.filter((w) => hasWord(t, w)).length;
    if (n) found[topic] = n;
  }
  return found;
}

/** The library entries that fit these messages (newest last), at most `max`, plus a few steady ones if too few fit. */
export function pickTeachings(messages, max = 4) {
  const found = topicsIn((Array.isArray(messages) ? messages : [messages]).join('\n'));
  const scored = TEACHINGS
    .map((e, i) => ({ e, i, score: e.topics.reduce((s, tp, k) => s + (found[tp] || 0) * (TOPIC_WEIGHT[tp] ?? 1) * (k === 0 ? 1.5 : 1), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, max)
    .map((x) => x.e);
  for (const id of FALLBACK_IDS) {
    if (scored.length >= 3) break;
    const e = TEACHINGS.find((x) => x.id === id);
    if (e && !scored.includes(e)) scored.push(e);
  }
  return scored;
}

/** The reference block handed to Shiva with each message. */
export function referenceBlock(entries) {
  return `REFERENCE ENTRIES for this message. Every story, text or sage you mention must come from these entries, told in your own words (your own stories in the first person). Respect each "Careful" line. If none of them fits, speak without a story.\n\n${entries.map((e, i) => `${i + 1}. ${e.text}`).join('\n\n')}`;
}
