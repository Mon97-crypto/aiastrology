// Question packs for Ask Astaara: "5 questions for ₹109".
// Credits live in a wallet in shared storage (hash "ask:credits", walletId → remaining).
// The phone keeps a signed wallet token; the same wallet can be restored on another phone
// with the email + UPI reference (UTR) used to buy it.
import crypto from 'node:crypto';
import { cmd } from './kv.js';
import * as pay from './payments.js';

export const PACK_PRICE_PAISE = Number(process.env.ASK_PACK_PRICE_PAISE) || 10900;
export const PACK_SIZE = Number(process.env.ASK_PACK_SIZE) || 5; // for people without the Pass
export const PRO_PACK_SIZE = Number(process.env.ASK_PRO_PACK_SIZE) || 20; // for Pass members, same price
export const ASK_MONTHLY = Number(process.env.ASK_MONTHLY) || 20; // Pass (3 years): included questions each month
export const ASK_MONTHLY_LIFETIME = Number(process.env.ASK_MONTHLY_LIFETIME) || 200; // Lifetime
export const GOSSIP_MONTHLY = Number(process.env.GOSSIP_MONTHLY) || 500; // Pass (3 years): Gossip texts each month
export const GOSSIP_DAILY_LIFETIME = Number(process.env.GOSSIP_DAILY_LIFETIME) || 500; // Lifetime: Gossip texts each day
/** Gossip text packs for Pass members. They never expire. */
export const GOSSIP_PACKS = [{ id: 'gossip100', texts: 100, paise: 10900 }, { id: 'gossip200', texts: 200, paise: 20900 }, { id: 'gossip400', texts: 400, paise: 30900 }];
export const FREE_QUESTIONS = Number(process.env.FREE_QUESTIONS ?? 1); // per phone, ever

const sig = (id) => crypto.createHmac('sha256', pay.SECRET).update(`wallet:${id}`).digest('hex').slice(0, 32);
export const newWalletId = () => crypto.randomBytes(9).toString('base64url');
export const walletToken = (id) => `${id}.${sig(id)}`;

/** The wallet id inside a valid token, else null. */
export function walletFrom(token) {
  const [id, s] = String(token || '').split('.');
  if (!id || !s || s.length !== 32) return null;
  return crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sig(id))) ? id : null;
}

export const balance = async (id) => (id ? Number(await cmd('HGET', 'ask:credits', id)) || 0 : 0);

/** Adds a pack to a wallet exactly once per paid order. Returns the new balance. */
export async function creditOrder(walletId, orderId, n = PACK_SIZE) {
  if (Number(await cmd('HSETNX', 'ask:credited', orderId, walletId)) !== 1) return balance(walletId);
  return Number(await cmd('HINCRBY', 'ask:credits', walletId, n));
}

/** Takes one question from a wallet. Returns the remaining balance, or null if it was empty. */
export async function spend(walletId) {
  const left = Number(await cmd('HINCRBY', 'ask:credits', walletId, -1));
  if (left < 0) { await cmd('HINCRBY', 'ask:credits', walletId, 1); return null; }
  return left;
}
export const refund = (walletId) => cmd('HINCRBY', 'ask:credits', walletId, 1);

/** Marks this phone's free question as used. Returns true if it was still available. */
export async function takeFree(deviceId) {
  if (FREE_QUESTIONS < 1 || !/^[a-z0-9]{12,40}$/.test(String(deviceId))) return false;
  const used = Number(await cmd('HINCRBY', 'ask:free', deviceId, 1));
  if (used > FREE_QUESTIONS) { await cmd('HINCRBY', 'ask:free', deviceId, -1); return false; }
  return true;
}
export const giveBackFree = (deviceId) => cmd('HINCRBY', 'ask:free', deviceId, -1);
export async function freeLeft(deviceId) {
  if (!/^[a-z0-9]{12,40}$/.test(String(deviceId))) return 0;
  return Math.max(0, FREE_QUESTIONS - (Number(await cmd('HGET', 'ask:free', deviceId)) || 0));
}
