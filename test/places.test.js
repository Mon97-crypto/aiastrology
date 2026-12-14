import test from 'node:test';
import assert from 'node:assert/strict';
import { searchPlaces, fold } from '../lib/places.js';
import { cleanProfile } from '../lib/accounts.js';

test('small Indian towns and old or new spellings are found, with a timezone', () => {
  const sirsi = searchPlaces('sirsi');
  assert.equal(sirsi[0].label, 'Sirsi, Karnataka, India');
  assert.equal(sirsi[0].tz, 'Asia/Kolkata');
  assert.equal(searchPlaces('mysuru')[0].name, 'Mysore');
  assert.equal(searchPlaces('bangalore')[0].name, 'Bengaluru');
  assert.equal(searchPlaces('Dharwad')[0].name, 'Dharwad');
  assert.ok(searchPlaces('udupi').length > 0);
});

test('places abroad come with their own timezone, and nonsense gives nothing', () => {
  assert.equal(searchPlaces('london')[0].tz, 'Europe/London');
  assert.equal(searchPlaces('new york')[0].tz, 'America/New_York');
  assert.deepEqual(searchPlaces('zzzzqq'), []);
  assert.deepEqual(searchPlaces('a'), []);
  assert.equal(fold('Sūrat'), 'surat');
});

test('a profile keeps the timezone name and drops anything that is not one', () => {
  const base = { name: 'Asha', birth: { date: '1990-01-01', time: '10:00', lat: 12, lon: 77, tz: 330, tzName: 'Asia/Kolkata' }, place: { lat: 12, lon: 77, tz: 330, name: 'Bengaluru', tzName: 'Europe/London' } };
  const ok = cleanProfile(base).profile;
  assert.equal(ok.birth.tzName, 'Asia/Kolkata');
  assert.equal(ok.place.tzName, 'Europe/London');
  const bad = cleanProfile({ ...base, birth: { ...base.birth, tzName: '<script>x</script>' } }).profile;
  assert.equal(bad.birth.tzName, '');
});
