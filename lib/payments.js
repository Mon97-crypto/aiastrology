// Astaara Pass: a one-time ₹599 payment via Razorpay (UPI, cards, netbanking, wallets) that
// unlocks everything for 30 days. No auto-debit. The pass is a signed token kept on the
// device; it can be restored on a new device with the email + Razorpay payment ID.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR } from './store.js';

export const PRICE_PAISE = Number(process.env.PASS_PRICE_PAISE) || 59900;
export const PASS_DAYS = Number(process.env.PASS_DAYS) || 30;
const KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

/** Paywall is live only when Razorpay is configured (and not explicitly switched off). */
export const paywallEnabled = () => Boolean(KEY_ID && KEY_SECRET) && process.env.PAYWALL !== 'off';
export const publicKeyId = () => KEY_ID;

// ---- server secret: env, or generated once and kept on the data disk so tokens survive restarts ----
const SECRET_FILE = path.join(DATA_DIR, '.secret');
export const SECRET = process.env.SESSION_SECRET || (() => {
  try { return fs.readFileSync(SECRET_FILE, 'utf8').trim(); } catch {
    const s = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 });
    return s;
  }
})();

const hmac = (msg, key = SECRET) => crypto.createHmac('sha256', key).update(msg).digest('hex');
const safeEqual = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length
  && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// ---- pass records ----
const FILE = path.join(DATA_DIR, 'passes.json');
let passes = [];
try { passes = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { passes = []; }
function persist() { fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(passes, null, 2)); fs.renameSync(`${FILE}.tmp`, FILE); }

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

export function recordPass({ orderId, paymentId, email, contact }) {
  const existing = passes.find((p) => p.paymentId === paymentId);
  if (existing) return existing;
  // Extend from an existing active pass for the same email, so renewing early never loses days.
  const active = email && passes.filter((p) => p.email === email && p.expiresAt > Date.now()).sort((a, b) => b.expiresAt - a.expiresAt)[0];
  const start = active ? active.expiresAt : Date.now();
  const pass = {
    id: crypto.randomUUID().slice(0, 12), orderId, paymentId,
    email: String(email || '').trim().toLowerCase().slice(0, 120) || null,
    contact: String(contact || '').trim().slice(0, 20) || null,
    amount: PRICE_PAISE, createdAt: Date.now(), expiresAt: start + PASS_DAYS * 86400000,
  };
  passes.push(pass);
  persist();
  return pass;
}

export function restorePass(email, paymentId) {
  const e = String(email || '').trim().toLowerCase();
  const p = passes.find((x) => x.paymentId === String(paymentId || '').trim() && x.email === e);
  return p && p.expiresAt > Date.now() ? p : null;
}

export const stats = () => ({ total: passes.length, active: passes.filter((p) => p.expiresAt > Date.now()).length });
