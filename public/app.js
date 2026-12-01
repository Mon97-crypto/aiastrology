// ManoTara client — vanilla JS, no build step.
import { initCosmos, burst, surge, yantra, portal, reveal, countUp } from './cosmos.js';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get(k, d = null) { try { const v = localStorage.getItem(`mt.${k}`); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`mt.${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
};

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { ...(opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

let META = null;
let profile = store.get('profile');
let lastReading = null;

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
    s.count = s.last === yesterday ? s.count + 1 : 1;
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
const VIEWS = ['today', 'kundli', 'panchang', 'subliminals', 'ask', 'studio'];
let currentView = null;
function route() {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
  if (currentView && currentView !== name) surge();
  currentView = name;
  $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
  $$('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === name));
  window.scrollTo({ top: 0 });
  if (!profile && name !== 'studio' && name !== 'subliminals') { openOnboarding(); return; }
  ({ today: renderToday, kundli: renderKundli, panchang: renderPanchang, subliminals: renderSubliminals, ask: renderAsk, studio: renderStudio })[name]();
}

// ---------- onboarding ----------
function fillSelects() {
  const f = $('#onboardForm');
  const cityOpts = META.cities.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join('');
  f.elements.birthCity.innerHTML = cityOpts;
  f.elements.city.innerHTML = cityOpts;
  f.elements.moonSign.innerHTML = META.rashis.map((r, i) => `<option value="${i}">${r.symbol} ${r.name} (${r.english})</option>`).join('');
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
  profile = next;
  store.set('profile', profile);
  $('#onboard').close();
  lastReading = null;
  if (!location.hash || location.hash === '#today') route(); else location.hash = '#today';
}

// ---------- TODAY ----------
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
    <defs><radialGradient id="core"><stop offset="0" stop-color="#fff6d8" stop-opacity=".9"/><stop offset=".35" stop-color="#ff8a3d" stop-opacity=".35"/><stop offset="1" stop-color="#5b2a8c" stop-opacity="0"/></radialGradient></defs>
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
    <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="#ff8a3d"/><stop offset="1" stop-color="#f4c46b"/></linearGradient></defs>
    <circle cx="75" cy="75" r="${r}" stroke="rgba(255,255,255,.08)" stroke-width="12" fill="none"/>
    <circle cx="75" cy="75" r="${r}" stroke="url(#rg)" stroke-width="12" fill="none" stroke-linecap="round"
      class="arc" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-target="${c * (1 - score / 100)}"/></svg>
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
      const { reading } = await api('/api/today', { method: 'POST', body: requestBody() });
      lastReading = { reading, narrative: null, day: fmtDate(new Date()) };
    } catch (e) {
      view.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button></div>`;
      return;
    }
  }
  drawToday();
  if (META.aiEnabled && !lastReading.narrative && !lastReading.aiTried) {
    lastReading.aiTried = true;
    api('/api/today', { method: 'POST', body: requestBody({ ai: true }) })
      .then(({ narrative }) => { if (narrative) { lastReading.narrative = narrative; const n = $('#narrative'); if (n) { n.innerHTML = paragraphs(narrative); $('#narrativeTag').textContent = 'Your Jyotishi says'; } } })
      .catch(() => {});
  }
}

