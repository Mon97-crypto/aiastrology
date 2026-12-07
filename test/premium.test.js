import test from 'node:test';
import assert from 'node:assert/strict';
import { birthChart } from '../lib/vedic.js';
import { premiumChart, premiumTeaser } from '../lib/premium.js';
import { yearForecast, yearTeaser } from '../lib/year.js';

const chart = birthChart({ date: '1998-03-14', time: '06:30', tz: 330, timeKnown: true, lat: 28.61, lon: 77.21 });

test('premium chart: navamsa, soul planet, yogas, strengths and twelve houses', () => {
  const p = premiumChart(chart);
  // Navamsa: each 3°20' step moves one sign, continuing across signs (Aries 0° → Aries, Taurus 0° → Capricorn)
  assert.equal(Object.keys(p.navamsa.planets).length, 9);
  assert.ok(Number.isInteger(p.navamsa.lagna));
  // Atmakaraka is the planet furthest through its sign
  const deg = (k) => chart.planets[k].longitude % 30;
  for (const k of ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']) assert.ok(deg(p.soul.planet) >= deg(k));
  assert.equal(p.houses.length, 12);
  assert.ok(p.houses.every((h) => h.reading.length > 40 && h.lord));
  assert.equal(p.strengths.length, 7);
  assert.ok(p.strengths.every((s) => s.score >= 8 && s.score <= 100));
  assert.ok(p.yogas.every((y) => y.name && y.text.length > 40));
  const t = premiumTeaser(p);
  assert.deepEqual(Object.keys(t).sort(), ['locked', 'rareCount', 'vargottama', 'yogaCount']);
  assert.ok(!JSON.stringify(t).includes('Yoga'), 'free users never see the yoga names');
});

test('2027: real sky events and twelve months scored for every sign', () => {
  const f = yearForecast(5, 2027);
  assert.equal(f.months.length, 12);
  assert.ok(f.months.every((m) => m.overall >= 5 && m.overall <= 98));
  const dates = f.keyDates.map((d) => `${d.date} ${d.title}`);
  assert.ok(dates.includes('2027-08-02 Total solar eclipse'));
  assert.ok(dates.some((d) => d.includes('Saturn enters Mesha')));
  assert.ok(dates.filter((d) => d.includes('Mercury turns retrograde')).length >= 3);
  assert.match(f.theme, /^2027 is your year of /);
  assert.equal(f.best.love.length, 2);
  const words = new Set(Array.from({ length: 12 }, (_, s) => yearForecast(s, 2027).word));
  assert.ok(words.size >= 8, 'signs get different years');
  const t = yearTeaser(f);
  assert.ok(t.locked && t.months.every((m) => Object.keys(m).join() === 'month,overall'));
  assert.ok(!('keyDates' in t) && !('best' in t));
});
