// "Will we reunite?": an honest reading for people hoping an ex comes back.
// Everything here is computed from real positions: Guna Milan between the two charts,
// the person's own relationship transits now, and the coming windows that traditionally
// favour reconnection. It names windows and patterns, never promises another person's choice.
import { RASHIS } from './knowledge.js';
import { grahas, currentDasha } from './vedic.js';
import { gunaMilan, describe } from './match.js';

const houseFrom = (fromSign, sign) => ((sign - fromSign + 12) % 12) + 1;
const DAY = 86400000;
const day = (d) => new Date(d).toISOString().slice(0, 10);

// Venus (love) moving through these houses from the Moon sign favours romance (5th),
// partnership and reconciliation (7th) and wishes coming true (11th).
const VENUS_HOUSES = { 5: 'romance and old feelings stirring', 7: 'partnership and reconciliation talks', 11: 'wishes and reunions with people from the past' };
const LOVING_LORDS = ['Venus', 'Moon', 'Jupiter'];

/** Coming windows in the next `days`: Venus in the 5th/7th/11th, and Mercury retrograde. */
export function reunionWindows(moonSign, now = new Date(), days = 180) {
  const venus = []; const mercury = [];
  let cur = null; let retro = null;
  for (let i = 0; i <= days; i++) {
    const t = new Date(now.getTime() + i * DAY);
    const g = grahas(t);
    const h = houseFrom(moonSign, g.Venus.sign);
    const good = VENUS_HOUSES[h] ? h : null;
    if (good && cur?.house === good) cur.to = day(t);
    else { if (cur) venus.push(cur); cur = good ? { house: good, from: day(t), to: day(t), sign: g.Venus.rashi, meaning: VENUS_HOUSES[good] } : null; }
    if (g.Mercury.retrograde) { if (retro) retro.to = day(t); else retro = { from: day(t), to: day(t) }; }
    else if (retro) { mercury.push(retro); retro = null; }
  }
  if (cur) venus.push(cur);
  if (retro) mercury.push(retro);
  return { venus: venus.slice(0, 3), mercuryRetrograde: mercury.slice(0, 2) };
}

/**
 * The free part of the reading.
 * @param me    person from match.personFrom (sign, nak, …), plus optional `chart`
 * @param them  person from match.personFrom
 */
export function reunionReading(me, them, { chart = null, now = new Date() } = {}) {
  const match = gunaMilan(me, them);
  const g = grahas(now);
  const venusNow = houseFrom(me.sign, g.Venus.sign);
  const jupiterNow = houseFrom(me.sign, g.Jupiter.sign);
  const windows = reunionWindows(me.sign, now);
  let dasha = null;
  if (chart?.dasha) {
    const d = currentDasha(chart.dasha, now);
    dasha = d && { maha: d.maha?.lord, antar: d.antar?.lord, until: d.antar?.end ? day(d.antar.end) : null, loving: LOVING_LORDS.includes(d.antar?.lord) || LOVING_LORDS.includes(d.maha?.lord) };
  }
  const nadi = match.doshas.find((x) => x.name === 'Nadi Dosha' && !x.cancelled);
  const strongest = [...match.kootas].sort((a, b) => b.score / b.max - a.score / a.max)[0];
  const weakest = [...match.kootas].sort((a, b) => a.score / a.max - b.score / b.max)[0];

  // A short, honest verdict on the bond itself (not a promise about the future).
  const bond = match.total >= 25 ? 'a genuinely strong bond on paper'
    : match.total >= 18 ? 'a real connection with some friction to work through'
      : 'a magnetic but challenging pairing';
  const next = windows.venus.find((w) => w.from > day(now)) || windows.venus[0] || null;
  const headline = next
    ? `Your charts show ${bond} (${match.total}/36). Venus enters your ${ordinal(next.house)} house on ${fmt(next.from)} — a window that traditionally favours ${next.meaning}.`
    : `Your charts show ${bond} (${match.total}/36). The next six months are better for healing and clarity than for big moves.`;

  return {
    me: describe(me), them: describe(them), match,
    now: { venusHouse: venusNow, jupiterHouse: jupiterNow, venusIn: RASHIS[g.Venus.sign].name, mercuryRetrograde: g.Mercury.retrograde },
    windows, dasha, headline,
    strongest: { name: strongest.name, what: strongest.what }, weakest: { name: weakest.name, what: weakest.what },
    nadiDosha: Boolean(nadi),
  };
}

function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function fmt(iso) { return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