function drawToday() {
  const r = lastReading.reading;
  const p = r.panchang;
  const now = Date.now();
  const area = { love: '💞 Love', career: '💼 Career', money: '💰 Money', health: '🌿 Health', mind: '🧠 Mind' };
  const colourHex = COLOUR_HEX[r.lucky.colour] || '#f4c46b';
  const powerHex = COLOUR_HEX[r.lucky.powerColour] || '#f4c46b';
  const goalLabel = { love: '💞 Love & dates', career: '💼 Work & bosses', money: '💰 Money moves', study: '📚 Study', fitness: '🔥 Workout' };
  const japa = store.get('japa', { today: fmtDate(new Date()), count: 0, total: 0 });
  if (japa.today !== fmtDate(new Date())) { japa.today = fmtDate(new Date()); japa.count = 0; }
  store.set('japa', japa);
  const s = r.season;

  $('#view-today').innerHTML = `
  <div class="hero sky-hero">
    <div class="sky-wheel">${skyWheel(r.gochara, META.rashis.findIndex((x) => x.name === r.moonSign.name))}</div>
    <p class="sky-caption">The sky above you, right now · <span class="muted">your Rashi glows</span></p>
    <div class="date">${p.vara.name} · ${p.tithi.paksha} ${p.tithi.name} · ${fmtDate(new Date())}</div>
    <h1 class="shimmer">${profile.name ? `Namaste, ${esc(profile.name)}` : 'Namaste'}</h1>
    <p class="muted">${r.moonSign.symbol} ${r.moonSign.name} Rashi${profile.mode === 'birth' || profile.nakshatra !== '' ? '' : ' · add your Nakshatra for sharper readings'}</p>
  </div>

  <div class="card glow">
    <div class="eyebrow">Today's energy</div>
    <h2>${esc(r.headline)}</h2>
    <div class="score-wrap">${ring(r.scores.overall)}
      <div class="bars">${Object.entries(area).map(([k, l]) => `<div class="bar"><span>${l}</span><div class="track"><div class="fill" style="width:0" data-w="${r.scores[k]}"></div></div><b>${r.scores[k]}</b></div>`).join('')}</div>
    </div>
  </div>

  <div class="card">
    <div class="eyebrow" id="narrativeTag">${lastReading.narrative ? 'Your Jyotishi says' : META.aiEnabled ? 'Reading the sky…' : 'Your reading'}</div>
    <div class="narrative" id="narrative">${lastReading.narrative ? paragraphs(lastReading.narrative) : ruleNarrative(r)}</div>
  </div>

  ${r.festivals.length ? `<div class="card"><h3>🪔 Special today</h3><ul class="list">${r.festivals.map((f) => `<li data-icon="✦">${esc(f)}</li>`).join('')}</ul></div>` : ''}

  <div class="grid2">
    <div class="card">
      <div class="eyebrow">Chandra Gochara</div>
      <h3>🌙 Moon in your ${ordinal(r.moon.house)}</h3>
      <p>${esc(r.moon.text)}</p>
      <p class="small muted">Moon enters ${nextSign(p.moonSign.name)} in <span class="countdown" data-until="${p.moonSign.end}">${countdown(p.moonSign.end)}</span></p>
      ${r.moon.chandrashtama ? '<span class="pill bad">Chandrashtama day</span>' : ''}
    </div>
    <div class="card">
      <div class="eyebrow">Tarabala</div>
      ${r.tara ? `<h3>⭐ ${r.tara.name} tara</h3><p>${esc(r.tara.meaning)}</p>
        <span class="pill ${r.tara.effect.includes('good') ? 'good' : r.tara.effect === 'mixed' ? 'gold' : 'bad'}">${r.tara.effect}</span>`
        : '<h3>⭐ Unknown birth star</h3><p class="muted">Add your Nakshatra (or birth details) to unlock Tarabala — the daily star compatibility used by Indian astrologers.</p>'}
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
    <h3>⏰ Your timings today</h3>
    <div class="timewin now"><span>Right now: <b>${p.currentHora.lord} hora</b> — ${esc(p.currentHora.use)}</span><span class="countdown" data-until="${p.currentHora.end}">${countdown(p.currentHora.end)}</span></div>
    ${Object.entries(r.bestTimes).map(([g, w]) => `<div class="timewin"><span>${goalLabel[g]}</span><span>${fmtTime(w.start)} – ${fmtTime(w.end)}</span></div>`).join('')}
    <div class="timewin"><span>✨ Abhijit Muhurta${p.abhijit.avoid ? ' (skip on Wednesday)' : ''}</span><span>${fmtTime(p.abhijit.start)} – ${fmtTime(p.abhijit.end)}</span></div>
    <div class="timewin avoid"><span>⛔ Rahu Kaal</span><span>${fmtTime(p.rahuKaal.start)} – ${fmtTime(p.rahuKaal.end)}</span></div>
    <div class="timewin avoid"><span>⚠️ Yamaganda</span><span>${fmtTime(p.yamaganda.start)} – ${fmtTime(p.yamaganda.end)}</span></div>
  </div>

  <div class="grid2">
    <div class="card"><h3>✅ Do</h3><ul class="list">${r.dos.map((d) => `<li data-icon="✓">${esc(d)}</li>`).join('')}</ul></div>
    <div class="card"><h3>🚫 Avoid</h3><ul class="list">${r.donts.map((d) => `<li data-icon="✕">${esc(d)}</li>`).join('')}</ul></div>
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
      <a class="btn primary" href="#subliminals" data-cat="${r.subliminalCategory}" id="goSub">🎧 ${esc(META.categories[r.subliminalCategory]?.label || 'Subliminals')} for today</a>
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
    <h3>🌌 Everyone's day</h3>
    <p class="small muted">Tap a sign to check on friends & family.</p>
    <div class="rashi-grid" id="rashiGrid"><div class="skeleton" style="grid-column:1/-1"></div></div>
  </div>

  <div class="card">
    <h3>🔭 The sky right now</h3>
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
    $$('.bar .fill', view).forEach((f) => { f.style.width = `${f.dataset.w}%`; });
  }));
  countUp($('#scoreNum'), r.scores.overall);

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
  $('#goSub').onclick = () => store.set('subCat', r.subliminalCategory);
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
      <div class="sym">${x.symbol}</div><div class="nm">${x.name}</div><div class="sc">${x.score}</div></button>`).join('');
    $$('#rashiGrid .rashi-cell').forEach((b) => { b.onclick = () => toast(`${list[b.dataset.i].name}: ${list[b.dataset.i].headline}`); });
  } catch { $('#rashiGrid').innerHTML = ''; }
}

