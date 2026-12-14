// Astaara client — vanilla JS, no build step.
import { initCosmos, burst, surge, yantra, portal, reveal, countUp } from './cosmos.js';
import { startMusic, stopMusic, musicOn, currentRaga } from './sound.js';
import { initLux, ornaments } from './lux.js';
import { initI18n, LANG_LIST, uiLang, setUiLang, langInfo } from './i18n.js';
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
  if (store.get('tester')) return;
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
      ...(store.get('wallet') ? { 'x-astaara-wallet': store.get('wallet') } : {}),
      ...(store.get('session') ? { 'x-astaara-session': store.get('session') } : {}),
      ...(store.get('tester') && store.get('adminToken') ? { 'x-astaara-admin': store.get('adminToken') } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    const e = new Error(data?.error || (data === null && res.ok ? 'The server sent something that is not Astaara data.' : `Request failed (${res.status})`));
    e.status = res.status; e.data = data;
    // The session ended (or was never there): go back to the sign-in screen, once.
    if (res.status === 401 && data?.signIn && !sessionStorage.getItem('reSignIn')) { sessionStorage.setItem('reSignIn', '1'); store.set('session', null); location.reload(); }
    throw e;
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

// ---------- time helpers (use the user's chosen place offset) ----------
const tzNow = () => profile?.place?.tz ?? 330;
function fmtTime(t, tz = tzNow()) {
  if (!t) return '·';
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
  if (!t) return '·';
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
  const body = { place: profile.place, lang: profile.lang, name: profile.name, persona: profile.persona,
    gender: profile.gender, relationship: profile.relationship, work: profile.work, focus: profile.focus,
    mood: todayMood() || undefined, streak: store.get('streak', { count: 0 }).count, ...extra };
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
    const milestones = { 3: 'Trishul streak: 3 days aligned!', 7: 'A full Vaara cycle: 7 days!', 27: 'All 27 Nakshatras visited!', 108: '108 days: your mala is complete 📿' };
    if (milestones[s.count]) setTimeout(() => toast(`🔥 ${milestones[s.count]}`), 900);
  }
  const el = $('#streak');
  el.hidden = false;
  el.textContent = `🔥 ${s.count}`;
  el.title = `${s.count}-day streak (best ${s.best})`;
}

// ---------- router ----------
const VIEWS = ['today', 'timing', 'people', 'match', 'reunite', 'chatread', 'kundli', 'panchang', 'gods', 'shiva', 'shivatalk', 'shivaindia', 'mulank', 'secret', 'year', 'studio'];
let currentView = null;
function route() {
  const hash = location.hash.slice(1).split('?')[0];
  const raw = hash === 'ask' || hash === 'gossip' ? 'shivatalk' : hash; // old Ask and Gossip links land on the chat with Shiva
  const name = VIEWS.includes(raw) ? raw : 'today';
  if (currentView && currentView !== name) surge();
  if (currentView === 'shivatalk' && name !== 'shivatalk') stopShivaGreeting();
  if (currentView === 'shiva' && name !== 'shiva') stopSanctumSound();
  document.documentElement.classList.toggle('on-shiva', name === 'shivatalk');
  currentView = name;
  $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
  const tab = ['match', 'reunite', 'chatread'].includes(name) ? 'people' : name === 'panchang' ? 'today' : name === 'year' || name === 'mulank' ? 'kundli' : ['shiva', 'shivatalk', 'shivaindia'].includes(name) ? 'gods' : name;
  $$('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  window.scrollTo({ top: 0 });
  if (!profile && !['studio', 'match'].includes(name)) { if (META?.auth?.google) runWizard().then(route); else openOnboarding(); return; }
  ({ today: renderToday, timing: renderTiming, people: renderPeople, secret: renderSecret, year: renderYear, match: renderMatch, reunite: renderReunite, chatread: renderChatRead, kundli: renderKundli, panchang: renderPanchang, gods: renderGods, shiva: renderShiva, shivatalk: renderShivaTalk, shivaindia: renderShivaIndia, mulank: renderMulank, studio: renderStudio })[name]();
}

// ---------- scroll polish: gold progress line, calmer top bar, the sky drifting away ----------
(() => {
  const bar = document.createElement('div'); bar.className = 'scroll-progress'; bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let ticking = false;
  const update = () => {
    ticking = false;
    const y = scrollY; const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
    document.documentElement.classList.toggle('scrolled', y > 30);
    const sky = currentView === 'today' && innerWidth < 1024 && !still.matches ? $('#view-today .sky-parallax') : null;
    if (sky) { const k = Math.min(1, y / 380); sky.style.transform = `translate3d(0, ${y * 0.18}px, 0) scale(${1 - k * 0.06})`; sky.style.opacity = String(1 - k); }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  addEventListener('hashchange', () => requestAnimationFrame(update));
})();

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
  f.elements.lang.value = uiLang();
  if (profile) {
    f.elements.name.value = profile.name || '';
    f.elements.lang.value = profile.lang || uiLang();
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
        card.innerHTML = '<div class="friend-orb">💫</div><h3>We\'re friends now 🥹</h3><p>Check your notifications: I just said hi. See you tomorrow morning ☀️</p>';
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
    try { await navigator.clipboard.writeText(location.origin); toast('Link copied: paste it in Chrome or Safari ✨'); } catch { toast(location.origin); }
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
const JHAROKHA = `<svg viewBox="0 -34 400 674" aria-hidden="true" focusable="false"><defs><linearGradient id="jhFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6b85c"/><stop offset=".62" stop-color="#e6b85c" stop-opacity=".65"/><stop offset="1" stop-color="#e6b85c" stop-opacity="0"/></linearGradient></defs><path class="jh-glass" d="M18.0,640 V244.0 A43.6,43.6 0 0 1 25.3,174.0 A37.5,37.5 0 0 1 47.1,117.6 A34.8,34.8 0 0 1 83.5,74.8 A36.4,36.4 0 0 1 134.5,45.6 A41.8,41.8 0 0 1 200.0,30.0 A41.8,41.8 0 0 1 265.5,45.6 A36.4,36.4 0 0 1 316.5,74.8 A34.8,34.8 0 0 1 352.9,117.6 A37.5,37.5 0 0 1 374.7,174.0 A43.6,43.6 0 0 1 382.0,244.0 V640"/><path class="jh-line" stroke="url(#jhFade)" d="M6.0,640 V236.0 Q6.0,34.0 200.0,6.0 Q394.0,34.0 394.0,236.0 V640"/><path class="jh-line" stroke="url(#jhFade)" d="M18.0,640 V244.0 A43.6,43.6 0 0 1 25.3,174.0 A37.5,37.5 0 0 1 47.1,117.6 A34.8,34.8 0 0 1 83.5,74.8 A36.4,36.4 0 0 1 134.5,45.6 A41.8,41.8 0 0 1 200.0,30.0 A41.8,41.8 0 0 1 265.5,45.6 A36.4,36.4 0 0 1 316.5,74.8 A34.8,34.8 0 0 1 352.9,117.6 A37.5,37.5 0 0 1 374.7,174.0 A43.6,43.6 0 0 1 382.0,244.0 V640"/><path class="jh-inner" stroke="url(#jhFade)" d="M11.0,640 V240.0 Q11.0,42.0 200.0,16.0 Q389.0,42.0 389.0,240.0 V640"/><path class="jh-finial" d="M200,-30 c-7,10 -9,18 0,26 c9,-8 7,-16 0,-26Z M196,-2 h8 v6 h-8Z"/><path class="mirror" style="--d:2.93s" d="M7.3,199.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.83s" d="M392.7,199.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.76s" d="M11.4,169.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.66s" d="M388.6,169.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.59s" d="M18.1,141.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.49s" d="M381.9,141.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.42s" d="M27.6,116.7 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.32s" d="M372.4,116.7 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.25s" d="M39.7,93.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.15s" d="M360.3,93.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.08s" d="M54.5,73.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.98s" d="M345.5,73.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.91s" d="M72.0,55.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.81s" d="M328.0,55.5 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.74s" d="M92.2,40.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.64s" d="M307.8,40.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.57s" d="M115.1,26.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.47s" d="M284.9,26.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.40s" d="M140.7,16.2 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.30s" d="M259.3,16.2 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.23s" d="M169.0,7.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.13s" d="M231.0,7.9 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.36s" d="M6.0,266.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.63s" d="M394.0,266.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.61s" d="M6.0,312.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.87s" d="M394.0,312.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.85s" d="M6.0,358.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.11s" d="M394.0,358.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.09s" d="M6.0,404.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:3.36s" d="M394.0,404.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:0.34s" d="M6.0,450.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.60s" d="M394.0,450.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.58s" d="M6.0,496.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:5.84s" d="M394.0,496.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.82s" d="M6.0,542.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:1.09s" d="M394.0,542.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:4.07s" d="M6.0,588.0 l3,4 -3,4 -3,-4Z"/><path class="mirror" style="--d:2.33s" d="M394.0,588.0 l3,4 -3,4 -3,-4Z"/></svg>`;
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
    <defs><radialGradient id="core"><stop offset="0" stop-color="#f6ecd2" stop-opacity=".9"/><stop offset=".35" stop-color="#b08a3e" stop-opacity=".35"/><stop offset="1" stop-color="#231942" stop-opacity="0"/></radialGradient></defs>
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
  if (r.tara) parts.push(`<p>Today's star is <b>${r.tara.name} tara</b> for you: ${esc(r.tara.meaning)}</p>`);
  parts.push(`<p>Your strongest ally in the sky is <b>${r.lucky.planet}</b>; ${r.remedy.planet} needs a little support: see the remedy below.</p>`);
  return parts.join('');
}

/** What a free member sees of the personal reading: its opening lines are readable, the rest fades out. */
function glimpseCard(r) {
  const pick = (v, [hi, mid, lo]) => (v >= 65 ? hi : v >= 40 ? mid : lo);
  const lines = [
    ['Love', pick(r.scores.love, [['Love is warm today: say what you have been holding back', ', and let someone see how much they matter to you.'], ['Love asks for patience today: listen more than you speak', ', and the right words will come at the right time.'], ['Love needs gentleness today: keep it light and unhurried', ', and do not read too much into a quiet reply.']])],
    ['Work', pick(r.scores.career, [['Work rewards a bold first move today: start the thing', ' you have been putting off, before the afternoon slips away.'], ['Work moves steadily today: finish what is open', ' and save the new ideas for a brighter window.'], ['Work asks you to slow down today: protect your energy', ' and leave the big decisions for another day.']])],
    ['Money', pick(r.scores.money, [['Money flows more easily today: a good day to ask', ' for what you are owed or to plan the next step.'], ['Money wants care today: check the small things', ' before you commit to anything large.'], ['Money asks for restraint today: hold off on spending', ' and let a decision wait until tomorrow.']])],
  ];
  const first = esc(String(profile?.name || '').split(' ')[0] || 'friend');
  return `<div class="glimpse"><div class="gl-head"><span>✦ Your personal reading</span><small>written by Astaara for ${first}</small></div>
    <p class="gl-open">${first}, here is how today really sits for you.</p>
    ${lines.map(([k, [seen, hidden]]) => `<p class="gl-line"><b>${k}</b> ${esc(seen.replace(/^(Love|Work|Money) /, ''))}<span class="gl-hide" aria-hidden="true">${esc(hidden)} Astaara goes on to say what to do about it, and when.</span></p>`).join('')}
    <div class="gl-cta"><p>The full reading is written fresh each day from your chart and your mood, with your best hour for love, work and money.</p>
      <button class="btn primary" data-paywall>✦ Read it all · Astaara Pass ${rupees(META.pass.price)}</button></div></div>`;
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
      view.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p><button class="btn" data-reload>Try again</button></div>`;
      $('[data-reload]', view)?.addEventListener('click', () => location.reload());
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

  const tone = r.scores.overall >= 80 ? 'A radiant day' : r.scores.overall >= 60 ? 'A bright day' : r.scores.overall >= 40 ? 'A steady day' : 'A day to rest';
  const taraTone = !r.tara ? null : r.tara.effect.includes('good') ? ['supportive', 'soft-good'] : r.tara.effect === 'mixed' ? ['mixed', 'soft-gold'] : ['a gentler day', 'soft-rose'];
  const chapter = (n, kicker, title) => `<header class="chapter"><span class="ch-num">${n}</span><div><p class="ch-kicker">${kicker}</p><h2 class="ch-title">${title}</h2></div><i class="ch-rule"></i></header>`;
  $('#view-today').innerHTML = `
  <div class="hero sky-hero">
    ${ornaments()}
    <div class="sky-parallax">
      <div class="jharokha">${JHAROKHA}</div>
      <div class="sky-wheel">${skyWheel(r.gochara, META.rashis.findIndex((x) => x.name === r.moonSign.name))}</div>
    </div>
    <p class="sky-caption">The sky above you, right now · <span class="muted">your Rashi glows</span></p>
    <a class="date date-link" href="#panchang">${p.vara.name} · ${p.tithi.paksha} ${p.tithi.name} · ${fmtDate(new Date())} · Panchang →</a>
    <h1 class="shimmer">${profile.name ? `Namaste, ${esc(profile.name)}` : 'Namaste'}</h1>
    <p class="muted">${r.moonSign.symbol}︎ ${r.moonSign.name} Rashi${profile.mode === 'birth' || profile.nakshatra !== '' ? '' : ' · add your Nakshatra for sharper readings'}</p>
    <span class="scroll-cue" aria-hidden="true"></span>
  </div>

  ${bestieCard(r)}

  ${chapter('I', 'Chapter one', 'Your day')}

  <div class="card glow energy">
    <div class="eyebrow">Today's energy <span class="tone">· ${tone}</span></div>
    <h2>${esc(r.headline)}</h2>
    <div class="score-wrap">${ring(r.scores.overall)}
      <div class="bars">${Object.entries(area).map(([k, l]) => `<div class="bar"><span>${l}</span><div class="track"><div class="fill" style="width:0" data-w="${r.scores[k]}"></div></div><b>${r.scores[k]}</b></div>`).join('')}</div>
    </div>
  </div>

  <section class="flat prose-block">
    <div class="eyebrow" id="narrativeTag">${lastReading.narrative ? 'Astaara says' : META.aiEnabled ? 'Reading the sky…' : 'Your reading'}</div>
    <div class="narrative prose" id="narrative">${lastReading.narrative ? paragraphs(lastReading.narrative) : ruleNarrative(r)}</div>
    ${META.aiEnabled && !isPro() ? glimpseCard(r) : ''}
  </section>

  <section class="flat why">
    <p class="flat-kicker">Why today feels this way</p>
    <div class="why-row"><span class="why-glyph">☽</span><div><b>Moon in your ${ordinal(r.moon.house)}</b>${r.moon.chandrashtama ? ' <span class="soft-tag soft-rose">Chandrashtama</span>' : ''}<p>${esc(r.moon.text)}</p>
      <small>Moves into ${nextSign(p.moonSign.name)} in <span class="countdown" data-until="${p.moonSign.end}">${countdown(p.moonSign.end)}</span></small></div></div>
    <div class="why-row"><span class="why-glyph">✦</span><div>${r.tara ? `<b>${r.tara.name} tara</b> <span class="soft-tag ${taraTone[1]}">${taraTone[0]}</span><p>${esc(r.tara.meaning)}</p>`
      : '<b>Your birth star</b><p>Add your Nakshatra (or birth details) to unlock Tarabala, the daily star check Indian astrologers use.</p>'}
      <small>Today's Nakshatra: ${p.nakshatra.name}, until ${fmtWhen(p.nakshatra.end)}</small></div></div>
  </section>

  <div class="card do-dont">
    <div><p class="flat-kicker">Lean into</p><ul class="list">${r.dos.map((d) => `<li data-icon="✓">${esc(d)}</li>`).join('')}</ul></div>
    <div><p class="flat-kicker">Go easy on</p><ul class="list">${r.donts.map((d) => `<li data-icon="·">${esc(d)}</li>`).join('')}</ul></div>
  </div>

  ${chapter('II', 'Chapter two', 'Your ritual')}

  ${tarotSection(r.tarot)}

  <section class="flat remedy">
    <div class="eyebrow">Upaya · a remedy for ${r.remedy.planet}</div>
    <p>${esc(r.remedy.remedy)} Charity: ${esc(r.remedy.charity)}.</p>
    <div class="mantra">${esc(r.remedy.mantra)}</div>
    <div class="japa">
      <button class="japa-btn" id="japaBtn" aria-label="Count one mantra">${japa.count % 108}</button>
      <div class="small muted">Tap once per chant · <span id="japaMala">${Math.floor(japa.count / 108)}</span> mala today · <span id="japaTotal">${japa.total}</span> lifetime</div>
    </div>
  </section>

  <div class="card glow affirm">
    <div class="eyebrow">Affirmation of the day</div>
    <div class="affirmation">“${esc(r.affirmation)}”</div>
    <div class="btn-row" style="justify-content:center"><button class="btn primary" id="shareBtn">Share my day ↗</button></div>
  </div>

  ${chapter('III', 'Chapter three', 'Your timing')}

  <section class="flat timings">
    <div class="timewin now"><span>Right now: <b>${p.currentHora.lord} hora</b> · ${esc(p.currentHora.use)}</span><span class="countdown" data-until="${p.currentHora.end}">${countdown(p.currentHora.end)}</span></div>
  </section>

  ${friendCard()}

  <p class="today-end">✦ That's your sky for today. See you tomorrow, ${esc(firstName() || 'friend')}. ✦</p>`;

  const view = $('#view-today');
  reveal(view);
  wireBestie(r);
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
    if (j.count % 108 === 0) toast('📿 One mala complete: 108 chants!');
  };
  $('#shareBtn').onclick = () => share(r);
}

const nextSign = (name) => { const i = META.rashis.findIndex((r) => r.name === name); return META.rashis[(i + 1) % 12].name; };

async function share(r) {
  track('share', 'score');
  const text = `My Astaara cosmic score today is ${r.scores.overall}/100 ✨\n${r.headline}\nMoon in my ${ordinal(r.moon.house)} house · Lucky colour: ${r.lucky.colour} · Lucky number: ${r.lucky.number}\nAffirmation: “${r.affirmation}”\nCheck yours 👉`;
  try {
    if (navigator.share) await navigator.share({ title: 'Astaara', text, url: location.origin });
    else { await navigator.clipboard.writeText(`${text} ${location.origin}`); toast('Copied: paste it in your WhatsApp status ✨'); }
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
    <defs><radialGradient id="tg${t.id}" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#0b1026"/></radialGradient></defs>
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
      ${t.locked ? lockTeaser('What this card means for your love life, career, and your advice for today')
        : `<div class="tarot-grid"><div><b>💞 Love</b><p>${esc(t.love)}</p></div><div><b>💼 Career</b><p>${esc(t.career)}</p></div><div><b>✦ Advice</b><p>${esc(t.advice)}</p></div></div>`}
      <p class="small muted" style="text-align:center">One card per day: the same card will greet you until tomorrow.</p>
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
  const lines = edges.map(([a, b], i) => `<line class="cl" style="--i:${i}" pathLength="1" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#e6b85c" stroke-opacity=".55" stroke-width="1"/>`).join('');
  const nodes = stars.map((s, i) => {
    const col = s.name === 'Lagna' ? '#b08a3e' : PCOL[s.name];
    const r = STAR_SIZE[s.name];
    return `<g class="cs" style="--i:${i}"><circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r * 3.2}" fill="${col}" opacity=".16"/>
      <circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r}" fill="#fff8ec"/><circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r * 0.6}" fill="${col}"/>
      <text x="${s.x.toFixed(1)}" y="${(s.y + r + 12).toFixed(1)}" text-anchor="middle" font-size="10" letter-spacing="1.5" fill="#f7f4eb" font-family="Inter, sans-serif">${s.name === 'Lagna' ? 'LAGNA' : `${GLYPH[s.name]}︎ ${s.name.toUpperCase()}`}</text></g>`;
  }).join('');
  return `<svg id="constSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" class="constellation" role="img" aria-label="Your birth constellation">
    <defs><radialGradient id="cbg" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#1a1538"/><stop offset=".6" stop-color="#0f0b2c"/><stop offset="1" stop-color="#0b1026"/></radialGradient></defs>
    <rect width="400" height="400" rx="24" fill="url(#cbg)"/>${dust}
    <circle cx="200" cy="200" r="186" fill="none" stroke="#e6b85c" stroke-opacity=".18" stroke-dasharray="1 5"/>${lines}${nodes}</svg>`;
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
  g.fillStyle = '#0b1026'; g.fillRect(0, 0, 1080, 1350);
  g.drawImage(img, 40, 180, 1000, 1000);
  g.textAlign = 'center'; g.fillStyle = '#e6b85c';
  g.font = '400 64px "Rozha One", Georgia, serif';
  g.fillText(`The ${c.nakshatra.name} Constellation`, 540, 120);
  g.fillStyle = '#b8a9d9'; g.font = '32px Mukta, sans-serif';
  g.fillText(`${profile.name || 'My'} sky at birth · Astaara`, 540, 1260);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const file = new File([blob], 'my-constellation.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'My birth constellation', text: 'My stars at birth ✨ via Astaara' }); return; } catch { /* cancelled */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  toast('Saved: post it to your story ✨');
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
  ${r.doshas.length ? `<div class="card"><h3>Things astrologers check</h3><ul class="list">${r.doshas.map((d) => `<li data-icon="${d.cancelled ? '✓' : '⚠'}"><b>${d.name}${d.cancelled ? ' (cancelled)' : ''}</b>: ${esc(d.note)}</li>`).join('')}</ul>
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
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied: send it on WhatsApp 💌'); }
  } catch { /* cancelled */ }
}

async function shareMatch() {
  const { res } = matchState; const r = res.result;
  const A = res.a.name || 'Me'; const B = res.b.name || 'You';
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  const bg = g.createRadialGradient(540, 520, 60, 540, 620, 900);
  bg.addColorStop(0, '#2a1f4f'); bg.addColorStop(1, '#0b1026');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.7})`; g.beginPath(); g.arc(Math.random() * 1080, Math.random() * 1350, Math.random() * 2.2, 0, 7); g.fill(); }
  g.textAlign = 'center';
  g.fillStyle = '#b8a9d9'; g.font = '600 34px Inter, sans-serif'; g.fillText('GUNA MILAN', 540, 150);
  g.fillStyle = '#f6ecd2'; g.font = '600 76px "Cormorant Garamond", Georgia, serif';
  g.fillText(`${A}  💞  ${B}`, 540, 270, 980);
  g.lineWidth = 34; g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(540, 620, 230, 0, Math.PI * 2); g.stroke();
  const grad = g.createLinearGradient(310, 0, 770, 0); grad.addColorStop(0, '#c8553d'); grad.addColorStop(1, '#e6b85c');
  g.strokeStyle = grad; g.beginPath(); g.arc(540, 620, 230, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * r.total) / 36); g.stroke();
  g.fillStyle = '#fff'; g.font = '700 170px "Cormorant Garamond", Georgia, serif'; g.fillText(String(r.total), 540, 660);
  g.fillStyle = '#b8a9d9'; g.font = '36px Inter, sans-serif'; g.fillText('out of 36', 540, 720);
  g.fillStyle = '#e6b85c'; g.font = '600 64px "Cormorant Garamond", Georgia, serif'; g.fillText(`${r.verdict.emoji} ${r.verdict.label}`, 540, 960);
  const best = [...r.kootas].sort((x, y) => y.score / y.max - x.score / x.max).slice(0, 3).map((k) => k.name).join(' · ');
  g.fillStyle = '#f7f4eb'; g.font = '34px Inter, sans-serif'; g.fillText(`Strongest: ${best}`, 540, 1040, 980);
  g.fillStyle = '#b8a9d9'; g.font = '32px Inter, sans-serif'; g.fillText('Check yours on Astaara ✨', 540, 1250);
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
  const file = new File([blob], 'our-match.png', { type: 'image/png' });
  track('match_share', 'image');
  const s = myStar();
  const text = `We scored ${r.total}/36 on Guna Milan 💞 ${s ? `Check yours with me: ${inviteLink(s)}` : `Check yours: ${location.origin}/#match`}`;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return; } catch { /* cancelled */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  toast('Saved: post it to your story 💞');
}

// ---------- WILL WE REUNITE? (the "will my ex come back" reading) ----------
const fmtDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
let reunionLast = null;

function wireSegs(root) {
  $$('.pform', root).forEach((box) => {
    $$('.mseg', box).forEach((b) => {
      b.onclick = () => {
        $$('.mseg', box).forEach((x) => x.classList.toggle('active', x === b));
        $$('[data-pp]', box).forEach((pp) => { pp.hidden = pp.dataset.pp !== b.dataset.pm; });
      };
    });
  });
}

async function renderReunite() {
  const view = $('#view-reunite');
  track('reunite_view');
  const me = myPayload();
  const saved = store.get('reuniteLast', {});
  view.innerHTML = `
  <div class="hero"><div class="match-hearts" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="8.5" cy="12" r="5.5"/><circle cx="15.5" cy="12" r="5.5" stroke-dasharray="3 2"/></svg></div>
    <h1 class="shimmer">Will we reunite?</h1>
    <p class="muted">An honest reading from both your charts: your bond, your timing, and what the stars suggest you do next.</p></div>
  <form class="card" id="reForm" novalidate>
    ${me ? '' : personFields('a', 'You', profile?.name || '')}
    ${personFields('b', 'Them', saved.name || '')}
    <div class="row">
      <label class="grow">Apart for<select name="apartFor"><option value="">Choose</option>${['under a month', '1 to 6 months', '6 to 12 months', 'over a year'].map((v) => `<option ${saved.apartFor === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="grow">Who ended it<select name="endedBy"><option value="">Choose</option>${['me', 'them', 'both of us', 'not sure'].map((v) => `<option ${saved.endedBy === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    </div>
    <label>Anything Astaara should know? <small class="muted">(optional)</small><textarea name="note" maxlength="300" placeholder="e.g. We still talk sometimes. I don't know if I should message first."></textarea></label>
    <p class="small muted">Nothing you type here is saved on our servers.</p>
    <p class="error" id="reErr" hidden></p>
    <button class="btn primary" style="width:100%">Read our stars ✦</button>
  </form>
  <div id="reResult"></div>`;
  wireSegs(view);
  if (saved.date) { const f = $('#reForm'); f.elements.bDate.value = saved.date; if (saved.time) f.elements.bTime.value = saved.time; }

  $('#reForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target; const err = $('#reErr'); err.hidden = true;
    const a = me || readPerson(f, 'a');
    const b = readPerson(f, 'b');
    if (!a || !b) { err.textContent = 'Add a birth date (or Rashi and star) for both of you.'; err.hidden = false; return; }
    const context = { apartFor: f.elements.apartFor.value || undefined, endedBy: f.elements.endedBy.value || undefined, note: f.elements.note.value.trim() || undefined };
    store.set('reuniteLast', { name: b.name, date: b.date, time: b.timeKnown ? b.time : '', apartFor: context.apartFor, endedBy: context.endedBy });
    const btn = $('button.btn.primary', f); btn.disabled = true; btn.textContent = 'Reading both skies…';
    try {
      const body = { me: a, them: b, context, lang: profile?.lang || 'english', name: profile?.name };
      const r = await api('/api/reunite', { method: 'POST', body });
      track('reunite_free', r.match.total >= 25 ? 'high' : r.match.total >= 18 ? 'good' : 'low');
      reunionLast = { body, r };
      drawReunite();
    } catch (e2) { err.textContent = e2.message; err.hidden = false; }
    btn.disabled = false; btn.textContent = 'Read our stars ✦';
  };
}

function drawReunite() {
  const { r } = reunionLast;
  const ex = esc(r.them.name || 'them');
  const circ = 2 * Math.PI * 64;
  const win = (w) => `<li data-icon="✦"><div><b class="re-date">${fmtDay(w.from)} to ${fmtDay(w.to)}</b>Venus in your ${ordinal(w.house)} house: ${esc(w.meaning)}</div></li>`;
  const canRead = META.aiEnabled;
  const cost = askState.premium ? askMemberCost() : askState.credits > 0 ? `uses 1 of your ${askState.credits} questions` : askState.free > 0 ? 'free: your first question' : `1 question · ₹${META.ask.packPrice} for ${META.ask.packSize}`;
  const box = $('#reResult');
  box.innerHTML = `
  <div class="card glow match-result reveal">
    <div class="eyebrow">You and ${ex}</div>
    <div class="ring match-ring"><svg width="150" height="150" viewBox="0 0 150 150">
      <defs><radialGradient id="rubyG3" cx=".35" cy=".3"><stop offset="0" stop-color="#ffb3a6"/><stop offset=".5" stop-color="#b3192f"/><stop offset="1" stop-color="#4a0612"/></radialGradient>
      <linearGradient id="mg3" x1="0" x2="1"><stop offset="0" stop-color="#8e2a1c"/><stop offset=".55" stop-color="#c8553d"/><stop offset="1" stop-color="#f2d58c"/></linearGradient></defs>
      <circle cx="75" cy="75" r="64" stroke="rgba(255,255,255,.08)" stroke-width="12" fill="none"/>
      <circle cx="75" cy="75" r="64" stroke="url(#mg3)" stroke-width="12" fill="none" stroke-linecap="round" class="arc" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" data-target="${circ * (1 - r.match.total / 36)}"/>
      <circle class="track-in" cx="75" cy="75" r="54"/>
      <g class="gem-orbit" data-rot="${(r.match.total / 36) * 360}"><circle class="gem" cx="139" cy="75" r="7" fill="url(#rubyG3)" stroke="#f2d58c" stroke-width="1.2"/></g></svg>
      <div class="val"><div><b>${r.match.total}</b><small>bond, out of 36</small></div></div></div>
    <p class="re-headline">${esc(r.headline)}</p>
  </div>
  <div class="card">
    <h3>Your coming windows</h3>
    <ul class="list">${r.windows.venus.map(win).join('') || '<li data-icon="✦">No strong Venus windows in the next six months: a season for healing and clarity.</li>'}
      ${r.windows.mercuryRetrograde.map((m) => `<li data-icon="☿"><div><b class="re-date">${fmtDay(m.from)} to ${fmtDay(m.to)}</b>Mercury retrograde: old connections often resurface. Good for honest talks, not big decisions.</div></li>`).join('')}</ul>
    <p class="small muted">Windows show when the sky favours reconnection. They are not promises about another person's choices.</p>
  </div>
  <div class="card re-locked">
    <div class="eyebrow">Astaara's full reading</div>
    <h3>Should you wait, reach out, or move on?</h3>
    <p class="muted">What your two charts say about why it ended, the best moment for an honest message, and the path that brings you peace: written for you and ${ex}.</p>
    <div id="reStory"></div>
    ${canRead ? `<button class="btn primary pw-pay" id="reReadBtn">Reveal my full reading</button><p class="small muted" style="text-align:center" id="reCost">${cost}</p>` : '<p class="small muted">Full readings are coming soon.</p>'}
  </div>`;
  requestAnimationFrame(() => {
    box.querySelector('.reveal')?.classList.add('in');
    const arc = $('.match-ring .arc', box); arc.style.strokeDashoffset = arc.dataset.target;
    const gem = $('.gem-orbit', box); gem.style.transform = `rotate(${gem.dataset.rot}deg)`;
  });
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  refreshAskBalance().then(() => { const c = $('#reCost'); if (c) c.textContent = askState.premium ? askMemberCost() : askState.credits > 0 ? `uses 1 of your ${askState.credits} questions` : askState.free > 0 ? 'free: your first question' : `1 question · ₹${META.ask.packPrice} for ${META.ask.packSize}`; });
  $('#reReadBtn')?.addEventListener('click', revealReunionStory);
}

async function revealReunionStory() {
  const btn = $('#reReadBtn'); btn.disabled = true; btn.textContent = 'Astaara is reading both charts…';
  try {
    const s = await api('/api/reunite/reading', { method: 'POST', body: { ...reunionLast.body, deviceId: deviceId() } });
    track('reunite_reading', s.paidWith);
    askState = { premium: s.premium, credits: s.credits, free: s.free, monthLeft: s.monthLeft, monthTotal: s.monthTotal, lifetime: s.lifetime };
    $('#reStory').innerHTML = `<div class="narrative" translate="no">${paragraphs(s.answer)}</div>
`;
    btn.remove(); $('#reCost')?.remove();
    // Carry the reading into Ask, so follow-ups continue the same conversation.
    const exName = reunionLast.r.them.name || 'my ex';
    store.set('askHistory', [...store.get('askHistory', []), { q: `Will ${exName} and I get back together?`, a: s.answer, followUps: s.followUps }].slice(-20));
  } catch (e) {
    btn.disabled = false; btn.textContent = 'Reveal my full reading';
    if (e.status === 402) openQuestionPack(); else toast(e.message);
  }
}

// ---------- ACCOUNT: Sign in with Google, then a short profile set-up ----------
let ME = null; // the signed-in account (null when Google sign-in is not configured)

const PERSONA_INFO = {
  astaara: { icon: '🌙', name: 'Astaara', line: 'Warm and wise, like a trusted family astrologer who is also your friend.' },
  traditionalist: { icon: '🕉️', name: 'The Ancient Traditionalist', line: 'Classical Parashari rules, no sugarcoating. Names hard transits plainly and prescribes discipline and remedies.' },
  jungian: { icon: '🪞', name: 'The Jungian Mirror', line: 'Your chart as archetypes and inner patterns, with shadow work and one reflective exercise each time.' },
  strategist: { icon: '♟️', name: 'The Pragmatic Strategist', line: 'Your chart as a dashboard: career leverage, money cycles, negotiation windows and risk.' },
};

function loadGoogle() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
    sc.onload = resolve; sc.onerror = () => reject(new Error('Could not load Google sign-in. Check your connection.'));
    document.head.append(sc);
  });
}

/**
 * People who tap the Instagram link land in Instagram's own browser, where Google refuses to sign anyone in and no
 * website can open another browser for them. So show, plainly, the two taps that do it, with an arrow at the button.
 */
function insGuide() {
  const where = /Instagram/i.test(navigator.userAgent) ? 'Instagram' : 'this app';
  const android = isAndroid();
  return `<div class="ins-guide">
    <p class="ins-title">One quick step to sign in</p>
    <p class="small muted">Google does not allow sign-in inside ${where}'s browser, so open Astaara in your phone's browser. It takes two taps.</p>
    <div class="ins-mock" aria-hidden="true"><span class="im-x">✕</span><span class="im-url">${esc(location.host)}</span><span class="im-dots">⋯<em>Tap</em></span></div>
    <ol class="ins-big">
      <li><b>Tap ⋯</b> at the top right <small>(on some phones it is at the bottom right)</small></li>
      <li>Choose <b>${android ? 'Open in Chrome' : 'Open in Safari'}</b> <small>(or “Open in external browser” / “Open in browser”)</small></li>
      <li>Sign in with Google there ✨</li>
    </ol>
    ${android ? `<a class="btn primary" href="intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.origin)};end">Or tap here to open in Chrome</a>` : ''}
    <button class="btn" id="loginCopy">Copy link instead</button>
  </div>
  <div class="ins-arrow" aria-hidden="true"><i>↑</i><span>Tap ⋯ here</span></div>`;
}

/** Full-screen sign-in. Resolves once the person is signed in. */
function showLogin() {
  return new Promise((resolve) => {
    const dlg = $('#login');
    const inApp = inAppBrowser();
    track('signin_view', inApp ? 'inapp' : 'browser');
    dlg.innerHTML = `
      <div class="login-inner">
        <img class="login-logo" src="/brand/logo.webp" alt="Astaara" width="360" height="360">
        <p class="login-sub">Your chart, your timing, your people.<br>Sign in with Google to enter. Your readings stay with you on every phone.</p>
        ${inApp ? insGuide()
        : '<div id="gBtn" class="g-btn"></div>'}
        <p class="error" id="loginErr" hidden></p>
        <p class="small muted login-legal">By continuing you agree to our <a href="/legal.html#terms" target="_blank">Terms</a> and <a href="/legal.html#privacy" target="_blank">Privacy Policy</a>. We only use your name and email from Google.</p>
      </div>`;
    if (!dlg.open) dlg.showModal();
    dlg.addEventListener('cancel', (e) => e.preventDefault());
    $('#loginCopy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.origin); toast('Link copied: paste it in Chrome or Safari'); } catch { toast(location.origin); } });
    const err = (m) => { $('#loginErr').textContent = m; $('#loginErr').hidden = false; };
    if (inApp) return;
    loadGoogle().then(() => {
      google.accounts.id.initialize({
        client_id: META.auth.google, ux_mode: 'popup', auto_select: true, itp_support: true,
        callback: async ({ credential }) => {
          try {
            const r = await api('/api/auth/google', { method: 'POST', body: { credential, passToken: store.get('pass')?.token, walletToken: store.get('wallet') } });
            store.set('session', r.session);
            ME = r.user;
            track('login', r.isNew ? 'new' : 'returning');
            dlg.close();
            resolve();
          } catch (e) { err(e.message); }
        },
      });
      google.accounts.id.renderButton($('#gBtn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(320, innerWidth - 64) });
      google.accounts.id.prompt();
    }).catch((e) => err(e.message));
  });
}

/** Makes sure there is a signed-in account with a profile. */
async function ensureSignedIn() {
  if (store.get('session')) {
    try {
      const r = await api('/api/me');
      ME = r.user;
    } catch (e) {
      if (e.status === 401) store.set('session', null); else throw e;
    }
  }
  if (!ME) await showLogin();
  if (ME.profile) { profile = ME.profile; store.set('profile', profile); }
  else await runWizard();
}

// ---- place search (birth place and where you live) ----
// The server finds the place offline and names its timezone; the phone turns that name into the real UTC offset for the exact date,
// so a birth in 1985 or abroad gets the right clock time instead of a fixed +5:30.
function tzOffsetAt(tz, ms) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const q = Object.fromEntries(f.formatToParts(new Date(ms)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute, q.second) - Math.floor(ms / 1000) * 1000) / 60000);
}
function tzOffsetFor(tz, dateStr, timeStr) {
  try {
    const [y, m, d] = dateStr.split('-').map(Number); const [hh, mm] = (timeStr || '12:00').split(':').map(Number);
    const local = Date.UTC(y, m - 1, d, hh, mm);
    return tzOffsetAt(tz, local - tzOffsetAt(tz, local) * 60000);
  } catch { return null; }
}
const placeState = {};
function placeFieldHtml(key, label, init) {
  return `<div class="pp" data-pp="${key}">
    <label>${label}<input type="text" class="pp-in" autocomplete="off" autocapitalize="words" placeholder="Type your town or city" value="${esc(init?.name || '')}"></label>
    <ul class="pp-list" role="listbox" hidden></ul>
    <p class="small muted pp-hint">${init?.name ? `✓ ${esc(init.name)}` : 'Pick your place from the list. A small village? Choose the nearest town.'}</p>
    <button type="button" class="pp-manual">Can’t find it? Enter coordinates</button>
    <div class="pp-coords" hidden><div class="row"><label class="grow">Latitude<input name="${key}Lat" inputmode="decimal" placeholder="12.97"></label><label class="grow">Longitude<input name="${key}Lon" inputmode="decimal" placeholder="77.59"></label><label class="grow">UTC offset in hours<input name="${key}Off" inputmode="decimal" value="5.5"></label></div></div>
  </div>`;
}
function wirePlace(root, key, init) {
  const box = $(`[data-pp="${key}"]`, root); const inp = $('.pp-in', box); const list = $('.pp-list', box); const hint = $('.pp-hint', box);
  placeState[key] = init?.lat != null ? { name: init.name, lat: init.lat, lon: init.lon, tz: init.tz, tzName: init.tzName || '' } : null;
  let timer = 0; let seq = 0;
  const pick = (pl) => {
    placeState[key] = { name: pl.label.replace(/, India$/, '').slice(0, 60), lat: pl.lat, lon: pl.lon, tzName: pl.tz, tz: null };
    inp.value = placeState[key].name; list.hidden = true; hint.textContent = `✓ ${placeState[key].name}`;
  };
  inp.addEventListener('input', () => {
    placeState[key] = null; hint.textContent = 'Pick your place from the list. A small village? Choose the nearest town.';
    clearTimeout(timer); const q = inp.value.trim();
    if (q.length < 2) { list.hidden = true; return; }
    timer = setTimeout(async () => {
      const mine = ++seq;
      try {
        const { places } = await api(`/api/places?q=${encodeURIComponent(q)}`);
        if (mine !== seq) return;
        list.innerHTML = places.length ? places.map((x, i) => `<li role="option" data-i="${i}">${esc(x.label)}</li>`).join('') : '<li class="none">No match. Try the nearest big town, or enter coordinates.</li>';
        list.hidden = false;
        $$('li[data-i]', list).forEach((li) => { li.onpointerdown = (e) => { e.preventDefault(); pick(places[Number(li.dataset.i)]); }; });
        list._first = places[0] || null;
      } catch { list.hidden = true; }
    }, 200);
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !list.hidden && list._first) { e.preventDefault(); pick(list._first); } });
  inp.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 150));
  $('.pp-manual', box).onclick = () => { $('.pp-coords', box).hidden = !$('.pp-coords', box).hidden; };
}
/** The chosen place, or null. dateStr/timeStr give the clock time the offset is worked out for. */
function readPlace(root, key, dateStr, timeStr) {
  const box = $(`[data-pp="${key}"]`, root); const f = root.elements || root;
  if (!$('.pp-coords', box).hidden) {
    const lat = parseFloat(f[`${key}Lat`].value); const lon = parseFloat(f[`${key}Lon`].value); const off = parseFloat(f[`${key}Off`].value);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(off) && Math.abs(lat) <= 66 && Math.abs(lon) <= 180) return { name: $('.pp-in', box).value.trim().slice(0, 60) || 'My place', lat, lon, tz: Math.round(off * 60), tzName: '' };
  }
  const st = placeState[key]; if (!st) return null;
  const tz = st.tzName ? tzOffsetFor(st.tzName, dateStr, timeStr) : st.tz;
  return { name: st.name, lat: st.lat, lon: st.lon, tz: tz ?? st.tz ?? 330, tzName: st.tzName || '' };
}

