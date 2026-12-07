// Field-level encryption for the most personal records (accounts and the People Vault).
// AES-256-GCM, key from the DATA_KEY environment variable. The database then holds only
// ciphertext for these records, so a leaked database, backup or admin console shows nothing readable.
//
// Rules that keep it safe:
// - The key lives in the environment, never in the database next to the data.
// - Each record is bound to its own place (the AAD), so ciphertext cannot be swapped between users.
// - Plaintext records written before encryption was switched on still read fine, and are sealed the
//   next time they are saved (or all at once from the Studio).
// - A record that cannot be decrypted throws: it is never treated as "not found", so a wrong key can
//   never lead to accounts being recreated over the top of real data.
import crypto from 'node:crypto';

const MIN_KEY = 24;
const keyOf = (s) => crypto.createHash('sha256').update(`astaara-data-v1:${s}`).digest();
const current = () => { const k = process.env.DATA_KEY || ''; return k.length >= MIN_KEY ? keyOf(k) : null; };
/** DATA_KEY_PREVIOUS (comma separated) lets you rotate the key: old records still open. */
const previous = () => String(process.env.DATA_KEY_PREVIOUS || '').split(',').map((s) => s.trim()).filter((s) => s.length >= MIN_KEY).map(keyOf);

export const encryptionOn = () => Boolean(current());
export const isSealed = (rec) => Boolean(rec && typeof rec === 'object' && typeof rec._enc === 'string');

/** Seals a record. Returns it unchanged (plaintext) when no key is configured. */
export function seal(obj, aad) {
  const key = current();
  if (!key || !obj) return obj;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(String(aad)));
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return { _enc: ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.') };
}

/** Opens a record, whether it is sealed or an older plaintext one. Throws if it cannot be decrypted. */
export function open(rec, aad) {
  if (!isSealed(rec)) return rec;
  const [v, iv, tag, ct] = rec._enc.split('.');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Stored record is damaged.');
  const keys = [current(), ...previous()].filter(Boolean);
  for (const key of keys) {
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
      d.setAAD(Buffer.from(String(aad)));
      d.setAuthTag(Buffer.from(tag, 'base64url'));
      return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8'));
    } catch { /* try the next key */ }
  }
  throw new Error('Stored data could not be decrypted: is DATA_KEY the one it was saved with?');
}
