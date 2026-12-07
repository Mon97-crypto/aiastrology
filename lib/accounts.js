// Accounts: "Sign in with Google", verified on our server, plus the profile we keep for each person.
//
// The browser gets a Google ID token (a JWT signed by Google). We check its RS256 signature
// against Google's published keys, its audience (our Client ID), issuer and expiry, and only
// then create a session. Users live in shared storage: hash "users", id → user JSON.
import crypto from 'node:crypto';
import { getJSON, setJSON } from './kv.js';
import { seal, open } from './protect.js';
import * as pay from './payments.js';

export const googleClientId = () => process.env.GOOGLE_CLIENT_ID || '';
export const loginEnabled = () => Boolean(googleClientId());
const JWKS_URL = process.env.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs'; // override only for tests
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const SESSION_DAYS = 60;

let jwks = { keys: [], fetchedAt: 0 };
async function googleKey(kid) {
  const fresh = Date.now() - jwks.fetchedAt < 3600e3;
  let jwk = jwks.keys.find((k) => k.kid === kid);
  if (!jwk || !fresh) {
    const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Could not fetch Google keys (${res.status})`);
    jwks = { keys: (await res.json()).keys || [], fetchedAt: Date.now() };
    jwk = jwks.keys.find((k) => k.kid === kid);
  }
  if (!jwk) throw new Error('Unknown Google signing key');
  return crypto.createPublicKey({ key: jwk, format: 'jwk' });
}

const b64json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

/** Verifies a Google ID token and returns its claims, or throws. */
export async function verifyGoogleToken(idToken, now = Date.now()) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('Malformed Google token');
  const header = b64json(parts[0]);
  const claims = b64json(parts[1]);
  if (header.alg !== 'RS256') throw new Error('Unexpected token algorithm');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), await googleKey(header.kid), Buffer.from(parts[2], 'base64url'));
  if (!ok) throw new Error('Bad Google signature');
  if (claims.aud !== googleClientId()) throw new Error('Token is for a different app');
  if (!ISSUERS.includes(claims.iss)) throw new Error('Token not issued by Google');
  if (!claims.exp || claims.exp * 1000 < now - 60e3) throw new Error('Google sign-in expired, please try again');
  if (!claims.sub || !claims.email || claims.email_verified === false) throw new Error('Google account email is not verified');
  return claims;
}

// ---------- sessions ----------
const sign = (body) => crypto.createHmac('sha256', pay.SECRET).update(`session:${body}`).digest('hex').slice(0, 40);
export function issueSession(userId, days = SESSION_DAYS) {
  const body = `${Date.now() + days * 86400e3}.${userId}`;
  return `${body}.${sign(body)}`;
}
/** The user id inside a valid, unexpired session token, else null. */
export function sessionUser(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [exp, uid, sig] = parts;
  const body = `${exp}.${uid}`;
  const expected = sign(body);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return Number(exp) > Date.now() ? uid : null;
}

// ---------- users ----------
// Accounts hold email, name and birth details, so they are stored encrypted (see lib/protect.js).
export const getUser = async (id) => (id ? open(await getJSON('users', id), `users:${id}`) : null);
export const saveUser = (user) => setJSON('users', user.id, seal({ ...user, updatedAt: Date.now() }, `users:${user.id}`));

/** Creates or refreshes the account for a verified Google login. */
export async function upsertGoogleUser(claims) {
  const id = `g_${claims.sub}`;
  const prev = await getUser(id);
  const user = {
    ...(prev || { id, createdAt: Date.now(), profile: null, persona: 'astaara' }),
    email: String(claims.email).toLowerCase(),
    googleName: String(claims.name || '').slice(0, 80),
    picture: String(claims.picture || '').slice(0, 300),
    lastLoginAt: Date.now(),
  };
  await saveUser(user);
  return { user, isNew: !prev };
}

export const PERSONAS = ['astaara', 'traditionalist', 'jungian', 'strategist'];
const FOCUS = ['love', 'career', 'money', 'health', 'family', 'growth', 'timing'];
const RELATIONSHIP = ['single', 'dating', 'in a relationship', 'married', 'separated', 'it\'s complicated'];
const WORK = ['student', 'employed', 'business owner', 'freelancer', 'homemaker', 'looking for work', 'retired', 'other'];
const GENDER = ['woman', 'man', 'non-binary', 'prefer not to say'];
const LANGS = ['english', 'hinglish', 'hindi', 'kannada', 'tamil'];
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

/** Validates the profile the onboarding screens send. Returns { profile } or { error }. */
export function cleanProfile(p = {}) {
  const name = String(p.name || '').trim().slice(0, 40);
  if (!name) return { error: 'Tell us your first name.' };
  const date = String(p.birth?.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Add your date of birth.' };
  const timeKnown = p.birth?.timeKnown !== false && /^\d{2}:\d{2}$/.test(p.birth?.time || '');
  const lat = num(p.birth?.lat, -66, 66); const lon = num(p.birth?.lon, -180, 180); const tz = num(p.birth?.tz, -720, 840);
  const plat = num(p.place?.lat, -66, 66); const plon = num(p.place?.lon, -180, 180); const ptz = num(p.place?.tz, -720, 840);
  if (lat === null || lon === null || tz === null || plat === null || plon === null || ptz === null) return { error: 'Choose your birth place and where you live.' };
  return {
    profile: {
      mode: 'birth', name,
      gender: GENDER.includes(p.gender) ? p.gender : 'prefer not to say',
      lang: LANGS.includes(p.lang) ? p.lang : 'english',
      birth: { date, time: timeKnown ? p.birth.time : '12:00', timeKnown, lat, lon, tz, cityIndex: num(p.birth?.cityIndex, 0, 500), cityName: String(p.birth?.cityName || '').slice(0, 60) },
      place: { lat: plat, lon: plon, tz: ptz, name: String(p.place?.name || '').slice(0, 60), cityIndex: num(p.place?.cityIndex, 0, 500) },
      relationship: RELATIONSHIP.includes(p.relationship) ? p.relationship : null,
      work: WORK.includes(p.work) ? p.work : null,
      focus: (Array.isArray(p.focus) ? p.focus : []).filter((f) => FOCUS.includes(f)).slice(0, 4),
      persona: PERSONAS.includes(p.persona) ? p.persona : 'astaara',
    },
  };
}

/** What the phone may see about its own account. */
// ---- TEMPORARY: guest access (no Google, everything unlocked) ----
// On unless GUEST_ACCESS=off. Guests keep Pro only while this is on, so switching it off
// immediately re-locks them. Remove this block, the /api/auth/guest route and the guest
// button in public/app.js to delete the feature.
export const guestEnabled = () => process.env.GUEST_ACCESS !== 'off';
export async function createGuestUser() {
  const id = `guest_${crypto.randomBytes(9).toString('base64url')}`;
  const user = { id, guest: true, createdAt: Date.now(), lastLoginAt: Date.now(), email: '', googleName: 'Guest', picture: '', profile: null, persona: 'astaara' };
  await saveUser(user);
  return user;
}

export const publicUser = (u) => u && ({
  id: u.id, guest: Boolean(u.guest), email: u.email, googleName: u.googleName, picture: u.picture,
  profile: u.profile, persona: u.profile?.persona || u.persona || 'astaara', passUntil: u.passUntil && pay.passActive(u.passUntil) ? (pay.isLifetimePass(u.passUntil) ? pay.LIFETIME_UNTIL : u.passUntil) : null,
});