// ---- the set-up wizard ----
const cityTz = (city) => ({ Dubai: 240, London: 0, 'New York': -300, Singapore: 480, Toronto: -300, Kathmandu: 345 }[city?.name] ?? 330);

function runWizard(start = {}) {
  return new Promise((resolve) => {
    const dlg = $('#wizard');
    const p = { name: ME?.googleName?.split(' ')[0] || '', gender: '', lang: uiLang(), focus: [], persona: ME?.persona || 'astaara', ...(ME?.profile || {}), ...start };
    const initBirth = () => (p.birth?.lat != null ? { name: p.birth.cityName || '', lat: p.birth.lat, lon: p.birth.lon, tz: p.birth.tz, tzName: p.birth.tzName } : null);
    const initLive = () => (p.place?.lat != null ? { name: p.place.name || '', lat: p.place.lat, lon: p.place.lon, tz: p.place.tz, tzName: p.place.tzName } : null);
    let step = 0;
    const steps = [
      () => `<h2>Let's set up your chart</h2><p class="muted">A few details so every reading is yours.</p>
        <label>Your first name<input name="name" maxlength="40" value="${esc(p.name)}" autocomplete="given-name"></label>
        <label>You are <small class="muted">(so Astaara speaks to you correctly)</small><select name="gender">${['', 'woman', 'man', 'non-binary', 'prefer not to say'].map((g) => `<option value="${g}" ${p.gender === g ? 'selected' : ''}>${g || 'Choose'}</option>`).join('')}</select></label>
        <label>Reading language<select name="lang">${[['english', 'English'], ['hinglish', 'Hinglish'], ['hindi', 'हिंदी'], ['kannada', 'ಕನ್ನಡ'], ['tamil', 'தமிழ்']].map(([v, l]) => `<option value="${v}" ${p.lang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`,
      () => `<h2>When and where were you born?</h2><p class="muted">Your exact birth time makes timing and People readings much sharper.</p>
        <label>Date of birth<input type="date" name="date" min="1900-01-01" max="2030-12-31" value="${esc(p.birth?.date || '')}"></label>
        <div class="row"><label class="grow">Time of birth<input type="time" name="time" value="${esc(p.birth?.timeKnown === false ? '' : p.birth?.time || '')}"></label>
          <label class="check"><input type="checkbox" name="timeUnknown" ${p.birth?.timeKnown === false ? 'checked' : ''}> Don't know</label></div>
        ${placeFieldHtml('birth', 'Place of birth', initBirth())}`,
      () => `<h2>Your life right now</h2><p class="muted">This shapes what Astaara looks for in your chart.</p>
        ${placeFieldHtml('live', 'Where you live now', initLive())}
        <label>Relationship status<select name="relationship">${['', 'single', 'dating', 'in a relationship', 'married', 'separated', "it's complicated"].map((v) => `<option value="${v}" ${p.relationship === v ? 'selected' : ''}>${v || 'Choose'}</option>`).join('')}</select></label>
        <label>Work<select name="work">${['', 'student', 'employed', 'business owner', 'freelancer', 'homemaker', 'looking for work', 'retired', 'other'].map((v) => `<option value="${v}" ${p.work === v ? 'selected' : ''}>${v || 'Choose'}</option>`).join('')}</select></label>
        <div class="focus-label">What do you want guidance on? <small class="muted">(pick up to 4)</small></div>
        <div class="focus-grid">${[['love', '💞 Love'], ['career', '💼 Career'], ['money', '💰 Money'], ['timing', '🗓️ Timing big decisions'], ['family', '🏡 Family'], ['health', '🌿 Wellbeing'], ['growth', '🪷 Inner growth']].map(([v, l]) => `<label class="focus-chip"><input type="checkbox" name="focus" value="${v}" ${p.focus?.includes(v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`,
      () => `<h2>Choose your astrologer</h2><p class="muted">You can switch any time from ☸.</p>
        <div class="persona-grid">${Object.entries(PERSONA_INFO).map(([k, v]) => `<label class="persona-card"><input type="radio" name="persona" value="${k}" ${p.persona === k ? 'checked' : ''}><span class="pc-icon">${v.icon}</span><span><b>${v.name}</b><small>${v.line}</small></span></label>`).join('')}</div>`,
    ];
    const read = (f) => {
      if (step === 0) Object.assign(p, { name: f.elements.name.value.trim(), gender: f.elements.gender.value, lang: f.elements.lang.value });
      if (step === 1) {
        const unknown = !f.elements.time.value || Boolean(f.elements.timeUnknown?.checked);
        const pl = readPlace(f, 'birth', f.elements.date.value, unknown ? '12:00' : f.elements.time.value);
        p._noBirthPlace = !pl;
        p.birth = { date: f.elements.date.value, time: unknown ? '12:00' : f.elements.time.value, timeKnown: !unknown, ...(pl ? { lat: pl.lat, lon: pl.lon, tz: pl.tz, tzName: pl.tzName, cityName: pl.name } : {}) };
      }
      if (step === 2) {
        const pl = readPlace(f, 'live', new Date().toISOString().slice(0, 10), '12:00');
        p._noLivePlace = !pl;
        Object.assign(p, { place: pl ? { lat: pl.lat, lon: pl.lon, tz: pl.tz, tzName: pl.tzName, name: pl.name } : p.place, relationship: f.elements.relationship.value || null, work: f.elements.work.value || null, focus: $$('input[name="focus"]:checked', f).map((x) => x.value).slice(0, 4) });
      }
      if (step === 3) p.persona = f.querySelector('input[name="persona"]:checked')?.value || 'astaara';
    };
    const check = () => (step === 0 && !p.name ? 'Tell us your first name.'
      : step === 1 && !p.birth?.date ? 'Add your date of birth.'
      : step === 1 && p._noBirthPlace ? 'Pick your place of birth from the list, or enter its coordinates.'
      : step === 2 && p._noLivePlace ? 'Pick where you live from the list, or enter its coordinates.' : null);
    const draw = () => {
      dlg.innerHTML = `<form id="wzForm" class="wizard" novalidate>
        <div class="wz-dots">${steps.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
        ${steps[step]()}
        <p class="error" id="wzErr" hidden></p>
        <div class="btn-row wz-nav">${step ? '<button type="button" class="btn" id="wzBack">Back</button>' : ''}<button class="btn primary" id="wzNext">${step === steps.length - 1 ? 'Reveal my sky ✦' : 'Continue'}</button></div>
      </form>`;
      const f = $('#wzForm');
      if (step === 1) wirePlace(f, 'birth', initBirth());
      if (step === 2) wirePlace(f, 'live', initLive());
      $$('input[name="focus"]', f).forEach((x) => x.addEventListener('change', () => { if ($$('input[name="focus"]:checked', f).length > 4) x.checked = false; }));
      $('#wzBack')?.addEventListener('click', () => { read(f); step -= 1; draw(); });
      f.onsubmit = async (e) => {
        e.preventDefault(); read(f);
        const problem = check();
        if (problem) { $('#wzErr').textContent = problem; $('#wzErr').hidden = false; return; }
        if (step < steps.length - 1) { step += 1; draw(); return; }
        const btn = $('#wzNext'); btn.disabled = true; btn.textContent = 'Saving…';
        try {
          const { _noBirthPlace, _noLivePlace, ...clean } = p;
          const r = await api('/api/me/profile', { method: 'PUT', body: { profile: clean } });
          ME = r.user; profile = ME.profile; store.set('profile', profile); lastReading = null;
          track('onboard_done', 'account');
          dlg.close(); resolve();
        } catch (er) { $('#wzErr').textContent = er.message; $('#wzErr').hidden = false; btn.disabled = false; btn.textContent = 'Reveal my sky ✦'; }
      };
    };
    draw();
    if (!dlg.open) dlg.showModal();
    dlg.oncancel = (e) => { if (!ME?.profile) e.preventDefault(); };
  });
}

/** ☸ when signed in: account, persona, sign out, delete. */
function openAccount() {
  const dlg = $('#paywall');
  const info = PERSONA_INFO[ME.persona] || PERSONA_INFO.astaara;
  dlg.innerHTML = `
    <div class="acct-head">${ME.picture ? `<img src="${esc(ME.picture)}" alt="" width="56" height="56" referrerpolicy="no-referrer">` : ''}<div><h2>${esc(profile?.name || ME.googleName || 'You')}</h2><p class="small muted">${esc(ME.email)}</p></div></div>
    ${ME.passUntil ? `<p class="pill gold">✦ Astaara Pass · ${isLifetimeExpiry(ME.passUntil) ? 'yours for life' : `until ${fmtDate(ME.passUntil)}`}</p>` : ''}
    <div class="acct-row"><span><b>🎶 Background music</b><small class="muted">Bansuri, in the raga of the hour</small></span>
      <button type="button" class="switch ${musicOn() ? 'on' : ''}" id="acMusic" role="switch" aria-checked="${musicOn()}" aria-label="Background music"><i></i></button></div>
    <h3>Your astrologer</h3>
    <div class="persona-grid compact">${Object.entries(PERSONA_INFO).map(([k, v]) => `<button class="persona-card ${k === ME.persona ? 'on' : ''}" data-persona="${k}"><span class="pc-icon">${v.icon}</span><span><b>${v.name}</b></span></button>`).join('')}</div>
    <p class="small muted">${esc(info.line)}</p>
    <div class="btn-row" style="margin-top:12px"><button class="btn" id="acEdit">Edit my details</button><button class="btn" id="acOut">Sign out</button></div>
    <div class="btn-row" style="margin-top:8px"><button class="btn small" id="acExport">⬇ Download my data</button></div>
    <details style="margin-top:14px"><summary>Delete my account</summary><p class="small muted">This permanently deletes your profile and your People Vault. Purchases already made cannot be refunded.</p><button class="btn small" id="acDel">Delete everything</button></details>
    <div class="btn-row" style="justify-content:center;margin-top:10px"><button class="btn small" id="acClose">Close</button></div>`;
  $('#acClose').onclick = () => dlg.close();
  $$('[data-persona]', dlg).forEach((b) => {
    b.onclick = async () => {
      try { const r = await api('/api/me/persona', { method: 'PUT', body: { persona: b.dataset.persona } }); ME = r.user; profile = ME.profile; store.set('profile', profile); lastReading = null; track('persona', b.dataset.persona); openAccount(); toast(`${PERSONA_INFO[ME.persona].name} will read for you now`); }
      catch (e) { toast(e.message); }
    };
  });
  $('#acEdit').onclick = async () => { dlg.close(); await runWizard(); route(); };
  $('#acMusic').onclick = () => {
    if (musicOn()) { stopMusic(); store.set('sound', false); } else { startMusic(); store.set('sound', true); toast(`🎶 Bansuri in Raga ${currentRaga()}, the raga of this hour`); }
    syncSoundBtn();
    $('#acMusic').classList.toggle('on', musicOn()); $('#acMusic').setAttribute('aria-checked', String(musicOn()));
  };
  $('#acExport')?.addEventListener('click', async () => {
    try {
      const data = await api('/api/me/export');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = 'astaara-my-data.json'; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Your data has been downloaded');
    } catch (e) { toast(e.message); }
  });
  $('#acOut').onclick = () => { store.set('session', null); store.set('profile', null); location.reload(); };
  $('#acDel').onclick = async () => {
    if (!confirm('Delete your Astaara account and all saved people? This cannot be undone.')) return;
    try { await api('/api/me', { method: 'DELETE' }); } catch { /* already gone */ }
    store.set('session', null); store.set('profile', null); store.set('askHistory', []); location.reload();
  };
  if (!dlg.open) dlg.showModal();
}

// ---------- THE COSMIC CALENDAR (Muhurta for real decisions) ----------
const DECISION_ICONS = { resign: '🚪', interview: '🤝', contract: '✍️', date: '💞', conversation: '🗣️', travel: '✈️', property: '🏡', invest: '📈' };
let timingState = { decision: store.get('timingDecision', null), plannedDate: '', cal: null, pick: null };
const VERDICT_LABEL = { GO: 'Go', CAUTION: 'Caution', AVOID: 'Avoid' };
const dLabel = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

async function renderTiming() {
  const view = $('#view-timing');
  let decisions = [];
  try { decisions = await api('/api/timing/decisions'); } catch { /* offline */ }
  view.innerHTML = `
  <div class="hero"><h1 class="shimmer">Cosmic Calendar</h1>
    <p class="muted">When should you act? Strict go / no-go windows from your own chart, for the next 45 days.</p></div>
  <div class="card">
    <div class="eyebrow">What are you deciding?</div>
    <div class="decision-grid">${decisions.map((d) => `<button class="decision ${timingState.decision === d.key ? 'on' : ''}" data-decision="${d.key}"><span>${DECISION_ICONS[d.key] || '✦'}</span>${esc(d.label)}</button>`).join('')}</div>
    <label>Planning a specific day? <small class="muted">(optional, we'll score it)</small><input type="date" id="tmPlanned" value="${esc(timingState.plannedDate)}"></label>
  </div>
  <div id="tmResult"></div>`;
  $$('[data-decision]', view).forEach((b) => {
    b.onclick = () => { timingState.decision = b.dataset.decision; store.set('timingDecision', b.dataset.decision); $$('[data-decision]', view).forEach((x) => x.classList.toggle('on', x === b)); loadTiming(); };
  });
  $('#tmPlanned').onchange = (e) => { timingState.plannedDate = e.target.value; if (timingState.decision) loadTiming(); };
  if (timingState.decision) loadTiming();
}

async function loadTiming() {
  const box = $('#tmResult');
  box.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    timingState.cal = await api('/api/timing', { method: 'POST', body: requestBody({ decision: timingState.decision, plannedDate: timingState.plannedDate || undefined }) });
    track('timing_view', timingState.decision);
    drawTiming();
  } catch (e) {
    if (e.status === 402 && e.data?.needPass) {
      box.innerHTML = `<div class="card re-locked"><div class="eyebrow">Your free timing check is used</div>
        <h3>Check any decision, any day</h3>
        <p class="muted">Free members get one timing check. The Astaara Pass opens the full Cosmic Calendar for every decision, as often as you like.</p>
        <button class="btn primary pw-pay" id="tmUnlock">Unlock unlimited timing · Astaara Pass</button></div>`;
      $('#tmUnlock').onclick = () => { track('timing_unlock_click'); openPaywall(); };
      return;
    }
    box.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p></div>`;
  }
}

function riskGauge(risk, verdict) {
  const circ = 2 * Math.PI * 54;
  return `<div class="ring risk-ring v-${verdict}"><svg width="130" height="130" viewBox="0 0 130 130">
    <circle cx="65" cy="65" r="54" stroke="rgba(255,255,255,.08)" stroke-width="11" fill="none"/>
    <circle cx="65" cy="65" r="54" stroke-width="11" fill="none" stroke-linecap="round" class="arc risk-arc" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" data-target="${circ * (1 - risk / 100)}"/></svg>
    <div class="val"><div><b>${risk}</b><small>risk / 100</small></div></div></div>`;
}

function dayDetail(d) {
  return `<div class="day-detail v-${d.verdict}">
    <div class="dd-head"><b>${dLabel(d.date)}</b><span class="verdict v-${d.verdict}">${VERDICT_LABEL[d.verdict]} · risk ${d.risk}</span></div>
    ${d.best ? `<p class="dd-best">Best time: <b>${esc(d.best.local)}</b> · ${esc(d.best.why)}</p>` : ''}
    <ul class="list small">${d.reasons.map((r) => `<li data-icon="${r.impact > 0 ? '✓' : '⚠'}">${esc(r.text)}</li>`).join('')}</ul>
  </div>`;
}

function drawTiming() {
  const c = timingState.cal;
  const box = $('#tmResult');
  const head = c.planned
    ? { risk: c.planned.risk, verdict: c.planned.verdict, title: `Your day: ${dLabel(c.planned.date)}`, sub: `${VERDICT_LABEL[c.planned.verdict]} for “${c.label.toLowerCase()}”` }
    : { risk: c.riskIndex, verdict: c.riskIndex <= 35 ? 'GO' : c.riskIndex <= 55 ? 'CAUTION' : 'AVOID', title: 'The next 14 days', sub: `Average risk over the next 14 days for “${c.label.toLowerCase()}”. The calendar below runs 45 days.` };
  const first = new Date(`${c.days[0].date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  const cost = askState.premium ? askMemberCost() : askState.credits > 0 ? `uses 1 of your ${askState.credits} questions` : askState.free > 0 ? 'free: your first question' : `1 question · ₹${META.ask?.packPrice} for ${META.ask?.packSize}`;
  box.innerHTML = `
  <div class="card glow risk-card">
    ${riskGauge(head.risk, head.verdict)}
    <div><div class="eyebrow">${esc(head.title)}</div><h2 class="verdict-h v-${head.verdict}">${VERDICT_LABEL[head.verdict]}</h2><p class="muted small">${esc(head.sub)}</p>
      ${c.dasha ? `<p class="small">${c.dasha.supportive ? '✓' : '•'} ${esc(c.dasha.maha)}-${esc(c.dasha.antar)} dasha ${c.dasha.supportive ? 'supports this' : 'is neutral for this'} · ruling planet ${esc(c.ruler)}</p>` : `<p class="small">Ruling planet ${esc(c.ruler)}</p>`}</div>
  </div>
  ${c.planned ? dayDetail(c.planned) : ''}
  <div class="card">
    <h3>Best windows</h3>
    ${c.best.length ? c.best.map((d) => `<div class="window go"><div><b>${dLabel(d.date)}</b><small>${d.best ? esc(d.best.local) : 'Any time outside Rahu Kaal'}</small></div><span class="verdict v-GO">risk ${d.risk}</span></div>`).join('') : '<p class="muted">No clear GO days in the next 45 days for this. Pick the lowest-risk CAUTION day in the calendar below, or wait for the next cycle.</p>'}
    ${c.avoid.length ? `<h3 style="margin-top:16px">Do not act on</h3>${c.avoid.map((a) => `<div class="window avoid"><div><b>${a.from === a.to ? dLabel(a.from) : `${dLabel(a.from)} to ${dLabel(a.to)}`}</b><small>${esc(a.reasons.join(' · '))}</small></div></div>`).join('')}` : ''}
  </div>
  <div class="card">
    <h3>45-day calendar</h3>
    <div class="cal-legend"><span class="v-GO">Go</span><span class="v-CAUTION">Caution</span><span class="v-AVOID">Avoid</span></div>
    <div class="cal-grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w) => `<i class="cal-wd">${w}</i>`).join('')}${'<i></i>'.repeat(first)}${c.days.map((d, i) => `<button class="cal-day v-${d.verdict}" data-i="${i}" aria-label="${dLabel(d.date)}: ${VERDICT_LABEL[d.verdict]}, risk ${d.risk}">${Number(d.date.slice(8))}</button>`).join('')}</div>
    <div id="calPick"></div>
  </div>
  <div class="card re-locked">
    <div class="eyebrow">Your strict timing brief</div>
    <h3>Exactly when to act, and when not to</h3>
    <p class="muted">${esc(PERSONA_INFO[ME?.persona || profile?.persona || 'astaara']?.name || 'Astaara')} turns this calendar into a clear plan: the dates to avoid and why, the best day and hour, and how to prepare.</p>
    <label style="text-align:left">Tell Astaara more <small class="muted">(optional)</small><textarea id="tmQ" maxlength="400" placeholder="e.g. I want to resign and join a startup. Should I send the email this month?"></textarea></label>
    <div id="tmBrief"></div>
    ${META.aiEnabled ? `<button class="btn primary pw-pay" id="tmBriefBtn">Get my timing brief</button><p class="small muted" style="text-align:center" id="tmCost">${cost}</p>` : '<p class="small muted">Timing briefs are coming soon.</p>'}
  </div>`;
  requestAnimationFrame(() => { const arc = $('.risk-arc', box); if (arc) arc.style.strokeDashoffset = arc.dataset.target; });
  $$('.cal-day', box).forEach((b) => { b.onclick = () => { $$('.cal-day', box).forEach((x) => x.classList.toggle('sel', x === b)); $('#calPick').innerHTML = dayDetail(c.days[Number(b.dataset.i)]); }; });
  $('#tmBriefBtn')?.addEventListener('click', getTimingBrief);
  refreshAskBalance();
}

async function getTimingBrief() {
  const btn = $('#tmBriefBtn'); btn.disabled = true; btn.textContent = 'Reading your calendar…';
  try {
    const r = await api('/api/timing/brief', { method: 'POST', body: requestBody({ decision: timingState.decision, plannedDate: timingState.plannedDate || undefined, question: $('#tmQ').value.trim(), deviceId: deviceId() }) });
    track('timing_brief', r.paidWith);
    askState = { premium: r.premium, credits: r.credits, free: r.free, monthLeft: r.monthLeft, monthTotal: r.monthTotal, lifetime: r.lifetime };
    $('#tmBrief').innerHTML = `<div class="narrative" translate="no" style="text-align:left">${paragraphs(r.answer)}</div>
`;
    btn.remove(); $('#tmCost')?.remove();
    store.set('askHistory', [...store.get('askHistory', []), { q: `${timingState.cal.label}: when should I act?`, a: r.answer, followUps: r.followUps }].slice(-20));
  } catch (e) {
    btn.disabled = false; btn.textContent = 'Get my timing brief';
    if (e.status === 402) openQuestionPack(); else toast(e.message);
  }
}

// ---------- ASTAARA, YOUR BEST FRIEND IN THE STARS ----------
// A daily check-in on Today: a greeting that remembers you, a mood check whose reply comes
// from your own sky, your focus area, and how the people in your life are doing today.
const MOOD_LIST = [['low', '😔', 'Low'], ['anxious', '😟', 'Anxious'], ['okay', '😐', 'Okay'], ['good', '🙂', 'Good'], ['glowing', '✨', 'Glowing']];
const todayMood = () => { const m = store.get('moods', []).find((x) => x.d === isoDay()); return m?.m || null; };
const firstName = () => String(profile?.name || '').split(' ')[0];
const AREA_OF_FOCUS = { love: 'love', career: 'career', money: 'money', health: 'health', family: 'love', growth: 'mind' };
const AREA_LABEL = { love: 'love', career: 'work', money: 'money', health: 'energy', mind: 'mind' };
const AREA_ACTION = {
  love: 'reach out to someone you love, or say yes to plans',
  career: 'pitch the idea, send the email, ask for what you want at work',
  money: 'sort out one money task you have been putting off',
  health: 'move your body and get something hard done early',
  mind: 'study, write, plan, or have the deep conversation',
};

function bestArea(r) { return Object.entries(r.scores).filter(([k]) => k !== 'overall').sort((a, b) => b[1] - a[1])[0]; }

function greeting() {
  const h = new Date(Date.now() + (tzNow() + new Date().getTimezoneOffset()) * 60000).getHours();
  const n = firstName();
  const hi = h < 5 ? `Still up${n ? `, ${n}` : ''}? 🌙` : h < 12 ? `Good morning${n ? `, ${n}` : ''} ☀️` : h < 17 ? `Hey${n ? ` ${n}` : ''}, how's your day? 🌤️` : h < 22 ? `Good evening${n ? `, ${n}` : ''} 🌆` : `Winding down${n ? `, ${n}` : ''}? 🌙`;
  return hi;
}

/** One line that shows Astaara remembers: yesterday's mood, a gap since the last visit, the streak. */
function memoryLine(r) {
  const moods = store.get('moods', []);
  const yesterday = moods.find((x) => x.d === isoDay(-1));
  const seen = store.get('lastSeenDay', null);
  const gap = seen ? Math.round((Date.parse(isoDay()) - Date.parse(seen)) / 86400000) : null;
  const streak = store.get('streak', { count: 0 }).count;
  const better = r.scores.overall >= 60;
  if (gap !== null && gap >= 3) return `I missed you! It's been ${gap} days. Here's what the sky has been saving for you.`;
  if (yesterday && ['low', 'anxious'].includes(yesterday.m)) return better ? `Yesterday felt ${yesterday.m === 'low' ? 'heavy' : 'tense'} for you. Good news: today's sky is kinder.` : `Yesterday felt ${yesterday.m === 'low' ? 'heavy' : 'tense'}. Go gently today too; I'm right here.`;
  if (yesterday && ['good', 'glowing'].includes(yesterday.m)) return `You were ${yesterday.m} yesterday ✨ Let's keep that going.`;
  if (!seen) return "I'm Astaara, your friend in the stars. I'll check in with you every day.";
  if (streak > 1) return `Day ${streak} together 🔥 I love that you keep showing up for yourself.`;
  return 'Here for you, every day.';
}

/** What a friend who can read your chart would say back. */
function moodReply(mood, r) {
  const n = firstName() || 'love';
  const [area, score] = bestArea(r);
  const ch = r.moon?.chandrashtama;
  const hardTara = r.tara && ['bad', 'very bad'].includes(r.tara.effect);
  switch (mood) {
    case 'low':
      if (ch) return `It's not just you, ${n}. The Moon is in your 8th today, the heaviest day of its month for you. Be soft with yourself; this lifts in about two days. 🤍`;
      if (r.scores.overall >= 60) return `I hear you, ${n}. The sky is actually on your side today: your ${AREA_LABEL[area]} is at ${score}. One small win could turn this around, so ${AREA_ACTION[area]}.`;
      return `Sending you the biggest hug, ${n}. Today's sky is quiet for you too, so don't push. Water, fresh air, an early night. Tomorrow the Moon moves on.`;
    case 'anxious':
      return `Breathe with me: in for 4, out for 6. ${hardTara ? `Today is a ${r.tara.name} tara day for you, so worries feel louder than they are.` : ch ? 'The Moon in your 8th makes everything feel bigger today.' : "The sky isn't against you today; this worry can be handled."} Write it down, then pick one thing you can control.`;
    case 'okay':
      return `Okay is a good place to build from. Your strongest area today is ${AREA_LABEL[area]} (${score}), so ${AREA_ACTION[area]}.`;
    case 'good':
      return `Love that, ${n}! Your ${AREA_LABEL[area]} energy is at ${score} today, so ${AREA_ACTION[area]}.`;
    case 'glowing':
      return `Look at you ✨ Ride it: ${AREA_ACTION[area]}. And tell someone you love how you feel; this glow is contagious.`;
    default: return '';
  }
}

/** One tip for what they said they care about. */
function focusLine(r) {
  const focus = profile?.focus || [];
  if (!focus.length) return '';
  if (focus[0] === 'timing') return '<a class="bf-link" href="#timing">Planning something big? Your go / no-go dates are ready →</a>';
  const area = AREA_OF_FOCUS[focus[0]];
  const sc = r.scores[area];
  const rel = profile.relationship;
  let tip;
  if (area === 'love' && rel === 'single') tip = sc >= 65 ? 'a lovely day to be seen: say yes to that plan, post the photo, start the chat.' : 'a day to love yourself first; save the big moves for a brighter day.';
  else if (area === 'love' && ['in a relationship', 'married', 'dating'].includes(rel)) tip = sc >= 65 ? 'plan something sweet together tonight.' : 'listen more than you talk today; small misunderstandings are likely.';
  else if (area === 'love' && ['separated', "it's complicated"].includes(rel)) tip = sc >= 65 ? 'clarity comes easier today; say what you need.' : 'protect your peace today. No 2 a.m. texts. <a class="bf-link" href="#reunite">Will we reunite? →</a>';
  else if (area === 'career' && profile.work === 'looking for work') tip = sc >= 65 ? 'send applications and follow up today.' : 'polish your CV and prepare; send them on a brighter day.';
  else if (area === 'career' && profile.work === 'student') tip = sc >= 65 ? 'study the hardest subject first today.' : 'revise, don\'t start something new.';
  else tip = sc >= 65 ? 'the sky backs you today.' : 'go steady today; it\'s not your loudest day.';
  return `<p class="bf-focus"><b>Your ${focus[0] === 'family' ? 'family' : AREA_LABEL[area]}</b> · ${sc}/100 · ${tip}</p>`;
}

function bestieCard(r) {
  const mood = todayMood();
  const bday = profile?.birth?.date && profile.birth.date.slice(5) === isoDay().slice(5);
  return `<div class="card bestie" id="bestie">
    ${bday ? `<div class="bf-bday">🎂 <b>Happy birthday, ${esc(firstName())}!</b> A new solar year starts today. Make a wish; I'm making one for you too.</div>` : ''}
    <div class="bf-head"><span class="bf-av" aria-hidden="true">🌙</span><div><b>${esc(greeting())}</b><small>${esc(memoryLine(r))}</small></div></div>
    <p class="bf-q">${mood ? 'You told me you feel' : 'How are you feeling today?'}</p>
    <div class="mood-row" role="group" aria-label="How are you feeling?">${MOOD_LIST.map(([k, e, l]) => `<button class="mood ${mood === k ? 'on' : ''}" data-mood="${k}" aria-pressed="${mood === k}"><span>${e}</span><small>${l}</small></button>`).join('')}</div>
    <p class="bf-reply" id="bfReply" ${mood ? '' : 'hidden'}>${mood ? esc(moodReply(mood, r)) : ''}</p>
    ${focusLine(r)}
    <div id="bfPulse"></div>
  </div>`;
}

function wireBestie(r) {
  $$('#bestie [data-mood]').forEach((b) => {
    b.onclick = () => {
      const d = isoDay();
      store.set('moods', [...store.get('moods', []).filter((x) => x.d !== d), { d, m: b.dataset.mood }].slice(-30));
      $$('#bestie [data-mood]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      const rep = $('#bfReply'); rep.textContent = moodReply(b.dataset.mood, r); rep.hidden = false;
      $('#bestie .bf-q').textContent = 'You told me you feel';
      track('mood', b.dataset.mood);
      if (b.dataset.mood === 'glowing') { const rc = b.getBoundingClientRect(); burst(rc.left + rc.width / 2, rc.top, { count: 40, power: 5 }); }
    };
  });
  if (profile?.birth?.date && profile.birth.date.slice(5) === isoDay().slice(5) && !sessionStorage.getItem('bdayBurst')) {
    sessionStorage.setItem('bdayBurst', '1');
    for (let i = 0; i < 5; i++) setTimeout(() => burst(innerWidth * Math.random(), innerHeight * 0.4, { count: 50, power: 6 }), 400 + i * 220);
  }
  store.set('lastSeenDay', isoDay());
  if (ME && META.auth?.google) {
    api('/api/people/pulse', { method: 'POST', body: requestBody() }).then(({ pulse }) => {
      const box = $('#bfPulse'); if (!box || !pulse?.length) return;
      box.innerHTML = `<div class="bf-pulse-h">Your people today</div>${pulse.map((x) => `<a class="bf-pulse ${x.kind}" href="#people?id=${encodeURIComponent(x.id)}"><span>${relIcon(x.relation)}</span><span>${esc(x.text)}</span></a>`).join('')}`;
    }).catch(() => {});
  }
}

/** Ask suggestions shaped by who they are. */
function personalSuggestions() {
  const out = [];
  const rel = profile?.relationship; const work = profile?.work; const focus = profile?.focus || [];
  if (focus.includes('love') || rel) {
    if (rel === 'single') out.push('When will I meet someone special?');
    else if (rel === 'dating') out.push('Is this person right for me long term?');
    else if (['in a relationship', 'married'].includes(rel)) out.push('Where is my relationship heading this year?');
    else if (['separated', "it's complicated"].includes(rel)) out.push('Should I move on or wait?');
  }
  if (focus.includes('career') || work) {
    if (work === 'student') out.push('Which career path suits my chart?');
    else if (work === 'looking for work') out.push('When will I get a good job offer?');
    else if (work === 'business owner') out.push('When will my business grow?');
    else out.push('Is this a good year to switch jobs?');
  }
  if (focus.includes('money')) out.push('When will my finances improve?');
  if (focus.includes('family')) out.push('How can I bring peace at home?');
  if (focus.includes('growth')) out.push('What is my soul here to learn?');
  if (focus.includes('health')) out.push('How do I protect my energy this month?');
  if (todayMood() === 'low' || todayMood() === 'anxious') out.unshift('Why do I feel this way lately?');
  const first = vault?.people?.[0];
  if (first) out.push(`What does ${first.name} need from me right now?`);
  return [...new Set(out)].slice(0, 4);
}

// ---------- THE PREMIUM BIRTH CHART (Astaara Pass) ----------
const PLANET_GLYPH = { Sun: '☉', Moon: '☽', Mars: '♂', Mercury: '☿', Jupiter: '♃', Venus: '♀', Saturn: '♄', Rahu: '☊', Ketu: '☋' };

function medallion(glyph, planet) {
  const col = PCOL[planet] || '#f3d999';
  return `<div class="medal" aria-hidden="true"><svg viewBox="0 0 220 220">
    <defs><radialGradient id="mdG" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="${col}" stop-opacity=".55"/><stop offset=".55" stop-color="#3a2868" stop-opacity=".9"/><stop offset="1" stop-color="#140f30"/></radialGradient></defs>
    <circle cx="110" cy="110" r="104" fill="none" stroke="#e6b85c" stroke-opacity=".35" stroke-dasharray="1 5"/>
    <circle cx="110" cy="110" r="92" fill="none" stroke="#e6b85c" stroke-width="1.4"/>
    <circle cx="110" cy="110" r="78" fill="url(#mdG)" stroke="#f3d999" stroke-opacity=".6"/>
    ${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<circle cx="${110 + 98 * Math.cos(a)}" cy="${110 + 98 * Math.sin(a)}" r="2.2" fill="#e6b85c"/>`; }).join('')}
  </svg><span class="medal-glyph">${glyph}</span></div>`;
}

async function premiumKundli(c) {
  const box = $('#pkBox'); if (!box) return;
  let p;
  try { p = await api('/api/chart/premium', { method: 'POST', body: profile.birth }); } catch (e) { box.innerHTML = ''; return; }
  track('premium_chart_view', p.locked ? 'locked' : 'pass');
  if (p.locked) {
    box.innerHTML = `<section class="card glow pk-lock">
      ${medallion('?', 'Sun')}
      <h2 class="pk-lock-h">Your chart holds ${p.yogaCount} yoga${p.yogaCount === 1 ? '' : 's'}${p.rareCount ? `, and ${p.rareCount} of them ${p.rareCount === 1 ? 'is' : 'are'} rare` : ''}.</h2>
      <p class="muted">We found them in your birth chart using the classical rules of Parashara. Unlock your premium chart to see which ones you were born with and what they promise.</p>
      <ul class="pk-blur" aria-hidden="true">${Array.from({ length: Math.min(4, Math.max(2, p.yogaCount)) }, (_, i) => `<li><i class="gem-dot ${i < p.rareCount ? 'rare' : ''}"></i><span>${['Rajadhiraja Yoga', 'Mahalakshmi Yoga', 'Hamsa Prabha Yoga', 'Shubha Kartari'][i]}</span></li>`).join('')}</ul>
      <p class="pk-includes">Also inside: your soul planet, your Navamsa (D9) chart${p.vargottama ? ` with ${p.vargottama} vargottama planet${p.vargottama === 1 ? '' : 's'}` : ''}, the strength of every planet, all twelve houses read for you, and your 2027.</p>
      <button class="btn primary pw-pay" id="pkUnlock">Unlock my premium chart</button>
    </section>`;
    $('#pkUnlock').onclick = () => { track('premium_unlock_click'); openPaywall(); };
    return;
  }
  const lagnaSign = c.lagna ? c.lagna.sign : c.moonSign.index;
  const d9Lagna = p.navamsa.lagna ?? p.navamsa.planets.Moon.sign;
  const d9Planets = Object.fromEntries(Object.entries(p.navamsa.planets).map(([k, v]) => [k, { sign: v.sign, retrograde: c.planets[k]?.retrograde }]));
  const varg = Object.entries(p.navamsa.planets).filter(([, v]) => v.vargottama).map(([k]) => k);
  const ord = ordinal;
  box.innerHTML = `
  <section class="pk">
    <div class="soul">
      ${medallion(PLANET_GLYPH[p.soul.planet], p.soul.planet)}
      <div class="soul-copy">
        <p class="soul-k">Your soul planet</p>
        <h2 class="soul-h">${esc(p.soul.planet)} in ${esc(p.soul.sign)}</h2>
        <p>${esc(p.soul.text)}</p>
        <dl class="karakas"><div><dt>Career guide</dt><dd>${esc(p.karakas.amatyakaraka)}</dd></div><div><dt>Partner</dt><dd>${esc(p.karakas.darakaraka)}</dd></div></dl>
        <p class="small muted">${esc(p.soul.career)} ${esc(p.soul.spouse)}</p>
      </div>
    </div>

    <div class="card pk-charts">
      <div class="seg pk-seg" role="tablist"><button class="mseg active" data-chart="d1" role="tab">Birth chart · D1</button><button class="mseg" data-chart="d9" role="tab">Navamsa · D9</button></div>
      <div data-pane="d1">${northChart(lagnaSign, c.planets, c.lagna ? 'Lagna chart' : 'Chandra chart')}<p class="small muted pk-cap">Your body and your life as it unfolds.</p></div>
      <div data-pane="d9" hidden>${northChart(d9Lagna, d9Planets, p.navamsa.lagna != null ? 'Lagna chart' : 'Navamsa')}<p class="small muted pk-cap">The Navamsa is the chart of marriage, dharma and the strength behind each planet. ${varg.length ? `${varg.join(', ')} ${varg.length > 1 ? 'are' : 'is'} vargottama (in the same sign in both charts), which makes ${varg.length > 1 ? 'them' : 'it'} especially strong.` : 'No planet is vargottama in your chart.'}</p></div>
    </div>

    <div class="pk-yogas">
      <h2 class="pk-h">Yogas you were born with</h2>
      ${p.yogas.length ? `<ul>${p.yogas.map((y) => `<li class="yoga ${y.kind === 'challenge' ? 'challenge' : ''}"><i class="gem-dot ${y.rare ? 'rare' : ''}" aria-hidden="true"></i><div><h3>${esc(y.name)}${y.rare ? ' <span class="rare-tag">rare</span>' : ''}</h3><p>${esc(y.text)}</p></div></li>`).join('')}</ul>` : '<p class="muted">Your strength comes from planets standing on their own rather than special combinations; see their strength below.</p>'}
    </div>

    <div class="pk-strength">
      <h2 class="pk-h">How strong each planet is</h2>
      ${p.strengths.map((s) => `<div class="str-row"><span class="str-p">${PLANET_GLYPH[s.planet]} ${s.planet}</span><span class="str-bar"><i style="--w:${s.score}%"></i></span><span class="str-n">${s.score}</span>${s.notes.length ? `<small>${esc(s.notes.join(', '))}</small>` : ''}</div>`).join('')}
    </div>

    <div class="pk-houses">
      <h2 class="pk-h">Your twelve houses</h2>
      <p class="small muted">Counted from your ${p.reference === 'Lagna' ? 'rising sign' : 'Moon sign (add your birth time for the rising sign)'}. Tap a house to read it.</p>
      ${p.houses.map((h) => `<details class="house"><summary><span class="h-n">${h.house}</span><span class="h-name">${esc(h.name)}</span><span class="h-meta">${esc(h.sign)}${h.occupants.length ? ` · ${h.occupants.map((o) => PLANET_GLYPH[o]).join(' ')}` : ''}</span></summary><p>${esc(h.reading)}</p></details>`).join('')}
    </div>

    <a class="year-link" href="#year?sign=${c.moonSign.index}"><span class="yl-num">2027</span><span><b>Your year ahead</b><small>Month by month for ${esc(c.moonSign.name)} Moon, with every key date</small></span></a>
  </section>`;
  $$('.pk-seg .mseg', box).forEach((b) => { b.onclick = () => { $$('.pk-seg .mseg', box).forEach((x) => x.classList.toggle('active', x === b)); $$('[data-pane]', box).forEach((x) => { x.hidden = x.dataset.pane !== b.dataset.chart; }); }; });
  requestAnimationFrame(() => $$('.str-bar i', box).forEach((i) => i.classList.add('in')));
}

// ---------- YOUR 2027 ----------
let yearState = { sign: null, data: null, month: null };
const SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function yearWheel(f) {
  const cx = 160, cy = 160, r0 = 66;
  const arc = (a0, a1, rIn, rOut) => {
    const p = (a, r) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
    return `M${p(a0, rIn)} A${rIn},${rIn} 0 0 1 ${p(a1, rIn)} L${p(a1, rOut)} A${rOut},${rOut} 0 0 0 ${p(a0, rOut)} Z`;
  };
  const seg = (Math.PI * 2) / 12, gap = 0.035;
  const marks = (f.keyDates || []).filter((d) => /enters|eclipse/.test(d.title)).map((d) => {
    const dt = new Date(`${d.date}T12:00:00Z`); const doy = (dt - Date.UTC(2027, 0, 1)) / (365 * 86400000);
    const a = doy * Math.PI * 2; const r = 160;
    return `<g class="mark ${/eclipse/.test(d.title) ? 'ecl' : 'ingress'}"><title>${esc(d.title)} · ${esc(d.date)}</title><path d="M0,-5 L4,0 L0,5 L-4,0Z" transform="translate(${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}) rotate(${(a * 180) / Math.PI})"/></g>`;
  }).join('');
  return `<svg class="wheel" viewBox="0 0 320 320" role="img" aria-label="Your 2027, month by month">
    <circle cx="${cx}" cy="${cy}" r="136" class="w-ring"/><circle cx="${cx}" cy="${cy}" r="${r0 - 6}" class="w-core"/>
    ${f.months.map((m, i) => { const lo = Math.min(...f.months.map((x) => x.overall)), hi = Math.max(...f.months.map((x) => x.overall)); const k = hi > lo ? (m.overall - lo) / (hi - lo) : 0.5; const out = r0 + 14 + k * 50; return `<path class="w-arc ${yearState.month === i ? 'sel' : ''}" data-m="${i}" tabindex="0" role="button" aria-label="${m.month}" d="${arc(i * seg + gap, (i + 1) * seg - gap, r0, out)}" style="--o:${(0.22 + k * 0.78).toFixed(2)}"><title>${m.month}: ${m.overall}</title></path>
      <text class="w-lbl" x="${cx + 146 * Math.sin((i + 0.5) * seg)}" y="${cy - 146 * Math.cos((i + 0.5) * seg) + 4}" text-anchor="middle">${SHORT[i]}</text>`; }).join('')}
    ${marks}
    <text x="${cx}" y="${cy - 8}" text-anchor="middle" class="w-sym">${f.symbol}︎</text>
    <text x="${cx}" y="${cy + 22}" text-anchor="middle" class="w-word">${esc(f.word)}</text>
  </svg>`;
}

async function renderYear() {
  const view = $('#view-year');
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  view.innerHTML = '<div class="skeleton" style="height:420px"></div>';
  // Their own Moon sign: from today's reading if it is loaded, else from their birth chart.
  if (yearState.mine == null) {
    yearState.mine = myStar()?.moonSign ?? null;
    if (yearState.mine == null && profile?.mode === 'birth') {
      try { yearState.mine = (await api('/api/chart', { method: 'POST', body: profile.birth })).moonSign.index; } catch { /* fall back below */ }
    }
  }
  yearState.sign = q.has('sign') ? Number(q.get('sign')) : (yearState.sign ?? yearState.mine ?? 0);
  try { yearState.data = await api(`/api/year/${yearState.sign}`); } catch (e) { view.innerHTML = `<div class="card error">${esc(e.message)}</div>`; return; }
  track('year_view', yearState.data.locked ? 'locked' : 'pass');
  const now = new Date(); yearState.month = yearState.data.locked ? null : (now.getFullYear() === 2027 ? now.getMonth() : null);
  drawYear();
}

function drawYear() {
  const f = yearState.data; const view = $('#view-year');
  const mine = yearState.mine;
  view.innerHTML = `
  <div class="year-hero">
    <div class="sign-strip" role="tablist" aria-label="Choose a Moon sign">${META.rashis.map((r, i) => `<button class="sgn ${i === f.sign ? 'on' : ''}" data-sign="${i}" role="tab" aria-selected="${i === f.sign}" title="${r.name} (${r.english})"><span>${r.symbol}︎</span><small>${r.name}${i === mine ? ' ·you' : ''}</small></button>`).join('')}</div>
    <h1 class="year-num">2027</h1>
    <p class="year-for">${esc(f.rashi)} Moon · ${esc(f.english)}</p>
    ${yearWheel(f)}
    <p class="year-theme">${esc(f.theme)}</p>
    <p class="year-belief">Written in the sky of 2027. Believe it, act on it, and let the year meet you halfway.</p>
  </div>
  <div id="yearBody"></div>`;
  view.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('w-arc')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } };
  $$('[data-sign]', view).forEach((b) => { b.onclick = async () => { yearState.sign = Number(b.dataset.sign); yearState.month = null; track('year_sign', META.rashis[yearState.sign].name.toLowerCase()); history.replaceState(null, '', `#year?sign=${yearState.sign}`); await renderYear(); }; });
  $('.sgn.on', view)?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const body = $('#yearBody');
  if (f.locked) {
    body.innerHTML = `<section class="card glow year-lock">
      <h2>Your best months for love, career and money are mapped.</h2>
      <div class="best-grid blurred" aria-hidden="true">${['Love', 'Career', 'Money'].map((k) => `<div><small>${k}</small><b>September · April</b></div>`).join('')}</div>
      <p class="muted">The full ${esc(f.rashi)} forecast has all twelve months with love, career and money scores, the ${f.keyDateCount} dates that matter for you in 2027 (Jupiter and Saturn moving, Mercury retrogrades, the August total solar eclipse) and what to do in each season.</p>
      <button class="btn primary pw-pay" id="yrUnlock">Unlock my 2027</button>
    </section>`;
    $('#yrUnlock').onclick = () => { track('year_unlock_click'); openPaywall(); };
    $$('.w-arc', view).forEach((a) => { a.onclick = () => { track('year_unlock_click', 'wheel'); openPaywall(); }; });
    return;
  }
  const icon = { love: '♀', career: '♄', money: '♃' };
  body.innerHTML = `
  <section class="year-best">${['love', 'career', 'money'].map((k) => `<div><span class="yb-g" aria-hidden="true">${icon[k]}</span><small>Best for ${k}</small><b>${f.best[k].join(' & ')}</b></div>`).join('')}</section>
  <p class="year-saturn">${esc(f.saturn)} The hardest stretch is around ${esc(f.hardest)}; move gently then.</p>
  <div id="monthBox"></div>
  <section class="year-q"><h2 class="pk-h">Season by season</h2>${f.quarters.map((q) => `<div><h3>${esc(q.name)}</h3><p>${esc(q.text)}</p></div>`).join('')}</section>
  <section class="year-dates"><h2 class="pk-h">Dates that matter for you</h2><ol>${f.keyDates.map((d) => `<li class="${d.tone}"><time datetime="${d.date}">${new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</time><div><b>${esc(d.title)}</b><p>${esc(d.text)}</p></div></li>`).join('')}</ol></section>`;
  const showMonth = (i) => {
    yearState.month = i;
    $$('.w-arc', view).forEach((a) => a.classList.toggle('sel', Number(a.dataset.m) === i));
    const m = f.months[i];
    const notes = [];
    if (m.jupiterHouse === 5 || m.jupiterHouse === 7 || m.venusHouse === 5 || m.venusHouse === 7) notes.push('Romance is strongly supported; say yes to plans and say what you feel.');
    if (m.sunHouse === 10 || m.sunHouse === 11) notes.push('Your work gets noticed this month; ask for what you want.');
    if (m.jupiterHouse === 2 || m.jupiterHouse === 11) notes.push('A good month for money: invest, negotiate, collect what is owed.');
    if (m.mercuryRetro) notes.push('Mercury is retrograde for part of this month: review, do not sign in a hurry.');
    if (m.sadeSati) notes.push('Sade Sati is active: steady effort beats shortcuts.');
    if (m.marsHouse === 8 || m.marsHouse === 7) notes.push('Mars stirs tempers in relationships; count to ten before replying.');
    $('#monthBox').innerHTML = `<section class="card month-card"><div class="mc-head"><h2>${m.month}</h2><span class="mc-score">${m.overall}</span></div>
      ${['love', 'career', 'money'].map((k) => `<div class="str-row"><span class="str-p">${k[0].toUpperCase()}${k.slice(1)}</span><span class="str-bar"><i class="in" style="--w:${m[k]}%"></i></span><span class="str-n">${m[k]}</span></div>`).join('')}
      ${notes.length ? `<ul class="list small">${notes.map((n) => `<li data-icon="✦">${esc(n)}</li>`).join('')}</ul>` : '<p class="small muted">An even month. Keep doing what works.</p>'}</section>`;
  };
  $$('.w-arc', view).forEach((a) => { a.onclick = () => showMonth(Number(a.dataset.m)); });
  showMonth(yearState.month ?? f.months.reduce((bi, m, i, arr) => (m.overall > arr[bi].overall ? i : bi), 0));
}

// ---------- THE SECRET: 90 affirmations and the 21-day 3·6·9 ritual (Astaara Pass) ----------
const SESSIONS = { m: { label: 'Morning', icon: '☀️', target: 3, when: 'as you wake up' }, e: { label: 'Evening', icon: '🌆', target: 6, when: 'after sunset' }, n: { label: 'Night', icon: '🌙', target: 9, when: 'in bed, drowsy, just before sleep' } };
let secretData = null;
const ritual = () => store.get('ritual', null);
const saveRitual = (r) => store.set('ritual', r);
const sessionNow = () => { const h = new Date(Date.now() + (tzNow() + new Date().getTimezoneOffset()) * 60000).getHours(); return h >= 4 && h < 12 ? 'm' : h >= 12 && h < 19 ? 'e' : 'n'; };
const dayDone = (d) => d && d.m >= 3 && d.e >= 6 && d.n >= 9;
const gadgetText = (t, r) => t.replaceAll('{gadget}', (r?.gadget || 'phone').trim() || 'phone');
const ritualStats = (r) => {
  const done = Object.entries(r.days || {}).filter(([, d]) => dayDone(d)).map(([k]) => k).sort();
  return { done: done.length, today: r.days?.[isoDay()] || { m: 0, e: 0, n: 0 } };
};

const NEVILLE_STEPS = [
  ['Choose your wish', 'Pick one topic and up to three affirmations that make your heart beat faster. Say them in the present tense, as if it has already happened. Never "I will"; always "I am".'],
  ['Feel it as done', 'Before you begin, close your eyes for thirty seconds and step into the scene shown with your affirmation: the moment that would only happen once your wish came true. Neville called this "living in the end". Feel it, do not just picture it.'],
  ['3 · 6 · 9', 'Say your affirmations 3 times when you wake, to set your day. 6 times in the evening, to strengthen it. 9 times at night, in bed and drowsy, letting the last one carry you into sleep. Neville taught that the feeling you fall asleep in is the one your deeper mind accepts as true.'],
  ['Persist for 21 days', '"An assumption, though false, if persisted in, will harden into fact." (Neville Goddard). Do not look for proof or ask "when?". You would not dig up a seed to check if it is growing. If doubt comes, replay your scene the way you want it, and carry on.'],
  ['Say thank you', 'End every session with gratitude, as if it is already here: "Thank you. It is done." Gratitude is the feeling of the wish fulfilled.'],
];

function nevilleGuide(open = false) {
  return `<details class="card neville" ${open ? 'open' : ''}><summary><span class="eyebrow">The method</span><b>How to do it the Neville Goddard way</b><i aria-hidden="true"></i></summary>
    <ol class="nv-steps">${NEVILLE_STEPS.map(([t, d], i) => `<li><span class="nv-n">${i + 1}</span><div><b>${t}</b><p>${esc(d)}</p></div></li>`).join('')}</ol>
    <div class="nv-why"><b>Why 21 days?</b><p>It takes about three weeks of daily repetition for a new thought to stop feeling like a wish and start feeling like a fact about you. Neville taught that once the feeling is natural, life rearranges itself to match it. Give it 21 days with full belief, and watch your life begin to change.</p></div>
  </details>`;
}

async function renderSecret() {
  const view = $('#view-secret');
  view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
  try { secretData = await api('/api/secret'); } catch (e) { view.innerHTML = `<div class="card error">${esc(e.message)}</div>`; return; }
  track('secret_view', secretData.premium ? 'pass' : 'locked');
  if (!secretData.premium) return drawSecretLocked(view);
  const r = ritual();
  if (r && secretData.topics.some((t) => t.key === r.topic)) drawRitual(view); else drawSecretLibrary(view);
}

function secretHero(sub) {
  return `<div class="hero secret-hero"><div class="keyhole" aria-hidden="true"><svg viewBox="0 0 60 80"><path d="M30 6a20 20 0 0 1 10 37.3L46 74H14l6-30.7A20 20 0 0 1 30 6Z"/></svg></div>
    <p class="ch-kicker">Astaara Pass · members only</p><h1 class="shimmer">The Secret</h1><p class="muted">${sub}</p></div>`;
}

function drawSecretLocked(view) {
  const fake = (seed) => Array.from({ length: 3 }, (_, i) => `<p class="sx-blur" aria-hidden="true">${'I am already living the life I asked for and it feels completely natural to me'.split(' ').sort(() => ((seed * 7 + i) % 3) - 1).join(' ')}</p>`).join('');
  view.innerHTML = `
  ${secretHero('90 powerful affirmations, Neville Goddard\'s method and a 21-day ritual that rewires what you believe is possible.')}
  <div class="card glow sx-offer">
    <p class="sx-big">9 desires · 90 affirmations · 21 days</p>
    <p class="muted">Business success, beauty, love, money, luck, fame, removing the evil eye, a new job, even the gadget you have been dreaming of. Each with ten affirmations written the way Neville taught, a scene to feel, and a 3·6·9 counter that keeps you going for 21 days.</p>
    <button class="btn primary pw-pay sx-unlock">Unlock The Secret · ₹${META.pass?.price || 599}</button>
    <p class="small muted" style="text-align:center">Included in the Astaara Pass, with everything else it unlocks.</p>
  </div>
  <div class="sx-grid">${secretData.topics.map((t, i) => `<div class="card sx-topic locked"><div class="sx-head"><span class="sx-icon">${t.icon}</span><div><b>${esc(t.title)}</b><small>${esc(t.blurb)}</small></div></div>
    <p class="sx-line">“${esc(gadgetText(t.sample))}”</p>${fake(i)}<p class="sx-more">🔒 ${t.locked} more affirmations + your scene to feel</p></div>`).join('')}</div>
  ${nevilleGuide(true)}
  <div class="sx-sticky"><button class="btn primary pw-pay sx-unlock">✦ Unlock all 90 affirmations</button></div>`;
  reveal(view);
  $$('.sx-unlock', view).forEach((b) => { b.onclick = () => { track('secret_unlock_click'); openPaywall(); }; });
  // The floating unlock button appears only once the offer card has scrolled away.
  const sticky = $('.sx-sticky', view); sticky.classList.add('hide');
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => sticky.classList.toggle('hide', e.isIntersecting || e.boundingClientRect.top > 0)).observe($('.sx-offer .sx-unlock', view));
}

function drawSecretLibrary(view, openKey = null) {
  const r = ritual();
  view.innerHTML = `
  ${secretHero('Choose the life you want. Pick up to three affirmations, then begin your 21 days.')}
  ${r ? '<a href="#" class="back" id="sxBack">‹ Back to my ritual</a>' : ''}
  <div class="sx-grid">${secretData.topics.map((t) => `<button class="card sx-topic pick ${openKey === t.key ? 'open' : ''}" data-topic="${t.key}"><div class="sx-head"><span class="sx-icon">${t.icon}</span><div><b>${esc(t.title)}</b><small>${esc(t.blurb)}</small></div></div></button>`).join('')}</div>
  <div id="sxTopic"></div>
  ${nevilleGuide(!r)}`;
  reveal(view);
  $('#sxBack')?.addEventListener('click', (e) => { e.preventDefault(); drawRitual(view); });
  $$('[data-topic]', view).forEach((b) => { b.onclick = () => { $$('[data-topic]', view).forEach((x) => x.classList.toggle('open', x === b)); drawTopic(b.dataset.topic); }; });
  if (openKey) drawTopic(openKey);
}

function drawTopic(key) {
  const t = secretData.topics.find((x) => x.key === key);
  const r = ritual();
  const picks = new Set(r?.topic === key ? r.picks : []);
  const box = $('#sxTopic');
  box.innerHTML = `<div class="card glow sx-detail">
    <div class="sx-head"><span class="sx-icon big">${t.icon}</span><div><p class="ch-kicker">Your affirmations for</p><h2>${esc(t.title)}</h2></div></div>
    ${key === 'gadget' ? `<label>What do you want? <input id="sxGadget" maxlength="30" placeholder="e.g. iPhone 17 Pro, MacBook, PS6" value="${esc(r?.gadget || '')}"></label>` : ''}
    <div class="sx-scene"><b>Feel this scene first</b><p id="sxScene">${esc(gadgetText(t.scene, r))}</p></div>
    <p class="small muted">Tap up to three that make your heart beat faster.</p>
    <ol class="sx-lines">${t.lines.map((l, i) => `<li><button class="sx-pick ${picks.has(i) ? 'on' : ''}" data-i="${i}" aria-pressed="${picks.has(i)}"><span class="sx-check" aria-hidden="true"></span><span class="sx-text">${esc(gadgetText(l, r))}</span></button></li>`).join('')}</ol>
    <button class="btn primary pw-pay" id="sxStart" ${picks.size ? '' : 'disabled'}>${r?.topic === key ? 'Update my ritual' : 'Begin my 21 days ✦'}</button>
  </div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const refreshText = () => { const g = { gadget: $('#sxGadget')?.value }; $$('.sx-text', box).forEach((el, i) => { el.textContent = gadgetText(t.lines[i], g); }); $('#sxScene').textContent = gadgetText(t.scene, g); };
  $('#sxGadget')?.addEventListener('input', refreshText);
  $$('.sx-pick', box).forEach((b) => {
    b.onclick = () => {
      const i = Number(b.dataset.i);
      if (picks.has(i)) picks.delete(i); else { if (picks.size >= 3) { toast('Three is the most powerful number to hold at once ✨'); return; } picks.add(i); }
      b.classList.toggle('on', picks.has(i)); b.setAttribute('aria-pressed', String(picks.has(i)));
      $('#sxStart').disabled = !picks.size;
    };
  });
  $('#sxStart').onclick = () => {
    const prev = ritual();
    const same = prev && prev.topic === key;
    saveRitual({ topic: key, picks: [...picks].sort((a, b) => a - b), gadget: $('#sxGadget')?.value.trim() || prev?.gadget || '', start: same ? prev.start : isoDay(), days: same ? prev.days : {} });
    track('secret_start', key);
    const sb = $('#sxStart').getBoundingClientRect(); burst(sb.left + sb.width / 2, sb.top, { count: 70, power: 6 });
    drawRitual($('#view-secret'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
}

function drawRitual(view, chosen = null) {
  const r = ritual(); const t = secretData.topics.find((x) => x.key === r.topic);
  const { done, today } = ritualStats(r);
  const s = chosen || sessionNow(); const S = SESSIONS[s];
  const count = today[s] || 0; const complete = count >= S.target;
  const lines = r.picks.map((i) => gadgetText(t.lines[i], r));
  const dayN = Math.min(21, done + (dayDone(today) ? 0 : 1));
  const circ = 2 * Math.PI * 84;
  view.innerHTML = `
  ${secretHero(`${t.icon} ${esc(t.title)} · Day ${dayN} of 21`)}
  ${done >= 21 ? `<div class="card glow sx-complete"><p class="sx-big">✨ 21 days complete ✨</p><p>You did it. You held your new story for 21 days. Keep living in it: it is yours now. When you are ready, choose your next desire.</p></div>` : ''}
  <div class="card glow sx-ritual">
    <div class="sx-sessions" role="tablist">${Object.entries(SESSIONS).map(([k, v]) => `<button role="tab" class="sx-sess ${k === s ? 'on' : ''} ${(today[k] || 0) >= v.target ? 'done' : ''}" data-s="${k}" aria-selected="${k === s}"><span>${v.icon}</span><b>${v.label}</b><small>${Math.min(today[k] || 0, v.target)} / ${v.target}</small></button>`).join('')}</div>
    <div class="sx-scene"><b>Close your eyes and feel it first</b><p>${esc(gadgetText(t.scene, r))}</p></div>
    <div class="sx-say">${lines.map((l) => `<p>“${esc(l)}”</p>`).join('')}</div>
    <div class="sx-counter-wrap">
      <button class="sx-counter ${complete ? 'complete' : ''}" id="sxCount" aria-label="I said my affirmations once">
        <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="84" class="sx-track"/><circle cx="100" cy="100" r="84" class="sx-arc" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - Math.min(count, S.target) / S.target)}"/></svg>
        <span class="sx-num">${Math.min(count, S.target)}<small>/ ${S.target}</small></span>
      </button>
      <p class="sx-hint" id="sxHint">${complete ? `${S.label} is done. It is done. ✨` : `Say ${lines.length > 1 ? 'them' : 'it'} slowly, with belief, ${S.when}. Tap once each time.`}</p>
    </div>
  </div>
  <div class="card sx-days"><div class="sx-days-head"><b>Your 21 days</b><small>${done} complete${done < 21 ? ` · ${21 - done} to go` : ''}</small></div>
    <div class="sx-grid21">${Array.from({ length: 21 }, (_, i) => `<span class="${i < done ? 'full' : i === done && (today.m || today.e || today.n) ? 'part' : ''}">${i + 1}</span>`).join('')}</div>
    <p class="small muted">A day counts when you finish all three: 3 in the morning, 6 in the evening, 9 at night. Missed one? Do not stop. Neville would say: keep assuming it is done.</p>
  </div>
  <div class="btn-row" style="justify-content:center"><button class="btn small" id="sxChange">Change my affirmations</button></div>
  ${nevilleGuide(false)}`;
  reveal(view);
  requestAnimationFrame(() => $$('.sx-sess', view).forEach((b) => { b.onclick = () => drawRitual(view, b.dataset.s); }));
  $('#sxChange').onclick = () => drawSecretLibrary(view, r.topic);
  $('#sxCount').onclick = () => {
    const cur = ritual(); const d = isoDay();
    const day = { m: 0, e: 0, n: 0, ...(cur.days?.[d] || {}) };
    if (day[s] >= S.target) { toast(`${S.label} is complete. ${s === 'm' ? 'See you this evening 🌆' : s === 'e' ? 'See you tonight 🌙' : 'Sleep in the feeling of it done 🌙'}`); return; }
    day[s] += 1; cur.days = { ...(cur.days || {}), [d]: day }; saveRitual(cur);
    if (navigator.vibrate) navigator.vibrate(day[s] === S.target ? [60, 50, 60] : 14);
    const btn = $('#sxCount'); const rc = btn.getBoundingClientRect();
    burst(rc.left + rc.width / 2, rc.top + rc.height / 2, { count: day[s] === S.target ? 80 : 14, power: day[s] === S.target ? 7 : 3 });
    if (day[s] === S.target) {
      track('secret_session', s);
      const allDone = dayDone(day);
      if (allDone) { const n = ritualStats(cur).done; if (n === 21) track('secret_day21'); toast(n >= 21 ? '✨ 21 days. You have become it.' : `Day ${n} of 21 complete. It is done ✨`); }
      else toast(`${S.label} complete. Thank you. It is done ✨`);
    }
    drawRitual(view, s);
  };
}

// ---------- THE PEOPLE VAULT ----------
let vault = null; // { people, limit, relations }
const peopleChats = {}; // person id → [{ q, a, followUps }] (this session only)
const relIcon = (r) => vault?.relations?.[r]?.icon || META.people?.relations?.[r]?.icon || '✦';
const relLabel = (r) => vault?.relations?.[r]?.label || META.people?.relations?.[r]?.label || r;
/** The person's local calendar date as YYYY-MM-DD, `offset` days from today. */
const isoDay = (offset = 0) => new Date(Date.now() + tzNow() * 60000 + offset * 86400000).toISOString().slice(0, 10);

async function renderPeople() {
  const view = $('#view-people');
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (!META.auth?.google) {
    view.innerHTML = `<div class="hero"><h1 class="shimmer">Your people</h1><p class="muted">Save your partner, crush, boss and family, and see what the sky is doing to each of them.</p></div>
      <div class="card"><p>The People Vault opens soon. Until then you can check anyone instantly:</p>
      <div class="btn-row"><a class="btn primary" href="#match">Check a match 💞</a><a class="btn" href="#reunite">Will we reunite? 🌗</a><a class="btn" href="#chatread">Love or gossip? 💬</a></div></div>`;
    return;
  }
  if (!ME) {
    view.innerHTML = `<div class="hero"><h1 class="shimmer">Your people</h1><p class="muted">Sign in to keep the people who matter in one private place.</p></div><div class="card"><button class="btn primary" id="pvSign">Sign in with Google</button></div>`;
    $('#pvSign').onclick = async () => { await ensureSignedIn(); renderPeople(); };
    return;
  }
  view.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try { vault = await api('/api/people'); } catch (e) { view.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p></div>`; return; }
  if (id) { const i = vault.people.findIndex((p) => p.id === id); if (i >= 0) return renderPerson(vault.people[i], i); }
  track('people_view', String(vault.people.length));
  const locked = (i) => vault.limit !== null && i >= vault.limit;
  view.innerHTML = `
  <div class="hero"><h1 class="shimmer">Your people</h1>
    <p class="muted">Partner, crush, ex, boss, family. Your chart against theirs, and what <i>their</i> sky was doing on the day that matters.</p></div>
  <div class="people-list">${vault.people.map((p, i) => {
    const st = p.moonSign != null ? META.rashis[p.moonSign] : null;
    return `<a class="card person-card ${locked(i) ? 'locked' : ''}" href="#people?id=${encodeURIComponent(p.id)}"><span class="pc-rel">${relIcon(p.relation)}</span>
      <div><b>${esc(p.name)}</b><small>${esc(relLabel(p.relation))}${st ? ` · ${esc(st.name)}` : p.date ? ` · born ${esc(p.date.slice(0, 4))}` : ''}</small></div>${locked(i) ? '<span class="pill gold">🔒 Pass</span>' : '<span class="chev">›</span>'}</a>`;
  }).join('')}
  ${vault.people.length ? '' : '<div class="card empty-people"><p><b>Who is on your mind?</b></p><p class="muted small">Add one person free. Ask things like “Why did he go quiet yesterday?” or “Is Friday a good day to talk to my boss?”</p></div>'}</div>
  <button class="btn primary" id="pvAdd" style="width:100%">＋ Add a person</button>
  ${vault.limit !== null ? `<p class="small muted" style="text-align:center">Free accounts keep ${vault.limit} ${vault.limit === 1 ? 'person' : 'people'}. <a href="#" id="pvPass">The Astaara Pass unlocks everyone.</a></p>` : ''}
  <div class="card-row">
    <a class="card match-teaser" href="#match"><svg class="mt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/></svg><div><b>Quick match</b><small>Guna Milan with anyone, nothing saved</small></div></a>
    <a class="card match-teaser reunite-teaser" href="#reunite"><span class="mt-icon" aria-hidden="true">🌗</span><div><b>Will we reunite?</b><small>An honest reading for an ex</small></div></a>
    <a class="card match-teaser chat-teaser" href="#chatread"><span class="mt-icon" aria-hidden="true">💬</span><div><b>Love or gossip partner?</b><small>Upload a chat screenshot ${isPro() ? '' : '· Pass'}</small></div></a>
  </div>`;
  reveal(view);
  $('#pvPass')?.addEventListener('click', (e) => { e.preventDefault(); openPaywall(); });
  $('#pvAdd').onclick = () => {
    if (vault.limit !== null && vault.people.length >= vault.limit) { track('people_limit'); toast(`Free accounts keep ${vault.limit} person. Unlock everyone with the Astaara Pass ✦`); openPaywall(); return; }
    personForm();
  };
}

