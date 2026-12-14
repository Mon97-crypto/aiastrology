// The People Vault: the important people in someone's life, and what the sky says between them.
// Saved people live with the account (hash "people:<userId>", id → person). The snapshot below
// is computed, not guessed: compatibility from both charts, and *their* sky on a given day
// (Moon house, Chandrashtama, tara, Sade Sati) — the real answer to "why was he distant yesterday?".
import crypto from 'node:crypto';
import { cmd, getJSON, setJSON, toObject } from './kv.js';
import { seal, open } from './protect.js';
import { personFrom, gunaMilan, describe } from './match.js';
import { dailyReading } from './horoscope.js';
import { birthChart } from './vedic.js';

export const RELATIONS = {
  partner: { label: 'Partner', romantic: true, icon: '💞' },
  crush: { label: 'Crush / dating', romantic: true, icon: '✨' },
  ex: { label: 'Ex', romantic: true, icon: '🌗' },
  spouse: { label: 'Spouse', romantic: true, icon: '💍' },
  boss: { label: 'Boss', romantic: false, icon: '💼' },
  colleague: { label: 'Colleague', romantic: false, icon: '🤝' },
  business: { label: 'Business partner', romantic: false, icon: '📈' },
  family: { label: 'Family', romantic: false, icon: '🏡' },
  friend: { label: 'Friend', romantic: false, icon: '🌸' },
};
export const MAX_FREE_PEOPLE = Number(process.env.FREE_PEOPLE ?? 1);
const MAX_PEOPLE = 50;

/** Validates a person sent by the phone. Returns { person } or { error }. */
export function cleanPerson(p = {}, id = null) {
  const name = String(p.name || '').trim().slice(0, 40);
  if (!name) return { error: 'Add their name.' };
  const relation = RELATIONS[p.relation] ? p.relation : 'friend';
  const person = { id: id || crypto.randomBytes(6).toString('base64url'), name, relation, notes: String(p.notes || '').trim().slice(0, 300) };
  if (p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date)) {
    const timeKnown = p.timeKnown !== false && /^\d{2}:\d{2}$/.test(p.time || '');
    Object.assign(person, { date: p.date, time: timeKnown ? p.time : '12:00', timeKnown, tz: Number.isFinite(Number(p.tz)) ? Number(p.tz) : 330 });
  } else if (Number.isInteger(Number(p.moonSign)) && Number.isInteger(Number(p.nakshatra)) && p.moonSign !== '' && p.nakshatra !== '') {
    Object.assign(person, { moonSign: Number(p.moonSign), nakshatra: Number(p.nakshatra) });
  } else return { error: 'Add their birth date (or their Rashi and star).' };
  if (!personFrom(person)) return { error: 'Those birth details do not look right.' };
  return { person };
}

// Saved people (names, birth details, private notes) are stored encrypted (see lib/protect.js).
export async function list(uid) {
  const h = toObject(await cmd('HGETALL', `people:${uid}`));
  return Object.entries(h).map(([id, v]) => open(JSON.parse(v), `people:${uid}:${id}`)).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
export const get = async (uid, id) => open(await getJSON(`people:${uid}`, id), `people:${uid}:${id}`);
export const count = async (uid) => Number(await cmd('HLEN', `people:${uid}`));
export async function save(uid, person) {
  if ((await count(uid)) >= MAX_PEOPLE && !(await get(uid, person.id))) throw new Error(`You can keep up to ${MAX_PEOPLE} people.`);
  const prev = await get(uid, person.id);
  const next = { ...person, createdAt: prev?.createdAt || Date.now(), updatedAt: Date.now() };
  await setJSON(`people:${uid}`, person.id, seal(next, `people:${uid}:${person.id}`));
  return next;
}
export const remove = (uid, id) => cmd('HDEL', `people:${uid}`, id);

const pick = (r) => ({
  headline: r.headline, overall: r.scores.overall, moonHouse: r.moon.house, chandrashtama: r.moon.chandrashtama, mood: r.moon.text,
  tara: r.tara && { name: r.tara.name, effect: r.tara.effect }, sadeSati: r.season?.sadeSati?.active ? r.season.sadeSati : null,
  venusHouse: r.gochara?.Venus?.house, marsHouse: r.gochara?.Mars?.house,
});

/** The free snapshot between "me" and one person on a given day. */
export function snapshot(meInput, person, { place, date = null }) {
  const me = personFrom(meInput); const them = personFrom(person);
  if (!me || !them) throw new Error('Add birth details for both of you.');
  // Today is read at the live moment, exactly like the Today page, so one person has one day score everywhere.
  const todayLocal = new Date(Date.now() + (place?.tz ?? 330) * 60000).toISOString().slice(0, 10);
  const when = date && date !== todayLocal ? new Date(`${date}T06:30:00Z`) : new Date();
  const rel = RELATIONS[person.relation] || RELATIONS.friend;
  const match = gunaMilan(me, them);
  const sub = (keys) => match.kootas.filter((k) => keys.includes(k.key));
  const bond = rel.romantic
    ? { kind: 'romantic', score: match.total, max: 36, verdict: match.verdict.label, kootas: match.kootas, doshas: match.doshas }
    : (() => { const ks = sub(['maitri', 'gana', 'tara']); const sc = ks.reduce((s, k) => s + k.score, 0); return { kind: 'working', score: sc, max: 14, verdict: sc >= 10 ? 'Natural allies' : sc >= 7 ? 'Workable with effort' : 'Friction to manage', kootas: ks, doshas: [] }; })();
  const theirs = pick(dailyReading({ moonSign: them.sign, nakshatra: them.nak }, place, when));
  const mine = pick(dailyReading({ moonSign: me.sign, nakshatra: me.nak }, place, when));
  const signals = [];
  if (theirs.chandrashtama) signals.push(`${person.name}'s Moon is in their 8th (Chandrashtama): a sensitive, withdrawn day for them.`);
  else if ([4, 8, 12].includes(theirs.moonHouse)) signals.push(`${person.name}'s Moon is in their ${ord(theirs.moonHouse)}: they may want space and quiet.`);
  else if ([3, 7, 11].includes(theirs.moonHouse)) signals.push(`${person.name}'s Moon is in their ${ord(theirs.moonHouse)}: open, social and easier to reach.`);
  if (theirs.tara && ['bad', 'very bad'].includes(theirs.tara.effect)) signals.push(`${theirs.tara.name} tara for ${person.name}: obstacles or low energy, so don't read too much into silence.`);
  if (theirs.sadeSati) signals.push(`${person.name} is in Sade Sati: pressure and responsibility weigh on them this period.`);
  if (mine.chandrashtama) signals.push('Your own Moon is in your 8th today, so you may feel things more sharply than usual.');
  return {
    person: { ...describe(them), name: person.name, relation: person.relation, relationLabel: rel.label },
    me: describe(me), date: (date || when.toISOString().slice(0, 10)), bond, theirs, mine, signals,
  };
}

/** Birth-chart summary for the AI (planets only when a birth date is known). */
export function chartSummary(input) {
  if (!input?.date) return null;
  try {
    const c = birthChart({ date: input.date, time: input.time || '12:00', tz: Number(input.tz) || 330, timeKnown: Boolean(input.timeKnown), lat: input.lat, lon: input.lon });
    return Object.fromEntries(Object.entries(c.planets).map(([k, p]) => [k, `${p.rashi} ${p.degree}, ${p.nakshatra.name}${p.retrograde && k !== 'Rahu' && k !== 'Ketu' ? ', retrograde' : ''}`]));
  } catch { return null; }
}

function ord(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
