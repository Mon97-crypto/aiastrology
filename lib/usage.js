// AI usage and revenue meters for the Studio: what each feature spends, and what your members' payments earn,
// so the AI bill can be held to a share of revenue (AI_BUDGET_PCT, default 10%).
//
//   ai:<IST day>   hash   "<feature>|<model>|calls" / "|in" / "|out"  → counts and tokens
//   rev:<YYYY-MM>  hash   "<product>" → paise collected that month (counted once per order)
//   rev:done       hash   orderId → 1 (so an order is never counted twice)
import { cmd, toObject } from './kv.js';

/** USD per million tokens (input, output), from the current price list. Unknown models are priced like the top model. */
export const PRICES = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20] };
export const usdInr = () => Number(process.env.USD_INR) || 88;
export const gstPercent = () => (process.env.GST_PERCENT === undefined || process.env.GST_PERCENT === '' ? 18 : Number(process.env.GST_PERCENT) || 0);
export const budgetPct = () => Number(process.env.AI_BUDGET_PCT) || 10;
export const FEATURES = { daily: 'Daily reading', ask: 'Ask Astaara', shiva: 'Shiva chat', dailyref: 'Daily horoscope check (web)', gossip: 'Gossip (Amaayra, retired)', people: 'People Vault', timing: 'Timing briefs', reunite: 'Reunion readings', match: 'Match readings', chatread: 'Chat Reader', translate: 'Language translation', other: 'Other' };

const istDay = (t = Date.now()) => new Date(t + 330 * 60000).toISOString().slice(0, 10);
const istMonth = (t = Date.now()) => istDay(t).slice(0, 7);
/** Prompt caching: a cached read costs a tenth of normal input, a cache write 1.25 times. */
export const WEB_SEARCH_USD = 0.01; // per search
export const costInr = (model, inTokens, outTokens, cacheRead = 0, cacheWrite = 0, webSearches = 0) => {
  const [pi, po] = PRICES[model] || PRICES['claude-opus-5-5'];
  return ((inTokens * pi + outTokens * po + cacheRead * pi * 0.1 + cacheWrite * pi * 1.25) / 1e6 + webSearches * WEB_SEARCH_USD) * usdInr();
};

/** Counts one AI call. Never throws: metering must not break a customer's answer. */
export async function record(feature, model, usage) {
  try {
    const key = `ai:${istDay()}`; const f = `${feature || 'other'}|${model}`;
    await Promise.all([
      cmd('HINCRBY', key, `${f}|calls`, 1),
      cmd('HINCRBY', key, `${f}|in`, Number(usage?.input_tokens) || 0),
      cmd('HINCRBY', key, `${f}|out`, Number(usage?.output_tokens) || 0),
      ...(Number(usage?.cache_read_input_tokens) ? [cmd('HINCRBY', key, `${f}|cr`, Number(usage.cache_read_input_tokens))] : []),
      ...(Number(usage?.cache_creation_input_tokens) ? [cmd('HINCRBY', key, `${f}|cw`, Number(usage.cache_creation_input_tokens))] : []),
      ...(Number(usage?.server_tool_use?.web_search_requests) ? [cmd('HINCRBY', key, `${f}|ws`, Number(usage.server_tool_use.web_search_requests))] : []),
    ]);
  } catch (err) { console.error('usage meter:', err.message); }
}

/** Counts a payment once, in the month it was collected. */
export async function recordRevenue(orderId, product, paise) {
  try {
    if (Number(await cmd('HSETNX', 'rev:done', String(orderId), '1')) !== 1) return;
    await cmd('HINCRBY', `rev:${istMonth()}`, String(product), Math.round(Number(paise) || 0));
  } catch (err) { console.error('revenue meter:', err.message); }
}

const rows = (flat) => Object.entries(toObject(flat)).map(([k, v]) => [k, Number(v) || 0]);

