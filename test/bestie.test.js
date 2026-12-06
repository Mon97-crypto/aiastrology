import test from 'node:test';
import assert from 'node:assert/strict';
import { aboutFrom, daysToBirthday, pulse } from '../lib/bestie.js';
import { cleanPerson } from '../lib/people.js';

test('about: account profile wins, junk is dropped, people and mood are remembered', () => {
  const user = { profile: { name: 'Ananya', gender: 'woman', relationship: 'single', work: 'employed', focus: ['love', 'career', 'hacking'] } };
  const a = aboutFrom({ name: 'Someone else', mood: 'anxious', streak: 5, relationship: 'married' }, user, [{ name: 'Rohan', relation: 'crush' }]);
  assert.deepEqual(a, { name: 'Ananya', gender: 'woman', relationship: 'single', work: 'employed', focus: ['love', 'career'], moodToday: 'anxious', daysTogether: 5, people: ['Rohan (crush)'] });
  assert.deepEqual(aboutFrom({ name: 'Meera', mood: 'furious', gender: 'robot' }), { name: 'Meera' });
});

test('birthdays count forward, across the new year and for 29 February', () => {
  assert.equal(daysToBirthday('1997-12-06', '2026-12-06'), 0);
  assert.equal(daysToBirthday('1997-12-10', '2026-12-06'), 4);
  assert.equal(daysToBirthday('1997-01-02', '2026-12-30'), 3);
  assert.equal(daysToBirthday('1996-02-29', '2027-02-27'), 2); // celebrated on 1 March in a common year
});

test('pulse: birthdays first, then tender days', () => {
  const place = { lat: 28.61, lon: 77.21, tz: 330 };
  const me = { date: '1998-03-14', time: '06:30', timeKnown: true, tz: 330 };
  const bday = cleanPerson({ name: 'Maa', relation: 'family', date: '1970-12-06' }).person;
  const rohan = cleanPerson({ name: 'Rohan', relation: 'crush', date: '1997-08-21', time: '09:15' }).person;
  const out = pulse(me, [rohan, bday], { place, today: '2026-12-06' });
  assert.equal(out[0].kind, 'birthday'); assert.match(out[0].text, /Maa's birthday today/);
  assert.ok(out.length <= 4 && out.every((x) => x.text && x.id));
});