/** Add or edit a person (in the shared sheet). */
function personForm(existing = null) {
  const dlg = $('#paywall');
  const rels = vault?.relations || META.people.relations;
  dlg.innerHTML = `<form id="pvForm" novalidate>
    <h2>${existing ? `Edit ${esc(existing.name)}` : 'Add a person'}</h2>
    <label>Who are they to you?<select name="rel">${Object.entries(rels).map(([k, r]) => `<option value="${k}" ${existing?.relation === k ? 'selected' : ''}>${r.icon} ${esc(r.label)}</option>`).join('')}</select></label>
    ${personFields('v', 'Their details', existing?.name || '')}
    <label>Notes <small class="muted">(optional, private: how you met, what's going on)</small><textarea name="notes" maxlength="300">${esc(existing?.notes || '')}</textarea></label>
    <p class="small muted">Only add someone's birth details if you know them personally. They're kept private to your account and you can delete them anytime.</p>
    <p class="error" id="pvErr" hidden></p>
    <div class="btn-row"><button class="btn primary">${existing ? 'Save' : 'Add to my people'}</button><button type="button" class="btn" id="pvCancel">Cancel</button></div>
  </form>`;
  const f = $('#pvForm');
  const box = $('[data-p="v"]', f);
  const setMode = (m) => { $$('.mseg', box).forEach((x) => x.classList.toggle('active', x.dataset.pm === m)); $$('[data-pp]', box).forEach((pp) => { pp.hidden = pp.dataset.pp !== m; }); };
  $$('.mseg', box).forEach((b) => { b.onclick = () => setMode(b.dataset.pm); });
  if (existing?.date) { f.elements.vDate.value = existing.date; if (existing.timeKnown) f.elements.vTime.value = existing.time; }
  else if (existing) { setMode('rashi'); f.elements.vSign.value = existing.moonSign; f.elements.vNak.value = existing.nakshatra; }
  $('#pvCancel').onclick = () => dlg.close();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = (m) => { $('#pvErr').textContent = m; $('#pvErr').hidden = false; };
    const p = readPerson(f, 'v');
    if (!p) return err('Add their birth date (or Rashi & star).');
    if (!p.name) return err('Add their name.');
    const body = { person: { ...p, relation: f.elements.rel.value, notes: f.elements.notes.value } };
    try {
      const r = existing ? await api(`/api/people/${encodeURIComponent(existing.id)}`, { method: 'PUT', body }) : await api('/api/people', { method: 'POST', body });
      if (!existing) track('people_add', r.person.relation);
      dlg.close();
      location.hash = `#people?id=${encodeURIComponent(r.person.id)}`;
      if (existing) renderPeople();
    } catch (e2) { if (e2.status === 402) { dlg.close(); openPaywall(); } else err(e2.message); }
  };
  if (!dlg.open) dlg.showModal();
}

