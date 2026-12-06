import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { birthChart } from '../lib/vedic.js';
import { chartInsight, topicOf } from '../lib/insight.js';

const chart = birthChart({ date: '1998-03-14', time: '06:30', tz: 330, timeKnown: true, lat: 28.61, lon: 77.21 });
const now = new Date('2026-12-06T06:00:00Z');

test('questions map to the right houses', () => {
  assert.equal(topicOf('When will I get married?').houses[0], 7);
  assert.equal(topicOf('Should I resign from my job?').houses[0], 10);
  assert.equal(topicOf('When will my finances improve?').houses[0], 2);
  assert.equal(topicOf('Will I settle abroad?').houses[0], 12);
  assert.equal(topicOf('What is going on with me?').key, 'general');
});

test('marriage insight: 7th house facts, dated periods with strength, real windows', () => {
  const x = chartInsight(chart, 'When will I get married?', now);
  assert.match(x.reference, /Lagna/);
  const h7 = x.topicHouses[0];
  assert.equal(h7.house, 7); assert.equal(h7.sign, 'Simha'); assert.equal(h7.lord, 'Sun');
  assert.ok(x.dashaTimeline.length >= 6);
  assert.ok(x.dashaTimeline.every((d) => d.strength >= 0 && d.strength <= 3 && /^\d{4}-\d{2}-\d{2}$/.test(d.from)));
  assert.ok(new Set(x.dashaTimeline.map((d) => d.strength)).size > 1, 'periods must be told apart, not all flagged');
  assert.ok(x.slowTransits.some((t) => t.planet === 'Jupiter') && x.slowTransits.some((t) => t.planet === 'Saturn'));
  assert.ok(x.strongestWindows.length > 0 && x.strongestWindows.every((w) => w.because.includes('Jupiter')));
});

test('no birth time: houses from the Moon, and no invented windows', () => {
  const noTime = birthChart({ date: '1998-03-14', time: '12:00', tz: 330, timeKnown: false });
  const x = chartInsight(noTime, 'Is this a good year to switch jobs?', now);
  assert.match(x.reference, /Moon sign/);
  for (const w of x.strongestWindows) assert.ok(w.strength >= 2);
});

test('Ask sends the chart analysis and the anti-generic rules to Claude', async () => {
  let sent = null;
  const claude = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => { sent = JSON.parse(b); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: sent.model, stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Mid-2027.\nNEXT: a? | b? | c?' }] })); });
  });
  await new Promise((ok) => claude.listen(0, ok));
  process.env.ANTHROPIC_API_KEY = 'test'; process.env.ANTHROPIC_BASE_URL = `http://localhost:${claude.address().port}`;
  const { answerQuestion } = await import('../lib/ai.js');
  const { dailyReading } = await import('../lib/horoscope.js');
  const reading = dailyReading({ moonSign: chart.planets.Moon.sign, nakshatra: chart.planets.Moon.nakshatra.index, chart }, { lat: 28.61, lon: 77.21, tz: 330 }, now);
  const r = await answerQuestion('When will I get married?', { reading, chart, name: 'Ananya' });
  claude.close();
  assert.equal(r.answer, 'Mid-2027.');
  const text = sent.messages[0].content;
  assert.match(text, /strongestWindows/); assert.match(text, /dashaTimeline/); assert.match(text, /"house":7/);
  assert.match(text, /Banned: vague filler/);
  assert.doesNotMatch(text, /tarotOfTheDay/); // today's sky stays out of a "when will I marry" answer
  assert.equal(sent.output_config.effort, 'medium');
});
