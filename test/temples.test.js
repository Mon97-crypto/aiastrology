import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const temples = JSON.parse(fs.readFileSync('public/data/shiva-temples.json', 'utf8'));

test('the temple list is complete: twelve Jyotirlingas numbered once each, and well-formed entries', () => {
  assert.equal(new Set(temples.map((t) => t.id)).size, temples.length, 'ids are unique');
  const jy = temples.filter((t) => t.group === 'Jyotirlinga');
  assert.deepEqual(jy.map((t) => t.number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.ok(temples.length >= 18);
  for (const t of temples) {
    for (const k of ['id', 'name', 'place', 'state', 'region', 'group', 'art', 'blurb']) assert.ok(t[k] && String(t[k]).length, `${t.id} lacks ${k}`);
    assert.match(t.id, /^[a-z][a-z0-9-]*$/, 'ids are safe file names for photos');
    assert.ok(['north', 'south', 'east', 'west', 'central'].includes(t.region), `${t.id} region`);
    assert.ok(['shikhara', 'gopuram', 'mountain', 'statue', 'island'].includes(t.art), `${t.id} art`);
    assert.ok(t.blurb.length > 60 && t.blurb.length < 330, `${t.id} blurb length`);
    assert.ok(!/[—–]/.test(JSON.stringify(t)), `${t.id}: no dashes`);
  }
  for (const id of ['kedarnath', 'kashi-vishwanath', 'somnath', 'rameshwaram', 'murudeshwar', 'brihadeeswarar']) assert.ok(temples.some((t) => t.id === id), id);
  // Jyotirlingas the tradition disputes say so.
  for (const id of ['vaidyanath', 'nageshwar']) assert.match(temples.find((t) => t.id === id).blurb, /also claim/);
});

test('Shiva\'s sanctum has its statue video, Om music, greetings and a Gods tab', () => {
  for (const f of ['public/video/shiva-eyes.mp4', 'public/video/shiva-eyes.webm', 'public/video/shiva-eyes-poster.webp', 'public/audio/shiva/om-drone.mp3', 'public/brand/shiva-bg.webp', 'public/audio/shiva/greeting-english.mp3', 'public/audio/shiva/greeting-hindi.mp3', 'public/audio/shiva/greeting-kannada.mp3', 'public/audio/shiva/greeting-tamil.mp3']) {
    assert.ok(fs.existsSync(f) && fs.statSync(f).size > 5000, f);
  }
  const html = fs.readFileSync('public/index.html', 'utf8');
  assert.match(html, /data-tab="gods"/); assert.doesNotMatch(html, /data-tab="shiva"/);
  for (const v of ['gods', 'shiva', 'shivatalk', 'shivaindia', 'mulank']) assert.match(html, new RegExp(`id="view-${v}"`));
});
