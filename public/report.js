// The Astaara birth chart report: a branded, multi-page A4 PDF made on the phone itself.
// Each page is drawn on a canvas with the app's own fonts and colours, then the pages are
// packed into a PDF by the tiny writer at the bottom (no library, nothing sent anywhere).

const W = 1240, H = 1754, M = 110, CW = W - 2 * M; // A4 at 150 dpi
const C = { midnight: '#0b1026', plum: '#231942', gold: '#e6b85c', goldLight: '#f3d999', ivory: '#f7f4eb', mist: '#b8a9d9', rose: '#d99b9b', teal: '#7fd8c4' };
const SERIF = '"Rozha One", Georgia, serif';
const SANS = 'Mukta, system-ui, sans-serif';
const ABBR = { Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke' };
// North Indian chart: centre of each house in a 400 x 400 box
const HOUSE_POS = { 1: [200, 110], 2: [100, 45], 3: [45, 100], 4: [110, 200], 5: [45, 300], 6: [100, 355], 7: [200, 290], 8: [300, 355], 9: [355, 300], 10: [290, 200], 11: [355, 100], 12: [300, 45] };
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const fmtDay = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const year = (t) => new Date(t).getUTCFullYear();

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function newPage(n, total, seed) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#140d33'); bg.addColorStop(0.55, '#0d0b28'); bg.addColorStop(1, C.midnight);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 0, 50, W / 2, 0, 900); glow.addColorStop(0, 'rgba(80, 55, 150, .45)'); glow.addColorStop(1, 'rgba(80, 55, 150, 0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const r = rng(seed + n * 97);
  for (let i = 0; i < 260; i++) { g.globalAlpha = 0.15 + r() * 0.55; g.fillStyle = r() < 0.2 ? C.goldLight : '#ffffff'; g.beginPath(); g.arc(r() * W, r() * H, r() < 0.93 ? 0.9 : 1.8, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  // gold double frame with diamond corners
  g.strokeStyle = C.gold; g.lineWidth = 2.2; g.strokeRect(44, 44, W - 88, H - 88);
  g.globalAlpha = 0.45; g.lineWidth = 1; g.strokeRect(56, 56, W - 112, H - 112); g.globalAlpha = 1;
  g.fillStyle = C.gold;
  for (const [x, y] of [[44, 44], [W - 44, 44], [44, H - 44], [W - 44, H - 44]]) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-7, -7, 14, 14); g.restore(); }
  // footer
  g.textAlign = 'center'; g.fillStyle = C.mist; g.font = `400 22px ${SANS}`;
  g.fillText(`Astaara · Your stars, every morning   ·   ${n} / ${total}`, W / 2, H - 78);
  return { cv, g };
}

function track(g, px) { try { g.letterSpacing = `${px}px`; } catch { /* older browsers */ } }

function heading(g, kicker, title, y = 150) {
  g.textAlign = 'center';
  track(g, 6); g.fillStyle = C.gold; g.font = `600 22px ${SANS}`; g.fillText(kicker.toUpperCase(), W / 2, y); track(g, 0);
  g.fillStyle = C.ivory; g.font = `400 64px ${SERIF}`; g.fillText(title, W / 2, y + 78);
  const rule = g.createLinearGradient(M, 0, W - M, 0); rule.addColorStop(0, 'rgba(230,184,92,0)'); rule.addColorStop(0.5, C.gold); rule.addColorStop(1, 'rgba(230,184,92,0)');
  g.fillStyle = rule; g.fillRect(M + 120, y + 108, CW - 240, 1.5);
  return y + 160;
}

/** Wraps text into lines within maxW; returns the y after the last line. */
function para(g, text, x, y, maxW, lineH, { font = `400 28px ${SANS}`, color = C.ivory, align = 'left' } = {}) {
  g.font = font; g.fillStyle = color; g.textAlign = align;
  const words = String(text).split(/\s+/); let line = '';
  const ax = align === 'center' ? x + maxW / 2 : x;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) { g.fillText(line, ax, y); y += lineH; line = w; } else line = test;
  }
  if (line) { g.fillText(line, ax, y); y += lineH; }
  return y;
}

function goldText(g, text, x, y, size, align = 'center') {
  g.font = `400 ${size}px ${SERIF}`; g.textAlign = align;
  const w = g.measureText(text).width; const x0 = align === 'center' ? x - w / 2 : x;
  const grad = g.createLinearGradient(x0, y - size, x0 + w, y);
  grad.addColorStop(0, '#a9802f'); grad.addColorStop(0.35, '#f7e4a8'); grad.addColorStop(0.6, '#d6ab50'); grad.addColorStop(1, '#f3d999');
  g.fillStyle = grad; g.fillText(text, x, y);
}

