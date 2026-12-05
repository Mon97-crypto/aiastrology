// Astaara client — vanilla JS, no build step.
import { initCosmos, burst, surge, yantra, portal, reveal, countUp } from './cosmos.js';
import { startTanpura, stopTanpura, tanpuraOn } from './sound.js';
import { initLux, ornaments } from './lux.js';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get(k, d = null) { try { const v = localStorage.getItem(`mt.${k}`); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`mt.${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
};

// Store builds (Google Play / App Store wrappers) open with ?src=play or ?src=ios. Store rules
// forbid outside payments inside those apps, so there the pass can only be restored, not bought.
const STORE_BUILD = (() => {
  const src = new URLSearchParams(location.search).get('src');
  if (src === 'play' || src === 'ios') store.set('storeBuild', src);
  else if (document.referrer.startsWith('android-app://') && !store.get('storeBuild')) store.set('storeBuild', 'play');
  return store.get('storeBuild');
})();

// ---------- analytics (first-party, anonymous: a random ID per device, no cookies) ----------
function deviceId() {
  let id = store.get('aid');
  if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, '0')).join(''); store.set('aid', id); }
  return id;
}
function firstSource() {
  const q = new URLSearchParams(location.search);
  const hashQ = new URLSearchParams(location.hash.split('?')[1] || '');
  let ref = '';
  try { ref = document.referrer && new URL(document.referrer).origin !== location.origin ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch { /* bad referrer */ }
  const raw = q.get('utm_source') || q.get('ref') || (hashQ.get('w') ? 'match_invite' : '') || ref || 'direct';
  return raw.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 24) || 'direct';
}
function track(e, k) {
  try {
    const body = { aid: deviceId(), e, ...(k ? { k } : {}) };
    if (!store.get('firstSeen')) { store.set('firstSeen', Date.now()); body.source = firstSource(); }
    const blob = new Blob([JSON.stringify(body)], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/e', blob)) fetch('/api/e', { method: 'POST', body: blob, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  } catch { /* never break the app for analytics */ }
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: {
      ...(opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(store.get('pass')?.token ? { 'x-astaara-pass': store.get('pass').token } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    const e = new Error(data?.error || (data === null && res.ok ? 'The server sent something that is not Astaara data.' : `Request failed (${res.status})`));
    e.status = res.status; throw e;
  }
  return data;
}

let META = null;
let profile = store.get('profile');
let lastReading = null;
let PREMIUM = false;
const isPro = () => !META?.pass?.enabled || PREMIUM;
const lockTeaser = (what) => `<div class="locked-teaser"><div class="ghost-lines"><i></i><i></i><i></i></div>
  <p><span class="lock">🔒</span> ${what}</p><button class="btn primary small" data-paywall>✦ Unlock with Astaara Pass</button></div>`;

const PLANET_ABBR = { Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke' };
const COLOUR_HEX = { Saffron: '#ff8a3d', White: '#f5f5f5', Red: '#e53935', Green: '#43a047', Yellow: '#fdd835', Black: '#222', 'Smoky grey': '#78737f', Grey: '#9e9e9e' };
const CAT_EMOJI = { 'glow-up': '✨', 'self-love': '🌸', love: '💞', confidence: '☀️', wealth: '💰', luck: '🍀', study: '📚', communication: '🗣️', fitness: '🔥', discipline: '⏳', calm: '🌊', sleep: '🌙', manifestation: '🌌', spirituality: '🕉️' };
const PLANET_GRADIENT = { Sun: '#ff8a3d,#f4c46b', Moon: '#9fb4ff,#e8ecff', Mars: '#e53935,#ff8a65', Mercury: '#26a69a,#9ccc65', Jupiter: '#f4c46b,#ffe082', Venus: '#f06292,#f8bbd0', Saturn: '#283593,#5c6bc0', Rahu: '#4a148c,#7e57c2', Ketu: '#455a64,#90a4ae' };

// ---------- time helpers (use the user's chosen place offset) ----------
const tzNow = () => profile?.place?.tz ?? 330;
function fmtTime(t, tz = tzNow()) {
  if (!t) return '—';
  const d = new Date(new Date(t).getTime() + tz * 60000);
  let h = d.getUTCHours(); const m = String(d.getUTCMinutes()).padStart(2, '0');
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${m} ${ap}`;
}
function fmtDate(t, tz = tzNow()) {
  const d = new Date(new Date(t).getTime() + tz * 60000);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
function fmtWhen(t) {
  if (!t) return '—';
  const today = fmtDate(new Date());
  return fmtDate(t) === today ? fmtTime(t) : `${fmtTime(t)}, ${fmtDate(t).replace(/ \d{4}$/, '')}`;
}
function countdown(t) {
  const ms = new Date(t) - Date.now();
  if (ms <= 0) return 'now';
  const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); const s = Math.floor((ms % 60000) / 1000);
  return h ? `${h}h ${m}m` : `${m}m ${String(s).padStart(2, '0')}s`;
}
setInterval(() => $$('[data-until]').forEach((el) => { el.textContent = countdown(el.dataset.until); }), 1000);

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 3200);
}

function requestBody(extra = {}) {
  const body = { place: profile.place, lang: profile.lang, name: profile.name, ...extra };
  if (profile.mode === 'birth') body.birth = profile.birth;
  else { body.moonSign = profile.moonSign; if (profile.nakshatra !== '' && profile.nakshatra != null) body.nakshatra = profile.nakshatra; }
  return body;
}

// ---------- streak ----------
function updateStreak() {
  const today = fmtDate(new Date());
  const yesterday = fmtDate(new Date(Date.now() - 86400000));
  const s = store.get('streak', { last: null, count: 0, best: 0 });
  if (s.last !== today) {
    const dayBefore = fmtDate(new Date(Date.now() - 2 * 86400000));
    const week = Math.floor(Date.now() / (7 * 86400000));
    const saved = s.last === dayBefore && isInstalled() && store.get('saverWeek') !== week;
    if (saved) { store.set('saverWeek', week); track('streak_saved'); setTimeout(() => toast(`🔥 Your streak saver kept your ${s.count + 1}-day streak alive`), 1200); }
    s.count = s.last === yesterday || saved ? s.count + 1 : 1;
    s.best = Math.max(s.best, s.count);
    s.last = today;
    store.set('streak', s);
    const milestones = { 3: 'Trishul streak — 3 days aligned!', 7: 'A full Vaara cycle — 7 days!', 27: 'All 27 Nakshatras visited!', 108: '108 days — your mala is complete 📿' };
    if (milestones[s.count]) setTimeout(() => toast(`🔥 ${milestones[s.count]}`), 900);
  }
  const el = $('#streak');
  el.hidden = false;
  el.textContent = `🔥 ${s.count}`;
  el.title = `${s.count}-day streak (best ${s.best})`;
}

// ---------- router ----------
const VIEWS = ['today', 'match', 'kundli', 'panchang', 'audio', 'ask', 'studio'];
let currentView = null;
function route() {
  const raw = location.hash.slice(1).split('?')[0];
  const name = VIEWS.includes(raw) ? raw : 'today';
  if (currentView && currentView !== name) surge();
  currentView = name;
  $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
  $$('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === name));
  window.scrollTo({ top: 0 });
  if (!profile && !['studio', 'audio', 'match'].includes(name)) { openOnboarding(); return; }
  ({ today: renderToday, match: renderMatch, kundli: renderKundli, panchang: renderPanchang, audio: renderAudio, ask: renderAsk, studio: renderStudio })[name]();
}

// ---------- onboarding ----------
function fillSelects() {
  const f = $('#onboardForm');
  const cityOpts = META.cities.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join('');
  f.elements.birthCity.innerHTML = cityOpts;
  f.elements.city.innerHTML = cityOpts;
  f.elements.moonSign.innerHTML = META.rashis.map((r, i) => `<option value="${i}">${r.symbol}\uFE0E ${r.name} (${r.english})</option>`).join('');
  f.elements.nakshatra.innerHTML = '<option value="">I don\'t know</option>' + META.nakshatras.map((n, i) => `<option value="${i}">${n.name}</option>`).join('');
}

function setMode(mode) {
  $$('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  $$('[data-mode-panel]').forEach((p) => { p.hidden = p.dataset.modePanel !== mode; });
  $('#onboardForm').dataset.mode = mode;
}

function openOnboarding() {
  const f = $('#onboardForm');
  setMode(profile?.mode || 'birth');
  if (profile) {
    f.elements.name.value = profile.name || '';
    f.elements.lang.value = profile.lang || 'english';
    f.elements.city.value = profile.place?.cityIndex ?? 0;
    if (profile.birth) {
      f.elements.date.value = profile.birth.date; f.elements.time.value = profile.birth.time; f.elements.timeUnknown.checked = !profile.birth.timeKnown;
      f.elements.birthCity.value = profile.birth.cityIndex ?? 0;
    }
    if (profile.mode === 'rashi') { f.elements.moonSign.value = profile.moonSign; f.elements.nakshatra.value = profile.nakshatra ?? ''; }
  }
  const notesOk = META.push?.enabled && pushSupported() && isInstalled();
  $('#notesField').hidden = !notesOk;
  if (notesOk) { const n = store.get('notes'); f.elements.notes.value = n?.on && Notification.permission === 'granted' ? n.cadence : 'off'; }
  $('#onboardError').hidden = true;
  $('#onboard').showModal();
}

function saveOnboarding(e) {
  e.preventDefault();
  const f = e.target;
  const mode = f.dataset.mode || 'birth';
  const err = $('#onboardError');
  const city = META.cities[f.elements.city.value];
  const next = {
    mode, name: f.elements.name.value.trim(), lang: f.elements.lang.value,
    place: { lat: city.lat, lon: city.lon, tz: 330, name: city.name, cityIndex: Number(f.elements.city.value) },
  };
  if (!/^(Dubai|London|New York|Singapore|Toronto|Kathmandu)$/.test(city.name)) next.place.tz = 330;
  else next.place.tz = { Dubai: 240, London: 0, 'New York': -300, Singapore: 480, Toronto: -300, Kathmandu: 345 }[city.name];
  if (mode === 'birth') {
    if (!f.elements.date.value) { err.textContent = 'Please enter your date of birth.'; err.hidden = false; return; }
    const bc = META.cities[f.elements.birthCity.value];
    const lat = parseFloat(f.elements.lat.value); const lon = parseFloat(f.elements.lon.value);
    const custom = Number.isFinite(lat) && Number.isFinite(lon);
    next.birth = {
      date: f.elements.date.value, time: f.elements.time.value || '12:00', timeKnown: !f.elements.timeUnknown.checked,
      lat: custom ? lat : bc.lat, lon: custom ? lon : bc.lon, tz: Number(f.elements.tz.value), cityIndex: Number(f.elements.birthCity.value),
    };
  } else {
    next.moonSign = Number(f.elements.moonSign.value);
    next.nakshatra = f.elements.nakshatra.value === '' ? '' : Number(f.elements.nakshatra.value);
  }
  if (!$('#notesField').hidden) {
    // Runs inside the tap on "Reveal my day", so the permission prompt is allowed.
    const want = f.elements.notes.value; const prev = store.get('notes');
    if (want === 'off' && prev?.on) disableNotes();
    else if (want !== 'off' && (!prev?.on || prev.cadence !== want || Notification.permission !== 'granted')) {
      enableNotes(want, !prev?.on).then((ok) => toast(ok ? 'Astaara will send you little notes 💌' : 'Allow notifications for Astaara in your phone settings first')).catch(() => {});
    }
  }
  track('onboard_done', mode);
  profile = next;
  store.set('profile', profile);
  $('#onboard').close();
  lastReading = null;
  if (!location.hash || location.hash === '#today') route(); else location.hash = '#today';
}

// ---------- ASTAARA THE FRIEND (notes for people who add the app to their home screen) ----------
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; refreshFriendCard(); syncInstallBar(); });
addEventListener('appinstalled', () => { installPrompt = null; track('install_click', 'installed'); refreshFriendCard(); syncInstallBar(); });

function keyBytes(b64) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

function friendPayload(extra = {}) {
  const natal = lastReading?.reading?.natal || {};
  const nak = natal.nakshatra ?? (profile?.nakshatra === '' ? null : profile?.nakshatra);
  return {
    name: profile?.name, lang: profile?.lang, place: profile?.place,
    moonSign: natal.moonSign ?? profile?.moonSign, nakshatra: nak,
    streak: store.get('streak', { count: 0 }).count, cadence: store.get('notes')?.cadence, ...extra,
  };
}

async function pushSubscription() {
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription())
    || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(META.push.key) });
}

/** Must be called straight from a tap: the permission prompt needs a user gesture. */
async function enableNotes(cadence = 'friendly', welcome = true) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return false;
  const sub = await pushSubscription();
  store.set('notes', { on: true, cadence });
  track('notes_on', cadence);
  await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON(), ...friendPayload({ cadence }), welcome } });
  return true;
}

async function disableNotes() {
  track('notes_off');
  store.set('notes', { on: false, cadence: 'off' });
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
  } catch { /* already gone */ }
}

/** On every open, tell Astaara you came by (streak, city, sign) so tonight's note fits your day. */
async function syncNotes() {
  if (!META.push?.enabled || !pushSupported() || !store.get('notes')?.on || Notification.permission !== 'granted') return;
  try {
    const sub = await pushSubscription();
    await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON(), ...friendPayload() } });
  } catch { /* offline: try next time */ }
}

function friendCard() {
  if (!META.push?.enabled || (store.get('friendSnooze') || 0) > Date.now()) return '';
  const notes = store.get('notes');
  if (isInstalled()) {
    if (!pushSupported() || notes?.on || notes?.cadence === 'off' || Notification.permission === 'denied') return '';
    return `<div class="card friend glow" id="friendCard">
      <div class="friend-orb" aria-hidden="true">💌</div>
      <div class="eyebrow">Astaara wants to be your friend</div>
      <h3>Can I send you little notes? 🥺</h3>
      <p>A good-morning with your stars, a love note at lunch, a tiny check-in in the evening and a goodnight. Never spam.</p>
      <div class="btn-row"><button class="btn primary" id="friendYes">Yes, send me love notes 💫</button><button class="btn small" id="friendLater">Maybe later</button></div>
      <p class="small muted">To write them, Astaara keeps your first name, city, Moon sign and streak on our server. Change or stop them any time in ☸.</p>
    </div>`;
  }
  if (!pushSupported() && !isIOS()) return '';
  const how = isIOS()
    ? 'Open this page in <b>Safari</b>, tap <b>Share</b> <span class="kbd">⬆︎</span> and choose <b>Add to Home Screen</b> ➕'
    : 'Tap your browser menu <span class="kbd">⋮</span> and choose <b>Add to Home screen</b> or <b>Install app</b>';
  if (inAppBrowser()) return `<div class="card friend" id="friendCard"><div class="friend-orb" aria-hidden="true">📲</div><div class="eyebrow">Make Astaara your friend</div><h3>Add me to your Home Screen 💫</h3><p>…and I'll send you cute good-mornings, affirmations and goodnights.</p><div class="btn-row" style="justify-content:center"><button class="btn primary" data-install>Show me how</button><button class="btn small" id="friendLater">Not now</button></div></div>`;
  return `<div class="card friend" id="friendCard">
    <div class="friend-orb" aria-hidden="true">📲</div>
    <div class="eyebrow">Make Astaara your friend</div>
    <h3>Add me to your Home Screen 💫</h3>
    <p>…and I'll send you cute good-mornings, affirmations and goodnights, written from your own stars.</p>
    ${installPrompt ? '<div class="btn-row"><button class="btn primary" id="friendInstall">Add Astaara to Home Screen</button><button class="btn small" id="friendLater">Not now</button></div>'
      : `<p class="friend-steps">${how}</p><button class="btn small" id="friendLater">Not now</button>`}
  </div>`;
}

