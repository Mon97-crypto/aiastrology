// The "best friend" layer: what Astaara remembers about the person, and the daily pulse of the
// people in their life. Everything is rule-based and free; the AI only receives `about` so its
// answers sound like a friend who knows them, not a stranger reading a chart.
import { snapshot } from './people.js';

export const MOODS = { low: 'low', anxious: 'anxious', okay: 'okay', good: 'good', glowing: 'glowing' };
const RELATIONSHIP = ['single', 'dating', 'in a relationship', 'married', 'separated', "it's complicated"];
const WORK = ['student', 'employed', 'business owner', 'freelancer', 'homemaker', 'looking for work', 'retired', 'other'];
const GENDER = ['woman', 'man', 'non-binary'];
const FOCUS = ['love', 'career', 'money', 'health', 'family', 'growth', 'timing'];

/**
 * What Astaara knows about whoever is asking. The account profile wins; otherwise the phone's
 * own profile fields (sent with each request) are used. People come from the People Vault.
 */
export function aboutFrom(body = {}, user = null, people = []) {
  const p = user?.profile || body;
  const pick = (v, list) => (list.includes(v) ? v : undefined);
  const about = {
    name: String(p.name || body.name || '').trim().slice(0, 40) || undefined,
    gender: pick(p.gender, GENDER),
    relationship: pick(p.relationship, RELATIONSHIP),
    work: pick(p.work, WORK),
    focus: (Array.isArray(p.focus) ? p.focus : []).filter((f) => FOCUS.includes(f)).slice(0, 4),
    moodToday: MOODS[body.mood] || undefined,
    daysTogether: Number.isInteger(body.streak) && body.streak > 1 ? Math.min(body.streak, 999) : undefined,
    people: people.slice(0, 8).map((x) => `${x.name} (${x.relation})`),
  };
  if (!about.focus.length) delete about.focus;
  if (!about.people.length) delete about.people;
  return Object.fromEntries(Object.entries(about).filter(([, v]) => v !== undefined));
}

const md = (d) => d.slice(5, 10);
/** Days from `today` (YYYY-MM-DD) to the next occurrence of a birthday (0 = today). */
export function daysToBirthday(birthDate, today) {
  const y = Number(today.slice(0, 4));
  let next = Date.parse(`${y}-${md(birthDate)}T00:00:00Z`);
  if (Number.isNaN(next)) next = Date.parse(`${y}-03-01T00:00:00Z`); // 29 Feb in a common year
  const t = Date.parse(`${today}T00:00:00Z`);
  if (next < t) next = Date.parse(`${y + 1}-${md(birthDate) === '02-29' ? '03-01' : md(birthDate)}T00:00:00Z`);
  return Math.round((next - t) / 86400000);
}

/**
 * One line per person for today: birthdays first, then the strongest sky signal (their
 * Chandrashtama, a difficult tara, a bright open day). Quiet days are left out.
 */
export function pulse(meInput, people, { place, today }) {
  const out = [];
  for (const person of people) {
    if (person.date) {
      const n = daysToBirthday(person.date, today);
      if (n === 0) { out.push({ id: person.id, name: person.name, relation: person.relation, kind: 'birthday', rank: 0, text: `It's ${person.name}'s birthday today 🎂 Send them something from the heart.` }); continue; }
      if (n <= 7) out.push({ id: person.id, name: person.name, relation: person.relation, kind: 'birthday-soon', rank: 3, text: `${person.name}'s birthday is in ${n} day${n === 1 ? '' : 's'}. Plan something sweet?` });
    }
    let s;
    try { s = snapshot(meInput, person, { place, date: today }); } catch { continue; }
    const t = s.theirs;
    const base = { id: person.id, name: person.name, relation: person.relation };
    if (t.chandrashtama) out.push({ ...base, kind: 'tender', rank: 1, text: `${person.name} is having a sensitive day (their Moon is in their 8th). Short replies aren't about you; be gentle.` });
    else if (t.tara && ['bad', 'very bad'].includes(t.tara.effect)) out.push({ ...base, kind: 'tender', rank: 2, text: `A low-energy day for ${person.name}. A kind message lands well; big talks can wait.` });
    else if ([3, 7, 11].includes(t.moonHouse) && t.overall >= 60) out.push({ ...base, kind: 'open', rank: 2, text: `${person.name} is open and easy to reach today. A good day to talk${['crush', 'partner', 'ex', 'spouse'].includes(person.relation) ? ' or make plans' : ''}.` });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, 4).map(({ rank, ...x }) => x);
}