async function renderPerson(p, index) {
  const view = $('#view-people');
  const locked = vault.limit !== null && index >= vault.limit;
  if (locked) {
    view.innerHTML = `<a class="back" href="#people">‹ Your people</a><div class="card" style="text-align:center"><h2>${esc(p.name)}</h2><p class="muted">Free accounts keep ${vault.limit} person. Unlock ${esc(p.name)} and everyone else with the Astaara Pass.</p><button class="btn primary" id="pvUnlock">Unlock everyone ✦</button></div>`;
    $('#pvUnlock').onclick = openPaywall;
    return;
  }
  const state = { date: isoDay(-1) };
  view.innerHTML = `
  <a class="back" href="#people">‹ Your people</a>
  <div class="hero person-hero"><span class="ph-rel">${relIcon(p.relation)}</span><h1 class="shimmer">${esc(p.name)}</h1><p class="muted" id="pvSub">${esc(relLabel(p.relation))}</p></div>
  <div id="pvBond"><div class="skeleton"></div></div>
  <div class="card">
    <div class="eyebrow">${esc(p.name)}'s sky on</div>
    <div class="seg" id="pvDays"><button class="mseg active" data-d="-1">Yesterday</button><button class="mseg" data-d="0">Today</button><button class="mseg" data-d="1">Tomorrow</button><label class="mseg pv-pick">📅<input type="date" id="pvDate" aria-label="Pick a day"></label></div>
    <div id="pvSky"><div class="skeleton"></div></div>
  </div>
  <div class="card re-locked">
    <div class="eyebrow">Ask about ${esc(p.name)}</div>
    <div class="qa" id="pvQa">${(peopleChats[p.id] || []).map((h) => `<div class="bubble q">${esc(h.q)}</div><div class="bubble a">${esc(h.a)}</div>`).join('')}</div>
    <div class="chips" id="pvChips" style="flex-wrap:wrap;overflow:visible">${suggestedFor(p).map((q) => `<button class="chip" data-pq="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <label>Your question<textarea id="pvQ" maxlength="600" placeholder="e.g. Why did ${esc(p.name)} go quiet yesterday?"></textarea></label>
    <div class="shot-row"><label class="btn small shot-btn">📎 Add a chat screenshot<input type="file" id="pvShot" accept="image/*" hidden></label><span id="pvShotPrev"></span></div>
    <p class="small muted">Screenshots are read once to answer you and never stored.</p>
    ${META.aiEnabled ? `<button class="btn primary pw-pay" id="pvAsk">Ask ✦</button><p class="small muted" style="text-align:center" id="pvCost"></p>` : '<p class="small muted">Readings about your people are coming soon.</p>'}
  </div>
  <div class="btn-row" style="justify-content:center"><button class="btn small" id="pvEdit">Edit ${esc(p.name)}</button><button class="btn small" id="pvDel">Remove</button></div>`;
  reveal(view);

  const loadSky = async () => {
    $('#pvSky').innerHTML = '<div class="skeleton"></div>';
    try {
      const s = await api(`/api/people/${encodeURIComponent(p.id)}/snapshot`, { method: 'POST', body: requestBody({ date: state.date }) });
      track('people_snapshot', p.relation);
      if (!$('#pvBond .bond-card')) drawBond(s, p);
      $('#pvSub').textContent = `${relLabel(p.relation)} · ${s.person.rashi} Moon · ${s.person.nakshatra}${s.person.uncertain ? ' (approx.)' : ''}`;
      const t = s.theirs;
      $('#pvSky').innerHTML = `
        <div class="sky-dual">
          <div class="sky-col"><small>${esc(p.name)}</small>${pRing(t.overall)}<em class="ring-cap">day score / 100</em><p class="small">${esc(t.headline)}</p></div>
          <div class="sky-col"><small>You</small>${pRing(s.mine.overall)}<em class="ring-cap">day score / 100</em><p class="small">${esc(s.mine.headline)}</p></div>
        </div>
        ${s.signals.length ? `<ul class="list small">${s.signals.map((x) => `<li data-icon="✦">${esc(x)}</li>`).join('')}</ul>` : `<p class="small muted">${t.overall >= 60 ? `A bright day for ${esc(p.name)}: their Moon sits in their ${ordinal(t.moonHouse)}, and nothing is pulling against them.` : t.overall >= 40 ? `A steady day for ${esc(p.name)}: their Moon sits in their ${ordinal(t.moonHouse)}, with nothing unusual pulling at them.` : `A quieter day for ${esc(p.name)}: their Moon sits in their ${ordinal(t.moonHouse)}. Keep things light and kind.`}</p>`}`;
      requestAnimationFrame(() => $$('#pvSky .p-arc').forEach((a) => { a.style.strokeDashoffset = a.dataset.target; }));
    } catch (e) { $('#pvSky').innerHTML = `<p class="error">${esc(e.message)}</p>`; }
  };
  $$('#pvDays [data-d]').forEach((b) => { b.onclick = () => { state.date = isoDay(Number(b.dataset.d)); $$('#pvDays .mseg').forEach((x) => x.classList.toggle('active', x === b)); loadSky(); }; });
  $('#pvDate').onchange = (e) => { if (!e.target.value) return; state.date = e.target.value; $$('#pvDays .mseg').forEach((x) => x.classList.toggle('active', x.classList.contains('pv-pick'))); loadSky(); };
  loadSky();

  let shot = null;
  $('#pvShot').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { shot = await shrinkImage(file); $('#pvShotPrev').innerHTML = `<img src="${shot}" alt="Screenshot to send" class="shot-thumb"><button class="chip" id="pvShotX">✕</button>`; $('#pvShotX').onclick = () => { shot = null; $('#pvShotPrev').innerHTML = ''; $('#pvShot').value = ''; }; }
    catch { toast('That image could not be opened.'); }
  };
  const cost = () => { const el = $('#pvCost'); if (el) el.textContent = askState.premium ? capFirst(askMemberCost()) : askState.credits > 0 ? `Uses 1 of your ${askState.credits} questions` : askState.free > 0 ? 'Free: your first question' : `1 question · ₹${META.ask?.packPrice} for ${META.ask?.packSize}`; };
  refreshAskBalance().then(cost);
  const wireChips = () => $$('[data-pq]', view).forEach((b) => { b.onclick = () => { $('#pvQ').value = b.textContent.replace(/\s*→$/, '').trim() || b.dataset.pq; $('#pvQ').focus(); }; });
  wireChips();
  $('#pvAsk')?.addEventListener('click', async () => {
    const q = $('#pvQ').value.trim(); if (q.length < 3) { $('#pvQ').focus(); return; }
    const btn = $('#pvAsk'); btn.disabled = true; btn.textContent = `Reading ${p.name}'s sky…`;
    const qa = $('#pvQa');
    qa.insertAdjacentHTML('beforeend', `<div class="bubble q">${esc(q)}${shot ? ' 📎' : ''}</div><div class="bubble a" id="pvPending">✦ ✦ ✦</div>`);
    const hist = peopleChats[p.id] || [];
    try {
      const r = await api(`/api/people/${encodeURIComponent(p.id)}/ask`, { method: 'POST', body: requestBody({ question: q, date: state.date, image: shot || undefined, deviceId: deviceId(), history: hist.slice(-3).map(({ q: qq, a }) => ({ q: qq, a })) }) });
      track('people_ask', shot ? 'image' : p.relation);
      $('#pvPending').textContent = r.answer; $('#pvPending').removeAttribute('id');
      peopleChats[p.id] = [...hist, { q, a: r.answer, followUps: r.followUps }].slice(-10);
      askState = { premium: r.premium, credits: r.credits, free: r.free, monthLeft: r.monthLeft, monthTotal: r.monthTotal, lifetime: r.lifetime }; cost();
      if (r.followUps?.length) { $('#pvChips').innerHTML = r.followUps.map((f) => `<button class="chip next" translate="no" data-pq="${esc(f)}">${esc(f)} →</button>`).join(''); wireChips(); }
      $('#pvQ').value = ''; shot = null; $('#pvShotPrev').innerHTML = ''; $('#pvShot').value = '';
      if (!r.premium && r.credits === 0 && r.free === 0 && META.ask?.packs) setTimeout(() => toast(`There's more to ${p.name}'s story. ${META.ask.packSize} questions are ₹${META.ask.packPrice}.`), 1500);
    } catch (e) {
      $('#pvPending').textContent = e.message; $('#pvPending').removeAttribute('id');
      if (e.status === 402) { qa.lastElementChild.remove(); qa.lastElementChild.remove(); if (e.data?.needPass) openPaywall(); else openQuestionPack(); }
    }
    btn.disabled = false; btn.textContent = 'Ask ✦';
  });
  $('#pvEdit').onclick = () => personForm(p);
  $('#pvDel').onclick = async () => {
    if (!confirm(`Remove ${p.name} from your people?`)) return;
    try { await api(`/api/people/${encodeURIComponent(p.id)}`, { method: 'DELETE' }); delete peopleChats[p.id]; location.hash = '#people'; } catch (e) { toast(e.message); }
  };
}