function wireFriend() {
  const card = $('#friendCard');
  if (!card) return;
  $('#friendLater', card)?.addEventListener('click', () => { store.set('friendSnooze', Date.now() + 3 * 86400000); card.remove(); });
  $('#friendInstall', card)?.addEventListener('click', async () => {
    track('install_click');
    installPrompt?.prompt();
    const choice = await installPrompt?.userChoice.catch(() => null);
    installPrompt = null;
    if (choice?.outcome === 'accepted') card.innerHTML = '<div class="friend-orb">🌙</div><h3>Yay! Open me from your Home Screen</h3><p>Then I can say good morning tomorrow 💌</p>';
    else refreshFriendCard();
  });
  $('#friendYes', card)?.addEventListener('click', (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    enableNotes('friendly').then((ok) => {
      if (ok) {
        const rr = btn.getBoundingClientRect(); burst(rr.left + rr.width / 2, rr.top + rr.height / 2, { count: 70, power: 6 });
        card.innerHTML = '<div class="friend-orb">💫</div><h3>We\'re friends now 🥹</h3><p>Check your notifications — I just said hi. See you tomorrow morning ☀️</p>';
      } else {
        store.set('notes', { on: false, cadence: 'off' });
        card.innerHTML = '<p class="muted">No worries 💛 If you change your mind, turn notes on in ☸ settings (and allow notifications for Astaara in your phone\'s Settings).</p>';
      }
    }).catch((err) => { btn.disabled = false; toast(err.message || 'Could not turn on notes'); });
  });
}

function refreshFriendCard() {
  const card = $('#friendCard');
  if (!card || !META) return;
  const html = friendCard();
  if (!html) { card.remove(); return; }
  card.outerHTML = html;
  wireFriend();
}

// ---------- INSTALL: Astaara lives on the home screen ----------
// Installed people get notes and a weekly streak saver, and they come back far more often,
// so the browser experience keeps (kindly) asking: a slim bar above the tabs, plus a full
// sheet after the first tarot flip and then at most once a day.
const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|Twitter|LinkedInApp|GSA\/|; wv\)/i.test(navigator.userAgent);
const isAndroid = () => /android/i.test(navigator.userAgent);
const installPlatform = () => (inAppBrowser() ? 'inapp' : isIOS() ? 'ios' : installPrompt ? 'prompt' : isAndroid() ? 'android' : 'desktop');

function installSteps() {
  const p = installPlatform();
  if (p === 'inapp') {
    const android = isAndroid();
    return `<div class="ins-warn">⚠️ You're inside ${/Instagram/i.test(navigator.userAgent) ? 'Instagram' : 'an app'}'s browser, which can't add apps to your Home Screen.</div>
      <ol class="ins-steps">
        <li>${android ? 'Tap <b>Open in Chrome</b> below' : 'Tap <b>•••</b> (top right) → <b>Open in external browser</b> / <b>Open in Safari</b>'}</li>
        <li>Then add Astaara to your Home Screen from there</li>
      </ol>
      <div class="btn-row ins-actions">${android ? `<a class="btn primary" id="insChrome" href="intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.origin)};end">Open in Chrome</a>` : ''}
        <button class="btn" id="insCopy">Copy link</button></div>`;
  }
  if (p === 'ios') {
    return `<ol class="ins-steps">
        <li>Tap the <b>Share</b> button <span class="kbd">⬆︎</span> ${/CriOS/.test(navigator.userAgent) ? 'next to the address bar' : 'at the bottom of Safari'}</li>
        <li>Scroll and tap <b>Add to Home Screen</b> <span class="kbd">➕</span></li>
        <li>Tap <b>Add</b>, then open Astaara from your Home Screen ✨</li>
      </ol>
      ${/CriOS/.test(navigator.userAgent) ? '' : '<div class="ins-arrow" aria-hidden="true">⬇︎</div>'}`;
  }
  if (p === 'prompt') return '<div class="btn-row ins-actions"><button class="btn primary" id="insNow">Add Astaara to Home Screen</button></div>';
  if (p === 'android') {
    return `<ol class="ins-steps"><li>Tap your browser menu <span class="kbd">⋮</span></li><li>Tap <b>Add to Home screen</b> or <b>Install app</b></li><li>Open Astaara from your Home Screen ✨</li></ol>`;
  }
  return '<p class="muted">Open this page on your phone, or click the install icon in your browser\'s address bar.</p>';
}

function openInstallSheet(reason = 'auto') {
  if (isInstalled() || !META) return;
  const dlg = $('#installSheet');
  if (dlg.open) return;
  dlg.innerHTML = `
    <div class="ins-head">
      <div class="ins-icon"><img src="/icons/icon-192.png" alt="" width="84" height="84"></div>
      <p class="eyebrow">One tap, and Astaara is yours</p>
      <h2 class="shimmer">Keep Astaara on your Home Screen</h2>
    </div>
    <ul class="ins-perks">
      <li><span>💌</span><div><b>Little notes from Astaara</b><small>Good morning with your stars, a love note at lunch, a goodnight</small></div></li>
      <li><span>🔥</span><div><b>A weekly streak saver</b><small>Miss a day? Your streak survives, once a week</small></div></li>
      <li><span>⚡</span><div><b>Opens instantly, full-screen</b><small>No browser bars. Just you and your sky</small></div></li>
    </ul>
    ${installSteps()}
    <div class="btn-row" style="justify-content:center;margin-top:10px"><button class="btn small" id="insLater">Not now</button></div>`;
  store.set('installAsked', fmtDate(new Date()));
  track('install_sheet', installPlatform());
  $('#insLater').onclick = () => dlg.close();
  $('#insNow')?.addEventListener('click', promptInstall);
  $('#insCopy')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.origin); toast('Link copied — paste it in Chrome or Safari ✨'); } catch { toast(location.origin); }
  });
  $('#insChrome')?.addEventListener('click', () => track('install_click', 'chrome'));
  dlg.showModal();
}

async function promptInstall() {
  if (!installPrompt) { openInstallSheet('button'); return; }
  track('install_click', 'prompt');
  installPrompt.prompt();
  const choice = await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  $('#installSheet').close?.();
  if (choice?.outcome === 'accepted') toast('Yay! Open Astaara from your Home Screen 💫');
  syncInstallBar();
}

/** The slim bar above the tabs. Closing it hides it only until the next visit. */
function syncInstallBar() {
  const bar = $('#installBar');
  const show = META && !isInstalled() && !sessionStorage.getItem('installBarClosed') && installPlatform() !== 'desktop';
  bar.hidden = !show;
  document.body.classList.toggle('has-install-bar', show);
}

/** Ask at good moments: after the first tarot flip, and then at most once a day. */
function maybeAskInstall(moment) {
  if (isInstalled() || installPlatform() === 'desktop') return;
  if (store.get('installAsked') === fmtDate(new Date())) return;
  if (moment === 'tarot' || (moment === 'open' && store.get('installAsked'))) setTimeout(() => openInstallSheet(moment), moment === 'tarot' ? 2600 : 1500);
}

// ---------- TODAY ----------
const JHAROKHA = `<svg viewBox="0 -34 400 674" aria-hidden="true" focusable="false"><defs><linearGradient id="jhFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b464"/><stop offset=".62" stop-color="#d9b464" stop-opacity=".65"/><stop offset="1" stop-color="#d9b464" stop-opacity="0"/></linearGradient></defs><path class="jh-glass" d="M18.0,640 V244.0 A43.6,43.6 0 0 1 25.3,174.0 A37.5,37.5 0 0 1 47.1,117.6 A34.8,34.8 0 0 1 83.5,74.8 A36.4,36.4 0 0 1 134.5,45.6 A41.8,41.8 0 0 1 200.0,30.0 A41.8,41.8 0 0 1 265.5,45.6 A36.4,36.4 0 0 1 316.5,74.8 A34.8,34.8 0 0 1 352.9,117.6 A37.5,37.5 0 0 1 374.7,174.0 A43.6,43.6 0 0 1 382.0,244.0 V640"/><path class="jh-line" stroke="url(#jhFade)" d="M6.0,640 V236.0 Q6.0,34.0 200.0,6.0 Q394.0,34.0 394.0,236.0 V640"/><path class="jh-line" stroke="url(#jhFade)" d="M18.0,640 V244.0 A43.6,43.6 0 0 1 25.3,174.0 A37.5,37.5 0 0 1 47.1,117.6 A34.8,34.8 0 0 1 83.5,74.8 A36.4,36.4 0 0 1 134.5,45.6 A41.8,41.8 0 0 1 200.0,30.0 A41.8,41.8 0 0 1 265.5,45.6 A36.4,36.4 0 0 1 316.5,74.8 A34.8,34.8 0 0 1 352.9,117.6 A37.5,37.5 0 0 1 374.7,174.0 A43.6,43.6 0 0 1 382.0,244.0 V640"/><path class="jh-inner" stroke="url(#jhFade)" d="M11.0,640 V240.0 Q11.0,42.0 200.0,16.0 Q389.0,42.0 389.0,240.0 V640"/><path class="jh-finial" d="M200,-30 c-7,10 -9,18 0,26 c9,-8 7,-16 0,-26Z M196,-2 h8 v6 h-8Z"/><path class="mirror" style="--d:2.93s" d="M7.3,199.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.83s" d="M392.7,199.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.76s" d="M11.4,169.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.66s" d="M388.6,169.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.59s" d="M18.1,141.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.49s" d="M381.9,141.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.42s" d="M27.6,116.7 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.32s" d="M372.4,116.7 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.25s" d="M39.7,93.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.15s" d="M360.3,93.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.08s" d="M54.5,73.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.98s" d="M345.5,73.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.91s" d="M72.0,55.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.81s" d="M328.0,55.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.74s" d="M92.2,40.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.64s" d="M307.8,40.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.57s" d="M115.1,26.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.47s" d="M284.9,26.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.40s" d="M140.7,16.2 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.30s" d="M259.3,16.2 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.23s" d="M169.0,7.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.13s" d="M231.0,7.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.36s" d="M6.0,266.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.63s" d="M394.0,266.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.61s" d="M6.0,312.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.87s" d="M394.0,312.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.85s" d="M6.0,358.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.11s" d="M394.0,358.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.09s" d="M6.0,404.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.36s" d="M394.0,404.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.34s" d="M6.0,450.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.60s" d="M394.0,450.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.58s" d="M6.0,496.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.84s" d="M394.0,496.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.82s" d="M6.0,542.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.09s" d="M394.0,542.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.07s" d="M6.0,588.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.33s" d="M394.0,588.0 l3,4 -3,4 -3,-4Z"/></svg>`;
const GLYPH = { Sun: '☉', Moon: '☽', Mars: '♂', Mercury: '☿', Jupiter: '♃', Venus: '♀', Saturn: '♄', Rahu: '☊', Ketu: '☋' };
const PCOL = { Sun: '#ffb347', Moon: '#e8ecff', Mars: '#ff6b6b', Mercury: '#7ee0b5', Jupiter: '#ffe082', Venus: '#ffb3d1', Saturn: '#8fa8ff', Rahu: '#b388ff', Ketu: '#b0bec5' };
const ORBIT = { Moon: 116, Sun: 104, Mercury: 93, Venus: 82, Mars: 71, Jupiter: 60, Saturn: 49, Rahu: 38, Ketu: 38 };

