// Astaara Pass: a one-time ₹599 payment via Razorpay (UPI, cards, netbanking, wallets) that
// unlocks everything for 30 days. No auto-debit. The pass is a signed token kept on the
// device; it can be restored on a new device with the email + Razorpay payment ID.
import crypto from 'node:crypto';
import { cmd, getJSON, setJSON, sharedSecret } from './kv.js';

export const PRICE_PAISE = Number(process.env.PASS_PRICE_PAISE) || 59900;
export const PASS_DAYS = Number(process.env.PASS_DAYS) || 30;
const KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

/** Which checkout to use: UroPay (UPI straight to your bank) wins if configured, else Razorpay. */
export function provider() {
  if (process.env.UROPAY_API_KEY && process.env.UROPAY_SECRET) return 'uropay';
  if (KEY_ID && KEY_SECRET) return 'razorpay';
  return null;
}
/** Paywall is live only when a payment provider is configured (and not explicitly switched off). */
export const paywallEnabled = () => Boolean(provider()) && process.env.PAYWALL !== 'off';
export const publicKeyId = () => KEY_ID;

// ---- server secret: env var, else generated once and kept in shared storage, so every
// server instance (Vercel runs many) signs and checks tokens with the same key.
export let SECRET = process.env.SESSION_SECRET || '';
export async function init() {
  SECRET = await sharedSecret('session', process.env.SESSION_SECRET, () => crypto.randomBytes(32).toString('hex'));
  return SECRET;
}

const hmac = (msg, key = SECRET) => { if (!key) throw new Error('payments.init() has not run'); return crypto.createHmac('sha256', key).update(msg).digest('hex'); };
const safeEqual = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length
  && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// ---- pass records: hash "passes" (paymentId → pass), plus "pass:email" (email → latest paymentId) ----
export function issueToken(pass) {
  const body = `${pass.expiresAt}.${pass.id}`;
  return `${body}.${hmac(`pass:${body}`)}`;
}

/** Returns { id, expiresAt } for a valid, unexpired token, else null. */
export function verifyToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [exp, id, sig] = parts;
  if (!safeEqual(sig, hmac(`pass:${exp}.${id}`)) || Number(exp) < Date.now()) return null;
  return { id, expiresAt: Number(exp) };
}

// ---- Razorpay ----
export async function createOrder(note = {}) {
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64')}` },
    body: JSON.stringify({ amount: PRICE_PAISE, currency: 'INR', receipt: `tp_${Date.now()}`, notes: { product: 'Astaara Pass 30 days', ...note } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay order failed (${res.status})`);
  return data;
}

/** Razorpay Checkout signature: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(orderId, paymentId, signature, secret = KEY_SECRET) {
  return Boolean(secret) && safeEqual(signature, hmac(`${orderId}|${paymentId}`, secret));
}

export async function recordPass({ orderId, paymentId, email, contact }) {
  paymentId = String(paymentId || '').trim();
  const existing = await getJSON('passes', paymentId);
  if (existing) return existing;
  const mail = String(email || '').trim().toLowerCase().slice(0, 120) || null;
  // Extend from an existing active pass for the same email, so renewing early never loses days.
  const lastId = mail && await cmd('HGET', 'pass:email', mail);
  const active = lastId && await getJSON('passes', lastId);
  const start = active && active.expiresAt > Date.now() ? active.expiresAt : Date.now();
  const pass = {
    id: crypto.randomUUID().slice(0, 12), orderId, paymentId, email: mail,
    contact: String(contact || '').trim().slice(0, 20) || null,
    amount: PRICE_PAISE, createdAt: Date.now(), expiresAt: start + PASS_DAYS * 86400000,
  };
  await setJSON('passes', paymentId, pass);
  if (mail) await cmd('HSET', 'pass:email', mail, paymentId);
  return pass;
}

export async function restorePass(email, paymentId) {
  const e = String(email || '').trim().toLowerCase();
  const p = await getJSON('passes', String(paymentId || '').trim());
  return p && p.email === e && p.expiresAt > Date.now() ? p : null;
}

export const stats = async () => ({ total: Number(await cmd('HLEN', 'passes')) });