function drawBond(s, p) {
  const b = s.bond;
  const pct = Math.round((b.score / b.max) * 100);
  $('#pvBond').innerHTML = `<div class="card glow bond-card">
    <div class="bond-top">${pRing(pct, `${pct}%`)}<div><div class="eyebrow">${b.kind === 'romantic' ? 'Guna Milan' : 'Working chemistry'}</div><h2>${b.score}<small>/${b.max}</small></h2><p class="verdict-line">${esc(b.verdict)}</p></div></div>
    <div class="koota-mini">${b.kootas.map((k) => `<div><span>${esc(k.name)}</span><i><b style="width:${Math.round((k.score / k.max) * 100)}%"></b></i><em>${k.score}/${k.max}</em></div>`).join('')}</div>
    ${b.doshas?.length ? `<p class="small muted">⚠ ${b.doshas.map((d) => esc(d.cancelled ? `${d.name} (cancelled)` : d.name)).join(' · ')}</p>` : ''}
  </div>`;
  requestAnimationFrame(() => $$('#pvBond .p-arc').forEach((a) => { a.style.strokeDashoffset = a.dataset.target; }));
}

function suggestedFor(p) {
  const n = p.name;
  return ({
    partner: [`Why is ${n} distant lately?`, `Best day this week for a serious talk with ${n}?`, `What does ${n} need from me right now?`],
    spouse: [`Why are ${n} and I fighting more?`, `How do I support ${n} this month?`, `Best time for a big family decision?`],
    crush: [`Does ${n} feel the same way?`, `When should I text ${n}?`, `Why did ${n} go quiet yesterday?`],
    ex: [`Why did ${n} reach out now?`, `Is it worth replying to ${n}?`, `What was the real pattern between us?`],
    boss: [`Best day to ask ${n} for a raise?`, `Why was ${n} so harsh yesterday?`, `How do I win ${n}'s trust?`],
    colleague: [`Why is ${n} competitive with me?`, `How do I work better with ${n}?`, `Best day to raise an issue with ${n}?`],
    business: [`Can I trust ${n} with money?`, `Best week to sign with ${n}?`, `Where will ${n} and I clash?`],
    family: [`Why is ${n} upset with me?`, `How do I bring up something hard with ${n}?`, `What is ${n} going through this month?`],
    friend: [`Why has ${n} pulled away?`, `Is ${n} a true friend?`, `What does ${n} need from me now?`],
  }[p.relation] || [`What is ${n} going through right now?`]);
}

/** Shrinks a screenshot on the phone before upload: max 1280 px, JPEG. */
function shrinkImage(file, max = 1280) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function pRing(score, label = String(score)) {
  const r = 30; const c = 2 * Math.PI * r;
  return `<div class="p-ring"><svg width="76" height="76" viewBox="0 0 76 76"><defs><linearGradient id="prg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#7a5418"/><stop offset=".45" stop-color="#f6e2a6"/><stop offset="1" stop-color="#c9993f"/></linearGradient></defs><circle cx="38" cy="38" r="${r}" stroke="rgba(255,255,255,.08)" stroke-width="7" fill="none"/>
    <circle cx="38" cy="38" r="${r}" stroke="url(#prg)" stroke-width="7" fill="none" stroke-linecap="round" class="p-arc" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-target="${c * (1 - Math.max(0, Math.min(100, score)) / 100)}"/></svg><b>${esc(label)}</b></div>`;
}

// ---------- ASTAARA PASS (paywall) ----------
function updatePassBadge() {
  const b = $('#passBtn');
  if (!META?.pass?.enabled) { b.hidden = true; return; }
  b.hidden = false;
  b.classList.toggle('pro', PREMIUM);
  b.innerHTML = PREMIUM ? '✦ Pro' : '✦ <span class="pb-x">Astaara </span>Pass';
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
  toast(isLifetimeExpiry(expiresAt) ? '✦ Welcome to the inner circle: Astaara is yours for life' : `✦ Welcome to the inner circle: your pass is active until ${fmtDate(expiresAt)}`);
  route();
}

// ---- Plans: the Pass (₹599, 3 years) and Lifetime (₹7,999, forever) ----
const LIFETIME_MS = Date.UTC(2100, 0, 1);
const isLifetimeExpiry = (t) => Number(t) >= LIFETIME_MS;
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const passName = () => `Astaara Pass · ${META.pass.years} years`;
let planChoice = 'pass';
const planNote = (plan) => (plan === 'lifetime'
  ? `${META.ask?.lifetimeMonthly || 200} questions every month · ${META.gossip?.lifetimeDaily || 500} Shiva messages every day · pay once, yours for life`
  : `${META.ask?.monthly || 20} questions every month · ${META.gossip?.monthly || 500} Shiva messages every month · valid ${META.pass.years} years`);
/** What a signed-in member's questions cost, in words. */
const askMemberCost = () => (askState.monthLeft > 0 ? `uses 1 of your ${askState.monthLeft} questions this month`
  : askState.credits > 0 ? `uses 1 of your ${askState.credits} extra questions`
    : askState.monthTotal ? `${META.ask?.proPackSize || 20} more questions · ${rupees(META.ask?.packPrice || 109)}` : 'included in your Astaara Pass');
const capFirst = (t) => t[0].toUpperCase() + t.slice(1);

function openPaywall(plan) {
  if (!META.pass.enabled) return;
  if (typeof plan === 'string') planChoice = plan;
  if (!PREMIUM) track('paywall_open', currentView || 'app');
  const dlg = $('#paywall');
  const pass = store.get('pass');
  if (PREMIUM && pass) {
    const life = isLifetimeExpiry(pass.expiresAt) || isLifetimeExpiry(ME?.passUntil);
    dlg.innerHTML = `<div class="pw-head"><div class="pw-orb"></div><h2 class="shimmer">${life ? 'Astaara Lifetime' : 'Astaara Pass'} active</h2>
      <p>${life ? 'Your cosmos is fully unlocked, <b>for life</b>.' : `Your cosmos is fully unlocked until <b>${fmtDate(pass.expiresAt)}</b>.`}</p></div>
      <p class="small muted" style="text-align:center">${life ? `Every month: ${META.ask?.lifetimeMonthly || 200} questions. Every day: ${META.gossip?.lifetimeDaily || 500} Shiva messages. Nothing to renew, ever.` : `Every month: ${META.ask?.monthly || 20} questions and ${META.gossip?.monthly || 500} Shiva messages. Renewing early adds ${META.pass.years} more years on top, so you never lose a day.`}</p>
      <div class="btn-row" style="justify-content:center">${life || META.pass.provider !== 'uropay' ? '' : `<button class="btn primary" id="pwUpgrade">Go Lifetime · ${rupees(META.pass.lifetimePrice)}</button>`}${life ? '' : `<button class="btn" id="pwRenew">Extend ${META.pass.years} years · ${rupees(META.pass.price)}</button>`}<button class="btn" id="pwClose">Close</button></div>`;
    $('#pwClose').onclick = () => dlg.close();
    $('#pwRenew')?.addEventListener('click', () => { PREMIUM = false; openPaywall('pass'); PREMIUM = true; });
    $('#pwUpgrade')?.addEventListener('click', () => { PREMIUM = false; openPaywall('lifetime'); PREMIUM = true; });
    dlg.showModal();
    return;
  }
  if (STORE_BUILD) { openRestoreOnly(dlg); return; }
  const upi = META.pass.provider === 'uropay';
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb"></div><p class="eyebrow">Astaara</p><h2 class="shimmer">Astaara Pass</h2><p class="rooted">Rooted in classical Vedic astrology</p>
      <p>Pay once. No subscription, no auto-debit.</p></div>
    <div class="plan-pick" role="radiogroup" aria-label="Choose a plan">
      <button type="button" class="plan ${planChoice === 'pass' || !upi ? 'on' : ''}" data-plan="pass" role="radio" aria-checked="${planChoice === 'pass' || !upi}"><b>Pass</b><strong>${rupees(META.pass.price)}</strong><small>once · valid ${META.pass.years} years</small></button>
      ${upi ? `<button type="button" class="plan ${planChoice === 'lifetime' ? 'on' : ''}" data-plan="lifetime" role="radio" aria-checked="${planChoice === 'lifetime'}"><i class="plan-tag">Forever</i><b>Lifetime</b><strong>${rupees(META.pass.lifetimePrice)}</strong><small>once · yours for life</small></button>` : ''}
    </div>
    <p class="plan-note" id="planNote">${planNote(upi ? planChoice : 'pass')}</p>
    <ul class="pw-list">
      ${META.aiEnabled ? `<li><span>🔮</span><div><b>Ask Astaara every month</b><small>Today Ask, Timing briefs, Reunion readings and People Vault questions from your real Kundli. Need more? ${rupees(META.ask?.packPrice || 109)} for ${META.ask?.proPackSize || 20}, and they never expire</small></div></li><li><span>🔱</span><div><b>Connect with Lord Shiva</b><small>A quiet chat inspired by Shaiva teachings, in your language. More messages from ₹109, they never expire</small></div></li><li><span>📜</span><div><b>Your personal daily reading</b><small>Written for your chart in English, Hinglish or हिंदी</small></div></li>` : ''}
      <li><span>🪐</span><div><b>Your premium birth chart</b><small>Your soul planet, Navamsa (D9), the yogas you were born with and all twelve houses</small></div></li>
      <li><span>✨</span><div><b>Your 2027, month by month</b><small>Best months for love, career and money and every date that matters for your sign</small></div></li>
      <li><span>🗝️</span><div><b>The Secret: 90 affirmations</b><small>Neville Goddard's method and the 21-day 3·6·9 ritual for money, love, luck, beauty, fame, a new job and more</small></div></li>
      <li><span>🃏</span><div><b>Full tarot of the day</b><small>Love, career and advice for your card, every morning</small></div></li>
      <li><span>🪐</span><div><b>Dasha timeline, Manglik & Sade Sati</b><small>The periods shaping your life, decade by decade</small></div></li>
    </ul>
    <p class="pw-compare">A single sitting with an astrologer often costs more than the whole Pass, and here your astrologer is with you every single day.</p>
    ${upi ? `<label>Your name<input id="pwName" autocomplete="name" value="${esc(profile?.name || '')}" placeholder="Ananya"></label>` : ''}
    <label>Email <small class="muted">(for your receipt and to restore access on a new phone)</small><input type="email" id="pwEmail" autocomplete="email" placeholder="you@example.com"></label>
    <p class="error" id="pwErr" hidden></p>
    <button class="btn primary pw-pay" id="pwPay">${upi ? `Pay ${rupees(planChoice === 'lifetime' ? META.pass.lifetimePrice : META.pass.price)} with UPI` : `Unlock for ₹${META.pass.price} · UPI / Card`}</button>
    <p class="small muted" style="text-align:center">One-time payment · no auto-debit · ${upi ? 'GPay, PhonePe, Paytm or any UPI app' : 'secured by Razorpay'}<br><a href="/legal.html#terms" target="_blank">Terms</a> · <a href="/legal.html#refund" target="_blank">Refunds</a><br>For reflection and guidance: not a substitute for medical, legal or financial advice.</p>
    <details class="pw-restore"><summary>Already paid? Restore your pass</summary>
      <label>Email used at payment<input type="email" id="rsEmail" autocomplete="email"></label>
      <label>${upi ? 'UPI reference number <small class="muted">(the 12-digit UTR from your UPI app)</small>' : 'Razorpay payment ID <small class="muted">(starts with pay_, in your receipt email)</small>'}<input id="rsPay" placeholder="${upi ? '12-digit UTR' : 'pay_…'}" ${upi ? 'inputmode="numeric"' : ''}></label>
      <button class="btn small" id="rsBtn">Restore</button>
    </details>
    <div class="btn-row" style="justify-content:center;margin-top:8px"><button class="btn small" id="pwClose">Maybe later</button></div>`;
  const err = (m) => { $('#pwErr').textContent = m; $('#pwErr').hidden = false; };
  $('#pwClose').onclick = () => dlg.close();
  $$('.plan', dlg).forEach((b) => {
    b.onclick = () => {
      planChoice = b.dataset.plan;
      $$('.plan', dlg).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
      $('#planNote').textContent = planNote(planChoice);
      $('#pwPay').textContent = `Pay ${rupees(planChoice === 'lifetime' ? META.pass.lifetimePrice : META.pass.price)} with UPI`;
    };
  });
  if (upi) $('#pwPay').onclick = () => startUpiCheckout(dlg, err, planChoice);
  else $('#pwPay').onclick = async () => {
    const email = $('#pwEmail').value.trim();
    if (!/^\S+@\S+\.\S{2,}$/.test(email)) { err('Please enter a valid email.'); return; }
    const btn = $('#pwPay'); btn.disabled = true; btn.textContent = 'Opening secure payment…';
    try {
      await loadRazorpay();
      const order = await api('/api/pass/order', { method: 'POST', body: { email } });
      const rzp = new window.Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: 'Astaara', description: passName(),
        prefill: { email, name: profile?.name || '' }, notes: { email },
        theme: { color: '#e6b85c', backdrop_color: '#0b1026' },
        handler: async (r) => {
          try {
            const v = await api('/api/pass/verify', { method: 'POST', body: { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature, email } });
            activatePass(v);
          } catch (e) { err(`${e.message} (Payment ID: ${r.razorpay_payment_id})`); }
        },
        modal: { ondismiss: () => { btn.disabled = false; btn.textContent = `Unlock for ₹${META.pass.price} · UPI / Card`; } },
      });
      rzp.on('payment.failed', (r) => err(r.error?.description || 'Payment failed. No money was taken: please try again.'));
      rzp.open();
    } catch (e) {
      err(e.message); btn.disabled = false; btn.textContent = `Unlock for ₹${META.pass.price} · UPI / Card`;
    }
  };
  $('#rsBtn').onclick = async () => {
    try {
      const r = await api('/api/pass/restore', { method: 'POST', body: { email: $('#rsEmail').value, paymentId: $('#rsPay').value } });
      if (r.pending) {
        // Found the payment; the bank confirmation is on its way. Wait for it like a fresh payment.
        store.set('upiPending', { orderId: r.orderId, claim: r.claim, email: r.email, product: r.product, startedAt: Date.now(), utr: $('#rsPay').value.replace(/\s+/g, '') });
        showUpiWaiting(dlg, r);
      } else if (r.product === 'gossip') { dlg.close(); toast(`✦ ${r.texts} messages with Shiva were added`); if (currentView === 'shivatalk') renderShivaTalk();
      } else if (r.walletToken) { store.set('wallet', r.walletToken); dlg.close(); toast(`✦ Restored: ${r.credits} questions left`); refreshAskBalance(); }
      else activatePass(r);
    } catch (e) { err(e.message); }
  };
  dlg.showModal();
}
// ---------- UPI checkout (UroPay): pay from any UPI app, then confirm with the 12-digit UTR ----------
const isPhone = () => /android|iphone|ipad|ipod/i.test(navigator.userAgent);

async function startUpiCheckout(dlg, err, product = 'pass') {
  const email = $('#pwEmail').value.trim();
  const name = $('#pwName')?.value.trim() || profile?.name || '';
  if (!/^\S+@\S+\.\S{2,}$/.test(email)) { err('Please enter a valid email.'); return; }
  const btn = $('#pwPay'); const label = btn.textContent; btn.disabled = true; btn.textContent = 'Creating your UPI payment…';
  try {
    const order = await api('/api/pass/upi/order', { method: 'POST', body: { email, name, product, walletToken: store.get('wallet') } });
    store.set('upiPending', { orderId: order.orderId, claim: order.claim, email, product, startedAt: Date.now() });
    showUpiPay(dlg, order);
  } catch (e) { err(e.message); btn.disabled = false; btn.textContent = label; }
}

function showUpiPay(dlg, order) {
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb"></div><h2 class="shimmer">Pay ₹${esc(order.amount || META.pass.price)}</h2>
      <p class="small muted">${order.product === 'questions' ? `${order.packSize || META.ask.packSize} questions for Ask Astaara` : String(order.product).startsWith('gossip') ? `${order.texts} messages with Shiva` : order.product === 'lifetime' ? 'Astaara Lifetime' : passName()} · paid by UPI</p></div>
    <ol class="upi-steps">
      <li><b>Pay</b> ${isPhone() ? 'in your UPI app' : 'by scanning this QR with any UPI app'}
        ${isPhone() ? `<a class="btn primary upi-open" href="${esc(order.upiString)}">Open GPay / PhonePe / Paytm</a>` : ''}
        <img class="upi-qr" src="${esc(order.qrCode)}" alt="UPI QR code for ₹${esc(order.amount)}" width="200" height="200">
        ${isPhone() ? '<small class="muted">Paying from another phone? Scan the QR instead.</small>' : ''}</li>
      <li><b>Copy the UPI reference number</b> <small class="muted">(UTR, 12 digits). In GPay: tap the payment → “UPI transaction ID”. In PhonePe: “UTR”. In Paytm: “UPI Ref No.”</small></li>
      <li><b>Paste it here</b> to ${order.product === 'questions' ? 'add your questions' : String(order.product).startsWith('gossip') ? 'add your messages' : 'unlock your pass'}
        <input id="upiUtr" inputmode="numeric" maxlength="16" placeholder="e.g. 412345678901" autocomplete="off"></li>
    </ol>
    <p class="error" id="upiErr" hidden></p>
    <button class="btn primary pw-pay" id="upiConfirm">Confirm payment</button>
    <div class="btn-row" style="justify-content:center;margin-top:8px"><button class="btn small" id="upiClose">I'll do it later</button></div>`;
  const err = (m) => { $('#upiErr').textContent = m; $('#upiErr').hidden = false; };
  $('#upiClose').onclick = () => dlg.close();
  $('#upiConfirm').onclick = async () => {
    const utr = $('#upiUtr').value.replace(/\s+/g, '');
    if (!/^\d{12}$/.test(utr)) { err('The UPI reference number has 12 digits: copy it from the payment details in your UPI app.'); return; }
    const b = $('#upiConfirm'); b.disabled = true; b.textContent = 'Checking…';
    try {
      await api('/api/pass/upi/utr', { method: 'POST', body: { orderId: order.orderId, claim: order.claim, utr } });
      store.set('upiPending', { ...store.get('upiPending'), utr });
      showUpiWaiting(dlg, order);
    } catch (e) { err(e.message); b.disabled = false; b.textContent = 'Confirm payment'; }
  };
}

function showUpiWaiting(dlg, order) {
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb upi-wait"></div><h2 class="shimmer">Confirming your payment</h2>
      <p>Your bank is telling us the money arrived. This usually takes under 2 minutes.</p></div>
    <p class="small muted" style="text-align:center" id="upiState">Please keep this screen open.</p>
    <div class="btn-row" style="justify-content:center;margin-top:8px"><button class="btn small" id="upiClose">Close: check later</button></div>`;
  $('#upiClose').onclick = () => dlg.close();
  const started = Date.now();
  const tick = async () => {
    if (!dlg.open) return;
    const st = await checkUpiPending().catch(() => null);
    if (st === 'COMPLETED') return;
    if (st === 'REVIEW_REQUIRED' || Date.now() - started > 4 * 60000) {
      $('#upiState').innerHTML = 'We could not confirm it automatically yet, so it is being checked by hand. <b>Your pass will unlock by itself</b> the next time you open Astaara once it is confirmed (usually within a few hours).';
      return;
    }
    if (st === 'FAILED' || st === 'CANCELLED') { $('#upiState').innerHTML = '<span class="error">This payment was not confirmed. If money left your account, message us on Instagram with your UPI reference number.</span>'; store.set('upiPending', null); return; }
    setTimeout(tick, 5000);
  };
  setTimeout(tick, 4000);
}

/** Checks a pending UPI payment; activates the pass when it is confirmed. Returns the status. */
async function checkUpiPending() {
  const pending = store.get('upiPending');
  if (!pending?.orderId) return null;
  if (Date.now() - pending.startedAt > 7 * 86400000) { store.set('upiPending', null); return null; }
  const r = await api(`/api/pass/upi/status/${encodeURIComponent(pending.orderId)}?claim=${encodeURIComponent(pending.claim)}`);
  if (r.status === 'COMPLETED' && r.product === 'gossip') {
    store.set('upiPending', null);
    $('#paywall').close?.();
    track('pay_success', 'gossip');
    for (let k = 0; k < 4; k++) setTimeout(() => burst(innerWidth * Math.random(), innerHeight * (0.25 + Math.random() * 0.4), { count: 50, power: 6 }), k * 160);
    toast(`✦ ${r.texts} messages added. They never expire.`);
    shivaState = { ...shivaState, bought: r.bought, left: (shivaState.included || 0) + r.bought };
    if (currentView === 'shivatalk') renderShivaTalk();
  } else if (r.status === 'COMPLETED' && r.walletToken) {
    store.set('upiPending', null);
    store.set('wallet', r.walletToken);
    $('#paywall').close?.();
    track('pay_success', 'questions');
    for (let k = 0; k < 4; k++) setTimeout(() => burst(innerWidth * Math.random(), innerHeight * (0.25 + Math.random() * 0.4), { count: 50, power: 6 }), k * 160);
    toast(`✦ ${r.credits} questions ready. Keep your UPI reference ${r.paymentId} to restore them on another phone.`);
    if (currentView === 'reunite' && $('#reReadBtn')) { refreshAskBalance(); $('#reReadBtn').scrollIntoView({ block: 'center' }); }
    else if (currentView === 'secret') renderSecret();
    else if (currentView === 'year') renderYear();
    else if (currentView === 'timing' && $('#tmBriefBtn')) { refreshAskBalance(); $('#tmBriefBtn').scrollIntoView({ block: 'center' }); }
    else refreshAskBalance();
  } else if (r.status === 'COMPLETED' && r.token) {
    store.set('upiPending', null);
    activatePass(r);
    toast(`Keep your UPI reference ${r.paymentId}: with your email it restores your pass on any phone.`);
  }
  return r.status;
}

/** Inside the Play Store / App Store apps: members restore their pass; there is no checkout. */
function openRestoreOnly(dlg) {
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb"></div><p class="eyebrow">Astaara</p><h2 class="shimmer">Astaara Pass</h2><p class="rooted">Rooted in classical Vedic astrology</p>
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
  <div class="hero"><h1>Janma Kundli</h1><p class="muted">${profile.name ? `${esc(profile.name)}’s` : 'Your'} chart · ${fmtDate(profile.birth.date + 'T00:00:00Z', 0)}${c.timeKnown ? ` · ${profile.birth.time}` : ' · time unknown'}</p></div>

  <a class="card match-teaser mulank-teaser" href="#mulank"><span class="mt-icon" aria-hidden="true">🔢</span><div><b>Your Mulank</b><small>The number of your birth day, its ruling planet and what it says about you</small></div><span class="inv-go">Open →</span></a>

  <div class="card glow">
    <div class="luminaries">
      <div class="lum sun"><span class="lum-glyph" aria-hidden="true">☉</span><div class="k">Vedic Sun sign</div>
        <div class="v">${c.sunSign.symbol}\uFE0E ${c.sunSign.name}</div><div class="small muted">${c.sunSign.english} · ${c.planets.Sun.degree}</div>
        <div class="lum-note">Your soul, will and father · ${c.planets.Sun.nakshatra.name}</div></div>
      <div class="lum moon"><span class="lum-glyph" aria-hidden="true">☽</span><div class="k">Moon sign (Rashi)</div>
        <div class="v">${c.moonSign.symbol}\uFE0E ${c.moonSign.name}</div><div class="small muted">${c.moonSign.english} · ${c.planets.Moon.degree}${c.moonUncertain ? ' · uncertain' : ''}</div>
        <div class="lum-note">Your mind, feelings and mother · ${c.nakshatra.name}</div></div>
    </div>
    <div class="grid2 lum-row">
      <div class="lucky"><div class="k">Lagna (Ascendant)</div><div class="v">${c.lagna ? `${c.lagna.rashi}` : '·'}</div><div class="small muted">${c.lagna ? c.lagna.degree : 'needs birth time'}</div></div>
      <div class="lucky"><div class="k">Janma Nakshatra</div><div class="v">${c.nakshatra.name}</div><div class="small muted">pada ${c.nakshatra.pada} · lord ${c.nakshatra.lord}</div></div>
    </div>
    ${c.moonUncertain ? '<p class="small error">The Moon changed sign on your birth date: add your birth time for an accurate Rashi.</p>' : ''}
    <button class="btn primary report-btn" id="reportBtn">📜 Download my birth chart report</button>
    <p class="small muted report-note">A 4-page PDF: your chart, planets and what your signs say${c.locked ? '. Dasha, Manglik and Sade Sati pages come with the Astaara Pass' : ', plus your Dasha timeline, Manglik and Sade Sati'}.</p>
  </div>

  <div id="pkBox"></div>

  ${constellationCard(c)}

  ${westernDiff ? `<div class="card"><div class="eyebrow">Plot twist</div><h3>You're not really a ${c.westernSunSign} ☀️</h3>
    <p>Western astrology uses the tropical zodiac. Vedic astrology uses the actual star positions (sidereal), which have drifted ~24° due to precession. Your Vedic Sun is in <b>${c.sunSign.name} (${c.sunSign.english})</b>, and in Jyotish your Moon sign, <b>${c.moonSign.name}</b>, matters even more.</p></div>` : ''}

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
    <div class="timeline">${c.timeline.map((d) => `<div class="${now >= new Date(d.start) && now < new Date(d.end) ? 'current' : ''}"><span>${d.lord}</span><span class="muted">${new Date(d.start).getUTCFullYear()} to ${new Date(d.end).getUTCFullYear()}</span></div>`).join('')}</div>
  </div>` : ''}

  ${c.locked ? '' : `<div class="grid2">
    <div class="card"><h3>Manglik check</h3>
      <p>${c.manglik.fromLagna === null ? 'From Lagna: needs birth time.' : `From Lagna: <b>${c.manglik.fromLagna ? 'Mars dosha present' : 'No Mars dosha'}</b>.`}<br>From Moon: <b>${c.manglik.fromMoon ? 'Mars dosha present' : 'No Mars dosha'}</b>.</p>
      <p class="small muted">Classical rule: Mars in the 1st, 2nd, 4th, 7th, 8th or 12th. Many cancellations exist (e.g. both partners Manglik, Mars in own/exalted sign): consult an astrologer before any marriage decision.</p></div>
    <div class="card"><h3>Sade Sati</h3><p>${c.sadeSati ? '<span class="pill bad">Active now</span> Saturn is transiting the 12th, 1st or 2nd from your Moon. Discipline, patience and Saturday seva help.' : '<span class="pill good">Not active</span> Saturn is not within one sign of your natal Moon.'}</p></div>
  </div>`}`;
  reveal(view);
  $('#saveConst').onclick = () => shareConstellation(c).catch(() => toast('Could not create the image on this device'));
  $('#reportBtn').onclick = () => downloadReport(c);
  premiumKundli(c);
}

/** Makes the birth chart PDF on this phone and offers it to save or share. */
async function downloadReport(c) {
  const btn = $('#reportBtn'); const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Drawing your chart…';
  try {
    const { buildReport } = await import('./report.js');
    const { bytes, filename } = await buildReport(c, { name: profile.name, date: profile.birth.date, time: profile.birth.time, place: profile.birth.cityName || profile.place?.name || '' }, META.rashis);
    track('report_download', c.locked ? 'free' : 'pro');
    const file = new File([bytes], filename, { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [file] }) && /android|iphone|ipad/i.test(navigator.userAgent)) {
      try { await navigator.share({ files: [file], title: 'My birth chart', text: 'My Janma Kundli ✨ made with Astaara' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('Your birth chart report is saved 📜');
  } catch (e) {
    console.error(e); toast('Could not make the report on this device. Try again in Chrome or Safari.');
  } finally { btn.disabled = false; btn.textContent = label; }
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
    <div class="timewin"><span>🕉️ Brahma Muhurta</span><span>${fmtTime(p.brahmaMuhurta.start)} to ${fmtTime(p.brahmaMuhurta.end)}</span></div>
    <div class="timewin"><span>✨ Abhijit${p.abhijit.avoid ? ' (avoid: Wednesday)' : ''}</span><span>${fmtTime(p.abhijit.start)} to ${fmtTime(p.abhijit.end)}</span></div>
    <div class="timewin avoid"><span>⛔ Rahu Kaal</span><span>${fmtTime(p.rahuKaal.start)} to ${fmtTime(p.rahuKaal.end)}</span></div>
    <div class="timewin avoid"><span>⚠️ Yamaganda</span><span>${fmtTime(p.yamaganda.start)} to ${fmtTime(p.yamaganda.end)}</span></div>
    <div class="timewin avoid"><span>⚠️ Gulika Kaal</span><span>${fmtTime(p.gulika.start)} to ${fmtTime(p.gulika.end)}</span></div>
    <div class="timewin"><span>🧭 Disha Shool</span><span>avoid travelling ${p.dishaShool}</span></div>
  </div>
  <div class="card"><h3>Hora: planetary hours</h3><p class="small muted">Plan each task in the hora of its planet.</p>
    ${p.horas.map((h) => `<div class="timewin ${now >= new Date(h.start) && now < new Date(h.end) ? 'now' : ''}"><span>${h.day ? '☀' : '☾'} <b>${h.lord}</b> <span class="small muted">${esc(h.use)}</span></span><span>${fmtTime(h.start)}</span></div>`).join('')}
  </div>`;
  reveal(view);
  $('#pDate').onchange = (e) => renderPanchang(e.target.value);
}