/** Live orrery: the sidereal zodiac with each graha at its true longitude right now. */
function skyWheel(gochara, moonSign) {
  const c = 170;
  const pt = (lon, r) => { const a = (lon * Math.PI) / 180; return [c - r * Math.cos(a), c + r * Math.sin(a)]; };
  const seg = META.rashis.map((r, i) => {
    const [x1, y1] = pt(i * 30, 128); const [x2, y2] = pt(i * 30, 162);
    const [gx, gy] = pt(i * 30 + 15, 145);
    const mine = i === moonSign;
    const [a1x, a1y] = pt(i * 30, 162); const [a2x, a2y] = pt(i * 30 + 30, 162);
    const [b1x, b1y] = pt(i * 30 + 30, 128); const [b2x, b2y] = pt(i * 30, 128);
    return `${mine ? `<path class="my-sign" d="M${a1x},${a1y} A162,162 0 0 0 ${a2x},${a2y} L${b1x},${b1y} A128,128 0 0 1 ${b2x},${b2y} Z"/>` : ''}
      <line class="z-div" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
      <text class="z-glyph ${mine ? 'mine' : ''}" x="${gx}" y="${gy}" text-anchor="middle" dominant-baseline="central">${r.symbol}\uFE0E</text>`;
  }).join('');
  const orbits = [...new Set(Object.values(ORBIT))].map((r) => `<circle class="orbit" cx="${c}" cy="${c}" r="${r}"/>`).join('');
  const planets = Object.entries(gochara).map(([name, g], i) => {
    const [x, y] = pt(g.longitude, ORBIT[name]);
    return `<g class="planet" style="--i:${i}"><title>${name} in ${g.sign}</title>
      <circle cx="${x}" cy="${y}" r="${name === 'Sun' || name === 'Moon' ? 7 : 5}" fill="${PCOL[name]}" class="pglow"/>
      <text x="${x}" y="${y - 11}" text-anchor="middle" class="pglyph" fill="${PCOL[name]}">${GLYPH[name]}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 340 340" role="img" aria-label="The sidereal sky right now with all nine grahas">
    <defs><radialGradient id="core"><stop offset="0" stop-color="#f6ecd2" stop-opacity=".9"/><stop offset=".35" stop-color="#b08a3e" stop-opacity=".35"/><stop offset="1" stop-color="#1a2b5e" stop-opacity="0"/></radialGradient></defs>
    <g class="wheel-spin">
      <circle class="z-ring" cx="${c}" cy="${c}" r="162"/><circle class="z-ring" cx="${c}" cy="${c}" r="128"/>
      <circle class="z-ticks" cx="${c}" cy="${c}" r="166"/>
      ${seg}${orbits}${planets}
    </g>
    <circle cx="${c}" cy="${c}" r="34" fill="url(#core)" class="core"/>
  </svg>`;
}

function ring(score) {
  const r = 64; const c = 2 * Math.PI * r;
  return `<div class="ring"><svg width="150" height="150" viewBox="0 0 150 150">
    <defs><radialGradient id="rubyG" cx=".35" cy=".3"><stop offset="0" stop-color="#ffb3a6"/><stop offset=".5" stop-color="#b3192f"/><stop offset="1" stop-color="#4a0612"/></radialGradient><linearGradient id="rg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#7a5418"/><stop offset=".45" stop-color="#f6e2a6"/><stop offset=".7" stop-color="#c9993f"/><stop offset="1" stop-color="#f2d58c"/></linearGradient></defs>
    <circle cx="75" cy="75" r="${r}" stroke="rgba(255,255,255,.08)" stroke-width="12" fill="none"/>
    <circle cx="75" cy="75" r="${r}" stroke="url(#rg)" stroke-width="12" fill="none" stroke-linecap="round"
      class="arc" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-target="${c * (1 - score / 100)}"/>
    <circle class="track-in" cx="75" cy="75" r="54"/>
    <g class="gem-orbit" data-rot="${score * 3.6}"><circle class="gem" cx="139" cy="75" r="7" fill="url(#rubyG)" stroke="#f2d58c" stroke-width="1.2"/></g></svg>
    <div class="val"><div><b id="scoreNum">0</b><small>Cosmic score</small></div></div></div>`;
}

function ruleNarrative(r) {
  const parts = [`<p>The Moon moves through your <b>${ordinal(r.moon.house)} house</b> from ${r.moonSign.name}. ${esc(r.moon.text)}</p>`];
  if (r.tara) parts.push(`<p>Today's star is <b>${r.tara.name} tara</b> for you — ${esc(r.tara.meaning)}</p>`);
  parts.push(`<p>Your strongest ally in the sky is <b>${r.lucky.planet}</b>; ${r.remedy.planet} needs a little support — see the remedy below.</p>`);
  return parts.join('');
}

function paragraphs(text) { return text.split(/\n{2,}|\n/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join(''); }
function ordinal(n) { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

async function renderToday() {
  const view = $('#view-today');
  updateStreak();
  if (lastReading && lastReading.day !== fmtDate(new Date())) lastReading = null;
  if (!lastReading) {
    view.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    try {
      const { reading, premium } = await api('/api/today', { method: 'POST', body: requestBody() });
      PREMIUM = premium; updatePassBadge();
      lastReading = { reading, narrative: null, day: fmtDate(new Date()) };
      syncNotes();
    } catch (e) {
      view.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button></div>`;
      return;
    }
  }
  drawToday();
  if (META.aiEnabled && isPro() && !lastReading.narrative && !lastReading.aiTried) {
    lastReading.aiTried = true;
    api('/api/today', { method: 'POST', body: requestBody({ ai: true }) })
      .then(({ narrative }) => { if (narrative) { lastReading.narrative = narrative; const n = $('#narrative'); if (n) { n.innerHTML = paragraphs(narrative); $('#narrativeTag').textContent = 'Astaara says'; } } })
      .catch(() => {});
  }
}

function drawToday() {
  const r = lastReading.reading;
  const p = r.panchang;
  const now = Date.now();
  const area = { love: 'Love', career: 'Career', money: 'Money', health: 'Health', mind: 'Mind' };
  const colourHex = COLOUR_HEX[r.lucky.colour] || '#f4c46b';
  const powerHex = COLOUR_HEX[r.lucky.powerColour] || '#f4c46b';
  const goalLabel = { love: 'Love & dates', career: 'Work & bosses', money: 'Money moves', study: 'Study', fitness: 'Workout' };
  const japa = store.get('japa', { today: fmtDate(new Date()), count: 0, total: 0 });
  if (japa.today !== fmtDate(new Date())) { japa.today = fmtDate(new Date()); japa.count = 0; }
  store.set('japa', japa);
  const s = r.season;

  $('#view-today').innerHTML = `
  <div class="hero sky-hero">
    <div class="jharokha">${JHAROKHA}</div>
    ${ornaments()}
    <div class="sky-wheel">${skyWheel(r.gochara, META.rashis.findIndex((x) => x.name === r.moonSign.name))}</div>
    <p class="sky-caption">The sky above you, right now · <span class="muted">your Rashi glows</span></p>
    <div class="date">${p.vara.name} · ${p.tithi.paksha} ${p.tithi.name} · ${fmtDate(new Date())}</div>
    <h1 class="shimmer">${profile.name ? `Namaste, ${esc(profile.name)}` : 'Namaste'}</h1>
    <p class="muted">${r.moonSign.symbol}\uFE0E ${r.moonSign.name} Rashi${profile.mode === 'birth' || profile.nakshatra !== '' ? '' : ' · add your Nakshatra for sharper readings'}</p>
  </div>

  <div class="card glow">
    <div class="eyebrow">Today's energy</div>
    <h2>${esc(r.headline)}</h2>
    <div class="score-wrap">${ring(r.scores.overall)}
      <div class="bars">${Object.entries(area).map(([k, l]) => `<div class="bar"><span>${l}</span><div class="track"><div class="fill" style="width:0" data-w="${r.scores[k]}"></div></div><b>${r.scores[k]}</b></div>`).join('')}</div>
    </div>
  </div>

  <div class="card">
    <div class="eyebrow" id="narrativeTag">${lastReading.narrative ? 'Astaara says' : META.aiEnabled ? 'Reading the sky…' : 'Your reading'}</div>
    <div class="narrative" id="narrative">${lastReading.narrative ? paragraphs(lastReading.narrative) : ruleNarrative(r)}</div>
    ${META.aiEnabled && !isPro() ? lockTeaser(`Astaara's personal reading in ${profile.lang === 'hindi' ? 'हिंदी' : profile.lang === 'hinglish' ? 'Hinglish' : 'English'}, written for your chart`) : ''}
  </div>

  ${tarotSection(r.tarot)}

  ${friendCard()}

  <a class="card match-teaser" href="#match"><svg class="mt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/></svg><div><b>Check your match</b><small>Your Guna Milan with your crush, partner or bestie, out of 36</small></div></a>

  ${r.festivals.length ? `<div class="card"><h3>Special today</h3><ul class="list">${r.festivals.map((f) => `<li data-icon="✦">${esc(f)}</li>`).join('')}</ul></div>` : ''}

  <div class="grid2">
    <div class="card">
      <div class="eyebrow">Chandra Gochara</div>
      <h3>Moon in your ${ordinal(r.moon.house)}</h3>
      <p>${esc(r.moon.text)}</p>
      <p class="small muted">Moon enters ${nextSign(p.moonSign.name)} in <span class="countdown" data-until="${p.moonSign.end}">${countdown(p.moonSign.end)}</span></p>
      ${r.moon.chandrashtama ? '<span class="pill bad">Chandrashtama day</span>' : ''}
    </div>
    <div class="card">
      <div class="eyebrow">Tarabala</div>
      ${r.tara ? `<h3>${r.tara.name} tara</h3><p>${esc(r.tara.meaning)}</p>
        <span class="pill ${r.tara.effect.includes('good') ? 'good' : r.tara.effect === 'mixed' ? 'gold' : 'bad'}">${r.tara.effect}</span>`
        : '<h3>Unknown birth star</h3><p class="muted">Add your Nakshatra (or birth details) to unlock Tarabala — the daily star compatibility used by Indian astrologers.</p>'}
      <p class="small muted">Today's Nakshatra: <b>${p.nakshatra.name}</b> until ${fmtWhen(p.nakshatra.end)}</p>
    </div>
  </div>

  <div class="card">
    <div class="eyebrow">Lucky for you</div>
    <div class="grid3">
      <div class="lucky"><div class="k">Colour</div><div class="v"><span class="swatch" style="background:${colourHex}"></span>${r.lucky.colour}</div></div>
      <div class="lucky"><div class="k">Power colour</div><div class="v"><span class="swatch" style="background:${powerHex}"></span>${r.lucky.powerColour}</div></div>
      <div class="lucky"><div class="k">Number</div><div class="v">${r.lucky.number}</div></div>
      <div class="lucky"><div class="k">Ally planet</div><div class="v">${r.lucky.planet}</div></div>
      <div class="lucky"><div class="k">Avoid going</div><div class="v">${p.dishaShool}</div></div>
      <div class="lucky"><div class="k">Rashi gem</div><div class="v small">${esc(r.lucky.gem.split(' (')[0])}</div></div>
    </div>
  </div>

  <div class="card">
    <h3>Your timings today</h3>
    <div class="timewin now"><span>Right now: <b>${p.currentHora.lord} hora</b> — ${esc(p.currentHora.use)}</span><span class="countdown" data-until="${p.currentHora.end}">${countdown(p.currentHora.end)}</span></div>
    ${Object.entries(r.bestTimes).map(([g, w]) => `<div class="timewin"><span>${goalLabel[g]}</span><span>${fmtTime(w.start)} – ${fmtTime(w.end)}</span></div>`).join('')}
    <div class="timewin"><span>✨ Abhijit Muhurta${p.abhijit.avoid ? ' (skip on Wednesday)' : ''}</span><span>${fmtTime(p.abhijit.start)} – ${fmtTime(p.abhijit.end)}</span></div>
    <div class="timewin avoid"><span>⛔ Rahu Kaal</span><span>${fmtTime(p.rahuKaal.start)} – ${fmtTime(p.rahuKaal.end)}</span></div>
    <div class="timewin avoid"><span>⚠️ Yamaganda</span><span>${fmtTime(p.yamaganda.start)} – ${fmtTime(p.yamaganda.end)}</span></div>
  </div>

  <div class="grid2">
    <div class="card"><h3>Do</h3><ul class="list">${r.dos.map((d) => `<li data-icon="✓">${esc(d)}</li>`).join('')}</ul></div>
    <div class="card"><h3>Avoid</h3><ul class="list">${r.donts.map((d) => `<li data-icon="✕">${esc(d)}</li>`).join('')}</ul></div>
  </div>

  <div class="card">
    <div class="eyebrow">Upaya · Remedy for ${r.remedy.planet}</div>
    <p>${esc(r.remedy.remedy)} Charity: ${esc(r.remedy.charity)}.</p>
    <div class="mantra">${esc(r.remedy.mantra)}</div>
    <div class="japa">
      <button class="japa-btn" id="japaBtn" aria-label="Count one mantra">${japa.count % 108}</button>
      <div class="small muted">Tap once per chant · <span id="japaMala">${Math.floor(japa.count / 108)}</span> mala today · <span id="japaTotal">${japa.total}</span> lifetime</div>
    </div>
  </div>

  <div class="card glow">
    <div class="eyebrow">Affirmation of the day</div>
    <div class="affirmation">“${esc(r.affirmation)}”</div>
    <div class="btn-row" style="justify-content:center">
      <a class="btn primary" href="#audio" data-cat="${r.audioCategory}" id="goSub">🎧 ${esc(META.categories[r.audioCategory]?.label || 'Manifesting audio')} for today</a>
      <button class="btn" id="shareBtn">Share my day ↗</button>
    </div>
  </div>

  <div class="card">
    <div class="eyebrow">Your life season</div>
    ${r.dasha ? `<p>🪐 <b>${r.dasha.maha} Mahadasha</b> / ${r.dasha.antar} Antardasha (until ${fmtDate(r.dasha.antarEnds)}) — a period of ${esc(r.dasha.theme)}.</p>` : ''}
    ${s.sadeSati.active ? `<p><span class="pill bad">Sade Sati · ${s.sadeSati.phase}</span></p>` : ''}
    <p>♃ ${esc(s.jupiter)}</p>
    <p>♄ ${esc(s.saturn)}</p>
    <p class="muted">☊ ${esc(s.rahuKetu)}</p>
  </div>

  <div class="card">
    <h3>Everyone's day</h3>
    <p class="small muted">Tap a sign to check on friends & family.</p>
    <div class="rashi-grid" id="rashiGrid"><div class="skeleton" style="grid-column:1/-1"></div></div>
  </div>

  <div class="card">
    <h3>The sky right now</h3>
    <div class="scroll-x"><table class="planets"><tr><th>Graha</th><th>Rashi</th><th>From your Moon</th><th>Gochara</th></tr>
    ${Object.entries(r.gochara).map(([k, g]) => `<tr><td>${k}${g.retrograde && k !== 'Rahu' && k !== 'Ketu' ? ' ℞' : ''}</td><td>${g.sign}</td><td>${ordinal(g.house)}</td>
      <td>${g.favourable ? '<span class="pill good">favourable</span>' : g.blockedBy ? `<span class="pill gold">blocked by ${g.blockedBy}</span>` : '<span class="pill bad">challenging</span>'}</td></tr>`).join('')}
    </table></div>
    <p class="small muted">Sidereal positions (Lahiri ayanamsa ${p.ayanamsa.toFixed(2)}°), computed live. Results per Phaladeepika's Gochara rules with Vedha.</p>
  </div>`;

  const view = $('#view-today');
  reveal(view);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const arc = $('.ring .arc', view); if (arc) arc.style.strokeDashoffset = arc.dataset.target;
    const gem = $('.ring .gem-orbit', view); if (gem) gem.style.transform = `rotate(${gem.dataset.rot}deg)`;
    $$('.bar .fill', view).forEach((f) => { f.style.width = `${f.dataset.w}%`; });
  }));
  countUp($('#scoreNum'), r.scores.overall);

  wireTarot(r.tarot);
  wireFriend();

  // Japa counter
  $('#japaBtn').onclick = () => {
    const j = store.get('japa', { today: fmtDate(new Date()), count: 0, total: 0 }); j.count++; j.total++; store.set('japa', j);
    $('#japaBtn').textContent = j.count % 108;
    const jb = $('#japaBtn').getBoundingClientRect();
    const full = j.count % 108 === 0;
    burst(jb.left + jb.width / 2, jb.top + jb.height / 2, { count: full ? 90 : 16, power: full ? 8 : 3.2 });
    $('#japaMala').textContent = Math.floor(j.count / 108);
    $('#japaTotal').textContent = j.total;
    if (navigator.vibrate) navigator.vibrate(j.count % 108 === 0 ? [80, 60, 80] : 12);
    if (j.count % 108 === 0) toast('📿 One mala complete — 108 chants!');
  };
  $('#goSub').onclick = () => store.set('subCat', r.audioCategory);
  $('#shareBtn').onclick = () => share(r);
  loadRashiGrid();
}

const nextSign = (name) => { const i = META.rashis.findIndex((r) => r.name === name); return META.rashis[(i + 1) % 12].name; };

async function loadRashiGrid() {
  try {
    const p = profile.place;
    const list = await api(`/api/rashifal?lat=${p.lat}&lon=${p.lon}&tz=${p.tz}`);
    const mine = lastReading.reading.moonSign.name;
    $('#rashiGrid').innerHTML = list.map((x) => `<button class="rashi-cell ${x.name === mine ? 'me' : ''}" data-i="${x.index}" title="${esc(x.headline)}">
      <div class="sym">${x.symbol}\uFE0E</div><div class="nm">${x.name}</div><div class="sc">${x.score}</div></button>`).join('');
    $$('#rashiGrid .rashi-cell').forEach((b) => { b.onclick = () => toast(`${list[b.dataset.i].name}: ${list[b.dataset.i].headline}`); });
  } catch { $('#rashiGrid').innerHTML = ''; }
}

async function share(r) {
  track('share', 'score');
  const text = `My Astaara cosmic score today is ${r.scores.overall}/100 ✨\n${r.headline}\nMoon in my ${ordinal(r.moon.house)} house · Lucky colour: ${r.lucky.colour} · Lucky number: ${r.lucky.number}\nAffirmation: “${r.affirmation}”\nCheck yours 👉`;
  try {
    if (navigator.share) await navigator.share({ title: 'Astaara', text, url: location.origin });
    else { await navigator.clipboard.writeText(`${text} ${location.origin}`); toast('Copied — paste it in your WhatsApp status ✨'); }
  } catch { /* cancelled */ }
}

// ---------- TAROT ----------
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
const SUIT_COL = { Wands: ['#ff9a4d', '#5a1a0c'], Cups: ['#6fd3e6', '#0f2f5c'], Swords: ['#d7ddff', '#262a58'], Pentacles: ['#ffd76a', '#3a3410'], major: ['#f4c46b', '#2f1660'] };

function emblem(suit, x, y, k, col) {
  const st = `stroke="${col}" stroke-width="${1.6 * k}" fill="none" stroke-linecap="round"`;
  if (suit === 'Wands') return `<g ${st}><line x1="${x}" y1="${y - 14 * k}" x2="${x}" y2="${y + 14 * k}"/><path d="M${x},${y - 8 * k} q${6 * k},${-3 * k} ${7 * k},${-8 * k} M${x},${y} q${-6 * k},${-3 * k} ${-7 * k},${-8 * k}"/></g>`;
  if (suit === 'Cups') return `<g ${st}><path d="M${x - 9 * k},${y - 10 * k} Q${x},${y + 8 * k} ${x + 9 * k},${y - 10 * k} Z"/><line x1="${x}" y1="${y - 1 * k}" x2="${x}" y2="${y + 10 * k}"/><line x1="${x - 6 * k}" y1="${y + 11 * k}" x2="${x + 6 * k}" y2="${y + 11 * k}"/></g>`;
  if (suit === 'Swords') return `<g ${st}><line x1="${x}" y1="${y - 15 * k}" x2="${x}" y2="${y + 9 * k}"/><line x1="${x - 7 * k}" y1="${y + 5 * k}" x2="${x + 7 * k}" y2="${y + 5 * k}"/><circle cx="${x}" cy="${y + 13 * k}" r="${2.5 * k}"/></g>`;
  const star = [0, 1, 2, 3, 4].map((i) => { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; return `${x + 9 * k * Math.cos(a)},${y + 9 * k * Math.sin(a)}`; }).join(' ');
  return `<g ${st}><circle cx="${x}" cy="${y}" r="${12 * k}"/><polygon points="${star}"/></g>`;
}

function tarotFace(t) {
  const [fg, bg] = SUIT_COL[t.suit || 'major'];
  const W = 200; const H = 330;
  let centre;
  if (t.arcana === 'major') {
    const rays = Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12; return `<line x1="${100 + 46 * Math.cos(a)}" y1="${165 + 46 * Math.sin(a)}" x2="${100 + (i % 2 ? 58 : 66) * Math.cos(a)}" y2="${165 + (i % 2 ? 58 : 66) * Math.sin(a)}"/>`; }).join('');
    centre = `<g stroke="${fg}" stroke-width="1" opacity=".7">${rays}</g><circle cx="100" cy="165" r="40" fill="none" stroke="${fg}" stroke-width="1.2"/>
      <text x="100" y="166" text-anchor="middle" dominant-baseline="central" font-size="40" fill="${fg}" font-family="Segoe UI Symbol, Noto Sans Symbols 2, serif">${t.symbol}\uFE0E︎</text>`;
  } else if (t.number <= 10) {
    const n = t.number; const rows = []; let left = n;
    const perRow = n <= 3 ? 1 : n <= 6 ? 2 : 3;
    while (left > 0) { rows.push(Math.min(perRow, left)); left -= perRow; }
    const k = n <= 1 ? 2.2 : n <= 4 ? 1.3 : 1;
    centre = rows.map((cnt, ri) => {
      const y = 165 + (ri - (rows.length - 1) / 2) * (rows.length > 3 ? 36 : 46);
      return Array.from({ length: cnt }, (_, ci) => emblem(t.suit, 100 + (ci - (cnt - 1) / 2) * 44, y, k, fg)).join('');
    }).join('');
  } else {
    const crown = { Page: '✧', Knight: '♞', Queen: '♛', King: '♚' }[t.rank];
    centre = `${emblem(t.suit, 100, 180, 2.4, fg)}<text x="100" y="112" text-anchor="middle" font-size="28" fill="${fg}" font-family="Segoe UI Symbol, serif">${crown}︎</text>`;
  }
  const top = t.arcana === 'major' ? ROMAN[t.number] : t.number <= 10 ? (t.number === 1 ? 'ACE' : String(t.number)) : t.rank.toUpperCase();
  return `<svg viewBox="0 0 ${W} ${H}" class="tarot-svg" role="img" aria-label="${esc(t.name)}">
    <defs><radialGradient id="tg${t.id}" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#0a1230"/></radialGradient></defs>
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="url(#tg${t.id})" stroke="${fg}" stroke-width="1.5"/>
    <rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="9" fill="none" stroke="${fg}" stroke-opacity=".45" stroke-dasharray="1 3"/>
    ${[[20, 20], [180, 20], [20, 310], [180, 310]].map(([x, y]) => `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10" fill="${fg}">✦</text>`).join('')}
    <text x="100" y="42" text-anchor="middle" font-size="16" letter-spacing="3" fill="${fg}" font-family="Cormorant Garamond, Georgia, serif" font-weight="700">${top}</text>
    ${centre}
    <text x="100" y="296" text-anchor="middle" font-size="${t.name.length > 16 ? 13 : 15}" fill="#f6ecd2" font-family="Cormorant Garamond, Georgia, serif" font-weight="700" letter-spacing="1">${esc(t.name.toUpperCase())}</text>
  </svg>`;
}

function tarotSection(t) {
  if (!t) return '';
  const seen = store.get('tarotSeen') === t.date;
  const keys = (t.isReversed ? t.reversed : t.upright).split(', ');
  return `<div class="card tarot-sec">
    <div class="eyebrow">Tarot of the day · ${esc(t.date)}</div>
    <div class="tarot-stage">
      <button class="tarot-card ${seen ? 'flipped' : ''}" id="tarotCard" aria-label="Reveal your tarot card of the day">
        <span class="tarot-inner">
          <span class="tarot-back">${yantra(200)}<span class="tarot-tap">Tap to draw your card</span></span>
          <span class="tarot-front ${t.isReversed ? 'rev' : ''}">${tarotFace(t)}</span>
        </span>
      </button>
    </div>
    <div class="tarot-info" id="tarotInfo" ${seen ? '' : 'hidden'}>
      <h3 class="shimmer" style="justify-content:center">${esc(t.name)}${t.isReversed ? ' · Reversed' : ''}</h3>
      <p class="small muted" style="text-align:center">${t.arcana === 'major' ? 'Major Arcana' : `Minor Arcana · ${t.suit}`} · ${esc(t.astro)}</p>
      <div class="pills" style="justify-content:center">${keys.map((k) => `<span class="pill gold">${esc(k)}</span>`).join('')}</div>
      <p>${esc(t.meaning)}${t.isReversed ? ` Reversed, it asks you to look honestly at: <b>${esc(t.reversed)}</b>.` : ''}</p>
      ${t.locked ? lockTeaser('What this card means for your love life, career — and your advice for today')
        : `<div class="tarot-grid"><div><b>💞 Love</b><p>${esc(t.love)}</p></div><div><b>💼 Career</b><p>${esc(t.career)}</p></div><div><b>✦ Advice</b><p>${esc(t.advice)}</p></div></div>`}
      <p class="small muted" style="text-align:center">One card per day — the same card will greet you until tomorrow.</p>
    </div>
  </div>`;
}

function wireTarot(t) {
  const card = $('#tarotCard');
  if (!card || !t) return;
  card.onclick = () => {
    if (card.classList.contains('flipped')) return;
    card.classList.add('flipped');
    store.set('tarotSeen', t.date);
    track('tarot_flip');
    maybeAskInstall('tarot');
    const b = card.getBoundingClientRect();
    setTimeout(() => {
      burst(b.left + b.width / 2, b.top + b.height / 2, { count: 70, power: 6 });
      const info = $('#tarotInfo'); info.hidden = false; info.classList.add('reveal'); requestAnimationFrame(() => info.classList.add('in'));
    }, 550);
    if (navigator.vibrate) navigator.vibrate([20, 40, 60]);
  };
}

// ---------- BIRTH CONSTELLATION ----------
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const STAR_SIZE = { Sun: 5, Moon: 4.6, Jupiter: 4, Venus: 3.8, Saturn: 3.3, Mars: 3.3, Mercury: 3, Rahu: 2.6, Ketu: 2.6, Lagna: 4.2 };

function constellationSvg(c) {
  const C = 200;
  const rnd = seeded(`${profile.birth.date}${profile.birth.time}`);
  const pt = (lon, r) => { const a = (lon * Math.PI) / 180; return [C - r * Math.cos(a), C + r * Math.sin(a)]; };
  const stars = Object.entries(c.planets).map(([name, p], i) => {
    const r = 62 + ((p.longitude % 30) / 30) * 108 + (i % 2 ? 6 : -6);
    const [x, y] = pt(p.longitude, r);
    return { name, x, y, lon: p.longitude };
  });
  if (c.lagna) { const [x, y] = pt(c.lagna.longitude, 176); stars.push({ name: 'Lagna', x, y, lon: c.lagna.longitude }); }
  // Gentle repulsion so clustered grahas stay readable while keeping their zodiac order.
  for (let it = 0; it < 140; it++) {
    for (let i = 0; i < stars.length; i++) {
      for (let j = i + 1; j < stars.length; j++) {
        const a = stars[i]; const b = stars[j];
        let dx = b.x - a.x; let dy = b.y - a.y; let d = Math.hypot(dx, dy);
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        if (d < 58) { const push = (58 - d) / 2; a.x -= (dx / d) * push; a.y -= (dy / d) * push; b.x += (dx / d) * push; b.y += (dy / d) * push; }
      }
    }
    for (const st of stars) {
      const dx = st.x - C; const dy = st.y - C; const d = Math.hypot(dx, dy);
      if (d > 165) { st.x = C + (dx / d) * 165; st.y = C + (dy / d) * 165; }
    }
  }
  const ordered = [...stars].sort((a, b) => a.lon - b.lon);
  const edges = ordered.slice(1).map((s, i) => [ordered[i], s]);
  const by = Object.fromEntries(stars.map((s) => [s.name, s]));
  if (by.Lagna) { edges.push([by.Lagna, by.Moon], [by.Lagna, by.Sun]); }
  const dust = Array.from({ length: 90 }, () => `<circle cx="${(rnd() * 400).toFixed(1)}" cy="${(rnd() * 400).toFixed(1)}" r="${(rnd() * 0.9 + 0.2).toFixed(2)}" fill="#fff" opacity="${(rnd() * 0.5 + 0.15).toFixed(2)}"/>`).join('');
  const lines = edges.map(([a, b], i) => `<line class="cl" style="--i:${i}" pathLength="1" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#d9b464" stroke-opacity=".55" stroke-width="1"/>`).join('');
  const nodes = stars.map((s, i) => {
    const col = s.name === 'Lagna' ? '#b08a3e' : PCOL[s.name];
    const r = STAR_SIZE[s.name];
    return `<g class="cs" style="--i:${i}"><circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r * 3.2}" fill="${col}" opacity=".16"/>
      <circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r}" fill="#fff8ec"/><circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r * 0.6}" fill="${col}"/>
      <text x="${s.x.toFixed(1)}" y="${(s.y + r + 12).toFixed(1)}" text-anchor="middle" font-size="10" letter-spacing="1.5" fill="#f1e9d8" font-family="Inter, sans-serif">${s.name === 'Lagna' ? 'LAGNA' : `${GLYPH[s.name]}︎ ${s.name.toUpperCase()}`}</text></g>`;
  }).join('');
  return `<svg id="constSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" class="constellation" role="img" aria-label="Your birth constellation">
    <defs><radialGradient id="cbg" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#13204a"/><stop offset=".6" stop-color="#0f0b2c"/><stop offset="1" stop-color="#0a1230"/></radialGradient></defs>
    <rect width="400" height="400" rx="24" fill="url(#cbg)"/>${dust}
    <circle cx="200" cy="200" r="186" fill="none" stroke="#d9b464" stroke-opacity=".18" stroke-dasharray="1 5"/>${lines}${nodes}</svg>`;
}

function constellationCard(c) {
  return `<div class="card glow const-card">
    <div class="eyebrow">Your birth constellation</div>
    <h3>The ${esc(c.nakshatra.name)} Constellation</h3>
    <p class="small muted">Your nine grahas${c.lagna ? ' and rising sign' : ''}, joined in the order they stood around the zodiac at your first breath. No one else alive shares this exact pattern.</p>
    ${constellationSvg(c)}
    <div class="btn-row" style="justify-content:center;margin-top:10px"><button class="btn" id="saveConst">✦ Save / share my constellation</button></div>
  </div>`;
}

async function shareConstellation(c) {
  track('share', 'constellation');
  const svg = $('#constSvg');
  const xml = new XMLSerializer().serializeToString(svg);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  g.fillStyle = '#0a1230'; g.fillRect(0, 0, 1080, 1350);
  g.drawImage(img, 40, 180, 1000, 1000);
  g.textAlign = 'center'; g.fillStyle = '#d9b464';
  g.font = '600 64px "Cormorant Garamond", Georgia, serif';
  g.fillText(`The ${c.nakshatra.name} Constellation`, 540, 120);
  g.fillStyle = '#9aa6c6'; g.font = '32px Inter, sans-serif';
  g.fillText(`${profile.name || 'My'} sky at birth · Astaara`, 540, 1260);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const file = new File([blob], 'my-constellation.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'My birth constellation', text: 'My stars at birth ✨ via Astaara' }); return; } catch { /* cancelled */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  toast('Saved — post it to your story ✨');
}

// ---------- MATCH (Ashtakoota Guna Milan, out of 36) ----------
let matchState = null;
const b64url = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

function inviteFromHash() {
  const w = new URLSearchParams(location.hash.split('?')[1] || '').get('w');
  if (!w) return null;
  try {
    const j = JSON.parse(unb64url(w));
    if (Number.isInteger(j.s) && j.s >= 0 && j.s < 12 && Number.isInteger(j.k) && j.k >= 0 && j.k < 27) return { name: String(j.n || '').slice(0, 40), moonSign: j.s, nakshatra: j.k };
  } catch { /* broken link */ }
  return null;
}

/** My Moon sign + birth star, if known (from today's reading or the profile). */
function myStar() {
  const natal = lastReading?.reading?.natal;
  if (natal && Number.isInteger(natal.nakshatra)) return { moonSign: natal.moonSign, nakshatra: natal.nakshatra };
  if (profile?.mode === 'rashi' && profile.nakshatra !== '' && profile.nakshatra != null) return { moonSign: profile.moonSign, nakshatra: Number(profile.nakshatra) };
  return null;
}
const inviteLink = (s) => `${location.origin}/#match?w=${b64url(JSON.stringify({ n: profile?.name || '', s: s.moonSign, k: s.nakshatra }))}`;

function personFields(p, title, name = '') {
  return `<fieldset class="pform" data-p="${p}">
    <legend>${title}</legend>
    <label>Name <input name="${p}Name" maxlength="40" value="${esc(name)}" placeholder="${p === 'b' ? 'Their name' : 'Your name'}"></label>
    <div class="seg"><button type="button" class="mseg active" data-pm="birth">Birth date</button><button type="button" class="mseg" data-pm="rashi">Rashi & star</button></div>
    <div data-pp="birth">
      <label>Date of birth <input type="date" name="${p}Date" min="1900-01-01" max="2030-12-31"></label>
      <label>Time of birth <small class="muted">(optional, makes it exact)</small><input type="time" name="${p}Time"></label>
    </div>
    <div data-pp="rashi" hidden>
      <label>Moon sign (Rashi)<select name="${p}Sign">${META.rashis.map((r, i) => `<option value="${i}">${r.symbol}\uFE0E︎ ${r.name} (${r.english})</option>`).join('')}</select></label>
      <label>Birth star (Nakshatra)<select name="${p}Nak">${META.nakshatras.map((n, i) => `<option value="${i}">${n.name}</option>`).join('')}</select></label>
    </div>
  </fieldset>`;
}

function readPerson(f, p) {
  const box = $(`[data-p="${p}"]`, f);
  const name = f.elements[`${p}Name`].value.trim();
  if ($('.mseg.active', box).dataset.pm === 'rashi') return { name, moonSign: Number(f.elements[`${p}Sign`].value), nakshatra: Number(f.elements[`${p}Nak`].value) };
  const date = f.elements[`${p}Date`].value;
  if (!date) return null;
  const time = f.elements[`${p}Time`].value;
  return { name, date, time: time || '12:00', timeKnown: Boolean(time), tz: 330 };
}

function myPayload() {
  if (!profile) return null;
  if (profile.mode === 'birth' && profile.birth) return { name: profile.name, date: profile.birth.date, time: profile.birth.time, timeKnown: profile.birth.timeKnown, tz: profile.birth.tz };
  const s = myStar();
  return s ? { name: profile.name, ...s } : null;
}

async function renderMatch() {
  const view = $('#view-match');
  const invite = inviteFromHash();
  if (invite && !sessionStorage.getItem('inviteSeen')) { sessionStorage.setItem('inviteSeen', '1'); track('match_invite_open'); }
  track('match_view');
  const me = myPayload();
  const st = myStar(); const rs = st ? META.rashis[st.moonSign] : null;
  const meChip = me ? `<div class="pchip"><span class="pchip-sym">${rs ? `${rs.symbol}\uFE0E` : '✦'}</span><div><b>${esc(profile.name || 'You')}</b><small>${rs ? `${rs.name} · ${META.nakshatras[st.nakshatra].name}` : 'From your birth details'}</small></div><button type="button" class="btn small" id="meEdit">Edit</button></div>` : '';
  view.innerHTML = `
  <div class="hero"><div class="match-hearts" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/></svg></div>
    <h1 class="shimmer">${invite ? `${esc(invite.name || 'Someone')} wants to check your match` : 'Check your match'}</h1>
    <p class="muted">Traditional Ashtakoota Guna Milan, the 36-point check Indian families have trusted for centuries, from both of your Moon stars.</p></div>
  <form class="card" id="matchForm" novalidate>
    ${me ? `<div class="pform"><div class="legend">You</div>${meChip}</div>` : personFields('a', 'You', profile?.name || '')}
    <div class="match-plus" aria-hidden="true">✦</div>
    ${invite ? `<div class="pform"><div class="legend">Them</div><div class="pchip"><span class="pchip-sym">${META.rashis[invite.moonSign].symbol}\uFE0E︎</span><div><b>${esc(invite.name || 'Your match')}</b><small>${META.rashis[invite.moonSign].name} · ${META.nakshatras[invite.nakshatra].name}</small></div></div></div>`
      : personFields('b', 'Your crush, partner or bestie')}
    <p class="small muted">Birth date assumes Indian time. Born abroad? Use “Rashi & star”. Nothing you type here is saved.</p>
    <p class="error" id="matchErr" hidden></p>
    <button class="btn primary" style="width:100%">Reveal our match 💞</button>
  </form>
  <div id="matchResult"></div>`;

  $('#meEdit')?.addEventListener('click', openOnboarding);
  $$('.pform', view).forEach((box) => {
    $$('.mseg', box).forEach((b) => {
      b.onclick = () => {
        $$('.mseg', box).forEach((x) => x.classList.toggle('active', x === b));
        $$('[data-pp]', box).forEach((pp) => { pp.hidden = pp.dataset.pp !== b.dataset.pm; });
      };
    });
  });

  $('#matchForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target; const err = $('#matchErr'); err.hidden = true;
    const a = me || readPerson(f, 'a');
    const b = invite || readPerson(f, 'b');
    if (!a || !b) { err.textContent = 'Add a birth date (or Rashi & star) for both of you.'; err.hidden = false; return; }
    const btn = $('button.btn.primary', f); btn.disabled = true; btn.textContent = 'Reading both skies…';
    try {
      const body = { a, b, lang: profile?.lang || 'english' };
      const res = await api('/api/match', { method: 'POST', body });
      track('match_done', res.result.total >= 25 ? 'high' : res.result.total >= 18 ? 'good' : 'low');
      if (invite) track('match_done', 'from_invite');
      matchState = { res, a, b, invite };
      drawMatch();
      if (META.aiEnabled && isPro()) {
        api('/api/match', { method: 'POST', body: { ...body, ai: true } }).then(({ narrative }) => {
          if (narrative && $('#matchStory')) { $('#matchStory').innerHTML = paragraphs(narrative); $('#matchStoryTag').textContent = 'Astaara on you two'; }
        }).catch(() => {});
      }
    } catch (e2) { err.textContent = e2.message; err.hidden = false; }
    btn.disabled = false; btn.textContent = 'Reveal our match 💞';
  };
}

function drawMatch() {
  const { res } = matchState; const r = res.result;
  const A = res.a.name || 'You'; const B = res.b.name || 'Them';
  const circ = 2 * Math.PI * 64;
  const box = $('#matchResult');
  box.innerHTML = `
  <div class="card glow match-result reveal">
    <div class="match-names"><span>${esc(A)}</span><span class="match-heart">✦</span><span>${esc(B)}</span></div>
    <div class="ring match-ring"><svg width="150" height="150" viewBox="0 0 150 150">
      <defs><radialGradient id="rubyG2" cx=".35" cy=".3"><stop offset="0" stop-color="#ffb3a6"/><stop offset=".5" stop-color="#b3192f"/><stop offset="1" stop-color="#4a0612"/></radialGradient><linearGradient id="mg" x1="0" x2="1"><stop offset="0" stop-color="#8e2a1c"/><stop offset=".55" stop-color="#c8553d"/><stop offset="1" stop-color="#f2d58c"/></linearGradient></defs>
      <circle cx="75" cy="75" r="64" stroke="rgba(255,255,255,.08)" stroke-width="12" fill="none"/>
      <circle cx="75" cy="75" r="64" stroke="url(#mg)" stroke-width="12" fill="none" stroke-linecap="round" class="arc" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" data-target="${circ * (1 - r.total / 36)}"/>
      <circle class="track-in" cx="75" cy="75" r="54"/>
      <g class="gem-orbit" data-rot="${(r.total / 36) * 360}"><circle class="gem" cx="139" cy="75" r="7" fill="url(#rubyG2)" stroke="#f2d58c" stroke-width="1.2"/></g></svg>
      <div class="val"><div><b id="matchNum">0</b><small>out of 36</small></div></div></div>
    <h2>${esc(r.verdict.label)}</h2>
    <p>${esc(r.verdict.text)}</p>
    <p class="small muted">${esc(A)}: ${res.a.symbol}\uFE0E︎ ${res.a.rashi} · ${res.a.nakshatra} &nbsp;|&nbsp; ${esc(B)}: ${res.b.symbol}\uFE0E︎ ${res.b.rashi} · ${res.b.nakshatra}</p>
    ${res.a.uncertain || res.b.uncertain ? '<p class="small muted">⚠️ The Moon changed birth star on one of these birthdays. Add a birth time for an exact score.</p>' : ''}
  </div>
  <div class="card"><h3>Your 8 kootas</h3>
    ${r.kootas.map((k) => `<div class="koota"><div class="koota-top"><b>${k.name}</b><span>${k.score} / ${k.max}</span></div>
      <div class="track"><div class="fill" style="width:0" data-w="${(k.score / k.max) * 100}"></div></div>
      <small>${esc(k.what)} · <span class="muted">${esc(k.detail)}</span></small></div>`).join('')}
  </div>
  ${r.doshas.length ? `<div class="card"><h3>Things astrologers check</h3><ul class="list">${r.doshas.map((d) => `<li data-icon="${d.cancelled ? '✓' : '⚠'}"><b>${d.name}${d.cancelled ? ' (cancelled)' : ''}</b> — ${esc(d.note)}</li>`).join('')}</ul>
    <p class="small muted">Guna Milan is one lens. Full charts, timing and real-life effort matter more. Never let a number decide your heart.</p></div>` : ''}
  <div class="card"><div class="eyebrow" id="matchStoryTag">${isPro() && META.aiEnabled ? 'Astaara is reading you two…' : 'Astaara on you two'}</div>
    <div id="matchStory" class="narrative">${isPro() ? (META.aiEnabled ? '<div class="skeleton"></div>' : `<p>${esc(r.verdict.text)}</p>`) : ''}</div>
    ${!isPro() ? lockTeaser(`Astaara's personal reading for ${esc(A)} & ${esc(B)}: your spark, your blind spot and one tip for you as a couple`) : ''}
  </div>
  <div class="card share-match">
    <button class="btn primary" id="matchShare">Share our score 📸</button>
    ${myStar() ? '<button class="btn" id="matchInvite">Send my match link 💌</button>' : ''}
    <button class="btn small" id="matchAgain">Check another match</button>
    ${!profile ? '<button class="btn small" id="matchOnboard">✨ Get my own daily reading</button>' : ''}
  </div>`;
  requestAnimationFrame(() => {
    box.querySelector('.reveal')?.classList.add('in');
    const arc = $('.match-ring .arc', box); arc.style.strokeDashoffset = arc.dataset.target;
    const gem = $('.match-ring .gem-orbit', box); gem.style.transform = `rotate(${gem.dataset.rot}deg)`;
    // Guna Milan can end in .5, so count up in half points (countUp() rounds to whole numbers).
    const num = $('#matchNum'); const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 1400); num.textContent = String(Math.round(r.total * (1 - (1 - k) ** 3) * 2) / 2); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    $$('.koota .fill', box).forEach((el) => { el.style.width = `${el.dataset.w}%`; });
  });
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const rr = $('.match-heart', box).getBoundingClientRect();
  setTimeout(() => burst(rr.left + rr.width / 2, rr.top + rr.height / 2, { count: r.total >= 25 ? 110 : 50, power: 7 }), 900);
  $('#matchShare').onclick = () => shareMatch();
  $('#matchInvite')?.addEventListener('click', () => sendInvite());
  $('#matchAgain').onclick = () => { matchState = null; location.hash = '#match'; renderMatch(); };
  $('#matchOnboard')?.addEventListener('click', openOnboarding);
}

async function sendInvite() {
  const s = myStar(); if (!s) return;
  const url = inviteLink(s);
  const text = `I just checked my Guna Milan on Astaara 💞 Check yours with me, it takes 10 seconds:`;
  track('match_share', 'invite');
  try {
    if (navigator.share) await navigator.share({ title: 'Check our match on Astaara', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied — send it on WhatsApp 💌'); }
  } catch { /* cancelled */ }
}

async function shareMatch() {
  const { res } = matchState; const r = res.result;
  const A = res.a.name || 'Me'; const B = res.b.name || 'You';
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  const bg = g.createRadialGradient(540, 520, 60, 540, 620, 900);
  bg.addColorStop(0, '#1d2f66'); bg.addColorStop(1, '#0a1230');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.7})`; g.beginPath(); g.arc(Math.random() * 1080, Math.random() * 1350, Math.random() * 2.2, 0, 7); g.fill(); }
  g.textAlign = 'center';
  g.fillStyle = '#9aa6c6'; g.font = '600 34px Inter, sans-serif'; g.fillText('GUNA MILAN', 540, 150);
  g.fillStyle = '#f6ecd2'; g.font = '600 76px "Cormorant Garamond", Georgia, serif';
  g.fillText(`${A}  💞  ${B}`, 540, 270, 980);
  g.lineWidth = 34; g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(540, 620, 230, 0, Math.PI * 2); g.stroke();
  const grad = g.createLinearGradient(310, 0, 770, 0); grad.addColorStop(0, '#c8553d'); grad.addColorStop(1, '#d9b464');
  g.strokeStyle = grad; g.beginPath(); g.arc(540, 620, 230, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * r.total) / 36); g.stroke();
  g.fillStyle = '#fff'; g.font = '700 170px "Cormorant Garamond", Georgia, serif'; g.fillText(String(r.total), 540, 660);
  g.fillStyle = '#9aa6c6'; g.font = '36px Inter, sans-serif'; g.fillText('out of 36', 540, 720);
  g.fillStyle = '#d9b464'; g.font = '600 64px "Cormorant Garamond", Georgia, serif'; g.fillText(`${r.verdict.emoji} ${r.verdict.label}`, 540, 960);
  const best = [...r.kootas].sort((x, y) => y.score / y.max - x.score / x.max).slice(0, 3).map((k) => k.name).join(' · ');
  g.fillStyle = '#f1e9d8'; g.font = '34px Inter, sans-serif'; g.fillText(`Strongest: ${best}`, 540, 1040, 980);
  g.fillStyle = '#9aa6c6'; g.font = '32px Inter, sans-serif'; g.fillText('Check yours on Astaara ✨', 540, 1250);
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
  const file = new File([blob], 'our-match.png', { type: 'image/png' });
  track('match_share', 'image');
  const s = myStar();
  const text = `We scored ${r.total}/36 on Guna Milan 💞 ${s ? `Check yours with me: ${inviteLink(s)}` : `Check yours: ${location.origin}/#match`}`;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return; } catch { /* cancelled */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  toast('Saved — post it to your story 💞');
}

// ---------- ASTAARA PASS (paywall) ----------
function updatePassBadge() {
  const b = $('#passBtn');
  if (!META?.pass?.enabled) { b.hidden = true; return; }
  b.hidden = false;
  b.classList.toggle('pro', PREMIUM);
  b.textContent = PREMIUM ? '✦ Pro' : '✦ Astaara Pass';
}

function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const sc = document.createElement('script');
    sc.src = 'https://checkout.razorpay.com/v1/checkout.js';
    sc.onload = resolve; sc.onerror = () => reject(new Error('Could not load the payment window. Check your connection.'));
    document.head.append(sc);
  });
}

function activatePass({ token, expiresAt }) {
  track('pay_success');
  store.set('pass', { token, expiresAt });
  PREMIUM = true; lastReading = null;
  updatePassBadge();
  $('#paywall').close();
  for (let i = 0; i < 6; i++) setTimeout(() => burst(innerWidth * Math.random(), innerHeight * (0.2 + Math.random() * 0.5), { count: 60, power: 7 }), i * 180);
  toast(`✦ Welcome to the inner circle — your pass is active until ${fmtDate(expiresAt)}`);
  route();
}

function openPaywall() {
  if (!META.pass.enabled) return;
  if (!PREMIUM) track('paywall_open', currentView || 'app');
  const dlg = $('#paywall');
  const pass = store.get('pass');
  if (PREMIUM && pass) {
    dlg.innerHTML = `<div class="pw-head"><div class="pw-orb"></div><h2 class="shimmer">Astaara Pass active</h2>
      <p>Your cosmos is fully unlocked until <b>${fmtDate(pass.expiresAt)}</b>.</p></div>
      <p class="small muted" style="text-align:center">Renewing early adds 30 days on top — you never lose a day.</p>
      <div class="btn-row" style="justify-content:center"><button class="btn primary" id="pwRenew">Extend 30 days · ₹${META.pass.price}</button><button class="btn" id="pwClose">Close</button></div>`;
    $('#pwClose').onclick = () => dlg.close();
    $('#pwRenew').onclick = () => { PREMIUM = false; openPaywall(); PREMIUM = true; };
    dlg.showModal();
    return;
  }
  if (STORE_BUILD) { openRestoreOnly(dlg); return; }
  const perDay = Math.round(META.pass.price / META.pass.days);
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb"></div><p class="eyebrow">Astaara</p><h2 class="shimmer">Astaara Pass</h2>
      <p>Unlock the entire cosmos for ${META.pass.days} days</p></div>
    <div class="pw-price"><b>₹${META.pass.price}</b><span>for ${META.pass.days} days · about ₹${perDay} a day</span></div>
    <ul class="pw-list">
      <li><span>🔮</span><div><b>Unlimited Ask Astaara</b><small>Answers from your real Kundli, Dasha and today's sky (fair use: 30 questions a day)</small></div></li>
      <li><span>📜</span><div><b>Your personal daily reading</b><small>Written for your chart in English, Hinglish or हिंदी</small></div></li>
      <li><span>🃏</span><div><b>Full tarot of the day</b><small>Love, career and advice for your card, every morning</small></div></li>
      <li><span>🪐</span><div><b>Dasha timeline, Manglik & Sade Sati</b><small>The periods shaping your life, decade by decade</small></div></li>
      <li><span>🎧</span><div><b>All premium manifesting audio + unlimited Sound Baths</b><small>New tracks added regularly, sessions up to 30 minutes</small></div></li>
    </ul>
    <p class="pw-compare">A single sitting with an astrologer typically costs more than a month of Astaara Pass — and here, your astrologer is with you every single day.</p>
    <label>Email <small class="muted">(for your receipt and to restore access on a new phone)</small><input type="email" id="pwEmail" autocomplete="email" placeholder="you@example.com"></label>
    <p class="error" id="pwErr" hidden></p>
    <button class="btn primary pw-pay" id="pwPay">Unlock for ₹${META.pass.price} · UPI / Card</button>
    <p class="small muted" style="text-align:center">One-time payment · no auto-debit · secured by Razorpay<br><a href="/legal.html#terms" target="_blank">Terms</a> · <a href="/legal.html#refund" target="_blank">Refunds</a><br>For reflection and guidance — not a substitute for medical, legal or financial advice.</p>
    <details class="pw-restore"><summary>Already paid? Restore your pass</summary>
      <label>Email used at payment<input type="email" id="rsEmail" autocomplete="email"></label>
      <label>Razorpay payment ID <small class="muted">(starts with pay_, in your receipt email)</small><input id="rsPay" placeholder="pay_…"></label>
      <button class="btn small" id="rsBtn">Restore</button>
    </details>
    <div class="btn-row" style="justify-content:center;margin-top:8px"><button class="btn small" id="pwClose">Maybe later</button></div>`;
  const err = (m) => { $('#pwErr').textContent = m; $('#pwErr').hidden = false; };
  $('#pwClose').onclick = () => dlg.close();
  $('#pwPay').onclick = async () => {
    const email = $('#pwEmail').value.trim();
    if (!/^\S+@\S+\.\S{2,}$/.test(email)) { err('Please enter a valid email.'); return; }
    const btn = $('#pwPay'); btn.disabled = true; btn.textContent = 'Opening secure payment…';
    try {
      await loadRazorpay();
      const order = await api('/api/pass/order', { method: 'POST', body: { email } });
      const rzp = new window.Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: 'Astaara', description: `Astaara Pass · ${META.pass.days} days`,
        prefill: { email, name: profile?.name || '' }, notes: { email },
        theme: { color: '#d9b464', backdrop_color: '#0a1230' },
        handler: async (r) => {
          try {
            const v = await api('/api/pass/verify', { method: 'POST', body: { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature, email } });
            activatePass(v);
          } catch (e) { err(`${e.message} (Payment ID: ${r.razorpay_payment_id})`); }
        },
        modal: { ondismiss: () => { btn.disabled = false; btn.textContent = `Unlock for ₹${META.pass.price} · UPI / Card`; } },
      });
      rzp.on('payment.failed', (r) => err(r.error?.description || 'Payment failed. No money was taken — please try again.'));
      rzp.open();
    } catch (e) {
      err(e.message); btn.disabled = false; btn.textContent = `Unlock for ₹${META.pass.price} · UPI / Card`;
    }
  };
  $('#rsBtn').onclick = async () => {
    try { activatePass(await api('/api/pass/restore', { method: 'POST', body: { email: $('#rsEmail').value, paymentId: $('#rsPay').value } })); } catch (e) { err(e.message); }
  };
  dlg.showModal();
}
/** Inside the Play Store / App Store apps: members restore their pass; there is no checkout. */
function openRestoreOnly(dlg) {
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb"></div><p class="eyebrow">Astaara</p><h2 class="shimmer">Astaara Pass</h2>
      <p>Already a member? Sign in to unlock everything on this phone.</p></div>
    <label>Email used for your pass<input type="email" id="rsEmail" autocomplete="email"></label>
    <label>Payment ID <small class="muted">(starts with pay_, in your receipt email)</small><input id="rsPay" placeholder="pay_…"></label>
    <p class="error" id="pwErr" hidden></p>
    <button class="btn primary pw-pay" id="rsBtn">Unlock my pass</button>
    <div class="btn-row" style="justify-content:center;margin-top:8px"><button class="btn small" id="pwClose">Close</button></div>`;
  $('#pwClose').onclick = () => dlg.close();
  $('#rsBtn').onclick = async () => {
    try { activatePass(await api('/api/pass/restore', { method: 'POST', body: { email: $('#rsEmail').value, paymentId: $('#rsPay').value } })); }
    catch (e) { $('#pwErr').textContent = e.message; $('#pwErr').hidden = false; }
  };
  dlg.showModal();
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-install]')) { e.preventDefault(); openInstallSheet('button'); } });
document.addEventListener('click', (e) => { if (e.target.closest('[data-paywall]')) { e.preventDefault(); openPaywall(); } });

// ---------- KUNDLI ----------
const HOUSE_POS = { 1: [200, 110], 2: [100, 45], 3: [45, 100], 4: [110, 200], 5: [45, 300], 6: [100, 355], 7: [200, 290], 8: [300, 355], 9: [355, 300], 10: [290, 200], 11: [355, 100], 12: [300, 45] };

function northChart(lagnaSign, planets, label) {
  const byHouse = {};
  for (const [name, pl] of Object.entries(planets)) {
    const h = ((pl.sign - lagnaSign + 12) % 12) + 1;
    (byHouse[h] ||= []).push(PLANET_ABBR[name] + (pl.retrograde && name !== 'Rahu' && name !== 'Ketu' ? '℞' : ''));
  }
  const cells = Object.entries(HOUSE_POS).map(([h, [x, y]]) => {
    const sign = ((lagnaSign + Number(h) - 1) % 12) + 1;
    const pls = byHouse[h] || [];
    const lines = [];
    for (let i = 0; i < pls.length; i += 2) lines.push(pls.slice(i, i + 2).join(' '));
    return `<text class="hnum" x="${x}" y="${y - 14}" text-anchor="middle">${sign}</text>
      ${lines.map((l, i) => `<text class="pl ${h === '1' && i === 0 ? '' : ''}" x="${x}" y="${y + 4 + i * 15}" text-anchor="middle">${l}</text>`).join('')}`;
  }).join('');
  return `<svg class="kundli draw" viewBox="0 0 400 400" role="img" aria-label="${esc(label)}">
    <rect pathLength="1" x="2" y="2" width="396" height="396"/>
    <line pathLength="1" x1="2" y1="2" x2="398" y2="398"/><line pathLength="1" x1="398" y1="2" x2="2" y2="398"/>
    <line pathLength="1" x1="200" y1="2" x2="2" y2="200"/><line pathLength="1" x1="2" y1="200" x2="200" y2="398"/>
    <line pathLength="1" x1="200" y1="398" x2="398" y2="200"/><line pathLength="1" x1="398" y1="200" x2="200" y2="2"/>
    <text class="asc" x="200" y="186" text-anchor="middle" font-size="11">${label === 'Lagna chart' ? 'Asc' : 'Moon'}</text>
    ${cells}</svg>`;
}

async function renderKundli() {
  track('kundli_view');
  const view = $('#view-kundli');
  if (profile.mode !== 'birth') {
    view.innerHTML = `<div class="card"><h2>Your Kundli</h2><p>A Janma Kundli needs your birth date, time and place. Add them to unlock your Lagna, all nine grahas, Vimshottari Dasha, Manglik check and your <i>real</i> Vedic sun sign.</p><button class="btn primary" id="addBirth">Add birth details</button></div>`;
    $('#addBirth').onclick = () => { profile.mode = 'birth'; openOnboarding(); };
    return;
  }
  view.innerHTML = '<div class="skeleton" style="height:380px"></div>';
  let c;
  try { c = await api('/api/chart', { method: 'POST', body: profile.birth }); } catch (e) { view.innerHTML = `<div class="card error">${esc(e.message)}</div>`; return; }
  const lagnaSign = c.lagna ? c.lagna.sign : c.moonSign.index;
  const label = c.lagna ? 'Lagna chart' : 'Chandra chart';
  const now = Date.now();
  const westernDiff = c.westernSunSign !== c.sunSign.english;

  view.innerHTML = `
  <div class="hero"><h1>Janma Kundli</h1><p class="muted">${esc(profile.name || 'Your')} chart · ${fmtDate(profile.birth.date + 'T00:00:00Z', 0)}${c.timeKnown ? ` · ${profile.birth.time}` : ' · time unknown'}</p></div>

  <div class="card glow">
    <div class="grid3 trio">
      <div class="lucky"><div class="k">Lagna</div><div class="v">${c.lagna ? `${c.lagna.rashi}` : '—'}</div><div class="small muted">${c.lagna ? c.lagna.degree : 'needs birth time'}</div></div>
      <div class="lucky"><div class="k">Rashi (Moon)</div><div class="v">${c.moonSign.symbol}\uFE0E ${c.moonSign.name}</div><div class="small muted">${c.moonSign.english}${c.moonUncertain ? ' · uncertain' : ''}</div></div>
      <div class="lucky"><div class="k">Nakshatra</div><div class="v">${c.nakshatra.name}</div><div class="small muted">pada ${c.nakshatra.pada} · lord ${c.nakshatra.lord}</div></div>
    </div>
    ${c.moonUncertain ? '<p class="small error">The Moon changed sign on your birth date — add your birth time for an accurate Rashi.</p>' : ''}
  </div>

  ${constellationCard(c)}

  ${westernDiff ? `<div class="card"><div class="eyebrow">Plot twist</div><h3>You're not really a ${c.westernSunSign} ☀️</h3>
    <p>Western astrology uses the tropical zodiac. Vedic astrology uses the actual star positions (sidereal), which have drifted ~24° due to precession. Your Vedic Sun is in <b>${c.sunSign.name} (${c.sunSign.english})</b> — and in Jyotish your Moon sign, <b>${c.moonSign.name}</b>, matters even more.</p></div>` : ''}

  <div class="card">
    <h3>${label}</h3>
    ${northChart(lagnaSign, c.planets, label)}
    <p class="small muted" style="text-align:center">North Indian style · numbers are signs (1 = Mesha) · ℞ retrograde</p>
  </div>

  <div class="card"><h3>Grahas at birth</h3><div class="scroll-x"><table class="planets">
    <tr><th>Graha</th><th>Rashi</th><th>Degree</th><th>Nakshatra</th>${c.lagna ? '<th>House</th>' : ''}</tr>
    ${Object.entries(c.planets).map(([k, p]) => `<tr><td>${k}${p.retrograde && k !== 'Rahu' && k !== 'Ketu' ? ' ℞' : ''}</td><td>${p.rashi}</td><td>${p.degree}</td><td>${p.nakshatra.name} ${p.nakshatra.pada}</td>${c.lagna ? `<td>${p.house}</td>` : ''}</tr>`).join('')}
  </table></div></div>

  ${c.locked ? `<div class="card"><div class="eyebrow">Vimshottari Dasha · Manglik · Sade Sati</div><h3>The periods shaping your life</h3>${lockTeaser('Your current Mahadasha, the decades ahead, and your Manglik & Sade Sati analysis')}</div>` : ''}
  ${c.dasha ? `<div class="card"><div class="eyebrow">Vimshottari Dasha</div>
    <h3>${c.dasha.maha} Mahadasha · ${c.dasha.antar} Antardasha</h3>
    <p>A chapter of ${esc(c.dasha.theme)}. Current sub-period ends ${fmtDate(c.dasha.antarEnd)}${c.dasha.nextAntar ? `, then ${c.dasha.nextAntar} Antardasha begins` : ''}.</p>
    <div class="timeline">${c.timeline.map((d) => `<div class="${now >= new Date(d.start) && now < new Date(d.end) ? 'current' : ''}"><span>${d.lord}</span><span class="muted">${new Date(d.start).getUTCFullYear()} – ${new Date(d.end).getUTCFullYear()}</span></div>`).join('')}</div>
  </div>` : ''}

  ${c.locked ? '' : `<div class="grid2">
    <div class="card"><h3>Manglik check</h3>
      <p>${c.manglik.fromLagna === null ? 'From Lagna: needs birth time.' : `From Lagna: <b>${c.manglik.fromLagna ? 'Mars dosha present' : 'No Mars dosha'}</b>.`}<br>From Moon: <b>${c.manglik.fromMoon ? 'Mars dosha present' : 'No Mars dosha'}</b>.</p>
      <p class="small muted">Classical rule: Mars in the 1st, 2nd, 4th, 7th, 8th or 12th. Many cancellations exist (e.g. both partners Manglik, Mars in own/exalted sign) — consult an astrologer before any marriage decision.</p></div>
    <div class="card"><h3>Sade Sati</h3><p>${c.sadeSati ? '<span class="pill bad">Active now</span> Saturn is transiting the 12th, 1st or 2nd from your Moon. Discipline, patience and Saturday seva help.' : '<span class="pill good">Not active</span> Saturn is not within one sign of your natal Moon.'}</p></div>
  </div>`}`;
  reveal(view);
  $('#saveConst').onclick = () => shareConstellation(c).catch(() => toast('Could not create the image on this device'));
}

// ---------- PANCHANG ----------
async function renderPanchang(date) {
  const view = $('#view-panchang');
  const p0 = profile.place;
  if (!date) view.innerHTML = '<div class="skeleton" style="height:400px"></div>';
  let p;
  try { p = await api(`/api/panchang?lat=${p0.lat}&lon=${p0.lon}&tz=${p0.tz}${date ? `&date=${date}` : ''}`); } catch (e) { view.innerHTML = `<div class="card error">${esc(e.message)}</div>`; return; }
  const now = Date.now();
  view.innerHTML = `
  <div class="hero"><h1>Panchang</h1><p class="muted">${esc(p0.name)} · ${p.vara.name} (${p.vara.english}) · ${p.date}</p>
    <input type="date" id="pDate" value="${p.date}" style="max-width:200px;margin:6px auto 0"></div>
  ${p.festivals.length ? `<div class="card glow"><h3>Observances</h3><ul class="list">${p.festivals.map((f) => `<li data-icon="✦">${esc(f)}</li>`).join('')}</ul></div>` : ''}
  <div class="card"><h3>The five limbs</h3>
    <div class="timewin"><span><b>Vara</b> · ${p.vara.name}</span><span>ruled by ${p.vara.lord}</span></div>
    <div class="timewin"><span><b>Tithi</b> · ${p.tithi.paksha} ${p.tithi.name} <span class="small muted">${esc(p.tithi.group)}</span></span><span>till ${fmtWhen(p.tithi.end)}</span></div>
    <div class="timewin"><span><b>Nakshatra</b> · ${p.nakshatra.name} ${p.nakshatra.pada} <span class="small muted">${esc(p.nakshatra.keyword)}</span></span><span>till ${fmtWhen(p.nakshatra.end)}</span></div>
    <div class="timewin"><span><b>Yoga</b> · ${p.yoga.name} <span class="pill ${p.yoga.quality === 'good' ? 'good' : 'bad'}">${p.yoga.quality}</span></span><span>till ${fmtWhen(p.yoga.end)}</span></div>
    <div class="timewin"><span><b>Karana</b> · ${p.karana.name}</span><span>${p.karana.isVishti ? '<span class="pill bad">Bhadra</span>' : ''}</span></div>
  </div>
  <div class="card"><h3>Sun & Moon</h3>
    <div class="timewin"><span>🌅 Sunrise</span><span>${fmtTime(p.sunrise)}</span></div>
    <div class="timewin"><span>🌇 Sunset</span><span>${fmtTime(p.sunset)}</span></div>
    <div class="timewin"><span>🌙 Moon in ${p.moonSign.name} (${p.moonSign.english})</span><span>till ${fmtWhen(p.moonSign.end)}</span></div>
    <div class="timewin"><span>☀️ Sun in ${p.sunSign.name} (${p.sunSign.english})</span><span>Ayanamsa ${p.ayanamsa.toFixed(3)}°</span></div>
  </div>
  <div class="card"><h3>Muhurta windows</h3>
    <div class="timewin"><span>🕉️ Brahma Muhurta</span><span>${fmtTime(p.brahmaMuhurta.start)} – ${fmtTime(p.brahmaMuhurta.end)}</span></div>
    <div class="timewin"><span>✨ Abhijit${p.abhijit.avoid ? ' (avoid — Wednesday)' : ''}</span><span>${fmtTime(p.abhijit.start)} – ${fmtTime(p.abhijit.end)}</span></div>
    <div class="timewin avoid"><span>⛔ Rahu Kaal</span><span>${fmtTime(p.rahuKaal.start)} – ${fmtTime(p.rahuKaal.end)}</span></div>
    <div class="timewin avoid"><span>⚠️ Yamaganda</span><span>${fmtTime(p.yamaganda.start)} – ${fmtTime(p.yamaganda.end)}</span></div>
    <div class="timewin avoid"><span>⚠️ Gulika Kaal</span><span>${fmtTime(p.gulika.start)} – ${fmtTime(p.gulika.end)}</span></div>
    <div class="timewin"><span>🧭 Disha Shool</span><span>avoid travelling ${p.dishaShool}</span></div>
  </div>
  <div class="card"><h3>Hora — planetary hours</h3><p class="small muted">Plan each task in the hora of its planet.</p>
    ${p.horas.map((h) => `<div class="timewin ${now >= new Date(h.start) && now < new Date(h.end) ? 'now' : ''}"><span>${h.day ? '☀' : '☾'} <b>${h.lord}</b> <span class="small muted">${esc(h.use)}</span></span><span>${fmtTime(h.start)}</span></div>`).join('')}
  </div>`;
  reveal(view);
  $('#pDate').onchange = (e) => renderPanchang(e.target.value);
}

// ---------- MANIFESTING AUDIO ----------
const BATH_AFFIRMATIONS = {
  'glow-up': ['My skin glows with health.', 'I become more beautiful every day.', 'My face is clear, radiant and bright.', 'I carry myself with grace.'],
  'self-love': ['I love and accept myself fully.', 'I am enough exactly as I am.', 'I speak to myself with kindness.', 'I deserve good things.'],
  love: ['I attract a loving, loyal partner.', 'Love flows easily to me.', 'I am worthy of deep love.', 'My relationships are healthy and joyful.'],
  confidence: ['I am confident and self-assured.', 'I speak up and people listen.', 'I trust myself completely.', 'I shine wherever I go.'],
  wealth: ['Money flows to me easily.', 'I am a magnet for abundance.', 'My income grows every month.', 'I manage money wisely.'],
  study: ['I understand everything I study.', 'My memory is sharp and clear.', 'I stay focused for hours.', 'I perform brilliantly in exams.'],
  calm: ['I am safe and calm.', 'My breath slows and my mind relaxes.', 'I release all worry.', 'Peace lives in me.'],
  sleep: ['My body is heavy and relaxed.', 'I fall asleep easily.', 'I sleep deeply through the night.', 'I wake up refreshed.'],
  discipline: ['I do what I said I would do.', 'I love my daily routine.', 'Hard work feels natural to me.', 'I finish what I start.'],
  fitness: ['My body is strong and energetic.', 'I love moving my body.', 'I become fitter every day.', 'I have endless stamina.'],
};

async function renderAudio() {
  const view = $('#view-audio');
  const cat = store.get('subCat', '');
  view.innerHTML = '<div class="skeleton"></div>';
  let items = [];
  try { items = await api('/api/audio'); } catch { /* offline */ }
  const cats = META.categories;
  const recommended = lastReading?.reading.audioCategory;
  const shown = cat ? items.filter((s) => s.category === cat) : items;
  const bathCat = BATH_AFFIRMATIONS[cat] ? cat : BATH_AFFIRMATIONS[recommended] ? recommended : 'self-love';

  view.innerHTML = `
  <div class="hero"><h1>Manifesting audio</h1><p class="muted">Reprogram the mind. Align with the stars.</p></div>

  <details class="card">
    <summary><b>New here? What is manifesting audio?</b></summary>
    <p>Manifesting audio is a track where positive affirmations are layered softly beneath music or nature sounds. You listen daily — your conscious mind relaxes while the repeated messages sink in.</p>
    <p>India already knows this idea: <b>mantra japa</b>. Chanting “Om Namah Shivaya” 108 times works through repetition and intention. Manifesting audio is the modern, headphone-friendly cousin — repetition + belief + consistency.</p>
    <p class="small muted">How to listen: once or twice a day, at low-to-medium volume, with headphones. Never while driving. Pair it with action — affirmations work best when you also do the work. They are a self-improvement practice, not a medical treatment.</p>
  </details>

  ${recommended ? `<div class="card glow"><div class="eyebrow">Cosmic match for today</div>
    <p>${esc(lastReading.reading.remedy.planet)} needs support in your chart today, so your stars recommend <b>${esc(cats[recommended]?.label)}</b>.</p>
    <button class="btn small" data-filter="${recommended}">Show ${esc(cats[recommended]?.label)}</button></div>` : ''}

  <div class="chips">
    <button class="chip ${!cat ? 'active' : ''}" data-filter="">All</button>
    ${Object.entries(cats).map(([k, c]) => `<button class="chip ${cat === k ? 'active' : ''}" data-filter="${k}">${CAT_EMOJI[k] || '✦'} ${esc(c.label)}</button>`).join('')}
  </div>

  ${shown.length ? `<div class="subs">${shown.map((s) => `<button class="sub-card ${s.locked ? 'is-locked' : ''}" data-id="${s.id}" ${s.locked ? 'data-paywall' : ''}>${s.premium ? '<span class="sub-badge">✦ Pass</span>' : ''}
      <div class="sub-cover" style="background:linear-gradient(135deg,${PLANET_GRADIENT[s.planet] || PLANET_GRADIENT.Venus})">${CAT_EMOJI[s.category] || '✦'}</div>
      <div class="sub-body"><h4>${esc(s.title)}</h4><div class="small muted">${esc(cats[s.category]?.label || '')} · ${s.planet}${s.durationMin ? ` · ${s.durationMin} min` : ''}</div>
      <div class="small muted">▶ ${s.plays} · ♥ ${s.likes}</div></div></button>`).join('')}</div>`
    : `<div class="card"><p class="muted">${items.length ? 'No manifesting audio in this category yet.' : 'New manifesting audio is being channelled — check back soon.'} Meanwhile, try a Cosmic Sound Bath below ✨</p></div>`}

  <div class="card bath" id="bath">
    <div class="eyebrow">Create your own</div>
    <h3 style="justify-content:center">Cosmic Sound Bath</h3>
    <p class="small muted">A tanpura-style drone tuned to 136.1 Hz (the “Om” frequency) with a gentle theta binaural beat, while your affirmations are whispered just below hearing. Use headphones.</p>
    <div class="orb-wrap">${yantra(260)}<div class="orb"></div></div>
    <div class="aff-flow" id="bathText">&nbsp;</div>
    <label>Affirmations (one per line)<textarea id="bathAff">${esc(BATH_AFFIRMATIONS[bathCat].join('\n'))}</textarea></label>
    <div class="row">
      <label class="grow">Length <select id="bathMin">${isPro() ? '<option>5</option><option selected>10</option><option>20</option><option>30</option>' : '<option selected>5</option>'}</select>${isPro() ? '' : '<small><a href="#" data-paywall>Astaara Pass unlocks 10–30 min sessions</a></small>'}</label>
      <label class="check"><input type="checkbox" id="bathShow" checked> Show words</label>
    </div>
    <button class="btn primary" id="bathBtn">Begin ✦</button>
  </div>`;

  reveal(view);
  $$('[data-filter]', view).forEach((b) => { b.onclick = () => { store.set('subCat', b.dataset.filter); renderAudio(); }; });
  $$('.sub-card:not(.is-locked)', view).forEach((b) => { b.onclick = () => openPlayer(items.find((s) => s.id === b.dataset.id)); });
  $('#bathBtn').onclick = toggleBath;
}

function openPlayer(s) {
  track('audio_play', s.premium ? 'premium' : 'free');
  const dlg = $('#player');
  const liked = store.get('liked', []);
  dlg.innerHTML = `
    <h2>${esc(s.title)}</h2>
    <p class="small muted">${esc(META.categories[s.category]?.label)} · ruled by ${s.planet} · ${esc(META.planets[s.planet]?.mantra || '')}</p>
    ${s.youtubeId ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(s.youtubeId)}" title="${esc(s.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>` : ''}
    ${s.hasAudio && !s.locked ? '<audio controls preload="metadata"></audio>' : ''}
    ${s.description ? `<p>${esc(s.description)}</p>` : ''}
    ${s.affirmations?.length ? `<details><summary>Affirmations in this track (${s.affirmations.length})</summary><ul class="list">${s.affirmations.map((a) => `<li data-icon="✦">${esc(a)}</li>`).join('')}</ul></details>` : ''}
    <p class="small muted">Best time: during ${s.planet} hora or on ${META.planets[s.planet]?.day}. Listen at low volume, never while driving.</p>
    <div class="btn-row"><button class="btn" id="likeBtn" ${liked.includes(s.id) ? 'disabled' : ''}>♥ ${liked.includes(s.id) ? 'Loved' : 'Love it'}</button><button class="btn" id="closePlayer">Close</button></div>`;
  let counted = false;
  const count = () => { if (!counted) { counted = true; api(`/api/audio/${s.id}/play`, { method: 'POST' }).catch(() => {}); } };
  const audio = $('audio', dlg);
  audio?.addEventListener('play', count);
  if (audio) {
    // Private files get a fresh, short-lived link each time the player opens.
    api(`/api/audio/${s.id}/listen`)
      .then(({ url }) => { audio.src = url; })
      .catch((e) => { audio.insertAdjacentHTML('afterend', `<p class="error small">${esc(e.message)}</p>`); });
  }
  if (s.youtubeId) setTimeout(count, 15000);
  $('#likeBtn').onclick = async () => {
    try { await api(`/api/audio/${s.id}/like`, { method: 'POST' }); store.set('liked', [...liked, s.id]); $('#likeBtn').disabled = true; $('#likeBtn').textContent = '♥ Loved'; } catch { /* ignore */ }
  };
  $('#closePlayer').onclick = () => dlg.close();
  dlg.addEventListener('close', () => { dlg.innerHTML = ''; }, { once: true });
  dlg.showModal();
}

// Web Audio sound bath
let bath = null;
let resumeTanpuraAfterBath = false;
function toggleBath() {
  if (bath) { stopBath(); return; }
  const lines = $('#bathAff').value.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!lines.length) { toast('Add at least one affirmation'); return; }
  resumeTanpuraAfterBath = tanpuraOn();
  stopTanpura(0.8);
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  master.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 4);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(master);
  const oscs = [];
  const base = 136.1;
  [[1, 0.5], [1.5, 0.28], [2, 0.22], [1.002, 0.25], [0.5, 0.3]].forEach(([mul, vol]) => {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = base * mul;
    const g = ctx.createGain(); g.gain.value = vol * 0.35;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.1;
    const lg = ctx.createGain(); lg.gain.value = vol * 0.12; lfo.connect(lg); lg.connect(g.gain); lfo.start();
    o.connect(g); g.connect(lp); o.start(); oscs.push(o, lfo);
  });
  // theta binaural beat: 200 Hz left, 206 Hz right
  [[200, -1], [206, 1]].forEach(([f, pan]) => {
    const o = ctx.createOscillator(); o.frequency.value = f;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; o.connect(g); g.connect(p); p.connect(master); } else { o.connect(g); g.connect(master); }
    o.start(); oscs.push(o);
  });
  let i = 0;
  const speak = () => {
    const line = lines[i % lines.length]; i++;
    if ($('#bathShow')?.checked) { const t = $('#bathText'); t.style.opacity = 0; setTimeout(() => { t.textContent = line; t.style.opacity = 1; }, 600); }
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(line); u.volume = 0.12; u.rate = 0.85; u.pitch = 0.9;
      speechSynthesis.speak(u);
    }
  };
  speak();
  const timer = setInterval(speak, 6000);
  const minutes = Number($('#bathMin').value);
  const stopper = setTimeout(stopBath, minutes * 60000);
  bath = { ctx, master, oscs, timer, stopper };
  $('#bath').classList.add('playing');
  $('#bathBtn').textContent = 'End session';
}
function stopBath() {
  if (!bath) return;
  const { ctx, master, timer, stopper } = bath;
  clearInterval(timer); clearTimeout(stopper);
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  master.gain.linearRampToValueAtTime(0, ctx.currentTime + 2);
  setTimeout(() => ctx.close(), 2200);
  bath = null;
  const sessions = store.get('bathSessions', 0) + 1; store.set('bathSessions', sessions);
  $('#bath')?.classList.remove('playing');
  if ($('#bathBtn')) $('#bathBtn').textContent = 'Begin ✦';
  toast(`🌀 Session complete · ${sessions} total`);
  if (resumeTanpuraAfterBath) setTimeout(() => { startTanpura(); syncSoundBtn(); }, 2500);
}
window.addEventListener('hashchange', () => { if (bath && location.hash !== '#audio') stopBath(); });

// ---------- ASK ----------
const SUGGESTED = [
  'When will I get married?', 'Is this a good time to change jobs?', 'How can I reduce Sade Sati effects?',
  'Which manifesting audio should I listen to this week?', 'What does my current Mahadasha mean for my career?', 'Is today good for a first date?',
];

function renderAsk() {
  const view = $('#view-ask');
  const history = store.get('askHistory', []);
  view.innerHTML = `
  <div class="hero"><h1>Ask Astaara</h1><p class="muted">Answers grounded in your real chart and today's sky.</p></div>
  ${!META.aiEnabled ? '<div class="card"><p class="muted">Astaara is resting — the server owner needs to add an Anthropic API key. Your daily readings still work fully.</p></div>' : ''}
  ${profile.mode !== 'birth' ? '<div class="card small muted">Tip: add your birth details for answers based on your full Kundli and Dasha.</div>' : ''}
  ${META.aiEnabled && !isPro() ? '<div class="card small"><span class="pill gold">1 free question today</span> <a href="#" data-paywall>Astaara Pass</a> unlocks unlimited questions.</div>' : ''}
  <div class="qa" id="qa">${history.map((h) => `<div class="bubble q">${esc(h.q)}</div><div class="bubble a">${esc(h.a)}</div>`).join('')}</div>
  <div class="chips">${SUGGESTED.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <div class="card">
    <label>Your question<textarea id="askQ" maxlength="800" placeholder="Ask about love, career, timing, remedies…"></textarea></label>
    <button class="btn primary" id="askBtn" ${META.aiEnabled ? '' : 'disabled'}>Ask ✦</button>
  </div>`;
  reveal(view);
  $$('[data-q]', view).forEach((b) => { b.onclick = () => { $('#askQ').value = b.dataset.q; $('#askQ').focus(); }; });
  $('#askBtn').onclick = async () => {
    const q = $('#askQ').value.trim();
    if (q.length < 3) return;
    const btn = $('#askBtn'); btn.disabled = true; btn.textContent = 'Consulting the stars…';
    const qa = $('#qa');
    qa.insertAdjacentHTML('beforeend', `<div class="bubble q">${esc(q)}</div><div class="bubble a" id="pending">✦ ✦ ✦</div>`);
    try {
      track('ask', isPro() ? 'pro' : 'free');
      const { answer } = await api('/api/ask', { method: 'POST', body: requestBody({ question: q }) });
      $('#pending').textContent = answer; $('#pending').removeAttribute('id');
      store.set('askHistory', [...history, { q, a: answer }].slice(-20));
      $('#askQ').value = '';
    } catch (e) {
      $('#pending').textContent = e.message; $('#pending').removeAttribute('id');
      if (e.status === 402) openPaywall();
    }
    btn.disabled = false; btn.textContent = 'Ask ✦';
  };
}

// ---------- STUDIO (creator uploads) ----------
async function renderStudio() {
  const view = $('#view-studio');
  const token = store.get('adminToken');
  if (!token) {
    view.innerHTML = `<div class="card"><h2>Creator Studio</h2><p class="muted">Post your manifesting audio here.</p>
      <label>Password<input type="password" id="adminPw" autocomplete="current-password"></label>
      <p class="error" id="loginErr" hidden></p><button class="btn primary" id="loginBtn">Enter</button></div>`;
    $('#loginBtn').onclick = async () => {
      try {
        const { token: t } = await api('/api/admin/login', { method: 'POST', body: { password: $('#adminPw').value } });
        store.set('adminToken', t); renderStudio();
      } catch (e) { $('#loginErr').textContent = e.message; $('#loginErr').hidden = false; }
    };
    return;
  }
  const items = await api('/api/audio').catch(() => []);
  view.innerHTML = `
  <div class="card" id="analyticsBox"><p class="muted">Loading growth numbers…</p></div>
  <div class="card"><h2>New manifesting audio</h2>
    <form id="subForm">
      <label>Title<input name="title" required maxlength="120" placeholder="Desi Glow-Up · Clear Skin & Confidence"></label>
      <div class="row">
        <label class="grow">Category<select name="category">${Object.entries(META.categories).map(([k, c]) => `<option value="${k}">${esc(c.label)} (${c.planet})</option>`).join('')}</select></label>
        <label style="width:110px">Minutes<input name="durationMin" type="number" min="1" max="600"></label>
      </div>
      <label>Description<textarea name="description" maxlength="1500" placeholder="What it does, how to listen, results to expect…"></textarea></label>
      <label>Affirmations (one per line — shown to listeners)<textarea name="affirmations"></textarea></label>
      ${META.uploads === 'none'
        ? '<p class="small muted">To upload audio files here, connect <b>Vercel Blob</b> to this project. YouTube links work right away.</p>'
        : `<label>Audio file (mp3 / m4a / wav, max ${META.uploads === 'blob' ? '200' : '80'} MB)<input type="file" name="audio" accept="audio/*"></label>`}
      <label>…or YouTube link<input name="youtubeUrl" placeholder="https://youtu.be/…"></label>
      <label class="check"><input type="checkbox" name="premium" value="true"> ✦ Astaara Pass only (premium track)</label>
      <p class="error" id="subErr" hidden></p>
      <button class="btn primary" id="subBtn">Publish ✦</button>
    </form>
  </div>
  <div class="card"><h3>Published (${items.length})</h3>
    ${items.map((s) => `<div class="timewin"><span>${CAT_EMOJI[s.category] || '✦'} ${esc(s.title)} <span class="small muted">▶ ${s.plays} ♥ ${s.likes}</span></span><button class="btn small" data-del="${s.id}">Delete</button></div>`).join('') || '<p class="muted">Nothing yet.</p>'}
    <button class="btn small" id="logout" style="margin-top:8px">Log out</button>
  </div>`;
  const auth = { Authorization: `Bearer ${token}` };
  renderAnalytics(auth);
  $('#subForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#subBtn'); btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      const form = new FormData(e.target);
      const file = form.get('audio');
      if (META.uploads === 'blob' && file && file.size) {
        // Straight from the browser to Vercel Blob, so large files never pass through the server.
        const { upload } = await import('/vendor/blob-upload.js');
        const blob = await upload(`audio/${file.name.replace(/[^\w.-]+/g, '-')}`, file, {
          access: META.blobAccess || 'private', handleUploadUrl: '/api/audio/upload-token', clientPayload: token, multipart: file.size > 20 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => { btn.textContent = `Uploading… ${Math.round(percentage)}%`; },
        });
        form.delete('audio');
        form.set('audioUrl', blob.url);
      }
      await api('/api/audio', { method: 'POST', body: form, headers: auth });
      toast('Published ✨'); renderStudio();
    } catch (err) {
      if (/login/i.test(err.message)) { store.set('adminToken', null); renderStudio(); return; }
      $('#subErr').textContent = err.message; $('#subErr').hidden = false; btn.disabled = false; btn.textContent = 'Publish ✦';
    }
  };
  $$('[data-del]', view).forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Delete this track permanently?')) return;
      await api(`/api/audio/${b.dataset.del}`, { method: 'DELETE', headers: auth }).catch((e) => toast(e.message));
      renderStudio();
    };
  });
  $('#logout').onclick = () => { store.set('adminToken', null); renderStudio(); };
}

// ---------- STUDIO ANALYTICS ----------
const fmtN = (n) => (n == null ? '–' : n >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const fmtP = (p) => (p == null ? '–' : `${p}%`);

function dayBars(series) {
  const W = 600, H = 170, pad = { l: 34, r: 6, t: 10, b: 22 };
  const max = Math.max(4, ...series.map((d) => d.active));
  const step = 10 ** Math.floor(Math.log10(max)); const top = Math.ceil(max / step) * step;
  const bw = (W - pad.l - pad.r) / series.length;
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / top);
  const grid = [0, top / 2, top].map((v) => `<line class="dg" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text class="dt" x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmtN(v)}</text>`).join('');
  const bars = series.map((d, i) => {
    const x = pad.l + i * bw + 1; const h = Math.max(0, y(0) - y(d.active));
    const label = `${d.date.slice(5)} · ${d.active} active · ${d.newUsers} new${d.paid ? ` · ${d.paid} paid` : ''}`;
    return `<g class="db" data-tip="${label}"><rect class="hit" x="${x - 1}" y="${pad.t}" width="${bw}" height="${H - pad.t - pad.b}"/>
      ${h > 0 ? `<path class="bar" d="M${x},${y(0)} V${y(d.active) + Math.min(4, h)} q0,-${Math.min(4, h)} ${Math.min(4, h)},-${Math.min(4, h)} H${x + bw - 2 - Math.min(4, h)} q${Math.min(4, h)},0 ${Math.min(4, h)},${Math.min(4, h)} V${y(0)} Z"/>` : ''}</g>`;
  }).join('');
  const ticks = series.map((d, i) => (i % 7 === 6 || i === series.length - 1 ? `<text class="dt" x="${pad.l + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${d.date.slice(8)}/${d.date.slice(5, 7)}</text>` : '')).join('');
  return `<div class="dchart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Active devices per day, last 30 days">${grid}${bars}${ticks}</svg><div class="dtip" hidden></div></div>`;
}

function hbars(rows, total) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return rows.map(([label, v]) => `<div class="hb" title="${esc(label)}: ${v}${total ? ` (${Math.round((v / total) * 100)}%)` : ''}">
    <span class="hb-l">${esc(label)}</span><span class="hb-t"><i style="width:${(v / max) * 100}%"></i></span><b>${fmtN(v)}</b></div>`).join('');
}