async function share(r) {
  const text = `My ManoTara cosmic score today is ${r.scores.overall}/100 ✨\n${r.headline}\nMoon in my ${ordinal(r.moon.house)} house · Lucky colour: ${r.lucky.colour} · Lucky number: ${r.lucky.number}\nAffirmation: “${r.affirmation}”\nCheck yours 👉`;
  try {
    if (navigator.share) await navigator.share({ title: 'ManoTara', text, url: location.origin });
    else { await navigator.clipboard.writeText(`${text} ${location.origin}`); toast('Copied — paste it in your WhatsApp status ✨'); }
  } catch { /* cancelled */ }
}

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
      <div class="lucky"><div class="k">Rashi (Moon)</div><div class="v">${c.moonSign.symbol} ${c.moonSign.name}</div><div class="small muted">${c.moonSign.english}${c.moonUncertain ? ' · uncertain' : ''}</div></div>
      <div class="lucky"><div class="k">Nakshatra</div><div class="v">${c.nakshatra.name}</div><div class="small muted">pada ${c.nakshatra.pada} · lord ${c.nakshatra.lord}</div></div>
    </div>
    ${c.moonUncertain ? '<p class="small error">The Moon changed sign on your birth date — add your birth time for an accurate Rashi.</p>' : ''}
  </div>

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

  ${c.dasha ? `<div class="card"><div class="eyebrow">Vimshottari Dasha</div>
    <h3>🪐 ${c.dasha.maha} Mahadasha · ${c.dasha.antar} Antardasha</h3>
    <p>A chapter of ${esc(c.dasha.theme)}. Current sub-period ends ${fmtDate(c.dasha.antarEnd)}${c.dasha.nextAntar ? `, then ${c.dasha.nextAntar} Antardasha begins` : ''}.</p>
    <div class="timeline">${c.timeline.map((d) => `<div class="${now >= new Date(d.start) && now < new Date(d.end) ? 'current' : ''}"><span>${d.lord}</span><span class="muted">${new Date(d.start).getUTCFullYear()} – ${new Date(d.end).getUTCFullYear()}</span></div>`).join('')}</div>
  </div>` : ''}

  <div class="grid2">
    <div class="card"><h3>Manglik check</h3>
      <p>${c.manglik.fromLagna === null ? 'From Lagna: needs birth time.' : `From Lagna: <b>${c.manglik.fromLagna ? 'Mars dosha present' : 'No Mars dosha'}</b>.`}<br>From Moon: <b>${c.manglik.fromMoon ? 'Mars dosha present' : 'No Mars dosha'}</b>.</p>
      <p class="small muted">Classical rule: Mars in the 1st, 2nd, 4th, 7th, 8th or 12th. Many cancellations exist (e.g. both partners Manglik, Mars in own/exalted sign) — consult an astrologer before any marriage decision.</p></div>
    <div class="card"><h3>Sade Sati</h3><p>${c.sadeSati ? '<span class="pill bad">Active now</span> Saturn is transiting the 12th, 1st or 2nd from your Moon. Discipline, patience and Saturday seva help.' : '<span class="pill good">Not active</span> Saturn is not within one sign of your natal Moon.'}</p></div>
  </div>`;
  reveal(view);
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
  ${p.festivals.length ? `<div class="card glow"><h3>🪔 Observances</h3><ul class="list">${p.festivals.map((f) => `<li data-icon="✦">${esc(f)}</li>`).join('')}</ul></div>` : ''}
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

// ---------- SUBLIMINALS ----------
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

async function renderSubliminals() {
  const view = $('#view-subliminals');
  const cat = store.get('subCat', '');
  view.innerHTML = '<div class="skeleton"></div>';
  let items = [];
  try { items = await api('/api/subliminals'); } catch { /* offline */ }
  const cats = META.categories;
  const recommended = lastReading?.reading.subliminalCategory;
  const shown = cat ? items.filter((s) => s.category === cat) : items;
  const bathCat = BATH_AFFIRMATIONS[cat] ? cat : BATH_AFFIRMATIONS[recommended] ? recommended : 'self-love';

  view.innerHTML = `
  <div class="hero"><h1>Subliminals</h1><p class="muted">Reprogram the mind. Align with the stars.</p></div>

  <details class="card">
    <summary><b>New here? What is a subliminal?</b></summary>
    <p>A subliminal is an audio track where positive affirmations are layered softly beneath music or nature sounds. You listen daily — your conscious mind relaxes while the repeated messages sink in.</p>
    <p>India already knows this idea: <b>mantra japa</b>. Chanting “Om Namah Shivaya” 108 times works through repetition and intention. Subliminals are the modern, headphone-friendly cousin — repetition + belief + consistency.</p>
    <p class="small muted">How to listen: once or twice a day, at low-to-medium volume, with headphones. Never while driving. Pair it with action — affirmations work best when you also do the work. They are a self-improvement practice, not a medical treatment.</p>
  </details>

  ${recommended ? `<div class="card glow"><div class="eyebrow">Cosmic match for today</div>
    <p>${esc(lastReading.reading.remedy.planet)} needs support in your chart today, so your stars recommend <b>${esc(cats[recommended]?.label)}</b>.</p>
    <button class="btn small" data-filter="${recommended}">Show ${esc(cats[recommended]?.label)}</button></div>` : ''}

  <div class="chips">
    <button class="chip ${!cat ? 'active' : ''}" data-filter="">All</button>
    ${Object.entries(cats).map(([k, c]) => `<button class="chip ${cat === k ? 'active' : ''}" data-filter="${k}">${CAT_EMOJI[k] || '✦'} ${esc(c.label)}</button>`).join('')}
  </div>

  ${shown.length ? `<div class="subs">${shown.map((s) => `<button class="sub-card" data-id="${s.id}">
      <div class="sub-cover" style="background:linear-gradient(135deg,${PLANET_GRADIENT[s.planet] || PLANET_GRADIENT.Venus})">${CAT_EMOJI[s.category] || '✦'}</div>
      <div class="sub-body"><h4>${esc(s.title)}</h4><div class="small muted">${esc(cats[s.category]?.label || '')} · ${s.planet}${s.durationMin ? ` · ${s.durationMin} min` : ''}</div>
      <div class="small muted">▶ ${s.plays} · ♥ ${s.likes}</div></div></button>`).join('')}</div>`
    : `<div class="card"><p class="muted">${items.length ? 'No subliminals in this category yet.' : 'New subliminals are being channelled — check back soon.'} Meanwhile, try a Cosmic Sound Bath below ✨</p></div>`}

  <div class="card bath" id="bath">
    <div class="eyebrow">Create your own</div>
    <h3 style="justify-content:center">🌀 Cosmic Sound Bath</h3>
    <p class="small muted">A tanpura-style drone tuned to 136.1 Hz (the “Om” frequency) with a gentle theta binaural beat, while your affirmations are whispered just below hearing. Use headphones.</p>
    <div class="orb-wrap">${yantra(260)}<div class="orb"></div></div>
    <div class="aff-flow" id="bathText">&nbsp;</div>
    <label>Affirmations (one per line)<textarea id="bathAff">${esc(BATH_AFFIRMATIONS[bathCat].join('\n'))}</textarea></label>
    <div class="row">
      <label class="grow">Length <select id="bathMin"><option>5</option><option selected>10</option><option>20</option><option>30</option></select></label>
      <label class="check"><input type="checkbox" id="bathShow" checked> Show words</label>
    </div>
    <button class="btn primary" id="bathBtn">Begin ✦</button>
  </div>`;

  reveal(view);
  $$('[data-filter]', view).forEach((b) => { b.onclick = () => { store.set('subCat', b.dataset.filter); renderSubliminals(); }; });
  $$('.sub-card', view).forEach((b) => { b.onclick = () => openPlayer(items.find((s) => s.id === b.dataset.id)); });
  $('#bathBtn').onclick = toggleBath;
}

function openPlayer(s) {
  const dlg = $('#player');
  const liked = store.get('liked', []);
  dlg.innerHTML = `
    <h2>${esc(s.title)}</h2>
    <p class="small muted">${esc(META.categories[s.category]?.label)} · ruled by ${s.planet} · ${esc(META.planets[s.planet]?.mantra || '')}</p>
    ${s.youtubeId ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(s.youtubeId)}" title="${esc(s.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>` : ''}
    ${s.audioFile ? `<audio controls preload="metadata" src="/media/${encodeURIComponent(s.audioFile)}"></audio>` : ''}
    ${s.description ? `<p>${esc(s.description)}</p>` : ''}
    ${s.affirmations?.length ? `<details><summary>Affirmations in this subliminal (${s.affirmations.length})</summary><ul class="list">${s.affirmations.map((a) => `<li data-icon="✦">${esc(a)}</li>`).join('')}</ul></details>` : ''}
    <p class="small muted">Best time: during ${s.planet} hora or on ${META.planets[s.planet]?.day}. Listen at low volume, never while driving.</p>
    <div class="btn-row"><button class="btn" id="likeBtn" ${liked.includes(s.id) ? 'disabled' : ''}>♥ ${liked.includes(s.id) ? 'Loved' : 'Love it'}</button><button class="btn" id="closePlayer">Close</button></div>`;
  let counted = false;
  const count = () => { if (!counted) { counted = true; api(`/api/subliminals/${s.id}/play`, { method: 'POST' }).catch(() => {}); } };
  $('audio', dlg)?.addEventListener('play', count);
  if (s.youtubeId) setTimeout(count, 15000);
  $('#likeBtn').onclick = async () => {
    try { await api(`/api/subliminals/${s.id}/like`, { method: 'POST' }); store.set('liked', [...liked, s.id]); $('#likeBtn').disabled = true; $('#likeBtn').textContent = '♥ Loved'; } catch { /* ignore */ }
  };
  $('#closePlayer').onclick = () => dlg.close();
  dlg.addEventListener('close', () => { dlg.innerHTML = ''; }, { once: true });
  dlg.showModal();
}

// Web Audio sound bath
let bath = null;
function toggleBath() {
  if (bath) { stopBath(); return; }
  const lines = $('#bathAff').value.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!lines.length) { toast('Add at least one affirmation'); return; }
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
}
window.addEventListener('hashchange', () => { if (bath && location.hash !== '#subliminals') stopBath(); });