// ---------- ASK ----------
const SUGGESTED = [
  'When will I get married?', 'Is this a good time to change jobs?', 'How can I reduce Sade Sati effects?',
  'Which mantra will help me most this month?', 'What does my current Mahadasha mean for my career?', 'Is today good for a first date?',
];

let askState = { premium: false, credits: 0, free: 0 };
function askPill() {
  if (store.get('tester')) return '<span class="tester-pill">🧪 Tester mode: every question is free on this device</span>';
  if (askState.premium && askState.monthTotal) {
    const extra = askState.credits > 0 ? ` + ${askState.credits} extra` : '';
    const low = askState.monthLeft + (askState.credits || 0) <= 5;
    return `<span class="pill gold">✦ ${askState.monthLeft} of ${askState.monthTotal} questions left this month${extra}</span>${low ? ` <a href="#" data-questions>Get ${META.ask.proPackSize} more · ${rupees(META.ask.packPrice)}</a>` : ''}`;
  }
  if (askState.premium) return '<span class="pill gold">✦ Included with your Astaara Pass</span>';
  if (askState.credits > 0) return `<span class="pill gold">${askState.credits} question${askState.credits === 1 ? '' : 's'} left</span> <a href="#" data-questions>Get ${META.ask.packSize} more · ₹${META.ask.packPrice}</a>`;
  if (askState.free > 0) return '<span class="pill gold">Your first question is free ✨</span>';
  return `<span class="pill">No questions left</span> <a href="#" data-questions>Get ${META.ask.packSize} questions · ₹${META.ask.packPrice}</a>`;
}
async function refreshAskBalance() {
  try { askState = await api(`/api/ask/balance?deviceId=${deviceId()}`); } catch { /* offline */ }
  const el = $('#askPill'); if (el) el.innerHTML = askPill();
}

// ---------- SHIVA: a quiet chat inspired by the Shaiva tradition (Astaara Pass; one shared pool of messages) ----------
// Shiva greets each person in the language they chose, by a recorded voice, as soon as the chat opens.
// The files are public/audio/shiva/greeting-<language>.mp3; swap a file to change what is said.
const SHIVA_AUDIO = { english: 'greeting-english', hindi: 'greeting-hindi', kannada: 'greeting-kannada', tamil: 'greeting-tamil' };
const shivaGreetSrc = () => `/audio/shiva/${SHIVA_AUDIO[uiLang()] || SHIVA_AUDIO.english}.mp3`;
let shivaGreet = null; // { audio, duck } while the greeting is playing
let shivaState = { left: null, total: 500, resets: null };
const shivaThread = () => store.get('shiva', []);
const shivaVoiceBtn = () => `<button type="button" class="gs-voice" id="gsVoice" aria-label="Play Shiva's greeting"><span class="gv-play" aria-hidden="true">▶</span><span class="gv-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="gv-t">Shiva's greeting</span></button>`;
const paintGreeting = (on) => $$('.gs-voice').forEach((b) => { b.classList.toggle('playing', on); b.classList.remove('nudge'); const p = $('.gv-play', b); if (p) p.textContent = on ? '❚❚' : '▶'; });

function stopShivaGreeting() {
  const g = shivaGreet;
  if (!g) return;
  shivaGreet = null;
  g.audio.pause();
  paintGreeting(false);
  if (g.duck && soundPref()) { startMusic(); syncSoundBtn(); } // the flute comes back
}

/** Plays the greeting. Resolves false if the browser wants a tap first. */
async function playShivaGreeting() {
  stopShivaGreeting();
  const audio = new Audio(shivaGreetSrc());
  const g = { audio, duck: musicOn() };
  shivaGreet = g;
  audio.addEventListener('ended', () => { if (shivaGreet === g) stopShivaGreeting(); });
  try {
    if (g.duck) stopMusic(0.5); // the music steps aside while Shiva speaks
    await audio.play();
    paintGreeting(true);
    return true;
  } catch {
    if (shivaGreet === g) { shivaGreet = null; if (g.duck && soundPref()) startMusic(); }
    return false;
  }
}

function wireGreeting(view) {
  view.addEventListener('click', (e) => {
    if (!e.target.closest('#gsVoice')) return;
    if (shivaGreet) stopShivaGreeting(); else { track('shiva_greeting', 'tap'); playShivaGreeting(); }
  });
}

function renderShivaTalk() {
  const view = $('#view-shivatalk');
  track('shivatalk_view', isPro() ? 'pro' : 'free');
  if (!view.dataset.wired) { view.dataset.wired = '1'; wireGreeting(view); }
  if (!isPro()) {
    view.innerHTML = `<div class="hero"><p class="eyebrow">🔱 Connect with Lord Shiva · Astaara Pass</p><h1 class="shimmer">Shiva</h1>
      <p class="muted">A quiet place to bring what is on your mind. Shiva listens, asks one good question, and answers in the spirit of the Shaiva teachings.</p></div>
    ${shivaVoiceBtn()}
    <div class="card gs-sample" aria-hidden="true">
      <div class="qa"><div class="bubble q">I lost my job yesterday and I feel like a failure.</div>
      <div class="bubble a" translate="no">Seven years of honest work were real, and one day does not undo them. The word failure is what the mind says when it is afraid. Take one slow breath with me, and notice the small pause after it. What frightens you most about the next few weeks?</div></div>
    </div>
    <div class="card cr-pitch"><ul class="cr-list"><li>Talk in English, हिंदी, ಕನ್ನಡ or தமிழ், in your own script or in English letters</li><li>Short, calm replies drawn from Shaiva stories and teachings</li><li>Your chat stays on your phone</li></ul>
      <button class="btn primary pw-pay" data-paywall id="shUnlock">✦ Unlock Shiva with the Astaara Pass</button>
      <p class="small muted" style="text-align:center">An AI inspired by Shaiva teachings, not divine revelation, and not a therapist.</p></div>`;
    $('#shUnlock').addEventListener('click', () => track('shiva_unlock_click'));
    reveal(view);
    return;
  }
  view.innerHTML = `
  <div class="gs-head"><div><p class="eyebrow">🔱 Connect with Lord Shiva</p><h1>Shiva</h1></div><div class="gs-side"><div class="gs-count" id="gsCount" title="Messages left"></div>${META.gossip?.packs?.length ? '<button type="button" class="gs-more" id="gsMore">+ More</button>' : ''}</div></div>
  <div class="qa gs-thread" id="gsThread" aria-live="polite"></div>
  <form class="gs-compose" id="gsForm">
    <div class="gs-row">
      <textarea id="gsText" rows="1" maxlength="700" placeholder="Tell Shiva what is on your mind…"></textarea>
      <button class="btn primary gs-send" id="gsSend" type="submit" aria-label="Send">➤</button>
    </div>
    <p class="error" id="gsErr" hidden></p>
    <p class="small muted gs-foot">An AI inspired by Shaiva teachings, not divine revelation. Not a therapist or a doctor. If you are in crisis, call Tele-MANAS 14416 or 112. Your chat stays on this phone. <a href="#" id="gsClear">Clear chat</a></p>
  </form>`;
  const thread = $('#gsThread');
  const bubble = (m) => `<div class="bubble ${m.r === 'me' ? 'q' : 'a'}" translate="no">${esc(m.t)}</div>`;
  const draw = () => { thread.innerHTML = shivaVoiceBtn() + shivaThread().map(bubble).join(''); if (shivaGreet) paintGreeting(true); };
  const counter = () => { $('#gsCount').innerHTML = shivaState.left == null ? '' : `<b>${shivaState.left}</b><small>messages left ${shivaState.period === 'day' ? 'today' : 'this month'}</small>`; };
  const bottom = () => requestAnimationFrame(() => $('#gsForm').scrollIntoView({ block: 'end', behavior: 'smooth' }));
  draw(); counter();
  // As soon as the chat opens, Shiva greets them once per visit, in their language. If the browser wants a tap first, the button pulses.
  const greeted = `shivaGreeted:${uiLang()}`;
  let seen = false; try { seen = Boolean(sessionStorage.getItem(greeted)); } catch { /* private mode */ }
  if (!seen && !shivaGreet) {
    playShivaGreeting().then((ok) => {
      if (ok) { track('shiva_greeting', 'auto'); try { sessionStorage.setItem(greeted, '1'); } catch { /* private mode */ } } else $('#gsVoice')?.classList.add('nudge');
    });
  }
  api('/api/shiva/status').then((st) => { shivaState = st; counter(); }).catch(() => {});
  const err = (m) => { $('#gsErr').textContent = m || ''; $('#gsErr').hidden = !m; };
  const fit = () => { const t = $('#gsText'); t.style.height = 'auto'; t.style.height = `${Math.min(140, t.scrollHeight)}px`; };
  $('#gsMore')?.addEventListener('click', () => openTextsShop());
  $('#gsText').addEventListener('input', fit);
  $('#gsText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && innerWidth >= 700) { e.preventDefault(); $('#gsForm').requestSubmit(); } });
  $('#gsClear').onclick = (e) => { e.preventDefault(); if (confirm('Clear this chat from your phone?')) { store.set('shiva', []); draw(); } };
  $('#gsForm').onsubmit = async (e) => {
    e.preventDefault(); err('');
    const text = $('#gsText').value.trim();
    if (!text) return;
    stopShivaGreeting();
    const history = shivaThread().slice(-8).map((m) => ({ r: m.r, t: m.t }));
    store.set('shiva', [...shivaThread(), { r: 'me', t: text }].slice(-80));
    draw(); thread.insertAdjacentHTML('beforeend', '<div class="bubble a gs-typing" id="gsTyping"><i></i><i></i><i></i></div>');
    $('#gsText').value = ''; fit(); $('#gsSend').disabled = true; bottom();
    track('shiva_msg');
    try {
      const r = await api('/api/shiva', { method: 'POST', body: { text, history, name: (profile.name || '').split(' ')[0], deviceId: deviceId() } });
      shivaState = { ...shivaState, left: r.left, included: r.included, bought: r.bought, total: r.total, period: r.period, resets: r.resets, packs: r.packs, lifetime: r.lifetime };
      store.set('shiva', [...shivaThread(), { r: 'her', t: r.reply }].slice(-80));
    } catch (ex) {
      store.set('shiva', shivaThread().slice(0, -1)); // the message did not go through
      $('#gsText').value = text; fit();
      if (ex.status === 402) { err(ex.message); openPaywall(); }
      else if (ex.status === 429 && ex.data?.needTexts) { shivaState = { ...shivaState, left: 0, included: 0, bought: 0, period: ex.data.period, packs: ex.data.packs }; err(ex.message); openTextsShop(); }
      else err(ex.message);
    }
    $('#gsTyping')?.remove(); draw(); counter(); $('#gsSend').disabled = false; bottom();
  };
  reveal(view);
}

/** More messages with Shiva: three packs by UPI. They never expire and are used after the included messages. */
function openTextsShop() {
  const packs = shivaState.packs?.length ? shivaState.packs : META.gossip?.packs || [];
  if (!packs.length) { toast('Message packs are not available yet.'); return; }
  track('paywall_open', 'gossip');
  const dlg = $('#paywall');
  let pick = (packs[1] || packs[0]).id;
  const pack = () => packs.find((p) => p.id === pick);
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb"></div><h2 class="shimmer">More messages with Shiva</h2>
      <p>They never expire, and are used after your included messages.</p></div>
    <div class="pack-pick" role="radiogroup" aria-label="Choose a pack">${packs.map((p) => `<button type="button" class="pack ${p.id === pick ? 'on' : ''}" data-pack="${p.id}" role="radio" aria-checked="${p.id === pick}"><strong>${p.texts} messages</strong><b>${rupees(p.price)}</b></button>`).join('')}</div>
    <label>Your name<input id="pwName" autocomplete="name" value="${esc(profile?.name || '')}"></label>
    <label>Email <small class="muted">(for your receipt)</small><input type="email" id="pwEmail" autocomplete="email" value="${esc(ME?.email || '')}" placeholder="you@example.com"></label>
    <p class="error" id="pwErr" hidden></p>
    <button class="btn primary pw-pay" id="pwPay">Pay ${rupees(pack().price)} with UPI</button>
    <div class="btn-row" style="justify-content:center;margin-top:8px"><button class="btn small" id="pwClose">Maybe later</button></div>`;
  const err = (m) => { $('#pwErr').textContent = m; $('#pwErr').hidden = false; };
  $('#pwClose').onclick = () => dlg.close();
  $$('.pack', dlg).forEach((b) => {
    b.onclick = () => { pick = b.dataset.pack; $$('.pack', dlg).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); $('#pwPay').textContent = `Pay ${rupees(pack().price)} with UPI`; };
  });
  $('#pwPay').onclick = () => startUpiCheckout(dlg, err, pick);
  if (!dlg.open) dlg.showModal();
}

// ---------- CHAT READER: is it love, or a gossip partner? (Astaara Pass) ----------
const CHAT_VERDICT = {
  into_you: ['💗', "They're into you", 'rose'],
  warming_up: ['🌱', 'Warming up', 'green'],
  mixed: ['🌓', 'Mixed signals', 'amber'],
  gossip_partner: ['☕', 'Gossip partner', 'gossip'],
  friendly_distance: ['🤝', 'Friendly, keeping distance', 'amber'],
  cant_tell: ['🔍', "Can't tell yet", 'amber'],
};
const CHAT_RELATIONS = [['crush', 'A crush'], ['dating', 'Someone I am dating'], ['situationship', 'A situationship'], ['ex', 'An ex'], ['colleague', 'A colleague or friend']];
let chatShots = [];

function chatMeter(label, value, cls) {
  return `<div class="cr-meter ${cls}"><div class="cr-meter-h"><span>${label}</span><b>${value}%</b></div><div class="cr-bar"><i style="width:${value}%"></i></div></div>`;
}

function renderChatRead() {
  const view = $('#view-chatread');
  track('chatread_view', isPro() ? 'pro' : 'free');
  const hero = `<div class="hero"><p class="eyebrow">💬 Chat Reader ${isPro() ? '' : '· Astaara Pass'}</p><h1 class="shimmer">Love, or just a gossip partner?</h1>
    <p class="muted">Upload a WhatsApp screenshot. Astaara reads how they talk to you and tells you, honestly, whether they are into you or simply enjoy a good chat.</p></div>`;
  if (!isPro()) {
    view.innerHTML = `${hero}
    <div class="card cr-sample" aria-hidden="true">
      <div class="cr-verdict gossip"><span class="cr-emoji">☕</span><div><small>Sample reading</small><h2>Gossip partner</h2></div></div>
      <p class="cr-headline">They reply fast and laugh with you, but the chat is mostly about other people.</p>
      ${chatMeter('Romantic interest', 24, 'rose')}${chatMeter('Gossip meter', 82, 'gossip')}
      <div class="cr-signal gossip"><b>Talks about everyone else</b><span>Most messages are about friends and office drama</span></div>
      <div class="cr-signal amber"><b>Never plans to meet</b><span>Your suggestion to catch up got a "haha sure sometime"</span></div>
      <div class="cr-fade"></div>
    </div>
    <div class="card cr-pitch"><p><b>What you will see</b></p>
      <ul class="cr-list"><li>A clear verdict: into you, warming up, mixed signals, <b>gossip partner</b> or just friendly</li><li>Who puts in more effort, and the exact messages that show it</li><li>One honest next step, with no games and no pressure</li></ul>
      <button class="btn primary pw-pay" data-paywall id="crUnlock">✦ Unlock the Chat Reader with the Astaara Pass</button>
      <p class="small muted" style="text-align:center">Screenshots are read once and never stored.</p></div>`;
    $('#crUnlock').addEventListener('click', () => track('chatread_unlock_click'));
    return;
  }
  chatShots = [];
  view.innerHTML = `${hero}
  <div class="card">
    <label>Their name <small class="muted">(optional)</small><input id="crName" maxlength="40" placeholder="e.g. Rohan"></label>
    <label>They are<select id="crRel">${CHAT_RELATIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
    <div class="shot-row"><label class="btn small shot-btn">📎 Add chat screenshots <small>(up to 3)</small><input type="file" id="crShot" accept="image/*" multiple hidden></label></div>
    <div id="crThumbs" class="cr-thumbs"></div>
    <label>Anything you want me to look at? <small class="muted">(optional)</small><textarea id="crNote" maxlength="400" placeholder="e.g. He replies fast but never asks to meet. Is he just being nice?"></textarea></label>
    <p class="error" id="crErr" hidden></p>
    <button class="btn primary pw-pay" id="crGo">Read this chat ✦</button>
    <p class="small muted" style="text-align:center" id="crCost"></p>
    <p class="small muted">Share only chats you are part of. Screenshots are read once to answer you and are never stored. Phone numbers and surnames are not kept.</p>
  </div>
  <div id="crResult"></div>`;
  reveal(view);
  const err = (m) => { $('#crErr').textContent = m; $('#crErr').hidden = !m; };
  const thumbs = () => {
    $('#crThumbs').innerHTML = chatShots.map((src, i) => `<span class="cr-thumb"><img src="${src}" alt="Chat screenshot ${i + 1}"><button type="button" class="chip" data-x="${i}" aria-label="Remove screenshot ${i + 1}">✕</button></span>`).join('');
    $$('[data-x]', $('#crThumbs')).forEach((b) => { b.onclick = () => { chatShots.splice(Number(b.dataset.x), 1); thumbs(); }; });
  };
  $('#crShot').onchange = async (e) => {
    err('');
    for (const file of [...e.target.files].slice(0, 3 - chatShots.length)) {
      try { chatShots.push(await shrinkImage(file, 1100)); } catch { err('That image could not be opened. Try a screenshot instead.'); }
    }
    e.target.value = ''; thumbs();
  };
  $('#crGo').onclick = async () => {
    err('');
    if (!chatShots.length) { err('Add at least one screenshot of the chat.'); return; }
    const btn = $('#crGo'); btn.disabled = true; btn.textContent = 'Reading the chat…';
    $('#crResult').innerHTML = '<div class="card"><div class="skeleton"></div><div class="skeleton"></div></div>';
    try {
      const r = await api('/api/chatread', { method: 'POST', body: requestBody({ images: chatShots, them: $('#crName').value.trim(), relation: CHAT_RELATIONS.find(([v]) => v === $('#crRel').value)?.[1], note: $('#crNote').value.trim(), deviceId: deviceId() }) });
      track('chatread_done', r.verdict);
      showChatResult(r, $('#crName').value.trim());
      chatShots = []; thumbs(); $('#crShot').value = '';
    } catch (e) {
      $('#crResult').innerHTML = '';
      if (e.status === 402) { err(e.message); openPaywall(); } else err(e.message);
    }
    btn.disabled = false; btn.textContent = 'Read this chat ✦';
  };
}

function showChatResult(r, them) {
  const [emoji, title, tone] = CHAT_VERDICT[r.verdict] || CHAT_VERDICT.cant_tell;
  const who = { you: 'You put in more effort', them: `${them || 'They'} put in more effort`, balanced: 'Effort looks balanced' }[r.talksMore];
  $('#crResult').innerHTML = `
  <div class="card cr-result" id="crOut">
    <div class="cr-verdict ${tone}"><span class="cr-emoji" aria-hidden="true">${emoji}</span><div><small>${esc(them ? `${them} is a` : 'Verdict')}</small><h2>${title}</h2></div></div>
    <p class="cr-headline" translate="no">${esc(r.headline)}</p>
    ${chatMeter('Romantic interest', r.romantic, 'rose')}${chatMeter('Gossip meter', r.gossip, 'gossip')}
    <p class="cr-who">⚖️ ${who}</p>
    ${r.signals.length ? `<h3>What the chat shows</h3>${r.signals.map((s) => `<div class="cr-signal ${s.kind}" translate="no"><b>${esc(s.title)}</b><span>${esc(s.detail)}</span></div>`).join('')}` : ''}
    ${r.next ? `<h3>Your next step</h3><p class="cr-next" translate="no">${esc(r.next)}</p>` : ''}
    <p class="small muted">This is a read of the messages you shared, not a certainty about anyone's heart. People change, and a few screenshots are only a slice of the story.</p>
  </div>`;
  store.set('askHistory', [...store.get('askHistory', []), { q: `Chat read${them ? ` (${them})` : ''}: ${title}`, a: `${r.headline}${r.next ? ` ${r.next}` : ''}`, followUps: r.followUps }].slice(-20));
  $('#crOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const askPlaceholder = () => ({
  hindi: 'प्यार, करियर, सही समय… कुछ भी पूछें, जैसे "meri shaadi kab hogi?"',
  kannada: 'ಪ್ರೀತಿ, ಕೆಲಸ, ಸರಿಯಾದ ಸಮಯ… ಏನಾದರೂ ಕೇಳಿ, ಉದಾ: "nanna maduve yavaga?"',
  tamil: 'காதல், வேலை, நல்ல நேரம்… எதுவும் கேளுங்கள், உதா: "en kalyanam eppo?"',
}[uiLang()] || 'Ask about love, career, timing, remedies… in any language');

/** "5 questions for ₹109": the small, impulse-sized purchase. */
function openQuestionPack() {
  if (!META.ask?.packs) { openPaywall(); return; }
  track('paywall_open', 'questions');
  const dlg = $('#paywall');
  const member = PREMIUM || Boolean(askState.monthTotal);
  const size = member ? META.ask.proPackSize : META.ask.packSize;
  const each = (META.ask.packPrice / size).toFixed(2).replace(/\.00$/, '');
  dlg.innerHTML = `
    <div class="pw-head"><div class="pw-orb"></div><h2 class="shimmer">Keep asking Astaara</h2>
      <p>${member ? 'Your questions for this month are used. Your chart still has more to say.' : 'Your chart has more to say.'}</p></div>
    <div class="pw-price"><b>₹${META.ask.packPrice}</b><span>${size} questions · about ₹${each} each · never expire</span></div>
    <ul class="pw-list">
      <li><span>🔮</span><div><b>Answers from your own chart</b><small>Your Dasha, transits and houses, not a generic horoscope</small></div></li>
      <li><span>💬</span><div><b>Follow-up questions remember the conversation</b><small>Go deeper on love, career, timing and remedies</small></div></li>
    </ul>
    <label>Your name<input id="pwName" autocomplete="name" value="${esc(profile?.name || '')}"></label>
    <label>Email <small class="muted">(for your receipt and to restore your questions)</small><input type="email" id="pwEmail" autocomplete="email" placeholder="you@example.com"></label>
    <p class="error" id="pwErr" hidden></p>
    <button class="btn primary pw-pay" id="pwPay">Pay ₹${META.ask.packPrice} with UPI</button>
    ${META.pass.enabled && !member ? `<p class="small" style="text-align:center;margin-top:10px">Or <a href="#" id="pwToPass">get ${META.ask.monthly} questions every month, Gossip and more with the Astaara Pass · ${rupees(META.pass.price)} for ${META.pass.years} years</a></p>` : ''}
    <div class="btn-row" style="justify-content:center;margin-top:8px"><button class="btn small" id="pwClose">Maybe later</button></div>`;
  const err = (m) => { $('#pwErr').textContent = m; $('#pwErr').hidden = false; };
  $('#pwClose').onclick = () => dlg.close();
  $('#pwToPass')?.addEventListener('click', (e) => { e.preventDefault(); dlg.close(); openPaywall(); });
  $('#pwPay').onclick = () => startUpiCheckout(dlg, err, 'questions');
  if (!dlg.open) dlg.showModal();
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-questions]')) { e.preventDefault(); openQuestionPack(); } });

// ---------- STUDIO (your private growth dashboard) ----------
async function renderStudio() {
  const view = $('#view-studio');
  const token = store.get('adminToken');
  if (!token) {
    view.innerHTML = `<div class="card"><h2>Studio</h2><p class="muted">Your private growth dashboard.</p>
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
  const on = Boolean(store.get('tester'));
  view.innerHTML = `
  <div class="card tester-card ${on ? 'on' : ''}">
    <div class="tester-row"><div><h3>🧪 Tester mode</h3><p class="small muted">Everything free and unlocked on <b>this device only</b>: timing briefs, reunion readings, unlimited People. Your taps are left out of the analytics.</p></div>
      <button class="switch ${on ? 'on' : ''}" id="testerSw" role="switch" aria-checked="${on}" aria-label="Tester mode"><i></i></button></div>
    ${on ? `<div class="btn-row"><a class="btn small primary" href="#shivatalk">Shiva →</a><a class="btn small" href="#people">People →</a><a class="btn small" href="#timing">Timing →</a><button class="btn small" id="testerClear">Clear test chat</button></div>
      <p class="small muted">Change the astrologer persona from your profile (☸) to compare voices. Studio sign-in lasts 7 days; after that, sign in here again.</p>` : ''}
  </div>
  <div class="card" id="paymentsBox"><p class="muted">Loading payments…</p></div>
  <div class="card" id="igBox"><p class="muted">Loading Instagram…</p></div>
  <div class="card" id="aiBox"><p class="muted">Loading AI usage…</p></div>
  <div class="card" id="protectBox"><p class="muted">Checking data protection…</p></div>
  <div class="card" id="analyticsBox"><p class="muted">Loading growth numbers…</p></div>
  <div class="btn-row" style="justify-content:center"><button class="btn small" id="logout">Log out</button></div>`;
  renderAnalytics({ Authorization: `Bearer ${token}` });
  renderPayments({ Authorization: `Bearer ${token}` });
  renderProtection({ Authorization: `Bearer ${token}` });
  renderInstagram({ Authorization: `Bearer ${token}` });
  renderAiUsage({ Authorization: `Bearer ${token}` });
  $('#logout').onclick = () => { store.set('adminToken', null); setTester(false); renderStudio(); };
  $('#testerSw').onclick = () => { setTester(!store.get('tester')); renderStudio(); };
  $('#testerClear')?.addEventListener('click', () => { store.set('askHistory', []); toast('Test chat cleared'); });
}

/** Turns tester mode on or off on this device. */
function setTester(on) {
  store.set('tester', on ? true : null);
  PREMIUM = on || Boolean(store.get('pass')?.token) || (ME?.passUntil || 0) > Date.now();
  lastReading = null;
  syncTesterPill(); updatePassBadge();
  if (on) toast('🧪 Tester mode on: everything is free on this device');
}
function syncTesterPill() {
  let pill = $('#testerPill');
  if (store.get('tester') && !pill) { $('.topbar-right').insertAdjacentHTML('afterbegin', '<a id="testerPill" class="tester-pill" href="#studio" title="Tester mode is on" aria-label="Tester mode is on">🧪<span class="tp-t"> Tester</span></a>'); }
  else if (!store.get('tester') && pill) pill.remove();
}

// ---------- STUDIO: AI USAGE ----------
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: n >= 100 ? 0 : 2 })}`;
async function renderAiUsage(auth) {
  const box = $('#aiBox');
  if (!box) return;
  let r;
  try { r = await api('/api/admin/ai-usage', { headers: auth }); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const b = r.budget;
  const state = b.usedPct === null ? 'none' : b.projectedPct > 100 ? 'red' : b.projectedPct > 80 ? 'amber' : 'green';
  const peak = Math.max(0.01, ...r.days.map((d) => d.inr));
  box.innerHTML = `
    <div class="dash-head"><h2>🤖 AI usage</h2><button class="btn small" id="aiRefresh">Refresh</button></div>
    <p class="small muted">Estimated from the tokens each call used, at current prices (₹${r.usdInr} = $1). Your Anthropic Console is the exact bill.</p>
    <div class="tiles">
      <div class="tile"><small>Today</small><b>${inr(r.today)}</b></div>
      <div class="tile"><small>Last 7 days</small><b>${inr(r.last7)}</b></div>
      <div class="tile"><small>This month</small><b>${inr(r.month)}</b><span>on track for ${inr(b.projected)}</span></div>
      <div class="tile"><small>Last 30 days</small><b>${inr(r.last30)}</b></div>
    </div>
    <div class="budget ${state}">
      <div class="budget-h"><b>AI budget: ${b.pct}% of what members' payments earn</b>${state === 'none' ? '' : `<span class="budget-chip">${state === 'green' ? 'On track' : state === 'amber' ? 'Close to the limit' : 'Over budget'}</span>`}</div>
      ${state === 'none'
        ? '<p class="small muted">No payments counted yet. Revenue is counted from the day this version went live, so the budget appears after the first payment.</p>'
        : `<div class="budget-bar"><i style="width:${Math.min(100, b.usedPct)}%"></i><u style="left:${Math.min(100, b.projectedPct)}%"></u></div>
           <p class="small">This month's budget is <b>${inr(b.monthlyInr)}</b> (${b.pct}% of ${inr(r.revenue.recognisedNet)} earned this month${r.gstPercent ? `, after ${r.gstPercent}% GST` : ''}). So far <b>${Math.round(b.usedPct)}%</b> of it is used, and at this pace the month ends at <b>${Math.round(b.projectedPct)}%</b>: AI would take about <b>${Math.round(b.aiShareOfRevenue)}%</b> of this month's revenue${b.aiShareOfRevenue > b.pct ? `, above your ${b.pct}% goal` : `, within your ${b.pct}% goal`}.</p>`}
      <p class="small muted">Revenue is spread the way you deliver it: a 3-year Pass over 36 months, Lifetime over 60, top-ups when bought. You have collected ${inr(r.revenue.collected)} in total.</p>
    </div>
    <div id="refBox"></div>
    <h3>Per day, last 14 days</h3>
    <div class="ai-bars" role="img" aria-label="AI cost per day, last 14 days">${r.days.map((d) => `<div title="${d.date}: ${inr(d.inr)}"><i style="height:${Math.round((d.inr / peak) * 100)}%"></i><small>${Number(d.date.slice(8))}</small></div>`).join('')}</div>
    <h3>By feature, last 30 days</h3>
    ${r.features.length ? `<div class="table-wrap"><table class="dtable"><thead><tr><th>Feature</th><th>Calls</th><th>Per call</th><th>Total</th><th>Share</th></tr></thead><tbody>
      ${r.features.map((f) => `<tr><td>${esc(f.label)}</td><td>${fmtN(f.calls)}</td><td>${inr(f.perCall)}</td><td><b>${inr(f.inr)}</b></td><td>${Math.round(f.share * 100)}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">No AI calls recorded yet. They are counted from the day this version went live.</p>'}`;
  $('#aiRefresh').onclick = () => { $('#aiRefresh').textContent = 'Loading…'; renderAiUsage(auth); };
  renderDailyRef(auth);
}

