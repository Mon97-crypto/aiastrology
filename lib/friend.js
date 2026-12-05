// Astaara the friend: short, warm notes for people who added the app to their home screen.
// Every note is written from the person's real sky for that moment (Moon transit, tara,
// Rahu Kaal, festivals, best horas) mixed with small human check-ins, so they never feel
// like generic spam. Each person gets a different line on different days.
import crypto from 'node:crypto';

/** Local clock times (HH:MM) for each slot; a per-person jitter of up to 25 min is added. */
export const SLOTS = { morning: '07:30', midday: '12:45', evening: '18:30', night: '21:30' };
export const CADENCES = {
  gentle: ['morning', 'night'],
  friendly: ['morning', 'midday', 'evening', 'night'],
};

const pick = (arr, seed) => arr[crypto.createHash('sha256').update(seed).digest().readUInt32BE(0) % arr.length];
const hi = (lang) => lang === 'hinglish' || lang === 'hindi';

export function fmtTime(iso, tzMinutes) {
  const d = new Date(new Date(iso).getTime() + tzMinutes * 60000);
  let h = d.getUTCHours(); const m = d.getUTCMinutes();
  const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

/**
 * Compose one notification.
 * @param {string} slot morning | midday | evening | night
 * @param {object} ctx { name, lang, streak, openedToday, reading, tz, seed, now }
 * @returns {{title:string, body:string, url:string, tag:string}}
 */
export function compose(slot, { name, lang = 'english', streak = 0, openedToday = false, reading, tz = 330, seed = '', now = new Date() }) {
  const H = hi(lang);
  const n = name ? `, ${name}` : '';
  const s = (k) => `${seed}|${reading.date}|${slot}|${k}`;
  const fest = reading.festivals?.[0] || reading.panchang?.festivals?.[0];
  const score = reading.scores?.overall ?? 60;
  const aff = reading.affirmation;
  const future = (iso) => iso && new Date(iso) > now;

  if (slot === 'morning') {
    const title = pick(H
      ? [`Good morning${n} ☀️`, `Suprabhat${n} 🌸`, `Utho${n}, sitaare jaag gaye ✨`]
      : [`Good morning${n} ☀️`, `Rise and shine${n} 🌅`, `Suprabhat${n} 🌸`], s('t'));
    let body;
    if (reading.moon?.chandrashtama) {
      body = H ? 'Aaj Chandrashtama hai (Moon 8th mein) — thoda gentle rehna. Maine tumhare liye ek chhota remedy rakha hai 💛'
        : 'It\'s Chandrashtama today (the Moon is in your 8th) — go gentle. I picked a little remedy for you 💛';
    } else if (fest) {
      body = H ? `Aaj ${fest} hai ✨ Tumhara tarot card ulta pada hai, aake palto 🃏` : `Today is ${fest} ✨ Your tarot card is face-down and waiting 🃏`;
    } else if (score >= 70) {
      body = H ? `Aaj tumhare sitaare chamak rahe hain (${score}/100) ✨ Dekho luck kahan chhupa hai 🃏`
        : `Your stars look bright today (${score}/100) ✨ Come see where the luck is hiding 🃏`;
    } else if (score < 50) {
      body = H ? 'Aaj aasmaan thoda slow hai — par main hoon na 🌿 Tumhara card aur remedy ready hai.'
        : 'A slower sky today — but I\'ve got you 🌿 Your card and a little remedy are ready.';
    } else {
      body = H ? `Moon aaj tumhare ${ordinal(reading.moon?.house)} ghar mein hai. Tumhara tarot card wait kar raha hai 🃏`
        : `The Moon is in your ${ordinal(reading.moon?.house)} house today. Your tarot card is waiting to be flipped 🃏`;
    }
    return { title, body, url: '/#today', tag: 'astaara-morning' };
  }

  if (slot === 'midday') {
    const rk = reading.panchang?.rahuKaal;
    if (rk && future(rk.start) && new Date(rk.start) - now < 5 * 3600e3) {
      const when = `${fmtTime(rk.start, tz)}–${fmtTime(rk.end, tz)}`;
      return {
        title: H ? `Chhota sa heads-up${n} 🙏` : `Quick heads-up${n} 🙏`,
        body: H ? `Rahu Kaal ${when} hai. Zaroori kaam usse pehle kar lo. Aur yaad rakho: “${aff}”`
          : `Rahu Kaal is ${when} today. Send that important message before it. And remember: “${aff}”`,
        url: '/#panchang', tag: 'astaara-midday',
      };
    }
    const title = pick(H
      ? [`Psst${n}… 💌`, 'Ek chhota sa love note 💌', 'Abhi ke liye affirmation ✨']
      : [`Psst${n}… 💌`, 'A little love note 💌', 'Your affirmation for right now ✨'], s('t'));
    const body = pick(H
      ? [`“${aff}” — teen baar, dheere se bolo 🌸`, `“${aff}” Saans lo, aur maan lo ✨`]
      : [`“${aff}” — say it three times, slowly 🌸`, `“${aff}” Breathe in, and believe it ✨`], s('b'));
    return { title, body, url: '/#today', tag: 'astaara-midday' };
  }

  if (slot === 'evening') {
    const love = reading.bestTimes?.love;
    if (love && future(love.start) && new Date(love.start) - now < 3 * 3600e3 && pick([0, 1], s('love'))) {
      return {
        title: H ? 'Venus ka ghanta aa raha hai 💞' : 'Venus hour is coming 💞',
        body: H ? `${fmtTime(love.start, tz)} se Shukra hora hai — kisi pyaare ko message karne ka perfect time 😉`
          : `Venus hora starts at ${fmtTime(love.start, tz)} — the perfect time to text someone you like 😉`,
        url: '/#today', tag: 'astaara-evening',
      };
    }
    const notes = H ? [
      ['Paani piya aaj? 💧', 'Sitaare tumhe hydrate nahi kar sakte 😌 Ek glass abhi.'],
      ['Ek second ruko 🌬️', 'Kandhe neeche, jaw dheela, teen gehri saansein. Main wait kar rahi hoon.'],
      [`Tumne aaj bahut kiya${n} 🌷`, 'Jitna tum sochte ho usse zyada. Thoda khud pe proud ho jao.'],
      ['5 minute ka Sound Bath? 🎧', 'Tumhara mann ek chhota sa break deserve karta hai.'],
    ] : [
      ['Had water today? 💧', 'Your stars can\'t hydrate you 😌 One glass, right now.'],
      ['Pause for a second 🌬️', 'Shoulders down, jaw unclenched, three deep breaths. I\'ll wait.'],
      [`You did more today than you think${n} 🌷`, 'Be a little proud of yourself tonight.'],
      ['Five-minute Sound Bath? 🎧', 'Your mind deserves a tiny break.'],
    ];
    const [title, body] = pick(notes, s('e'));
    return { title, body, url: title.includes('🎧') ? '/#audio' : '/#today', tag: 'astaara-evening' };
  }

  // night
  if (!openedToday) {
    return streak >= 2 ? {
      title: H ? 'Astaara ne tumhe miss kiya 🥺' : 'Astaara missed you today 🥺',
      body: H ? `Tumhari 🔥 ${streak}-din ki streak aadhi raat ko khatam ho jayegi. Bas ek baar aa jao 🌙`
        : `Your 🔥 ${streak}-day streak ends at midnight. Come say goodnight? 🌙`,
      url: '/#today', tag: 'astaara-night',
    } : {
      title: H ? 'Astaara ne tumhe miss kiya 🥺' : 'Astaara missed you today 🥺',
      body: H ? 'Aaj ka tarot card aadhi raat ko gayab ho jayega 🃏 Ek jhalak dekh lo?'
        : 'Today\'s tarot card disappears at midnight 🃏 Want a peek before it does?',
      url: '/#today', tag: 'astaara-night',
    };
  }
  const title = pick(H ? [`Good night${n} 🌙`, `Shubh ratri${n} 🌙`] : [`Goodnight${n} 🌙`, `Sweet dreams${n} 🌙`], s('t'));
  const body = pick(H ? [
    streak >= 2 ? `Aaj bhi aaye — ${streak} din lagataar! Proud of you ✨` : 'Aaj aane ke liye thank you ✨ Kal phir milte hain.',
    'Sote waqt manifesting audio chala do — tumhara mann abhi sabse achha sunta hai 🎧',
    'Kal ka card abhi shuffle ho raha hai 🃏 Achhe se sona.',
  ] : [
    streak >= 2 ? `You showed up again — ${streak} days in a row! Proud of you ✨` : 'Thank you for showing up today ✨ See you tomorrow.',
    'Play your manifesting audio as you drift off — your mind listens best right now 🎧',
    'Tomorrow\'s card is already being shuffled 🃏 Sleep well.',
  ], s('b'));
  return { title, body, url: body.includes('🎧') ? '/#audio' : '/#today', tag: 'astaara-night' };
}

/** The first note, sent the moment someone says yes. */
export function welcome({ name, lang }) {
  const n = name ? ` ${name}` : '';
  return hi(lang)
    ? { title: `Hii${n}! Main Astaara hoon 💫`, body: 'Ab main tumhe good morning, chhote love notes aur good night bhejungi. Promise, spam nahi 🤞', url: '/#today', tag: 'astaara-welcome' }
    : { title: `Hi${n}! It's Astaara 💫`, body: 'I\'ll send you a good-morning, little love notes and a goodnight. Promise I won\'t spam 🤞', url: '/#today', tag: 'astaara-welcome' };
}

function ordinal(n) {
  if (!n) return '';
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