/** The last `days` days of AI usage, by day and by feature. */
export async function aiUsage(days = 30, now = Date.now()) {
  const list = [];
  for (let i = 0; i < days; i++) list.push(istDay(now - i * 86400000));
  const out = [];
  for (const date of list) {
    const byFeature = {};
    for (const [field, n] of rows(await cmd('HGETALL', `ai:${date}`))) {
      const [feature, model, kind] = field.split('|');
      const x = (byFeature[feature] ||= { calls: 0, inTokens: 0, outTokens: 0, inr: 0, models: {} });
      const m = (x.models[model] ||= { calls: 0, inTokens: 0, outTokens: 0, cacheRead: 0, cacheWrite: 0, searches: 0 });
      if (kind === 'calls') { x.calls += n; m.calls += n; } else if (kind === 'ws') { m.searches += n; } else if (kind === 'cr') { m.cacheRead += n; } else if (kind === 'cw') { m.cacheWrite += n; } else if (kind === 'in') { x.inTokens += n; m.inTokens += n; } else if (kind === 'out') { x.outTokens += n; m.outTokens += n; }
    }
    for (const x of Object.values(byFeature)) x.inr = Object.entries(x.models).reduce((s, [model, m]) => s + costInr(model, m.inTokens, m.outTokens, m.cacheRead, m.cacheWrite, m.searches), 0);
    out.push({ date, byFeature, inr: Object.values(byFeature).reduce((s, x) => s + x.inr, 0) });
  }
  return out.reverse();
}

/** Money collected per month, for the last `months` months, as { 'YYYY-MM': { product: paise } }. */
export async function revenueMonths(months = 60, now = Date.now()) {
  const res = {};
  const d = new Date(now + 330 * 60000);
  for (let i = 0; i < months; i++) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    const o = Object.fromEntries(rows(await cmd('HGETALL', `rev:${m}`)));
    if (Object.keys(o).length) res[m] = o;
  }
  return res;
}

/**
 * What this month's payments are worth, spread the way the service is delivered: a 3-year Pass over 36 months,
 * Lifetime over 60 months (a planning assumption), top-ups in the month they are bought. Money in paise, before GST.
 */
export function recognisedThisMonth(revenue, now = Date.now()) {
  const d = new Date(now + 330 * 60000);
  let paise = 0;
  for (const [m, products] of Object.entries(revenue)) {
    const [y, mo] = m.split('-').map(Number);
    const age = (d.getUTCFullYear() - y) * 12 + (d.getUTCMonth() + 1 - mo);
    for (const [product, p] of Object.entries(products)) {
      if (product === 'pass') { if (age < 36) paise += p / 36; }
      else if (product === 'lifetime') { if (age < 60) paise += p / 60; }
      else if (age === 0) paise += p; // question packs and Gossip texts are used up soon after they are bought
    }
  }
  return paise;
}

/** Everything the Studio panel shows. */
export async function usageReport(now = Date.now()) {
  const days = await aiUsage(30, now);
  const month = istMonth(now);
  const features = {};
  for (const day of days) for (const [f, x] of Object.entries(day.byFeature)) {
    const t = (features[f] ||= { feature: f, label: FEATURES[f] || f, calls: 0, inTokens: 0, outTokens: 0, inr: 0 });
    t.calls += x.calls; t.inTokens += x.inTokens; t.outTokens += x.outTokens; t.inr += x.inr;
  }
  const sum = (list) => list.reduce((s, d) => s + d.inr, 0);
  const revenue = await revenueMonths(60, now);
  const gst = gstPercent();
  const recognisedGross = recognisedThisMonth(revenue, now) / 100;
  const recognisedNet = recognisedGross / (1 + gst / 100);
  const monthDays = days.filter((d) => d.date.startsWith(month));
  const spent = sum(monthDays);
  const dom = Number(istDay(now).slice(8, 10));
  const dim = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const budget = (budgetPct() / 100) * recognisedNet;
  const projected = dom ? (spent / dom) * dim : 0;
  const collected = Object.values(revenue).reduce((s, p) => s + Object.values(p).reduce((a, b) => a + b, 0), 0) / 100;
  return {
    usdInr: usdInr(), gstPercent: gst, today: days.at(-1)?.inr || 0, last7: sum(days.slice(-7)), last30: sum(days), month: spent,
    days: days.slice(-14).map((d) => ({ date: d.date, inr: d.inr })),
    features: Object.values(features).sort((a, b) => b.inr - a.inr).map((t) => ({ ...t, perCall: t.calls ? t.inr / t.calls : 0, share: sum(days) ? t.inr / sum(days) : 0 })),
    revenue: { collected, recognisedGross, recognisedNet },
    budget: { pct: budgetPct(), monthlyInr: budget, spent, projected, usedPct: budget ? (spent / budget) * 100 : null, projectedPct: budget ? (projected / budget) * 100 : null, aiShareOfRevenue: recognisedNet ? (projected / recognisedNet) * 100 : null },
  };
}