function panel(g, x, y, w, h, { stroke = 'rgba(230,184,92,.4)', fill = 'rgba(35,25,66,.55)' } = {}) {
  g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 22) : g.rect(x, y, w, h);
  g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke();
}

async function loadImage(src) { const img = new Image(); img.src = src; await img.decode(); return img; }

function dignity(planet, sign, rashis) {
  const r = rashis[sign];
  if (r.exalted === planet) return 'exalted';
  if (r.debilitated === planet) return 'debilitated';
  if (r.lord === planet) return 'own sign';
  return '';
}

// ---------- the pages ----------
async function cover(c, person, total, seed) {
  const { cv, g } = newPage(1, total, seed);
  try {
    const logo = await loadImage('/brand/logo.webp');
    const off = document.createElement('canvas'); off.width = 660; off.height = 660;
    const o = off.getContext('2d'); o.drawImage(logo, 0, 0, 660, 660);
    o.globalCompositeOperation = 'destination-in';
    const m = o.createRadialGradient(330, 330, 200, 330, 330, 330); m.addColorStop(0, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
    o.fillStyle = m; o.fillRect(0, 0, 660, 660);
    g.drawImage(off, (W - 660) / 2, 110);
  } catch { goldText(g, 'Astaara', W / 2, 460, 120); }
  track(g, 8); g.textAlign = 'center'; g.fillStyle = C.gold; g.font = `600 24px ${SANS}`; g.fillText('JANMA KUNDLI · BIRTH CHART REPORT', W / 2, 840); track(g, 0);
  goldText(g, person.name || 'Your birth chart', W / 2, 940, 84);
  g.fillStyle = C.mist; g.font = `400 30px ${SANS}`; g.textAlign = 'center';
  g.fillText(`Born ${fmtDay(`${person.date}T00:00:00Z`)}${c.timeKnown ? ` at ${person.time}` : ' (time unknown)'}${person.place ? ` · ${person.place}` : ''}`, W / 2, 1002);

  const tiles = [
    ['Vedic Sun', `${c.sunSign.name}`, `${c.sunSign.english} · ${c.planets.Sun.degree}`],
    ['Moon sign', `${c.moonSign.name}`, `${c.moonSign.english} · ${c.planets.Moon.degree}`],
    ['Lagna', c.lagna ? c.lagna.rashi : 'Unknown', c.lagna ? `${c.lagna.english} · ${c.lagna.degree}` : 'needs birth time'],
    ['Birth star', c.nakshatra.name, `pada ${c.nakshatra.pada} · ${c.nakshatra.lord}`],
  ];
  const tw = (CW - 3 * 22) / 4;
  tiles.forEach(([k, v, s], i) => {
    const x = M + i * (tw + 22), y = 1080;
    panel(g, x, y, tw, 230);
    g.textAlign = 'center'; track(g, 3); g.fillStyle = C.gold; g.font = `600 20px ${SANS}`; g.fillText(k.toUpperCase(), x + tw / 2, y + 52); track(g, 0);
    let size = 44; g.font = `400 ${size}px ${SERIF}`;
    while (g.measureText(v).width > tw - 24 && size > 26) { size -= 2; g.font = `400 ${size}px ${SERIF}`; }
    g.fillStyle = C.ivory; g.fillText(v, x + tw / 2, y + 125);
    g.fillStyle = C.mist; g.font = `400 21px ${SANS}`; g.fillText(s, x + tw / 2, y + 172);
  });
  para(g, 'Computed from the real sky at your birth: sidereal positions with the Lahiri ayanamsa, Vimshottari dasha, and the classical Parashari rules Indian astrologers use.', M + 60, 1420, CW - 120, 40, { font: `400 25px ${SANS}`, color: C.mist, align: 'center' });
  g.fillStyle = C.mist; g.font = `400 22px ${SANS}`; g.textAlign = 'center';
  g.fillText(`Prepared by Astaara on ${fmtDay(Date.now())}`, W / 2, 1560);
  return cv;
}

function chartPage(c, total, seed, rashis) {
  const { cv, g } = newPage(2, total, seed);
  const lagnaSign = c.lagna ? c.lagna.sign : c.moonSign.index;
  let y = heading(g, c.lagna ? 'Lagna chart · North Indian style' : 'Chandra chart · from your Moon', 'Your birth chart');
  // the chart
  const size = 700, x0 = (W - size) / 2, y0 = y + 10, k = size / 400;
  const P = (px, py) => [x0 + px * k, y0 + py * k];
  g.fillStyle = 'rgba(35,25,66,.55)'; g.fillRect(x0, y0, size, size);
  g.strokeStyle = C.gold; g.lineWidth = 2.4; g.strokeRect(x0, y0, size, size);
  g.lineWidth = 1.6;
  for (const [a, b, cc, d] of [[0, 0, 400, 400], [400, 0, 0, 400], [200, 0, 0, 200], [0, 200, 200, 400], [200, 400, 400, 200], [400, 200, 200, 0]]) {
    g.beginPath(); g.moveTo(...P(a, b)); g.lineTo(...P(cc, d)); g.stroke();
  }
  const byHouse = {};
  for (const [name, pl] of Object.entries(c.planets)) {
    const h = ((pl.sign - lagnaSign + 12) % 12) + 1;
    (byHouse[h] ||= []).push(ABBR[name] + (pl.retrograde && name !== 'Rahu' && name !== 'Ketu' ? '℞' : ''));
  }
  g.textAlign = 'center';
  for (const [h, [hx, hy]] of Object.entries(HOUSE_POS)) {
    const sign = ((lagnaSign + Number(h) - 1) % 12) + 1;
    const [cx, cy] = P(hx, hy);
    g.fillStyle = C.mist; g.font = `400 24px ${SANS}`; g.fillText(String(sign), cx, cy - 26);
    const pls = byHouse[h] || [];
    g.fillStyle = C.ivory; g.font = `600 27px ${SANS}`;
    for (let i = 0; i < pls.length; i += 2) g.fillText(pls.slice(i, i + 2).join('  '), cx, cy + 8 + (i / 2) * 32);
  }
  g.fillStyle = C.gold; g.font = `600 20px ${SANS}`; g.fillText(c.lagna ? 'ASC' : 'MOON', ...P(200, 172));
  y = y0 + size + 46;
  g.fillStyle = C.mist; g.font = `400 21px ${SANS}`; g.fillText('Numbers are signs (1 = Mesha … 12 = Meena) · ℞ = retrograde', W / 2, y);

  // the planets
  y += 58;
  const cols = [['Graha', 150], ['Rashi', 190], ['Degree', 140], ['Nakshatra', 320], [c.lagna ? 'House' : 'From Moon', 100], ['Note', 120]];
  let x = M; g.textAlign = 'left'; track(g, 2); g.fillStyle = C.gold; g.font = `600 21px ${SANS}`;
  for (const [h, w] of cols) { g.fillText(h.toUpperCase(), x, y); x += w; }
  track(g, 0); y += 18;
  g.fillStyle = 'rgba(230,184,92,.5)'; g.fillRect(M, y, CW, 1.2); y += 42;
  for (const [name, p] of Object.entries(c.planets)) {
    const house = ((p.sign - lagnaSign + 12) % 12) + 1;
    const note = [p.retrograde && name !== 'Rahu' && name !== 'Ketu' ? '℞' : '', dignity(name, p.sign, rashis)].filter(Boolean).join(' · ');
    const row = [name, p.rashi, p.degree, `${p.nakshatra.name} ${p.nakshatra.pada}`, ord(house), note];
    x = M;
    row.forEach((v, i) => { g.fillStyle = i === 0 ? C.goldLight : i === 5 ? C.teal : C.ivory; g.font = `${i === 0 ? 600 : 400} 25px ${SANS}`; g.fillText(v, x, y); x += cols[i][1]; });
    y += 44;
  }
  return cv;
}

function signsPage(c, total, seed, rashis) {
  const { cv, g } = newPage(3, total, seed);
  let y = heading(g, 'In plain words', 'What your signs say');
  const lord = (k) => c.planets[k];
  const lagnaSign = c.lagna ? c.lagna.sign : c.moonSign.index;
  const inHouse = (k) => ord(((lord(k).sign - lagnaSign + 12) % 12) + 1);
  const L = c.lagna ? rashis[c.lagna.sign] : null; const Mo = rashis[c.moonSign.index]; const Su = rashis[c.sunSign.index]; const N = c.nakshatra;
  const sections = [
    L && ['Your rising sign · Lagna', `${L.name} (${L.english}) rising`, `The sign rising at your birth shapes your temperament, body and the way you meet the world. ${L.name} is a ${L.element.toLowerCase()} sign, ${L.quality.toLowerCase()}, ruled by ${L.lord}: ${L.traits}. Your chart ruler ${L.lord} sits in your ${inHouse(L.lord)} house, in ${lord(L.lord).rashi}.`],
    ['Your mind · Moon sign (Rashi)', `${Mo.name} (${Mo.english}) Moon`, `Your Moon sign is how you feel and what you need to feel safe, and it is the sign Indian astrologers use for your daily rashifal. ${Mo.name} Moons are ${Mo.traits}. Its lord ${Mo.lord} is placed in ${lord(Mo.lord).rashi}.`],
    ['Your soul · Vedic Sun sign', `${Su.name} (${Su.english}) Sun`, `The Sun shows your will, confidence and sense of purpose. In the sidereal zodiac your Sun is in ${Su.name}, a ${Su.element.toLowerCase()} sign that is ${Su.traits}.${c.westernSunSign && c.westernSunSign !== Su.english ? ` (Western astrology, which uses the tropical zodiac, would call you ${c.westernSunSign}.)` : ''}`],
    ['Your birth star · Janma Nakshatra', `${N.name}, pada ${N.pada}`, `Your Moon was in ${N.name}, ruled by ${N.lord}. Its deity is ${N.deity} and its symbol ${N.symbol.toLowerCase()}. Nature: ${N.nature.toLowerCase()}; gana: ${N.gana}. Its keywords are ${N.keyword}. Because of this star, your Vimshottari dasha began with the period of ${N.lord}.`],
  ].filter(Boolean);
  for (const [k, t, body] of sections) {
    track(g, 4); g.textAlign = 'left'; g.fillStyle = C.gold; g.font = `600 21px ${SANS}`; g.fillText(k.toUpperCase(), M, y); track(g, 0);
    g.fillStyle = C.ivory; g.font = `400 44px ${SERIF}`; g.fillText(t, M, y + 58);
    y = para(g, body, M, y + 108, CW, 42, { font: `400 27px ${SANS}`, color: 'rgba(247,244,235,.9)' }) + 34;
  }
  return cv;
}

function periodsPage(c, total, seed) {
  const { cv, g } = newPage(4, total, seed);
  let y = heading(g, 'Vimshottari dasha · Manglik · Sade Sati', 'The periods of your life');
  if (c.locked) {
    for (let i = 0; i < 7; i++) { panel(g, M, y + i * 74, CW * (0.55 + ((i * 37) % 40) / 100), 50, { stroke: 'rgba(230,184,92,.15)', fill: 'rgba(184,169,217,.08)' }); }
    y += 7 * 74 + 40;
    panel(g, M + 60, y, CW - 120, 360, { stroke: C.gold, fill: 'rgba(35,25,66,.85)' });
    g.textAlign = 'center'; g.fillStyle = C.gold; g.font = `400 46px ${SERIF}`; g.fillText('Unlock this page', W / 2, y + 90);
    para(g, 'Your Mahadasha timeline with dates, the period you are in now and what it means, your Manglik check and your Sade Sati status are part of the Astaara Pass.', M + 110, y + 160, CW - 220, 40, { font: `400 27px ${SANS}`, color: C.ivory, align: 'center' });
    g.fillStyle = C.goldLight; g.font = `600 26px ${SANS}`; g.fillText('Open Astaara → Kundli → Astaara Pass, then download again', W / 2, y + 320);
    return cv;
  }
  if (c.dasha) {
    panel(g, M, y, CW, 230, { stroke: C.gold, fill: 'rgba(58,40,104,.6)' });
    track(g, 4); g.textAlign = 'left'; g.fillStyle = C.gold; g.font = `600 21px ${SANS}`; g.fillText('NOW', M + 36, y + 56); track(g, 0);
    g.fillStyle = C.ivory; g.font = `400 46px ${SERIF}`; g.fillText(`${c.dasha.maha} Mahadasha · ${c.dasha.antar} Antardasha`, M + 36, y + 112);
    para(g, `A chapter of ${c.dasha.theme}. The ${c.dasha.antar} sub-period ends on ${fmtDay(c.dasha.antarEnd)}${c.dasha.nextAntar ? `, then ${c.dasha.nextAntar} begins` : ''}.`, M + 36, y + 162, CW - 72, 38, { font: `400 26px ${SANS}`, color: 'rgba(247,244,235,.9)' });
    y += 290;
  }
  // timeline bars across the years
  const tl = c.timeline || [];
  if (tl.length) {
    const t0 = Date.parse(tl[0].start), t1 = Date.parse(tl[tl.length - 1].end), now = Date.now();
    const bx = M + 170, bw = CW - 170 - 210;
    for (const d of tl) {
      const a = bx + ((Date.parse(d.start) - t0) / (t1 - t0)) * bw, b = bx + ((Date.parse(d.end) - t0) / (t1 - t0)) * bw;
      const cur = now >= Date.parse(d.start) && now < Date.parse(d.end);
      g.textAlign = 'left'; g.fillStyle = cur ? C.goldLight : C.ivory; g.font = `${cur ? 600 : 400} 26px ${SANS}`; g.fillText(d.lord, M, y + 30);
      g.fillStyle = 'rgba(184,169,217,.12)'; g.fillRect(bx, y + 10, bw, 26);
      g.fillStyle = cur ? C.gold : 'rgba(230,184,92,.45)'; g.fillRect(a, y + 10, Math.max(4, b - a), 26);
      g.textAlign = 'right'; g.fillStyle = C.mist; g.font = `400 23px ${SANS}`; g.fillText(`${year(d.start)} – ${year(d.end)}`, M + CW, y + 31);
      y += 56;
    }
    y += 20;
  }
  // Manglik and Sade Sati
  const half = (CW - 24) / 2;
  if (c.manglik) {
    panel(g, M, y, half, 250);
    g.textAlign = 'left'; track(g, 3); g.fillStyle = C.gold; g.font = `600 20px ${SANS}`; g.fillText('MANGLIK CHECK', M + 28, y + 50); track(g, 0);
    const ml = c.manglik.fromLagna === null ? 'From Lagna: needs birth time.' : `From Lagna: ${c.manglik.fromLagna ? 'Mars dosha present' : 'no Mars dosha'}.`;
    para(g, `${ml} From Moon: ${c.manglik.fromMoon ? 'Mars dosha present' : 'no Mars dosha'}. Many cancellations exist; consult an astrologer before any marriage decision.`, M + 28, y + 96, half - 56, 36, { font: `400 24px ${SANS}` });
    panel(g, M + half + 24, y, half, 250);
    track(g, 3); g.fillStyle = C.gold; g.font = `600 20px ${SANS}`; g.textAlign = 'left'; g.fillText('SADE SATI', M + half + 52, y + 50); track(g, 0);
    para(g, c.sadeSati ? 'Active now: Saturn is moving through the 12th, 1st or 2nd from your Moon. A time for discipline and patience; Saturday seva helps.' : 'Not active now. Saturn is not transiting the 12th, 1st or 2nd from your Moon.', M + half + 52, y + 96, half - 56, 36, { font: `400 24px ${SANS}` });
    y += 290;
  }
  para(g, 'For reflection and guidance, not medical, legal or financial advice.', M, Math.min(y + 10, H - 150), CW, 32, { font: `400 21px ${SANS}`, color: C.mist, align: 'center' });
  return cv;
}

// ---------- PDF writer: one full-page JPEG per page ----------
export function makePdf(pages, title = 'Astaara report') {
  const enc = new TextEncoder(); const chunks = []; const offsets = []; let len = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  const obj = (id, body) => { offsets[id] = len; push(`${id} 0 obj\n`); body(); push('\nendobj\n'); };
  const n = pages.length; const info = 3 + 3 * n; const total = info + 1;
  push(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 226, 227, 207, 211, 10])); // %PDF-1.4 + binary comment
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(' ')}] >>`));
  pages.forEach((p, i) => {
    const id = 3 + 3 * i;
    obj(id, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im${i} ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`));
    const cs = `q 595.28 0 0 841.89 0 0 cm /Im${i} Do Q`;
    obj(id + 1, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(id + 2, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); push('\nendstream'); });
  });
  const safe = String(title).replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '');
  obj(info, () => push(`<< /Title (${safe}) /Producer (Astaara) >>`));
  const xref = len;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let id = 1; id < total; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

const jpegOf = async (cv) => new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());

/**
 * Builds the report for the chart `c` (the /api/chart payload). Returns { bytes, filename }.
 * person: { name, date, time, place }
 */
export async function buildReport(c, person, rashis) {
  await Promise.all([document.fonts.load(`400 64px ${SERIF}`), document.fonts.load(`400 28px ${SANS}`), document.fonts.load(`600 28px ${SANS}`)]).catch(() => {});
  const seed = [...`${person.name}${person.date}`].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7);
  const total = 4;
  const canvases = [await cover(c, person, total, seed), chartPage(c, total, seed, rashis), signsPage(c, total, seed, rashis), periodsPage(c, total, seed)];
  const pages = [];
  for (const cv of canvases) pages.push({ jpeg: await jpegOf(cv), w: W, h: H });
  const slug = String(person.name || 'my').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my';
  return { bytes: makePdf(pages, `Janma Kundli - ${person.name || 'Astaara'}`), filename: `${slug}-birth-chart-astaara.pdf` };
}