/** Today's web check for each Moon sign: is it ready, and a way to run it by hand. */
async function renderDailyRef(auth) {
  const box = $('#refBox');
  if (!box) return;
  let r;
  try { r = await api('/api/admin/daily-reference', { headers: auth }); } catch { box.innerHTML = ''; return; }
  const names = (META?.rashis || []).map((x) => x.name);
  box.innerHTML = `<h3>Today's horoscope check (web)</h3>
    <p class="small">${r.enabled ? `<b>${r.ready.length} of 12</b> Moon signs have today's web check for ${esc(r.date)}${r.missing.length ? `. Missing: ${r.missing.map((i) => esc(names[i] || i)).join(', ')}` : '. All ready'}.` : 'Switched off: there is no AI key, or DAILY_WEB_REFERENCE is 0.'}
      ${r.lastNotFound ? ` ${r.lastNotFound} sign${r.lastNotFound === 1 ? '' : 's'} had no reliable pages for today.` : ''}</p>
    ${r.lastError ? `<p class="small error">Last error: ${esc(r.lastError)}. If it says web search is not enabled, an admin of your Anthropic account has to switch web search on in the Console.</p>` : ''}
    <div class="btn-row"><button class="btn small" id="refRun" ${r.enabled ? '' : 'disabled'}>Fetch missing now</button><button class="btn small" id="refForce" ${r.enabled ? '' : 'disabled'}>Redo all 12</button></div>
    <p class="small muted">It runs by itself every morning (6 am India time). Each sign is checked once for everyone, about 1 cent a search. Running it by hand can take up to a minute.</p>`;
  const run = (force) => async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Fetching…';
    try { const o = await api('/api/admin/daily-reference/run', { method: 'POST', headers: auth, body: { force } }); toast(`✦ ${o.fetched.length} fetched, ${o.notFound.length} not found, ${o.failed.length} failed`); } catch (ex) { toast(ex.message); }
    renderDailyRef(auth);
  };
  $('#refRun')?.addEventListener('click', run(false));
  $('#refForce')?.addEventListener('click', run(true));
}

// ---------- STUDIO: DATA PROTECTION ----------
async function renderProtection(auth) {
  const box = $('#protectBox');
  if (!box) return;
  let r;
  try { r = await api('/api/admin/data-protection', { headers: auth }); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const left = (r.users.total - r.users.sealed) + (r.people.total - r.people.sealed);
  const guestRow = r.guests ? `<div class="guest-left"><p class="small"><b>${r.guests}</b> old guest account${r.guests === 1 ? '' : 's'} (with any birth details and people they saved) ${r.guests === 1 ? 'is' : 'are'} still stored from before guest login was removed.</p>
    <button class="btn small" id="guestPurge">Delete all guest data</button></div>` : '';
  box.innerHTML = `
    <div class="dash-head"><h2>🔐 Data protection</h2><span class="pill ${r.on ? 'gold' : ''}">${r.on ? 'Encryption on' : 'Encryption off'}</span></div>
    ${r.on
      ? `<p class="small muted">Accounts and saved people are encrypted before they reach the database. Sealed: <b>${r.users.sealed}/${r.users.total}</b> accounts, <b>${r.people.sealed}/${r.people.total}</b> saved people.</p>
         ${left ? `<button class="btn small primary" id="protectGo">Encrypt the ${left} older record${left === 1 ? '' : 's'} now</button>` : '<p class="small">✅ Everything stored is encrypted.</p>'}`
      : '<p class="small muted">Accounts and saved people are currently stored as readable text. In Vercel, add <b>DATA_KEY</b> (24 or more random characters, kept somewhere safe: without it the data cannot be read), then redeploy.</p>'}
    ${guestRow}`;
  $('#guestPurge')?.addEventListener('click', async (e) => {
    if (!confirm(`Permanently delete ${r.guests} guest account${r.guests === 1 ? '' : 's'} and everything saved with them?`)) return;
    e.target.disabled = true;
    try { const d = await api('/api/admin/guest-data/delete', { method: 'POST', headers: auth }); toast(`Deleted ${d.deleted} guest accounts ✦`); } catch (ex) { toast(ex.message); }
    renderProtection(auth);
  });
  $('#protectGo')?.addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'Encrypting…';
    try { const d = await api('/api/admin/data-protection/encrypt', { method: 'POST', headers: auth }); toast(`Encrypted ${d.encrypted} records ✦`); } catch (ex) { toast(ex.message); }
    renderProtection(auth);
  });
}

// ---------- STUDIO: UPI PAYMENTS ----------
async function renderPayments(auth, refresh = false) {
  const box = $('#paymentsBox');
  if (!box) return;
  let r;
  try { r = await api(`/api/admin/upi-orders${refresh ? '?refresh=1' : ''}`, { headers: auth }); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const when = (t) => (t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '·');
  const label = { COMPLETED: '✅ Delivered', CREATED: '⏳ Not paid yet', UTR_SUBMITTED: '🔎 UTR sent, waiting', REVIEW_REQUIRED: '🔎 Needs your approval', FAILED: '❌ Failed', CANCELLED: '❌ Cancelled' };
  box.innerHTML = `
    <div class="dash-head"><h2>💳 UPI payments</h2><button class="btn small" id="payRefresh">Check with UroPay</button></div>
    <p class="small muted">Approved a payment in the UroPay app but the customer is still locked? First check the money is in your bank, then tap <b>Deliver</b>. It unlocks on their phone the next time they open Astaara.</p>
    ${r.orders.length ? `<div class="pay-list">${r.orders.map((o) => `<div class="pay-row ${o.status === 'COMPLETED' ? 'done' : ''}">
        <div class="pay-main"><b>₹${o.amount} · ${o.product === 'questions' ? 'question pack' : o.product === 'lifetime' ? 'Astaara Lifetime' : String(o.product).startsWith('gossip') ? `${String(o.product).replace('gossip', '')} Gossip texts` : 'Astaara Pass'}</b><span class="pay-st">${label[o.status] || esc(o.status || '')}</span></div>
        <div class="pay-who">${esc(o.name || '')} · ${esc(o.email || '')}</div>
        <div class="pay-meta">${when(o.createdAt)} · ${o.utr ? `UTR ${esc(o.utr)}` : esc(o.ref || '')}</div>
        ${o.status === 'COMPLETED' ? '' : `<button class="btn small primary" data-deliver="${esc(o.id)}" data-what="₹${o.amount} for ${esc(o.email || o.name || 'this customer')}">Deliver</button>`}</div>`).join('')}</div>` : '<p class="muted small">No UPI payments yet.</p>'}`;
  $('#payRefresh').onclick = () => { box.querySelector('#payRefresh').textContent = 'Checking…'; renderPayments(auth, true); };
  $$('[data-deliver]', box).forEach((b) => {
    b.onclick = async () => {
      const utr = prompt(`Deliver ${b.dataset.what}?\n\nOnly do this if the money is in your bank account.\n\nUPI reference (UTR) from your bank SMS or UroPay, optional: it lets the customer restore this on any phone.`, '');
      if (utr === null) return;
      b.disabled = true;
      try {
        const d = await api(`/api/admin/upi-orders/${encodeURIComponent(b.dataset.deliver)}/deliver`, { method: 'POST', headers: auth, body: { utr: utr.trim() } });
        toast(d.pass ? 'Pass delivered ✦' : `Delivered: ${d.credits} questions in their wallet ✦`);
        renderPayments(auth);
      } catch (e) { b.disabled = false; toast(e.message); }
    };
  });
}

// ---------- STUDIO ANALYTICS ----------
const fmtN = (n) => (n == null ? '·' : n >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const fmtP = (p) => (p == null ? '·' : `${p}%`);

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
  try { a = await api('/api/admin/analytics', { headers: auth }); } catch (e) {
    if (e.status === 401) { store.set('adminToken', null); renderStudio(); return; }
    box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return;
  }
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
  b.classList.toggle('on', musicOn());
  b.setAttribute('aria-pressed', String(musicOn()));
  b.title = musicOn() ? `Mute the music · Raga ${currentRaga()}` : 'Play the background music';
}
const soundPref = () => store.get('sound', true);

// ---------- language: English, हिंदी, ಕನ್ನಡ, தமிழ் ----------
function mountLangPicker() {
  const cur = uiLang();
  const chips = (cls) => LANG_LIST.map((l) => `<button type="button" class="${cls}${l.id === cur ? ' on' : ''}" data-lang="${l.id}" lang="${l.code}" aria-pressed="${l.id === cur}">${l.label}</button>`).join('');
  // Always on top: a pill in the top bar that opens the four choices...
  $('.topbar-right').insertAdjacentHTML('afterbegin', `<div class="lang-pick" translate="no">
    <button type="button" id="langBtn" class="lang-btn" aria-haspopup="true" aria-expanded="false" aria-label="Language: ${langInfo().label}"><span class="lang-glyph">${langInfo().short}</span><span class="lang-caret">▾</span></button>
    <div id="langMenu" class="lang-menu" role="menu" hidden><p class="lang-menu-h">${{ hindi: 'भाषा', kannada: 'ಭಾಷೆ', tamil: 'மொழி' }[cur] || 'Language'}</p>${chips('lang-opt')}</div></div>`);
  // ...and a row of choices across the top of the welcome screen.
  $('#portal')?.insertAdjacentHTML('afterbegin', `<div class="portal-langs" translate="no">${chips('lang-chip')}</div>`);
  const menu = $('#langMenu'); const btn = $('#langBtn');
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); };
  addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.lang-pick')) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  $$('[data-lang]').forEach((b) => { b.addEventListener('click', (e) => { e.stopPropagation(); chooseLang(b.dataset.lang); }); });
}
async function chooseLang(id) {
  if (id === uiLang()) { $('#langMenu').hidden = true; return; }
  setUiLang(id);
  track('lang', id);
  // Readings follow the app's language too.
  if (profile && profile.lang !== id) {
    profile = { ...profile, lang: id }; store.set('profile', profile);
    if (ME) { try { await api('/api/me/profile', { method: 'PUT', body: { profile } }); } catch { /* saved on this phone */ } }
  }
  location.reload();
}

// Laptop top bar: tell the CSS how much room the menu has between the logo and the buttons.
function fitTopbar() {
  const root = document.documentElement.style;
  const brand = $('.brand'); const right = $('.topbar-right');
  if (!brand || !right) return;
  const apply = () => {
    if (innerWidth < 1024) { root.removeProperty('--tb-left'); root.removeProperty('--tb-right'); return; }
    root.setProperty('--tb-left', `${Math.ceil(brand.getBoundingClientRect().right + 20)}px`);
    root.setProperty('--tb-right', `${Math.ceil(innerWidth - right.getBoundingClientRect().left + 20)}px`);
  };
  new ResizeObserver(apply).observe(brand);
  new ResizeObserver(apply).observe(right);
  addEventListener('resize', apply);
  document.fonts?.ready.then(apply);
  apply();
}

async function boot() {
  initI18n();
  mountLangPicker();
  fitTopbar();
  initCosmos();
  initLux();
  $('.portal')?.insertAdjacentHTML('beforeend', ornaments());
  const gate = portal(() => { if (soundPref()) { startMusic(); syncSoundBtn(); } });
  $('#soundBtn').onclick = () => {
    if (musicOn()) { stopMusic(); store.set('sound', false); } else { startMusic(); store.set('sound', true); toast(`🎶 Bansuri in Raga ${currentRaga()}, the raga of this hour`); }
    syncSoundBtn();
  };
  // Returning in the same session (no portal): begin the drone on the first touch.
  addEventListener('pointerdown', () => { if (soundPref() && !musicOn()) { startMusic(); syncSoundBtn(); } }, { once: true });
  try { META = await api('/api/meta'); } catch (e) {
    const why = e.status === 404 ? 'The server part of Astaara is not running (the API returned 404).' : e.message;
    document.querySelector('main').insertAdjacentHTML('afterbegin', `<div class="card" style="text-align:center"><h2>Astaara could not start</h2><p class="error">${esc(why)}</p><p class="small muted">If you run this site, open <a href="/api/health">/api/health</a> to see what is wrong.</p><button class="btn primary" data-reload>Try again</button></div>`);
    $('[data-reload]')?.addEventListener('click', () => location.reload());
    return;
  }
  fillSelects();
  document.documentElement.classList.toggle('no-google', !META.auth?.google);
  // Without an AI key there is no Ask tab (the rest of Astaara is computed, not AI).
  track('app_open', isInstalled() ? 'installed' : 'browser');
  syncInstallBar();
  $('#installBar .x').onclick = () => { sessionStorage.setItem('installBarClosed', '1'); syncInstallBar(); };
  $('#installBar .btn').onclick = () => { track('install_click', 'bar'); installPrompt ? promptInstall() : openInstallSheet('bar'); };
  maybeAskInstall('open');
  $('#passBtn').onclick = openPaywall;
  if (META.pass.enabled && store.get('pass')?.token) {
    api('/api/pass/status').then((st) => {
      const was = PREMIUM; PREMIUM = st.premium;
      if (st.premium && !was) { if (currentView === 'chatread') renderChatRead(); else if (currentView === 'shivatalk') renderShivaTalk(); }
      if (!st.premium) store.set('pass', null);
      else if (st.expiresAt) store.set('pass', { ...store.get('pass'), expiresAt: st.expiresAt }); // e.g. a launch-offer pass now shows as lifetime
      updatePassBadge();
    }).catch(() => {});
  }
  updatePassBadge();
  if (META.pass.enabled && store.get('upiPending')?.orderId) checkUpiPending().catch(() => {});
  $$('.seg-btn').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
  $('#onboardForm').addEventListener('submit', saveOnboarding);
  $('#onboard').addEventListener('cancel', (e) => { if (!profile) e.preventDefault(); });
  $('#profileBtn').onclick = () => (ME ? openAccount() : openOnboarding());
  window.addEventListener('hashchange', route);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open') location.href = e.data.url; });
  await gate;
  if (META.auth?.google) {
    // Nobody gets past this point without an account. If sign-in fails, say so and stop here.
    try { await ensureSignedIn(); } catch (e) {
      document.querySelector('main').insertAdjacentHTML('afterbegin', `<div class="card" style="text-align:center"><h2>Please sign in</h2><p class="error">${esc(e.message)}</p><p class="small muted">Check your connection and try again.</p><button class="btn primary" data-reload>Try again</button></div>`);
      $('[data-reload]')?.addEventListener('click', () => location.reload());
      return;
    }
    sessionStorage.removeItem('reSignIn');
    if (ME) { updatePassBadge(); if (ME.passUntil > Date.now()) { PREMIUM = true; updatePassBadge(); } }
  }
  if (store.get('tester')) {
    // Unlock straight away, then check the Studio sign-in is still valid (it lasts 7 days).
    PREMIUM = true; syncTesterPill(); updatePassBadge();
    api('/api/pass/status').then((st) => { if (!st.tester) { setTester(false); toast('Tester mode ended: sign in to the Studio again'); route(); } }).catch(() => {});
  }
  route();
}
boot();


// ---------- MULANK: the number of your birth day (numerology; the full reading is for the Pass) ----------
const REL_LABEL = { same: 'Same number', friend: 'Natural friend', neutral: 'Neutral', hard: 'Needs patience' };
async function renderMulank() {
  const view = $('#view-mulank');
  track('mulank_view', isPro() ? 'pro' : 'free');
  view.innerHTML = '<div class="skeleton" style="height:340px"></div>';
  let r;
  try { r = await api('/api/mulank', { method: 'POST', body: { date: profile?.birth?.date, place: profile?.place } }); } catch (e) { view.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p><a class="btn" href="#kundli">Back to Kundli</a></div>`; return; }
  const f = r.full;
  const locked = (what) => `<div class="card re-locked"><p><span class="lock">🔒</span> ${what}</p><button class="btn primary small" data-paywall>✦ Unlock with Astaara Pass</button></div>`;
  view.innerHTML = `
  <div class="hero"><p class="eyebrow">🔢 Mulank</p><h1 class="shimmer">Your number is ${r.number}</h1>
    <p class="muted">Ruled by <b>${esc(r.planet)}</b> · Bhagyank ${r.bhagyank.number} (${esc(r.bhagyank.planet)})</p></div>
  <div class="card glow mulank-card">
    <div class="mk-num" aria-hidden="true">${r.number}</div>
    <div><p class="mk-essence">${esc(r.essence)}</p>
      <div class="chips mk-traits" style="flex-wrap:wrap;overflow:visible">${r.traits.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>
      <p class="small muted" style="margin-top:8px">Lucky colours: ${esc(r.colours)} · Lucky day: ${esc(r.day)}</p></div>
  </div>
  <div class="card">
    <h3>Today is a ${r.today.number} day</h3>
    ${r.today.text ? `<p>${esc(r.today.text)}</p><p class="small muted">${esc(REL_LABEL[r.today.relation])} · ${esc(r.today.planet)} rules today's number</p>` : `<p class="muted small">Today's number is ${r.today.number}, ruled by ${esc(r.today.planet)}. See how it sits with yours with the Astaara Pass.</p>`}
  </div>
  ${f ? `
  <div class="card"><h3>Your strengths</h3><ul class="list">${f.strengths.map((x) => `<li data-icon="✦">${esc(x)}</li>`).join('')}</ul>
    <h3>Watch for</h3><ul class="list">${f.watch.map((x) => `<li data-icon="•">${esc(x)}</li>`).join('')}</ul></div>
  <div class="card"><h3>Love and relationships</h3><p>${esc(f.love)}</p><h3>Work</h3><p>${esc(f.career)}</p><h3>Health</h3><p>${esc(f.health)}</p></div>
  <div class="card"><h3>How you get along with each number</h3>
    <div class="mk-grid">${Object.entries(f.getsAlong).map(([n, k]) => `<div class="mk-cell ${k}" title="${esc(f.relationText[k])}"><b>${n}</b><small>${esc(REL_LABEL[k])}</small></div>`).join('')}</div>
    <p class="small muted">Based on how the ruling planets naturally relate. Tap or hold a number to read what it means.</p></div>
  <div class="card"><h3>Your lucky things</h3>
    <p>Favourable dates of the month: <b>${f.dates.join(', ')}</b> · Traditional gem: <b>${esc(f.gem)}</b></p>
    <p>A simple mantra for ${esc(r.planet)}: <b>${esc(f.mantra)}</b></p><p class="small muted">${esc(f.note)}</p></div>
  ` : locked(`Your strengths, what to watch for, love and work, how you get along with all nine numbers, and what today's number means for you.`)}
  <div class="card">
    <h3>Check someone else's number</h3>
    <p class="small muted">Enter their birth date and see how your two numbers sit together.</p>
    <label>Their date of birth<input type="date" id="mkOther" min="1900-01-01" max="2100-12-31"></label>
    <button class="btn" id="mkCheck">Check</button>
    <div id="mkOtherOut"></div>
  </div>
  <p class="small muted" style="text-align:center">Numerology is for reflection and fun, not prediction.</p>`;
  reveal(view);
  $('#mkCheck').onclick = async () => {
    const d = $('#mkOther').value; if (!d) return;
    $('#mkCheck').disabled = true;
    try {
      const o = (await api('/api/mulank', { method: 'POST', body: { date: profile.birth.date, other: d, place: profile?.place } })).other;
      $('#mkOtherOut').innerHTML = `<div class="mk-other ${o.relation}"><div class="mk-num sm" aria-hidden="true">${o.number}</div><div><b>${REL_LABEL[o.relation]}</b> · ${esc(o.planet)} rules ${o.number}<p class="small">${esc(o.text)}</p><p class="small muted">${esc(o.essence)}</p></div></div>`;
      track('mulank_check');
    } catch (e) { $('#mkOtherOut').innerHTML = `<p class="error">${esc(e.message)}</p>`; }
    $('#mkCheck').disabled = false;
  };
  $$('.mk-cell', view).forEach((c) => { c.onclick = () => toast(c.title); });
}


// ---------- GODS: the temple of Astaara. Shiva first; the others are coming ----------
const COMING_GODS = [
  ['गणेश', 'Ganesha', 'Beginnings, and the clearing of obstacles'],
  ['कृष्ण', 'Krishna', 'Wisdom for hard choices and the heart'],
  ['हनुमान', 'Hanuman', 'Courage, strength and devotion'],
  ['दुर्गा', 'Durga', 'Protection and inner strength'],
  ['लक्ष्मी', 'Lakshmi', 'Prosperity, gratitude and grace'],
  ['विष्णु', 'Vishnu', 'Order, preservation and calm'],
  ['सरस्वती', 'Saraswati', 'Learning, music and clear speech'],
  ['मुरुगन', 'Murugan', 'Courage, youth and victory over fear'],
];

function renderGods() {
  const view = $('#view-gods');
  track('gods_view');
  view.innerHTML = `
  <div class="hero"><p class="eyebrow">🛕 Gods</p><h1 class="shimmer">Sit with the divine</h1>
    <p class="muted">A quiet temple in your pocket. Light a lamp, chant, pour milk on the lingam, and talk with Shiva in your own language.</p></div>
  <a class="god-hero" href="#shiva">
    <img src="/brand/shiva-bg.webp" alt="" width="360" height="640" loading="lazy">
    <div class="gh-text"><span class="gh-dev" lang="hi">महादेव</span><h2>Lord Shiva</h2>
      <p>Darshan, mantras, milk abhishekam, a conversation, and the great Shiva temples of India.</p><span class="btn primary small">Enter Shiva's sanctum</span></div>
  </a>
  <h3 class="gods-soon-h">More gods, with their own teachings and ways of guiding</h3>
  <div class="gods-grid">${COMING_GODS.map(([dev, name, line]) => `<div class="god-card" aria-label="${name}, coming soon"><span class="gc-dev" lang="hi">${dev}</span><b>${name}</b><small>${esc(line)}</small><span class="soon-pill">Coming soon</span></div>`).join('')}</div>
  <p class="small muted" style="text-align:center">Each god will come with their own teachings, their own voice and their own way of helping, prepared with care.</p>`;
  reveal(view);
}

// ---------- SHIVA'S SANCTUM: darshan, milk, chanting ----------
const SHIVA_MANTRAS = [
  { id: 'namah', dev: 'ॐ नमः शिवाय', rom: 'Om Namah Shivaya', mean: 'I bow to Shiva, the auspicious one.' },
  { id: 'mrityunjaya', dev: 'ॐ त्र्यम्बकं यजामहे सुगन्धिं पुष्टिवर्धनम् ।\nउर्वारुकमिव बन्धनान् मृत्योर्मुक्षीय माऽमृतात् ॥', rom: 'Om Tryambakam Yajamahe Sugandhim Pushtivardhanam, Urvarukamiva Bandhanan Mrityor Mukshiya Mamritat', mean: 'We honour the three-eyed Lord, who nourishes all. May we be freed from bondage, as a ripe fruit from its stem.' },
  { id: 'gayatri', dev: 'ॐ तत्पुरुषाय विद्महे महादेवाय धीमहि ।\nतन्नो रुद्रः प्रचोदयात् ॥', rom: 'Om Tatpurushaya Vidmahe Mahadevaya Dhimahi, Tanno Rudrah Prachodayat', mean: 'We know the Supreme Being, and meditate on Mahadeva. May Rudra inspire and guide us.' },
  { id: 'har', dev: 'हर हर महादेव', rom: 'Har Har Mahadev', mean: 'Glory to Mahadev, the great God.' },
];
const SHIVA_MANTRA_NAMES = { namah: 'Om Namah Shivaya', mrityunjaya: 'Maha Mrityunjaya', gayatri: 'Shiva Gayatri', har: 'Har Har Mahadev' };
let sanctum = { om: null, pouring: false };

function stopSanctumSound() {
  const o = sanctum.om;
  if (!o) return;
  sanctum.om = null;
  try { o.gain.gain.cancelScheduledValues(o.ctx.currentTime); o.gain.gain.setValueAtTime(o.gain.gain.value, o.ctx.currentTime); o.gain.gain.linearRampToValueAtTime(0, o.ctx.currentTime + 1); } catch { /* already closed */ }
  setTimeout(() => { try { o.src.stop(); o.ctx.close(); } catch { /* already closed */ } }, 1200);
  if (o.duck && soundPref()) { startMusic(); syncSoundBtn(); } // the flute comes back
  const b = $('#omMusic'); if (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = '🔊 Om music: off'; }
}

/** The Om meditation drone, looped without a gap. */
async function startSanctumSound() {
  if (sanctum.om) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  try { await ctx.resume(); } catch { /* the browser decides */ }
  const buf = await ctx.decodeAudioData(await (await fetch('/audio/shiva/om-drone.mp3')).arrayBuffer());
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const gain = ctx.createGain(); gain.gain.value = 0;
  src.connect(gain); gain.connect(ctx.destination); src.start();
  gain.gain.linearRampToValueAtTime(0.75, ctx.currentTime + 2.5);
  const duck = musicOn();
  if (duck) stopMusic(1);
  sanctum.om = { ctx, src, gain, duck };
  const b = $('#omMusic'); if (b) { b.setAttribute('aria-pressed', 'true'); b.textContent = '🔊 Om music: on'; }
}

/** A soft temple bell, made on the spot. */
function softBell() {
  if (!soundPref()) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext; const ctx = new Ctx();
    const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(ctx.destination);
    [[523.25, 1], [1046.5 * 1.0023, 0.45], [1568, 0.22]].forEach(([f, v]) => { const o = ctx.createOscillator(); const og = ctx.createGain(); o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(g); o.start(); o.stop(ctx.currentTime + 4); });
    g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 3.6);
    setTimeout(() => ctx.close(), 4200);
  } catch { /* no sound is fine */ }
}

const lingamSvg = () => `
<svg class="lingam-svg" id="lingam" viewBox="0 0 320 370" role="img" aria-label="A Shivalingam on its base, with a lamp on each side">
  <defs>
    <radialGradient id="lgGlow" cx="50%" cy="48%" r="50%"><stop offset="0" stop-color="#e6b85c" stop-opacity=".32"/><stop offset="1" stop-color="#e6b85c" stop-opacity="0"/></radialGradient>
    <linearGradient id="lgStone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#120d28"/><stop offset=".45" stop-color="#33275f"/><stop offset="1" stop-color="#171235"/></linearGradient>
    <linearGradient id="lgBase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2159"/><stop offset="1" stop-color="#17112f"/></linearGradient>
    <clipPath id="lgClip"><path d="M120 252 L120 132 C120 92 200 92 200 132 L200 252 Z"/></clipPath>
  </defs>
  <circle cx="160" cy="196" r="158" fill="url(#lgGlow)"/>
  <path d="M46 268 L46 304 C46 326 274 326 274 304 L274 268 Z" fill="url(#lgBase)" stroke="#e6b85c" stroke-width="1.2"/>
  <ellipse cx="160" cy="268" rx="114" ry="28" fill="url(#lgBase)" stroke="#e6b85c" stroke-width="1.2"/>
  <ellipse cx="160" cy="268" rx="86" ry="19" fill="#0f0b24" opacity=".55"/>
  <path d="M258 276 L306 296 L296 306 L252 290 Z" fill="#241a4a" stroke="#e6b85c" stroke-width="1.1"/>
  <ellipse class="milk-pool" cx="160" cy="270" rx="92" ry="17" fill="#f7f4eb"/>
  <ellipse cx="160" cy="254" rx="42" ry="10" fill="#0e0a20"/>
  <path d="M120 252 L120 132 C120 92 200 92 200 132 L200 252 Z" fill="url(#lgStone)" stroke="#e6b85c" stroke-width="1"/>
  <path d="M133 246 L133 134 C133 112 150 102 162 101" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="5" stroke-linecap="round"/>
  <g fill="none" stroke="#e6b85c" stroke-width="3.6" stroke-linecap="round"><path d="M124 152 Q160 170 196 152"/><path d="M124 168 Q160 186 196 168"/><path d="M124 184 Q160 202 196 184"/></g>
  <circle cx="160" cy="214" r="5" fill="#e6b85c"/>
  <g clip-path="url(#lgClip)"><rect class="milk-coat" x="114" y="88" width="94" height="172" fill="#f7f4eb"/></g>
  <g fill="#5cc2a8" opacity=".92"><path d="M160 100 C140 88 126 96 131 108 C139 110 152 108 160 100Z"/><path d="M160 100 C180 88 194 96 189 108 C181 110 168 108 160 100Z"/><path d="M160 98 C150 78 160 62 160 62 C160 62 170 78 160 98Z"/></g>
  <g class="milk-stream">
    <g transform="translate(200 24) rotate(-32)"><path d="M-30 -6 C-36 20 -24 42 0 42 C24 42 36 20 30 -6 Z" fill="#e6b85c" stroke="#a9802f" stroke-width="1.2"/><ellipse cx="0" cy="-6" rx="30" ry="5" fill="#f3d999"/><path d="M30 8 C46 8 48 28 34 32" fill="none" stroke="#a9802f" stroke-width="3" stroke-linecap="round"/></g>
    <path class="stream" d="M168 34 C163 58 161 82 160 106" fill="none" stroke="#f7f4eb" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 10"/>
    <g fill="#f7f4eb"><circle class="drop d1" cx="150" cy="118" r="2.6"/><circle class="drop d2" cx="171" cy="116" r="2.2"/><circle class="drop d3" cx="160" cy="122" r="2"/></g>
    <path class="spout-drip" d="M300 304 L300 322" stroke="#f7f4eb" stroke-width="3.4" stroke-linecap="round" fill="none" stroke-dasharray="5 7"/>
  </g>
  <g transform="translate(58 338)"><path d="M-22 0 Q0 22 22 0 Z" fill="#e6b85c" stroke="#a9802f"/><path class="flame" d="M0 -2 C-9 -14 -3 -22 0 -32 C3 -22 9 -14 0 -2Z" fill="#f3d999"/></g>
  <g transform="translate(262 338)"><path d="M-22 0 Q0 22 22 0 Z" fill="#e6b85c" stroke="#a9802f"/><path class="flame f2" d="M0 -2 C-9 -14 -3 -22 0 -32 C3 -22 9 -14 0 -2Z" fill="#f3d999"/></g>