// ---------- ASK ----------
const SUGGESTED = [
  'When will I get married?', 'Is this a good time to change jobs?', 'How can I reduce Sade Sati effects?',
  'Which subliminal should I listen to this week?', 'What does my current Mahadasha mean for my career?', 'Is today good for a first date?',
];

function renderAsk() {
  const view = $('#view-ask');
  const history = store.get('askHistory', []);
  view.innerHTML = `
  <div class="hero"><h1>Ask the Jyotishi</h1><p class="muted">Answers grounded in your real chart and today's sky.</p></div>
  ${!META.aiEnabled ? '<div class="card"><p class="muted">The AI Jyotishi is resting — the server owner needs to add an Anthropic API key. Your daily readings still work fully.</p></div>' : ''}
  ${profile.mode !== 'birth' ? '<div class="card small muted">Tip: add your birth details for answers based on your full Kundli and Dasha.</div>' : ''}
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
      const { answer } = await api('/api/ask', { method: 'POST', body: requestBody({ question: q }) });
      $('#pending').textContent = answer; $('#pending').removeAttribute('id');
      store.set('askHistory', [...history, { q, a: answer }].slice(-20));
      $('#askQ').value = '';
    } catch (e) {
      $('#pending').textContent = e.message; $('#pending').removeAttribute('id');
    }
    btn.disabled = false; btn.textContent = 'Ask ✦';
  };
}

// ---------- STUDIO (creator uploads) ----------
async function renderStudio() {
  const view = $('#view-studio');
  const token = store.get('adminToken');
  if (!token) {
    view.innerHTML = `<div class="card"><h2>Creator Studio</h2><p class="muted">Post your subliminals here.</p>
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
  const items = await api('/api/subliminals').catch(() => []);
  view.innerHTML = `
  <div class="card"><h2>New subliminal</h2>
    <form id="subForm">
      <label>Title<input name="title" required maxlength="120" placeholder="Desi Glow-Up · Clear Skin & Confidence"></label>
      <div class="row">
        <label class="grow">Category<select name="category">${Object.entries(META.categories).map(([k, c]) => `<option value="${k}">${esc(c.label)} (${c.planet})</option>`).join('')}</select></label>
        <label style="width:110px">Minutes<input name="durationMin" type="number" min="1" max="600"></label>
      </div>
      <label>Description<textarea name="description" maxlength="1500" placeholder="What it does, how to listen, results to expect…"></textarea></label>
      <label>Affirmations (one per line — shown to listeners)<textarea name="affirmations"></textarea></label>
      <label>Audio file (mp3 / m4a / wav, max 80 MB)<input type="file" name="audio" accept="audio/*"></label>
      <label>…or YouTube link<input name="youtubeUrl" placeholder="https://youtu.be/…"></label>
      <p class="error" id="subErr" hidden></p>
      <button class="btn primary" id="subBtn">Publish ✦</button>
    </form>
  </div>
  <div class="card"><h3>Published (${items.length})</h3>
    ${items.map((s) => `<div class="timewin"><span>${CAT_EMOJI[s.category] || '✦'} ${esc(s.title)} <span class="small muted">▶ ${s.plays} ♥ ${s.likes}</span></span><button class="btn small" data-del="${s.id}">Delete</button></div>`).join('') || '<p class="muted">Nothing yet.</p>'}
    <button class="btn small" id="logout" style="margin-top:8px">Log out</button>
  </div>`;
  const auth = { Authorization: `Bearer ${token}` };
  $('#subForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#subBtn'); btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      await api('/api/subliminals', { method: 'POST', body: new FormData(e.target), headers: auth });
      toast('Published ✨'); renderStudio();
    } catch (err) {
      if (/login/i.test(err.message)) { store.set('adminToken', null); renderStudio(); return; }
      $('#subErr').textContent = err.message; $('#subErr').hidden = false; btn.disabled = false; btn.textContent = 'Publish ✦';
    }
  };
  $$('[data-del]', view).forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Delete this subliminal permanently?')) return;
      await api(`/api/subliminals/${b.dataset.del}`, { method: 'DELETE', headers: auth }).catch((e) => toast(e.message));
      renderStudio();
    };
  });
  $('#logout').onclick = () => { store.set('adminToken', null); renderStudio(); };
}

// ---------- boot ----------
async function boot() {
  initCosmos();
  const gate = portal();
  try { META = await api('/api/meta'); } catch { document.body.insertAdjacentHTML('beforeend', '<p class="error" style="text-align:center">Could not reach ManoTara. Please refresh.</p>'); return; }
  fillSelects();
  $$('.seg-btn').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
  $('#onboardForm').addEventListener('submit', saveOnboarding);
  $('#onboard').addEventListener('cancel', (e) => { if (!profile) e.preventDefault(); });
  $('#profileBtn').onclick = openOnboarding;
  window.addEventListener('hashchange', route);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  await gate;
  route();
}
boot();
