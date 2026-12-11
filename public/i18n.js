// Astaara in English, हिंदी, ಕನ್ನಡ and தமிழ்.
// The app is written in English. When another language is chosen, every piece of interface
// text is swapped for its translation as it appears on screen: from the seed list below, then
// from this phone's memory, then from the server (which translates each string once for
// everyone and remembers it). Chat bubbles and anything marked translate="no" are left alone:
// Astaara answers chat in whatever language and script the person typed.

export const LANG_LIST = [
  { id: 'english', code: 'en-IN', label: 'English', short: 'EN' },
  { id: 'hindi', code: 'hi', label: 'हिंदी', short: 'हि' },
  { id: 'kannada', code: 'kn', label: 'ಕನ್ನಡ', short: 'ಕ' },
  { id: 'tamil', code: 'ta', label: 'தமிழ்', short: 'த' },
];
const KEY = 'mt.uiLang';
const FONTS = {
  kannada: 'Noto+Sans+Kannada:wght@400;500;600;700&family=Noto+Serif+Kannada:wght@500;700',
  tamil: 'Noto+Sans+Tamil:wght@400;500;600;700&family=Noto+Serif+Tamil:wght@500;700',
};

// Hand-written translations for what everyone sees first, so it is instant and never machine-made.
const SEED = {
  hindi: {
    Today: 'आज', Timing: 'मुहूर्त', People: 'अपने लोग', Gods: 'देवता', Kundli: 'कुंडली', Secret: 'रहस्य',
    '✦ Astaara Pass': '✦ Astaara पास',
    'Enter the cosmos ✦': 'ब्रह्मांड में प्रवेश करें ✦',
    'Your stars, on your side.<br>Vedic astrology that knows you by name.': 'आपके सितारे, आपके साथ।<br>वैदिक ज्योतिष जो आपको नाम से जानता है।',
    'Rooted in classical Vedic astrology': 'शास्त्रीय वैदिक ज्योतिष पर आधारित',
    'Choose your language': 'अपनी भाषा चुनें',
    'Chat in any language': 'किसी भी भाषा में बात करें',
    'Type in हिंदी, ಕನ್ನಡ, தமிழ் or English, in its own script or in English letters. Astaara replies the same way.': 'हिंदी, ಕನ್ನಡ, தமிழ் या English में लिखें, उसी लिपि में या English अक्षरों में। Astaara उसी तरह जवाब देगी।',
  },
  kannada: {
    Today: 'ಇಂದು', Timing: 'ಮುಹೂರ್ತ', People: 'ನನ್ನವರು', Gods: 'ದೇವರು', Kundli: 'ಜಾತಕ', Secret: 'ರಹಸ್ಯ',
    '✦ Astaara Pass': '✦ Astaara ಪಾಸ್',
    'Enter the cosmos ✦': 'ಬ್ರಹ್ಮಾಂಡಕ್ಕೆ ಪ್ರವೇಶಿಸಿ ✦',
    'Your stars, on your side.<br>Vedic astrology that knows you by name.': 'ನಿಮ್ಮ ನಕ್ಷತ್ರಗಳು, ನಿಮ್ಮ ಜೊತೆಗೆ.<br>ನಿಮ್ಮನ್ನು ಹೆಸರಿನಿಂದಲೇ ಬಲ್ಲ ವೈದಿಕ ಜ್ಯೋತಿಷ್ಯ.',
    'Rooted in classical Vedic astrology': 'ಶಾಸ್ತ್ರೀಯ ವೈದಿಕ ಜ್ಯೋತಿಷ್ಯದಲ್ಲಿ ಬೇರೂರಿದೆ',
    'Choose your language': 'ನಿಮ್ಮ ಭಾಷೆ ಆರಿಸಿ',
    'Chat in any language': 'ಯಾವ ಭಾಷೆಯಲ್ಲಾದರೂ ಮಾತಾಡಿ',
    'Type in हिंदी, ಕನ್ನಡ, தமிழ் or English, in its own script or in English letters. Astaara replies the same way.': 'ಕನ್ನಡ, हिंदी, தமிழ் ಅಥವಾ English ನಲ್ಲಿ ಬರೆಯಿರಿ, ಅದೇ ಲಿಪಿಯಲ್ಲಿ ಅಥವಾ English ಅಕ್ಷರಗಳಲ್ಲಿ. Astaara ಅದೇ ರೀತಿ ಉತ್ತರಿಸುತ್ತಾಳೆ.',
  },
  tamil: {
    Today: 'இன்று', Timing: 'நல்ல நேரம்', People: 'என் உறவுகள்', Gods: 'தெய்வங்கள்', Kundli: 'ஜாதகம்', Secret: 'ரகசியம்',
    '✦ Astaara Pass': '✦ Astaara பாஸ்',
    'Enter the cosmos ✦': 'பிரபஞ்சத்துக்குள் நுழையுங்கள் ✦',
    'Your stars, on your side.<br>Vedic astrology that knows you by name.': 'உங்கள் நட்சத்திரங்கள், உங்கள் பக்கம்.<br>உங்களைப் பெயர் சொல்லி அறியும் வேத ஜோதிடம்.',
    'Rooted in classical Vedic astrology': 'பாரம்பரிய வேத ஜோதிடத்தில் வேரூன்றியது',
    'Choose your language': 'உங்கள் மொழியைத் தேர்ந்தெடுங்கள்',
    'Chat in any language': 'எந்த மொழியிலும் பேசுங்கள்',
    'Type in हिंदी, ಕನ್ನಡ, தமிழ் or English, in its own script or in English letters. Astaara replies the same way.': 'தமிழ், हिंदी, ಕನ್ನಡ அல்லது English இல் எழுதுங்கள், அதன் எழுத்திலோ English எழுத்துகளிலோ. Astaara அதே போல பதில் சொல்லும்.',
  },
};

