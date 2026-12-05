import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyWebhook, signPayload } from '../lib/uropay.js';

const SECRET = 'test-secret';
const sign = (ordered) => crypto.createHmac('sha256', crypto.createHash('sha512').update(SECRET).digest('hex')).update(JSON.stringify(ordered)).digest('hex');

test('UroPay webhook signatures follow the documented key orders', () => {
  // Order status changed (fixed key order)
  const changed = { event: 'order.status.changed', uroPayOrderId: 'india-bharat-united', merchantOrderId: 'AST1', orderStatus: 'COMPLETED', submittedUTR: '430686551035', environment: 'LIVE' };
  const shuffled = { environment: 'LIVE', orderStatus: 'COMPLETED', merchantOrderId: 'AST1', event: 'order.status.changed', submittedUTR: '430686551035', uroPayOrderId: 'india-bharat-united' };
  assert.ok(verifyWebhook(shuffled, sign(changed), SECRET), 'key order is rebuilt, not taken from the body');
  assert.equal(signPayload(changed, SECRET), sign(changed));
  // SMS payload: event, then the rest alphabetically, then the fixed tail
  const sms = { event: 'companion.sms.data', amount: '599.00', from: 'Ana', referenceNumber: '430686551035', vpa: 'ana@upi', uroPayOrderId: 'india-bharat-united', merchantOrderId: 'AST1', detectedAt: '2026-12-05T10:30:00.000Z', environment: 'LIVE' };
  assert.ok(verifyWebhook({ ...sms }, sign(sms), SECRET));
  // UTR submitted: the documented 11-key order
  const utr = { event: 'order.status.utrsubmitted', uroPayOrderId: 'x', merchantOrderId: 'AST1', orderStatus: 'UTR_SUBMITTED', submittedUTR: '421234567890', amount: 59900, customerName: 'Ana', customerEmail: 'a@b.co', customerVPA: null, environment: 'LIVE', utrSubmittedAt: '2026-12-05T10:30:00.000Z' };
  assert.ok(verifyWebhook(utr, sign(utr), SECRET));
  // Tampering or a wrong secret fails
  assert.ok(!verifyWebhook({ ...changed, orderStatus: 'COMPLETED', submittedUTR: '000000000000' }, sign(changed), SECRET));
  assert.ok(!verifyWebhook(changed, sign(changed), 'other-secret'));
  assert.ok(!verifyWebhook(changed, undefined, SECRET));
});
