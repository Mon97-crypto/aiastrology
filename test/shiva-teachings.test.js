import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import TEACHINGS from '../lib/shiva-teachings.js';
import { parseTeachings } from '../docs/shiva/parse-teachings.mjs';
import { pickTeachings, topicsIn, referenceBlock, TOPIC_WORDS, FALLBACK_IDS } from '../lib/shiva-topics.js';

const VALID = ['anger', 'grief', 'heartbreak', 'loneliness', 'fear', 'failure', 'family', 'love', 'shame', 'communal', 'illness', 'guilt', 'confusion', 'joy', 'general'];

test('the shipped library is exactly docs/shiva/teachings.md', () => {
  assert.deepEqual(TEACHINGS, parseTeachings(fs.readFileSync('docs/shiva/teachings.md', 'utf8')), 'run: node docs/shiva/sync-charter.mjs');
});

test('every entry is complete and carries its caution; nothing looks like a verse citation or a quotation', () => {
  assert.ok(TEACHINGS.length >= 25);
  assert.equal(new Set(TEACHINGS.map((e) => e.id)).size, TEACHINGS.length, 'ids are unique');
  for (const e of TEACHINGS) {
    assert.ok(e.topics.length && e.topics.every((t) => VALID.includes(t)), `${e.id}: topics ${e.topics}`);
    for (const k of ['Source:', 'Story:', 'Teaching:', 'Use for:', 'Careful:']) assert.ok(e.text.includes(k), `${e.id} lacks ${k}`);
    assert.ok(!/\b\d{1,2}\.\d{1,3}(\.\d+)?\b/.test(e.text.replace(/\d+\. /g, '')), `${e.id}: looks like a verse number`);
    assert.ok(!/[—–]/.test(e.text), `${e.id}: no dashes`);
    for (const q of ((e.text.split('\nStory:')[1] || '').split('\nUse for:')[0]).match(/"[^"]+"/g) || []) assert.ok(q.split(/\s+/).length <= 5, `${e.id}: a long quotation ${q}; paraphrase instead (short names like "Who am I?" are fine)`);
  }
  for (const id of FALLBACK_IDS) assert.ok(TEACHINGS.some((e) => e.id === id), `fallback ${id} exists`);
  for (const t of Object.keys(TOPIC_WORDS)) assert.ok(VALID.includes(t));
});

test('the right entries are picked in English, Hinglish, Hindi, Kannada and Tamil', () => {
  const ids = (m) => pickTeachings([m]).map((e) => e.id);
  assert.ok(ids('My brother cheated me out of my land and I wanted to hit him').includes('poison-in-the-throat'));
  assert.ok(ids('yaar mera breakup ho gaya, bahut akela hoon').includes('sati-and-the-wandering'));
  assert.ok(ids('ನನ್ನ ಅಪ್ಪ ತೀರಿಕೊಂಡರು, ರಾತ್ರಿ ಒಂಟಿ ಅನಿಸುತ್ತದೆ').slice(0, 2).includes('sati-and-the-wandering'), 'a father\'s death is grief first, not a wedding story');
  assert.ok(ids('என் அம்மா எப்போதும் குறை சொல்றாங்க, கோபம் வருது').includes('poison-in-the-throat'));
  assert.ok(ids('मुझे बहुत डर लगता है, नींद नहीं आती, चिंता रहती है').includes('vijnana-bhairava-breath') || ids('मुझे बहुत डर लगता है, चिंता').includes('ganga-in-the-hair'));
  assert.ok(ids('My neighbour says Vishnu is greater than Shiva').includes('lingodbhava-endless-pillar'));
  assert.ok(!ids('I am angry at my brother').includes('markandeya-fear'));
  // Nothing recognisable: the steady fallbacks, never an empty list.
  assert.deepEqual(ids('hello'), FALLBACK_IDS);
  assert.ok(pickTeachings(['I am scared, my brother died, I am alone and so angry']).length <= 4);
  assert.deepEqual(topicsIn('the exam'), { failure: 1 }, 'Latin words match whole words only: "ex" does not match "exam"');
});

test('the reference block carries the entries and the instruction to stay inside them', () => {
  const b = referenceBlock(pickTeachings(['I feel so alone']));
  assert.match(b, /REFERENCE ENTRIES/); assert.match(b, /Careful:/); assert.match(b, /speak without a story/);
});
