// Interface translation for the language switcher. Each string is translated once per
// language and kept in the store, so every later visitor gets it instantly and for free.
import crypto from 'node:crypto';
import { cmd } from './kv.js';
import { translateStrings } from './ai.js';

export const UI_LANGS = ['hindi', 'kannada', 'tamil'];
export const MAX_BATCH = 40;
export const MAX_LEN = 600;
const keyOf = (text) => crypto.createHash('sha1').update(text).digest('base64url').slice(0, 20);

/**
 * Returns translations for `texts` in `lang`, the same length, null where none exists yet.
 * `translator` is injectable for tests.
 */
export async function translateUi(texts, lang, translator = translateStrings) {
  if (!UI_LANGS.includes(lang)) return texts.map(() => null);
  const hash = `tr:${lang}`;
  const keys = texts.map(keyOf);
  const out = await Promise.all(keys.map((k) => cmd('HGET', hash, k)));
  const missing = [...new Set(texts.filter((_, i) => !out[i]))];
  if (missing.length) {
    const fresh = await translator(missing, lang);
    const got = new Map(missing.map((t, i) => [t, fresh[i]]));
    await Promise.all(missing.filter((t) => got.get(t)).map((t) => cmd('HSET', hash, keyOf(t), got.get(t))));
    texts.forEach((t, i) => { if (!out[i]) out[i] = got.get(t) || null; });
  }
  return out.map((v) => v || null);
}

/** Cleans a request body into at most MAX_BATCH distinct, reasonably short strings. */
export function cleanBatch(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((t) => typeof t === 'string' && t.trim() && t.length <= MAX_LEN).slice(0, MAX_BATCH);
}
