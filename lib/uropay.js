// UroPay (https://www.uropay.me/docs): UPI payments straight into your own bank account.
// The customer pays from any UPI app (link or QR), then enters the 12-digit UPI reference
// (UTR). The UroPay companion app on your Android phone reads the bank's credit SMS and
// confirms the order (usually within 2 minutes); otherwise the order goes to manual review.
import crypto from 'node:crypto';

const API = process.env.UROPAY_API_URL || 'https://api.uropay.me'; // override only for tests
const KEY = () => process.env.UROPAY_API_KEY || '';
const SECRET = () => process.env.UROPAY_SECRET || '';

export const uropayEnabled = () => Boolean(KEY() && SECRET());
const hashedSecret = () => crypto.createHash('sha512').update(SECRET()).digest('hex');

async function call(method, path, body, { auth = true } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json', Accept: 'application/json', 'X-API-KEY': KEY(),
      ...(auth ? { Authorization: `Bearer ${hashedSecret()}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.status !== 'success') {
    const err = new Error(data?.message || `UroPay request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data.data;
}

/** Creates a UPI order. amountPaise: e.g. 59900 for ₹599. Returns { uroPayOrderId, upiString, qrCode, amountInRupees, orderStatus }. */
export function createOrder({ merchantOrderId, amountPaise, customerName, customerEmail, transactionNote }) {
  return call('POST', '/order/generate', { amount: amountPaise, merchantOrderId, customerName, customerEmail, transactionNote });
}

/** Sends the customer's UPI reference number (UTR); the order becomes UTR_SUBMITTED. */
export function submitUtr(uroPayOrderId, referenceNumber) {
  return call('PATCH', '/order/update', { uroPayOrderId, referenceNumber });
}

/** CREATED | UPDATED | UTR_SUBMITTED | REVIEW_REQUIRED | COMPLETED | FAILED | PENDING | CANCELLED */
export async function orderStatus(uroPayOrderId) {
  const d = await call('GET', `/order/status/${encodeURIComponent(uroPayOrderId)}`, null, { auth: false });
  return d.orderStatus;
}

// ---------- webhook signature (X-Uropay-Signature) ----------
// hex(HMAC-SHA256(key = sha512(secret) as hex, data = JSON of the payload with keys in a fixed order)).
const TAIL = ['uroPayOrderId', 'merchantOrderId', 'detectedAt', 'environment'];
function smsOrder(p) {
  const o = {};
  if ('event' in p) o.event = p.event;
  for (const k of Object.keys(p).filter((k) => k !== 'event' && !TAIL.includes(k)).sort((a, b) => a.localeCompare(b))) o[k] = p[k];
  for (const k of TAIL) o[k] = p[k] ?? null;
  return o;
}
const statusOrder = (p) => ({
  event: p.event, uroPayOrderId: p.uroPayOrderId, merchantOrderId: p.merchantOrderId,
  orderStatus: p.orderStatus, submittedUTR: p.submittedUTR ?? null, environment: p.environment,
});
const utrOrder = (p) => ({
  event: p.event, uroPayOrderId: p.uroPayOrderId, merchantOrderId: p.merchantOrderId, orderStatus: p.orderStatus,
  submittedUTR: p.submittedUTR ?? null, amount: p.amount, customerName: p.customerName, customerEmail: p.customerEmail,
  customerVPA: p.customerVPA ?? null, environment: p.environment, utrSubmittedAt: p.utrSubmittedAt ?? null,
});

export function signPayload(ordered, secret = SECRET()) {
  const key = crypto.createHash('sha512').update(secret).digest('hex');
  return crypto.createHmac('sha256', key).update(JSON.stringify(ordered)).digest('hex');
}

export function verifyWebhook(payload, signature, secret = SECRET()) {
  if (!secret || typeof signature !== 'string' || !payload || typeof payload !== 'object') return false;
  // The docs describe two key orders for UTR-submitted events; accept either.
  const candidates = payload.event === 'order.status.utrsubmitted' ? [utrOrder(payload), statusOrder(payload)]
    : 'orderStatus' in payload ? [statusOrder(payload)] : [smsOrder(payload)];
  return candidates.some((o) => {
    const expected = signPayload(o, secret);
    return expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  });
}
