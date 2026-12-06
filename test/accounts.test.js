import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

// A stand-in for Google's key list, serving our own test key.
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-kid', alg: 'RS256', use: 'sig' };
const server = http.createServer((_q, r) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ keys: [jwk] })); });
await new Promise((ok) => server.listen(0, ok));
process.env.GOOGLE_JWKS_URL = `http://localhost:${server.address().port}`;
process.env.GOOGLE_CLIENT_ID = 'astaara-test.apps.googleusercontent.com';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'astaara-acct-'));
const accounts = await import('../lib/accounts.js');
const pay = await import('../lib/payments.js');
await pay.init();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(claims, key = privateKey, kid = 'test-kid') {
  const head = b64({ alg: 'RS256', kid, typ: 'JWT' });
  const body = b64({ iss: 'https://accounts.google.com', aud: process.env.GOOGLE_CLIENT_ID, sub: '1234567890', email: 'Ananya@Gmail.com', email_verified: true, name: 'Ananya Rao', exp: Math.floor(Date.now() / 1000) + 3600, ...claims });
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url');
  return `${head}.${body}.${sig}`;
}

test('Google sign-in: only genuine tokens for this app are accepted', async () => {
  const c = await accounts.verifyGoogleToken(token({}));
  assert.equal(c.sub, '1234567890');
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  await assert.rejects(() => accounts.verifyGoogleToken(token({}, other)), /signature/);
  await assert.rejects(() => accounts.verifyGoogleToken(token({ aud: 'someone-else' })), /different app/);
  await assert.rejects(() => accounts.verifyGoogleToken(token({ iss: 'evil.com' })), /Google/);
  await assert.rejects(() => accounts.verifyGoogleToken(token({ exp: Math.floor(Date.now() / 1000) - 3600 })), /expired/);
  await assert.rejects(() => accounts.verifyGoogleToken(token({ email_verified: false })), /verified/);
  await assert.rejects(() => accounts.verifyGoogleToken('not.a.token'));
});

test('accounts: users, sessions and profiles', async () => {
  const { user, isNew } = await accounts.upsertGoogleUser({ sub: '42', email: 'Meera@Gmail.com', name: 'Meera' });
  assert.ok(isNew); assert.equal(user.email, 'meera@gmail.com');
  assert.equal((await accounts.upsertGoogleUser({ sub: '42', email: 'meera@gmail.com' })).isNew, false);
  const s = accounts.issueSession(user.id);
  assert.equal(accounts.sessionUser(s), user.id);
  assert.equal(accounts.sessionUser(s.replace(/.$/, (ch) => (ch === 'a' ? 'b' : 'a'))), null);
  assert.equal(accounts.sessionUser(accounts.issueSession(user.id, -1)), null);
  const bad = accounts.cleanProfile({ name: 'Meera' });
  assert.ok(bad.error);
  const { profile } = accounts.cleanProfile({ name: 'Meera', gender: 'woman', persona: 'strategist', focus: ['career', 'nonsense'],
    birth: { date: '1995-06-01', time: '07:45', lat: 19.07, lon: 72.87, tz: 330 }, place: { lat: 12.97, lon: 77.59, tz: 330, name: 'Bengaluru' } });
  assert.equal(profile.persona, 'strategist'); assert.deepEqual(profile.focus, ['career']); assert.ok(profile.birth.timeKnown);
  server.close();
});