async function renderAnalytics(auth) {
  const box = $('#analyticsBox');
  if (!box) return;
  let a;
  try { a = await api('/api/admin/analytics', { headers: auth }); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const k = a.kpis;
  const top = a.funnel[0].users || 0;
  box.innerHTML = `
    <div class="dash-head"><h2>📈 Growth</h2><span class="small muted">Anonymous device counts · IST days · today ${a.today}</span></div>
    <div class="tiles">
      <div class="tile"><small>Active today</small><b>${fmtN(k.activeToday)}</b><span>${fmtN(k.newToday)} new</span></div>
      <div class="tile"><small>New devices, 30 days</small><b>${fmtN(k.new30)}</b><span>toward 1L 🎯</span></div>
      <div class="tile"><small>Passes sold, 30 days</small><b>${fmtN(k.paid30)}</b><span>${fmtP(k.new30 ? Math.round((k.paid30 / k.new30) * 1000) / 10 : null)} of new</span></div>
      <div class="tile"><small>Come back next day</small><b>${fmtP(k.retention.d1)}</b><span>D7 ${fmtP(k.retention.d7)} · D30 ${fmtP(k.retention.d30)}</span></div>
    </div>
    <h3>Active devices per day</h3>
    ${dayBars(a.series)}
    <div class="grid2 dash-grid">
      <div><h3>Funnel, last 7 days</h3>${a.funnel.map((f) => `<div class="hb" title="${esc(f.step)}: ${f.users}">
        <span class="hb-l">${esc(f.step)}</span><span class="hb-t"><i style="width:${top ? (f.users / top) * 100 : 0}%"></i></span><b>${fmtN(f.users)}<small> ${top ? Math.round((f.users / top) * 100) : 0}%</small></b></div>`).join('')}</div>
      <div><h3>Where new people come from</h3>${a.sources.length ? hbars(a.sources, k.new30) : '<p class="muted small">No new devices yet.</p>'}
        <p class="small muted">Tag links with <code>?utm_source=instagram</code> (or <code>?ref=creatorname</code>) so they show up here.</p></div>
    </div>
    <div class="grid2 dash-grid">
      <div><h3>Home-screen installs, 7 days</h3>
        ${[['Opened in a browser', a.install.browserOpens], ['Saw the install sheet', a.install.sawSheet], ['Tapped install', a.install.tapped], ['Opened from Home Screen', a.install.installedOpens]].map(([l, v]) => `<div class="hb" title="${l}: ${v}"><span class="hb-l">${l}</span><span class="hb-t"><i style="width:${Math.min(100, (v / Math.max(1, a.install.browserOpens, a.install.installedOpens)) * 100)}%"></i></span><b>${fmtN(v)}</b></div>`).join('')}
        <p class="small muted">${a.install.inApp} saw it inside Instagram or another in-app browser, which can't install.</p></div>
      <div><h3>Astaara's notes</h3><p><b>${fmtP(a.notes.rate)}</b> of home-screen users turned them on <span class="muted small">(${a.notes.turnedOn} of ${a.notes.installedOpens}, 7 days)</span></p></div>
      <div><h3>Match 💞</h3><p><b>${fmtN(a.match.done)}</b> matched · <b>${fmtN(a.match.shared)}</b> shared · <b>${fmtN(a.match.invitesOpened)}</b> invite links opened <span class="muted small">(7 days)</span></p></div>
    </div>
    <h3>Retention by first day</h3>
    <div class="table-wrap"><table class="dtable"><thead><tr><th>First day</th><th>Devices</th><th>D1</th><th>D7</th><th>D30</th></tr></thead>
      <tbody>${a.cohorts.map((c) => `<tr><td>${c.date}</td><td>${c.users}</td><td>${fmtP(c.d1)}</td><td>${fmtP(c.d7)}</td><td>${fmtP(c.d30)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Cohorts appear after the first full day.</td></tr>'}</tbody></table></div>
    <details><summary class="small">All events, last 7 days</summary><div class="table-wrap"><table class="dtable"><tbody>${a.events.map(([e, n]) => `<tr><td>${esc(e)}</td><td>${n}</td></tr>`).join('')}</tbody></table></div></details>`;
  const tip = $('.dtip', box);
  $$('.db', box).forEach((g) => {
    const show = (ev) => {
      const r = box.querySelector('.dchart').getBoundingClientRect();
      tip.textContent = g.dataset.tip; tip.hidden = false;
      const x = (ev.touches?.[0]?.clientX ?? ev.clientX) - r.left;
      tip.style.left = `${Math.min(Math.max(x, 70), r.width - 70)}px`;
      $$('.db', box).forEach((o) => o.classList.toggle('on', o === g));
    };
    g.addEventListener('pointerenter', show); g.addEventListener('pointermove', show);
  });
  $('.dchart svg', box).addEventListener('pointerleave', () => { tip.hidden = true; $$('.db', box).forEach((o) => o.classList.remove('on')); });
}

// ---------- boot ----------
function syncSoundBtn() {
  const b = $('#soundBtn');
  b.classList.toggle('on', tanpuraOn());
  b.setAttribute('aria-pressed', String(tanpuraOn()));
  b.title = tanpuraOn() ? 'Mute tanpura' : 'Play ambient tanpura';
}
const soundPref = () => store.get('sound', true);

async function boot() {
  initCosmos();
  initLux();
  $('.portal')?.insertAdjacentHTML('beforeend', ornaments());
  const gate = portal(() => { if (soundPref()) { startTanpura(); syncSoundBtn(); } });
  $('#soundBtn').onclick = () => {
    if (tanpuraOn()) { stopTanpura(); store.set('sound', false); } else { startTanpura(); store.set('sound', true); }
    syncSoundBtn();
  };
  // Returning in the same session (no portal): begin the drone on the first touch.
  addEventListener('pointerdown', () => { if (soundPref() && !tanpuraOn() && !bath) { startTanpura(); syncSoundBtn(); } }, { once: true });
  try { META = await api('/api/meta'); } catch (e) {
    const why = e.status === 404 ? 'The server part of Astaara is not running (the API returned 404).' : e.message;
    document.querySelector('main').insertAdjacentHTML('afterbegin', `<div class="card" style="text-align:center"><h2>Astaara could not start</h2><p class="error">${esc(why)}</p><p class="small muted">If you run this site, open <a href="/api/health">/api/health</a> to see what is wrong.</p><button class="btn primary" onclick="location.reload()">Try again</button></div>`);
    return;
  }
  fillSelects();
  track('app_open', isInstalled() ? 'installed' : 'browser');
  syncInstallBar();
  $('#installBar .x').onclick = () => { sessionStorage.setItem('installBarClosed', '1'); syncInstallBar(); };
  $('#installBar .btn').onclick = () => { track('install_click', 'bar'); installPrompt ? promptInstall() : openInstallSheet('bar'); };
  maybeAskInstall('open');
  $('#passBtn').onclick = openPaywall;
  if (META.pass.enabled && store.get('pass')?.token) {
    api('/api/pass/status').then((st) => {
      PREMIUM = st.premium;
      if (!st.premium) store.set('pass', null);
      updatePassBadge();
    }).catch(() => {});
  }
  updatePassBadge();
  $$('.seg-btn').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
  $('#onboardForm').addEventListener('submit', saveOnboarding);
  $('#onboard').addEventListener('cancel', (e) => { if (!profile) e.preventDefault(); });
  $('#profileBtn').onclick = openOnboarding;
  window.addEventListener('hashchange', route);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open') location.href = e.data.url; });
  await gate;
  route();
}
boot();