</svg>`;

const infinitySvg = () => `
<svg class="inf-svg" viewBox="0 0 200 100" aria-hidden="true">
  <defs><filter id="infGlow" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <path id="infPath" d="M100 50 C100 18 156 18 156 50 C156 82 100 82 100 50 C100 18 44 18 44 50 C44 82 100 82 100 50 Z" fill="none" stroke="#e6b85c" stroke-opacity=".28" stroke-width="3"/>
  <path class="inf-trace" d="M100 50 C100 18 156 18 156 50 C156 82 100 82 100 50 C100 18 44 18 44 50 C44 82 100 82 100 50 Z" fill="none" stroke="#f3d999" stroke-width="3.6" stroke-linecap="round" filter="url(#infGlow)" pathLength="100"/>
  <circle r="5.2" fill="#fff6d6" filter="url(#infGlow)"><animateMotion dur="7s" repeatCount="indefinite" rotate="auto"><mpath href="#infPath"/></animateMotion></circle>
</svg>`;

function renderShiva() {
  const view = $('#view-shiva');
  track('shiva_view');
  stopSanctumSound();
  const pour = store.get('shivaMilk', 0); const chants = store.get('shivaChants', { total: 0 });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  view.innerHTML = `
  <div class="hero"><p class="eyebrow"><a href="#gods">Gods</a> › Mahadev</p><h1 class="shimmer">Lord Shiva</h1><p class="muted" lang="hi">ॐ नमः शिवाय</p></div>
  <div class="statue" aria-label="Shiva opening and closing his eyes">
    <video class="statue-video" muted loop playsinline ${still ? '' : 'autoplay'} preload="auto" poster="/video/shiva-eyes-poster.webp" aria-hidden="true">
      <source src="/video/shiva-eyes.webm" type="video/webm"><source src="/video/shiva-eyes.mp4" type="video/mp4">
    </video>
  </div>
  <div class="card lingam-card">${lingamSvg()}
    <div class="btn-row sanctum-actions">
      <button class="btn primary" id="shPour">🥛 Pour milk</button>
      <button class="btn" id="shChant">ॐ Chant</button>
    </div>
    <p class="small muted sanctum-count" id="shCount"></p>
  </div>
  <div id="chantBox"></div>
  <div class="gods-links">
    <a class="card match-teaser" href="#shivatalk"><span class="mt-icon" aria-hidden="true">🔱</span><div><b>Talk to Shiva</b><small>Bring what is on your mind. He greets you in your language.</small></div><span class="inv-go">Open →</span></a>
    <a class="card match-teaser" href="#shivaindia"><span class="mt-icon" aria-hidden="true">🛕</span><div><b>Shiva around India</b><small>The twelve Jyotirlingas and the great Shiva temples, from Kedarnath to Rameswaram</small></div><span class="inv-go">Explore →</span></a>
  </div>`;
  reveal(view);
  const count = () => { const c = store.get('shivaChants', { total: 0 }); $('#shCount').textContent = `Milk offered: ${store.get('shivaMilk', 0)} · Mantras chanted: ${c.total}`; };
  count();
  // Some browsers will not start a video on their own: a tap on the statue starts it.
  const vid = $('.statue-video', view);
  vid?.play?.().catch(() => { $('.statue', view).addEventListener('click', () => vid.play().catch(() => {}), { once: true }); });

  $('#shPour').onclick = () => {
    if (sanctum.pouring) return;
    sanctum.pouring = true; track('shiva_milk');
    const svg = $('#lingam'); svg.classList.add('pouring'); softBell();
    $('#shPour').disabled = true; $('#shPour').textContent = 'Pouring…';
    store.set('shivaMilk', store.get('shivaMilk', 0) + 1); count();
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    setTimeout(() => { svg.classList.remove('pouring'); sanctum.pouring = false; $('#shPour').disabled = false; $('#shPour').textContent = '🥛 Pour milk again'; }, 5400);
  };

  $('#shChant').onclick = () => {
    const box = $('#chantBox');
    if (box.firstElementChild) { box.innerHTML = ''; stopSanctumSound(); return; }
    track('shiva_chant');
    let pick = 0; let session = 0;
    const draw = () => {
      const m = SHIVA_MANTRAS[pick];
      box.innerHTML = `<div class="card chant-card">
        <div class="chips mantra-pick" style="flex-wrap:wrap;overflow:visible" role="group" aria-label="Choose a mantra">${SHIVA_MANTRAS.map((x, i) => `<button class="chip ${i === pick ? 'on' : ''}" data-m="${i}" aria-pressed="${i === pick}">${SHIVA_MANTRA_NAMES[x.id]}</button>`).join('')}</div>
        <div class="mantra"><div class="mantra-dev" lang="sa">${esc(m.dev).replace(/\n/g, '<br>')}</div><div class="mantra-rom">${esc(m.rom)}</div><div class="small muted mantra-mean">${esc(m.mean)}</div></div>
        <p class="repeat-line">Breathe in. Now repeat it with me, slowly, as you breathe out.</p>
        <button class="inf-btn" id="infBtn" aria-label="Tap each time you finish the mantra">${infinitySvg()}<span class="inf-count" id="infCount">${session}</span></button>
        <p class="small muted" style="text-align:center">Tap the infinity sign each time you finish the mantra. A devotional practice for peace of mind. No result is promised.</p>
        <div class="btn-row" style="justify-content:center"><button class="btn small" id="omMusic" aria-pressed="${sanctum.om ? 'true' : 'false'}">🔊 Om music: ${sanctum.om ? 'on' : 'off'}</button><button class="btn small" id="chantClose">Close</button></div>
      </div>`;
      $$('[data-m]', box).forEach((b) => { b.onclick = () => { pick = Number(b.dataset.m); draw(); }; });
      $('#infBtn').onclick = (e) => {
        session++; const c = store.get('shivaChants', { total: 0 }); store.set('shivaChants', { total: c.total + 1 }); count();
        $('#infCount').textContent = session; e.currentTarget.classList.remove('pulse'); void e.currentTarget.offsetWidth; e.currentTarget.classList.add('pulse');
        if (navigator.vibrate) navigator.vibrate(12);
        if (session % 108 === 0) { toast('📿 108 chants complete. Om Namah Shivaya.'); burst(innerWidth / 2, innerHeight / 2, { count: 70, power: 7 }); }
      };
      $('#omMusic').onclick = () => { if (sanctum.om) stopSanctumSound(); else { track('shiva_om'); startSanctumSound().catch(() => toast('Sound could not start on this device.')); } };
      $('#chantClose').onclick = () => { box.innerHTML = ''; stopSanctumSound(); };
    };
    draw();
    startSanctumSound().catch(() => {}); // the Om music begins with the chant
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
}

// ---------- SHIVA AROUND INDIA: the great Shiva temples ----------
let templeData = null;
let templeCredits = {};
const REGIONS = [['all', 'All'], ['jyotirlinga', 'Jyotirlingas'], ['south', 'South'], ['north', 'North'], ['west', 'West'], ['central', 'Central'], ['east', 'East']];

/** A drawing for a temple until a real photo is added at public/temples/<id>.webp */
function templeArt(t) {
  const sky = '<rect width="320" height="170" fill="#231942"/><circle cx="262" cy="38" r="15" fill="#f3d999" opacity=".85"/>';
  const stars = [[30, 28], [70, 14], [120, 34], [190, 20], [230, 52], [290, 92], [20, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#f7f4eb" opacity=".7"/>`).join('');
  const gold = 'fill="#1b1538" stroke="#e6b85c" stroke-width="1.6" stroke-linejoin="round"';
  const art = {
    shikhara: `<path d="M120 170 L120 100 L132 100 L132 84 L145 84 L145 64 L156 64 L160 40 L164 64 L175 64 L175 84 L188 84 L188 100 L200 100 L200 170 Z" ${gold}/><path d="M160 22 L160 40" stroke="#e6b85c" stroke-width="2"/><circle cx="160" cy="19" r="3" fill="#e6b85c"/><path d="M96 170 L96 128 L120 128 M200 128 L224 128 L224 170" ${gold}/>`,
    gopuram: `<path d="M100 170 L108 120 L116 120 L120 96 L128 96 L132 74 L140 74 L144 56 L176 56 L180 74 L188 74 L192 96 L200 96 L204 120 L212 120 L220 170 Z" ${gold}/><path d="M144 56 L148 46 L172 46 L176 56" ${gold}/><g stroke="#e6b85c" stroke-width="1" opacity=".7"><path d="M114 134 H206 M120 112 H200 M128 90 H192 M136 68 H184"/></g><circle cx="150" cy="42" r="2.2" fill="#e6b85c"/><circle cx="160" cy="42" r="2.2" fill="#e6b85c"/><circle cx="170" cy="42" r="2.2" fill="#e6b85c"/>`,
    mountain: `<path d="M0 170 L70 90 L110 130 L170 40 L240 120 L275 96 L320 170 Z" fill="#17112f" stroke="#b8a9d9" stroke-width="1.4" stroke-linejoin="round"/><path d="M170 40 L150 72 L165 66 L172 80 L184 64 L196 72 Z" fill="#f7f4eb" opacity=".9"/><path d="M148 170 L148 140 L156 134 L164 134 L172 140 L172 170 Z" ${gold}/>`,
    statue: `<path d="M60 170 L60 150 L260 150 L260 170 Z" ${gold}/><path d="M138 150 C128 130 132 110 140 100 C136 90 142 78 160 78 C178 78 184 90 180 100 C188 110 192 130 182 150 Z" ${gold}/><path d="M146 80 Q160 60 174 80" fill="none" stroke="#e6b85c" stroke-width="1.6"/><path d="M130 108 Q108 112 104 132 M190 108 Q212 112 216 132" fill="none" stroke="#e6b85c" stroke-width="1.6" stroke-linecap="round"/><path d="M0 164 Q40 154 80 164 T160 164 T240 164 T320 164 V170 H0 Z" fill="#2f5d8f" opacity=".5"/>`,
    island: `<path d="M0 150 Q80 142 160 150 T320 150 V170 H0 Z" fill="#2f8f83" opacity=".35"/><path d="M70 150 Q160 100 250 150 Z" fill="#17112f" stroke="#e6b85c" stroke-width="1.4"/><path d="M142 124 L146 104 L156 98 L160 80 L164 98 L174 104 L178 124 Z" ${gold}/><path d="M158 80 L160 66 L162 80" stroke="#e6b85c" stroke-width="1.6" fill="none"/>`,
  }[t.art] || '';
  return `<svg class="tc-art" viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${sky}${stars}${art}</svg>`;
}

async function renderShivaIndia() {
  const view = $('#view-shivaindia');
  track('shivaindia_view');
  if (!templeData) {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    try { templeCredits = await (await fetch('/data/temple-credits.json')).json(); } catch { templeCredits = {}; }
    try { templeData = await (await fetch('/data/shiva-temples.json')).json(); } catch { view.innerHTML = '<div class="card"><p class="error">The temple list could not be loaded. Check your connection and try again.</p></div>'; return; }
  }
  let filter = 'all';
  const visited = () => store.get('shivaVisited', []);
  const draw = () => {
    const v = visited();
    const list = templeData.filter((t) => filter === 'all' || (filter === 'jyotirlinga' ? t.group === 'Jyotirlinga' : t.region === filter));
    const jy = templeData.filter((t) => t.group === 'Jyotirlinga');
    view.innerHTML = `
    <div class="hero"><p class="eyebrow"><a href="#shiva">Shiva</a> › India</p><h1 class="shimmer">Shiva around India</h1>
      <p class="muted">From a Himalayan cave to the southern sea: the twelve Jyotirlingas and the great temples of Shiva.</p></div>
    <div class="card visited-card"><b>${jy.filter((t) => v.includes(t.id)).length} of 12</b> Jyotirlingas visited <div class="visit-bar"><i style="width:${Math.round((jy.filter((t) => v.includes(t.id)).length / 12) * 100)}%"></i></div><small class="muted">Tap "I have been here" on a temple to mark it. This stays on your phone.</small></div>
    <div class="chips region-chips" style="flex-wrap:wrap;overflow:visible" role="group" aria-label="Filter by region">${REGIONS.map(([k, l]) => `<button class="chip ${k === filter ? 'on' : ''}" data-f="${k}" aria-pressed="${k === filter}">${l}</button>`).join('')}</div>
    <div class="temple-list">${list.map((t) => `
      <article class="temple-card">
        <div class="tc-media">${templeArt(t)}<img class="tc-photo" src="/temples/${t.id}.webp" alt="${esc(t.name)}, ${esc(t.state)}" loading="lazy" hidden><span class="tc-credit" hidden></span>
          <span class="tc-tag">${t.group === 'Jyotirlinga' ? `Jyotirlinga ${t.number}` : esc(t.group)}</span></div>
        <div class="tc-body"><h3>${esc(t.name)}</h3><p class="tc-place">${esc(t.place)}, ${esc(t.state)}</p><p>${esc(t.blurb)}</p>
          <div class="btn-row"><button class="btn small ${v.includes(t.id) ? 'primary' : ''}" data-visit="${t.id}" aria-pressed="${v.includes(t.id)}">${v.includes(t.id) ? '✓ I have been here' : 'I have been here'}</button>
            <a class="btn small" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${t.name} temple ${t.place} ${t.state}`)}" target="_blank" rel="noopener">Open in Maps</a></div></div>
      </article>`).join('')}</div>
    <p class="small muted" style="text-align:center">Where a temple lists more than one place for the same Jyotirlinga, we say so. Drawings stand in until photographs are added.</p>`;
    reveal(view);
    $$('[data-f]', view).forEach((b) => { b.onclick = () => { filter = b.dataset.f; draw(); }; });
    $$('[data-visit]', view).forEach((b) => { b.onclick = () => { const id = b.dataset.visit; const cur = visited(); store.set('shivaVisited', cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]); track('shiva_temple_visit'); draw(); }; });
    // Real photographs, if added, replace the drawing.
    $$('img.tc-photo', view).forEach((img) => {
      const show = () => { img.hidden = false; const id = img.closest('.temple-card')?.querySelector('[data-visit]')?.dataset.visit; const cr = $('.tc-credit', img.parentElement); if (cr && templeCredits[id]) { cr.textContent = `Photo: ${templeCredits[id]}`; cr.hidden = false; } };
      if (img.complete && img.naturalWidth) show(); else { img.addEventListener('load', show); img.addEventListener('error', () => img.remove()); }
    });
  };
  draw();
}


// ---------- STUDIO: INSTAGRAM QUEUE (agents draft, you approve, then it posts) ----------
const IG_STATUS = { draft: 'Needs your approval', posting: 'Posting…', processing: 'Instagram is processing', posted: 'Posted', failed: 'Failed', rejected: 'Rejected' };
async function renderInstagram(auth) {
  const box = $('#igBox');
  if (!box) return;
  let r;
  try { r = await api('/api/admin/ig', { headers: auth }); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const c = r.connection;
  const todo = r.drafts.filter((d) => ['draft', 'failed', 'processing', 'posting'].includes(d.status));
  const done = r.drafts.filter((d) => ['posted', 'rejected'].includes(d.status)).slice(0, 8);
  const card = (d) => {
    const open = ['draft', 'failed'].includes(d.status);
    return `<div class="ig-draft ${d.status}" data-id="${d.id}">
      <div class="ig-head"><span class="chip">${esc(d.type)}</span>${d.plannedFor ? `<span class="chip">📅 ${esc(d.plannedFor)}</span>` : ''}<span class="chip">${d.source === 'agent' ? '🤖 agent' : '✍️ you'}</span><b class="ig-status">${esc(IG_STATUS[d.status] || d.status)}</b></div>
      ${open ? `<textarea class="ig-caption" rows="5" maxlength="2200" aria-label="Caption">${esc(d.caption)}</textarea>
        <label class="small">Media links, one per line (public https links to the finished image or video)<textarea class="ig-media" rows="2" aria-label="Media links">${esc((d.media || []).join('\n'))}</textarea></label>`
        : `<p class="ig-text">${esc(d.caption).slice(0, 400)}${d.caption.length > 400 ? '…' : ''}</p>`}
      ${d.notes ? `<p class="small muted">${esc(d.notes)}</p>` : ''}
      ${d.error ? `<p class="small error">${esc(d.error)}</p>` : ''}
      ${open && d.errors?.length ? `<ul class="list small error">${d.errors.map((x) => `<li data-icon="✕">${esc(x)}</li>`).join('')}</ul>` : ''}
      ${open && d.warnings?.length ? `<ul class="list small">${d.warnings.map((x) => `<li data-icon="⚠">${esc(x)}</li>`).join('')}</ul>` : ''}
      <div class="btn-row">
        ${open ? `<button class="btn small" data-act="save">Save</button><button class="btn small primary" data-act="approve">Approve and post</button><button class="btn small" data-act="reject">Reject</button>` : ''}
        ${d.status === 'processing' ? '<button class="btn small primary" data-act="check">Check Instagram</button>' : ''}
        ${d.status === 'posted' && d.permalink ? `<a class="btn small" href="${esc(d.permalink)}" target="_blank" rel="noopener">View on Instagram</a>` : ''}
        ${['rejected', 'failed', 'draft'].includes(d.status) ? '<button class="btn small" data-act="delete">Delete</button>' : ''}
      </div></div>`;
  };
  box.innerHTML = `
    <div class="dash-head"><h2>📸 Instagram queue</h2><button class="btn small" id="igRefresh">Refresh</button></div>
    ${c.connected
      ? `<p class="small">Connected as <b>@${esc(c.handle)}</b> (${esc(c.accountType || 'account')}). Posted today: <b>${r.postedToday} of ${r.dailyCap}</b>. ${c.tokenDaysLeft !== null ? `Token: ${c.tokenDaysLeft} days left.` : ''} <button class="btn small" id="igToken">Renew token</button></p>`
      : `<p class="small error">Not connected: ${esc(c.reason || '')}</p><p class="small muted">Follow docs/instagram-setup.md: create the Meta app, then set IG_ACCESS_TOKEN in Vercel and redeploy.</p>`}
    <p class="small muted">${r.agentKeySet ? 'The agents can add drafts. They can never post: only your Approve button does.' : 'The agents cannot add drafts yet: set IG_AGENT_KEY (24 or more characters) in Vercel.'} Nothing is posted until you approve it here.</p>
    <h3>Waiting for you (${todo.length})</h3>
    ${todo.length ? todo.map(card).join('') : '<p class="muted small">No drafts waiting. Ask the agents to plan the week and they will appear here.</p>'}
    <details class="ig-new"><summary>Add a draft by hand</summary>
      <label>Type<select id="igType"><option value="image">Image</option><option value="reel">Reel</option><option value="carousel">Carousel</option><option value="story">Story</option></select></label>
      <label>Caption<textarea id="igCap" rows="4" maxlength="2200"></textarea></label>
      <label>Media links, one per line<textarea id="igMed" rows="2"></textarea></label>
      <label>Planned for<input type="date" id="igPlan"></label>
      <button class="btn small primary" id="igAdd">Add to the queue</button></details>
    ${done.length ? `<h3>Recent</h3>${done.map(card).join('')}` : ''}`;
  const refresh = () => renderInstagram(auth);
  $('#igRefresh').onclick = refresh;
  $('#igToken')?.addEventListener('click', async (e) => { e.currentTarget.disabled = true; try { const t = await api('/api/admin/ig/token/refresh', { method: 'POST', headers: auth, body: {} }); toast(`✦ Token renewed: ${t.daysLeft} days left`); } catch (ex) { toast(ex.message); } refresh(); });
  $('#igAdd').onclick = async () => {
    try { await api('/api/admin/ig/drafts', { method: 'POST', headers: auth, body: { type: $('#igType').value, caption: $('#igCap').value, media: $('#igMed').value, plannedFor: $('#igPlan').value || undefined } }); toast('✦ Added to the queue'); refresh(); } catch (ex) { toast(ex.message); }
  };
  $$('.ig-draft', box).forEach((el) => {
    const id = el.dataset.id;
    const body = () => ({ caption: $('.ig-caption', el)?.value, media: $('.ig-media', el)?.value });
    const post = (path, b = {}) => api(`/api/admin/ig/drafts/${id}${path}`, { method: 'POST', headers: auth, body: b });
    $$('[data-act]', el).forEach((btn) => {
      btn.onclick = async () => {
        const act = btn.dataset.act; btn.disabled = true;
        try {
          if (act === 'save') { await api(`/api/admin/ig/drafts/${id}`, { method: 'PUT', headers: auth, body: body() }); toast('✦ Saved'); }
          if (act === 'reject') { await post('/reject'); toast('Rejected'); }
          if (act === 'delete') { if (!confirm('Delete this draft?')) { btn.disabled = false; return; } await api(`/api/admin/ig/drafts/${id}`, { method: 'DELETE', headers: auth }); }
          if (act === 'check') { const o = await post('/check'); toast(o.stillProcessing ? 'Instagram is still processing it. Try again in a minute.' : '✦ Posted'); }
          if (act === 'approve') {
            await api(`/api/admin/ig/drafts/${id}`, { method: 'PUT', headers: auth, body: body() });
            if (!confirm('Post this to Instagram now?')) { btn.disabled = false; return; }
            let o;
            try { o = await post('/approve', {}); } catch (ex) {
              if (ex.status === 409 && ex.data?.warnings?.length) { if (!confirm(`Before posting:\n\n• ${ex.data.warnings.join('\n• ')}\n\nPost anyway?`)) { btn.disabled = false; return; } o = await post('/approve', { force: true }); } else throw ex;
            }
            toast(o.draft.status === 'posted' ? '✦ Posted to Instagram' : 'Sent. Instagram is still processing the video: check again in a minute.');
          }
        } catch (ex) { toast(ex.message); }
        refresh();
      };
    });
  });
}