export function uiLang() {
  try { const v = localStorage.getItem(KEY); return LANG_LIST.some((l) => l.id === v) ? v : 'english'; } catch { return 'english'; }
}
export function setUiLang(id) {
  try { localStorage.setItem(KEY, id); } catch { /* private mode */ }
}
export const langInfo = (id = uiLang()) => LANG_LIST.find((l) => l.id === id) || LANG_LIST[0];

// ---------- the translator ----------
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'CANVAS', 'IFRAME', 'SVG']);
const INLINE = new Set(['B', 'I', 'EM', 'STRONG', 'SMALL', 'BR', 'SPAN', 'U', 'MARK', 'SUP', 'SUB', 'ABBR', 'Q']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
const MAX_LEN = 600;

let lang = 'english';
let memo = new Map();
const failed = new Set();
const done = new WeakMap(); // node -> the text we wrote, so our own writes are not translated again
const attrDone = new WeakMap(); // element -> { attr: written value }
const ours = new WeakSet(); // nodes created by a translated block
const waiting = new Map(); // source -> [callbacks]
let timer = 0; let inflight = 0;

/** Worth translating: real English words, and not mostly in an Indian script already. */
export function needsTranslation(text) {
  const t = text.replace(/Astaara/g, '').replace(/https?:\/\/\S+/g, '');
  if (!/[A-Za-z]{3,}/.test(t)) return false;
  const latin = (t.match(/[A-Za-z]/g) || []).length;
  const indic = (t.match(/[ऀ-෿]/g) || []).length;
  return indic < latin;
}
const norm = (s) => s.replace(/\s+/g, ' ').trim();

function persist() {
  clearTimeout(persist.t);
  persist.t = setTimeout(() => {
    const seed = SEED[lang] || {};
    const learnt = [...memo].filter(([k]) => !(k in seed)).slice(-4000);
    try { localStorage.setItem(`mt.tr.${lang}`, JSON.stringify(Object.fromEntries(learnt))); } catch { try { localStorage.removeItem(`mt.tr.${lang}`); } catch { /* full */ } }
  }, 800);
}

function request(src, cb) {
  if (failed.has(src)) return;
  if (waiting.has(src)) { waiting.get(src).push(cb); return; }
  waiting.set(src, [cb]);
  clearTimeout(timer);
  timer = setTimeout(flush, 120);
}
async function flush() {
  if (inflight >= 2) { timer = setTimeout(flush, 200); return; }
  const batch = [...waiting.keys()].filter((k) => !flush.sent.has(k)).slice(0, 40);
  if (!batch.length) return;
  batch.forEach((k) => flush.sent.add(k));
  inflight++;
  let out = [];
  try {
    const r = await fetch('/api/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang, texts: batch }) });
    out = r.ok ? (await r.json()).translations || [] : [];
  } catch { /* offline: stays in English */ }
  inflight--;
  batch.forEach((src, i) => {
    const cbs = waiting.get(src) || [];
    waiting.delete(src); flush.sent.delete(src);
    if (typeof out[i] === 'string' && out[i]) { memo.set(src, out[i]); cbs.forEach((cb) => cb(out[i])); } else failed.add(src);
  });
  persist();
  if (waiting.size) timer = setTimeout(flush, 60);
}
flush.sent = new Set();

function lookup(src, apply) {
  if (memo.has(src)) apply(memo.get(src));
  else request(src, apply);
}

function textNode(node) {
  if (ours.has(node)) return;
  const v = node.nodeValue;
  if (done.get(node) === v || !v || v.length > MAX_LEN) return;
  const src = norm(v);
  if (!needsTranslation(src)) return;
  const lead = v.match(/^\s*/)[0]; const trail = v.match(/\s*$/)[0];
  lookup(src, (tr) => {
    if (node.nodeValue !== v) return; // the app changed it meanwhile
    const next = lead + tr + trail;
    done.set(node, next); node.nodeValue = next;
  });
}

/** A short run of text with simple inline markup ("Your <b>Moon</b> is in Simha") is translated whole, for natural grammar. */
function isBlock(el) {
  if (el.childElementCount === 0 || el.textContent.length > MAX_LEN) return false;
  let text = false;
  for (const n of el.childNodes) if (n.nodeType === 3 && /[A-Za-z]{2,}/.test(n.nodeValue)) text = true;
  if (!text) return false;
  for (const d of el.querySelectorAll('*')) {
    if (!INLINE.has(d.tagName) || d.id) return false;
    for (const a of d.attributes) if (a.name !== 'class') return false;
  }
  return true;
}
function safeHtml(src, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const els = t.content.querySelectorAll('*');
  const want = document.createElement('template'); want.innerHTML = src;
  if (els.length !== want.content.querySelectorAll('*').length) return null;
  for (const d of els) {
    if (!INLINE.has(d.tagName)) return null;
    for (const a of [...d.attributes]) if (a.name !== 'class') return null;
  }
  return t.innerHTML;
}
function block(el) {
  const html = el.innerHTML;
  if (done.get(el) === html) return;
  const src = norm(html);
  if (!needsTranslation(el.textContent)) return;
  lookup(src, (tr) => {
    if (el.innerHTML !== html) return;
    const safe = safeHtml(src, tr);
    if (safe === null) { [...el.childNodes].forEach((n) => (n.nodeType === 3 ? textNode(n) : visit(n, true))); return; }
    el.innerHTML = safe;
    done.set(el, el.innerHTML);
    el.querySelectorAll('*').forEach((n) => ours.add(n));
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) ours.add(w.currentNode);
  });
}

function attrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || attrDone.get(el)?.[a] === v) continue;
    const src = norm(v);
    if (!needsTranslation(src) || src.length > MAX_LEN) continue;
    lookup(src, (tr) => {
      if (el.getAttribute(a) !== v) return;
      attrDone.set(el, { ...attrDone.get(el), [a]: tr });
      el.setAttribute(a, tr);
    });
  }
}

const skipped = (el) => !el || el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || SKIP_TAGS.has(el.tagName)
  || el.closest('[translate="no"], .bubble, [contenteditable="true"]');

function visit(el, inline = false) {
  if (ours.has(el) || skipped(el)) return;
  attrs(el);
  if (!inline && isBlock(el)) { block(el); return; }
  for (const n of el.childNodes) {
    if (n.nodeType === 3) textNode(n);
    else if (n.nodeType === 1) visit(n);
  }
}

/** Starts translating the page (and everything rendered later) into the chosen language. */
export function initI18n() {
  lang = uiLang();
  const info = langInfo(lang);
  document.documentElement.lang = info.code;
  document.documentElement.dataset.uiLang = lang;
  if (lang === 'english') return;
  if (FONTS[lang]) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = `https://fonts.googleapis.com/css2?family=${FONTS[lang]}&display=swap`;
    document.head.append(link);
  }
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(`mt.tr.${lang}`) || '{}'); } catch { /* fresh start */ }
  memo = new Map([...Object.entries(saved), ...Object.entries(SEED[lang] || {})]);
  document.title = { hindi: 'Astaara: मुफ़्त कुंडली, आज का राशिफल और वैदिक ज्योतिष', kannada: 'Astaara: ಉಚಿತ ಜಾತಕ, ದಿನ ಭವಿಷ್ಯ ಮತ್ತು ವೈದಿಕ ಜ್ಯೋತಿಷ್ಯ', tamil: 'Astaara: இலவச ஜாதகம், இன்றைய ராசிபலன், வேத ஜோதிடம்' }[lang] || document.title;
  visit(document.body);
  new MutationObserver((list) => {
    const todo = new Set();
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach((n) => todo.add(n.nodeType === 1 ? n : n.parentElement));
      else todo.add(m.type === 'attributes' ? m.target : m.target.parentElement);
    }
    for (const el of todo) {
      if (!el || !el.isConnected) continue;
      // Text added inside a short block means the block should be read again as a whole.
      const host = el.parentElement && !skipped(el.parentElement) && isBlock(el.parentElement) ? el.parentElement : el;
      visit(host);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
