// First-party, privacy-friendly analytics. No cookies, no IPs, no third parties: each device
// has a random anonymous ID. Everything is an atomic counter in shared storage, so it stays
// correct when many server instances (Vercel) record events at the same time.
//
//   an:d:<day>         hash  ev:<event>  ev:<event>.<label>  u:<key> (unique devices)  nu (new)  src:<source>
//   an:u:<day>:<key>   set   device IDs seen for that key that day (expires after 3 days)
//   an:first           hash  device → "<first day>|<source>"
//   an:c:<day>         hash  cohort of devices first seen that day: n, d1, d7, d30
import { cmd, pipe, toObject } from './kv.js';

const TZ = Number(process.env.ANALYTICS_TZ ?? 330); // day boundaries in IST by default

export const EVENTS = [
  'app_open', 'onboard_done', 'tarot_flip', 'share', 'paywall_open', 'pay_success',
  'notes_on', 'notes_off', 'install_click', 'ask', 'kundli_view',
  'match_view', 'match_done', 'match_share', 'match_invite_open', 'install_sheet', 'streak_saved',
  'reunite_view', 'reunite_free', 'reunite_reading',
  'login', 'persona', 'mood',
  'timing_view', 'timing_brief',
  'people_view', 'people_add', 'people_snapshot', 'people_ask', 'people_limit',
  'report_download',
  'secret_view', 'secret_unlock_click', 'secret_start', 'secret_session', 'secret_day21',
  'premium_chart_view', 'premium_unlock_click', 'year_view', 'year_sign', 'year_unlock_click',
  'lang', 'chatread_view', 'chatread_unlock_click', 'chatread_done', 'gossip_view', 'gossip_unlock_click', 'gossip_msg',
];
const AID_RE = /^[a-z0-9]{12,40}$/;
const LABEL_RE = /^[a-z0-9_.-]{1,24}$/;

export const dayOf = (now = new Date()) => new Date(now.getTime() + TZ * 60000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const addDays = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);

/** Record one event. Resolves false for anything malformed (silently ignored by the API). */
export async function track(aid, event, { k, source } = {}, now = new Date()) {
  if (!AID_RE.test(String(aid)) || !EVENTS.includes(event)) return false;
  const date = dayOf(now);
  const label = LABEL_RE.test(String(k ?? '')) ? k : null;
  const src = LABEL_RE.test(String(source ?? '')) ? source : 'direct';
  const keys = ['_active', event, ...(label ? [`${event}.${label}`] : [])];
  const day = `an:d:${date}`;

  const first = await pipe([
    ['HSETNX', 'an:first', aid, `${date}|${src}`],
    ['HGET', 'an:first', aid],
    ['HINCRBY', day, `ev:${event}`, 1],
    ...(label ? [['HINCRBY', day, `ev:${event}.${label}`, 1]] : []),
    ...keys.flatMap((key) => [['SADD', `an:u:${date}:${key}`, aid], ['EXPIRE', `an:u:${date}:${key}`, 3 * 86400]]),
  ]);
  const isNew = Number(first[0]) === 1;
  const firstDay = String(first[1] || date).split('|')[0];
  const added = keys.map((_, i) => Number(first[(label ? 4 : 3) + i * 2]) === 1);

  const second = [];
  keys.forEach((key, i) => { if (added[i]) second.push(['HINCRBY', day, `u:${key}`, 1]); });
  if (isNew) second.push(['HINCRBY', day, 'nu', 1], ['HINCRBY', day, `src:${src}`, 1], ['HINCRBY', `an:c:${date}`, 'n', 1]);
  const off = daysBetween(firstDay, date);
  if (added[0] && [1, 7, 30].includes(off)) second.push(['HINCRBY', `an:c:${firstDay}`, `d${off}`, 1]);
  await pipe(second);
  return true;
}

// ---- Guests (server-side, so it counts every guest whatever their browser blocks) ----
//   an:guests          hash  total (guest accounts ever created)
//   an:d:<day>         hash  guest_new
//   an:g:<day>         set   guest ids active that day (expires after 40 days)
//   an:gseen           hash  guest id → last seen (ms), for "online now"
const guestSeenHere = new Set(); // per server instance: skip repeat writes for the same guest and day
const lastSeenWrite = new Map(); // per server instance: guest id → when we last wrote their timestamp
export const ONLINE_MINUTES = 10;
export async function guestSeen(id, isNew = false, now = new Date()) {
  const date = dayOf(now);
  const key = `${date}:${id}`;
  // "online now": a fresh timestamp at most once a minute per guest
  if (isNew || now.getTime() - (lastSeenWrite.get(id) || 0) > 60000) {
    if (lastSeenWrite.size > 20000) lastSeenWrite.clear();
    lastSeenWrite.set(id, now.getTime());
    await cmd('HSET', 'an:gseen', id, String(now.getTime()));
  }
  if (!isNew && guestSeenHere.has(key)) return;
  if (guestSeenHere.size > 20000) guestSeenHere.clear();
  guestSeenHere.add(key);
  await pipe([
    ['SADD', `an:g:${date}`, id], ['EXPIRE', `an:g:${date}`, 40 * 86400],
    ...(isNew ? [['HINCRBY', 'an:guests', 'total', 1], ['HINCRBY', `an:d:${date}`, 'guest_new', 1]] : []),
  ]);
}

/** Guests seen in the last ONLINE_MINUTES. Also forgets guests not seen for a day. */
export async function guestsOnline(now = new Date()) {
  const seen = toObject(await cmd('HGETALL', 'an:gseen'));
  const t = now.getTime(); let online = 0; const stale = [];
  for (const [id, ms] of Object.entries(seen)) {
    const age = t - Number(ms);
    if (age <= ONLINE_MINUTES * 60000) online++;
    else if (age > 86400000) stale.push(id);
  }
  if (stale.length) await pipe(stale.slice(0, 500).map((id) => ['HDEL', 'an:gseen', id]));
  return { online, minutes: ONLINE_MINUTES };
}

/** Guest numbers for the Studio. `cap` is the per-guest question limit. */
export async function guestReport(cap, now = new Date()) {
  const today = dayOf(now);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const res = await pipe([
    ['HGET', 'an:guests', 'total'],
    ['HGETALL', 'guest:asks'],
    ...days.flatMap((d) => [['SCARD', `an:g:${d}`], ['HGET', `an:d:${d}`, 'guest_new']]),
  ]);
  const asks = Object.values(toObject(res[1])).map(Number).filter((n) => n > 0);
  const series = days.map((date, i) => ({ date, active: Number(res[2 + i * 2]) || 0, new: Number(res[3 + i * 2]) || 0 }));
  const sum = (xs, k) => xs.reduce((s, x) => s + x[k], 0);
  return {
    ...(await guestsOnline(now)),
    total: Number(res[0]) || 0,
    newToday: series[13].new, new7: sum(series.slice(-7), 'new'),
    activeToday: series[13].active,
    asked: asks.length, questions: asks.reduce((s, n) => s + n, 0), hitCap: asks.filter((n) => n >= cap).length, cap,
    series,
  };
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** Everything the Studio dashboard needs, computed from the counters. */
export async function report(now = new Date()) {
  const today = dayOf(now);
  const d30 = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const d7 = d30.slice(-7);
  const c45 = Array.from({ length: 45 }, (_, i) => addDays(today, -i - 1));
  const res = await pipe([...d30.map((d) => ['HGETALL', `an:d:${d}`]), ...c45.map((d) => ['HGETALL', `an:c:${d}`])]);
  const days = Object.fromEntries(d30.map((d, i) => [d, toObject(res[i])]));
  const n = (d, f) => Number(days[d]?.[f]) || 0;
  const u7 = (key) => d7.reduce((s, d) => s + n(d, `u:${key}`), 0);

  const series = d30.map((date) => ({ date, active: n(date, 'u:_active'), newUsers: n(date, 'nu'), paid: n(date, 'ev:pay_success') }));

  const cohorts = c45.map((date, i) => ({ date, c: toObject(res[30 + i]) })).filter(({ c }) => Number(c.n) > 0).map(({ date, c }) => {
    const age = daysBetween(date, today); const size = Number(c.n);
    return { date, users: size, d1: age >= 1 ? pct(Number(c.d1) || 0, size) : null, d7: age >= 7 ? pct(Number(c.d7) || 0, size) : null, d30: age >= 30 ? pct(Number(c.d30) || 0, size) : null };
  });
  const avg = (key) => {
    const rows = cohorts.filter((c) => c[key] !== null && c.users >= 5);
    const users = rows.reduce((s, c) => s + c.users, 0);
    return users ? Math.round((rows.reduce((s, c) => s + c[key] * c.users, 0) / users) * 10) / 10 : null;
  };

  const sources = {}; const events = {};
  for (const d of d30) for (const [f, v] of Object.entries(days[d])) if (f.startsWith('src:')) sources[f.slice(4)] = (sources[f.slice(4)] || 0) + Number(v);
  for (const d of d7) for (const [f, v] of Object.entries(days[d])) if (f.startsWith('ev:')) events[f.slice(3)] = (events[f.slice(3)] || 0) + Number(v);

  return {
    today,
    kpis: {
      activeToday: n(today, 'u:_active'), newToday: n(today, 'nu'),
      new30: d30.reduce((s, d) => s + n(d, 'nu'), 0), paid30: d30.reduce((s, d) => s + n(d, 'ev:pay_success'), 0),
      retention: { d1: avg('d1'), d7: avg('d7'), d30: avg('d30') },
    },
    series,
    funnel: [
      { step: 'Opened the app', users: u7('app_open') },
      { step: 'Set up their stars', users: u7('onboard_done') },
      { step: 'Flipped the tarot', users: u7('tarot_flip') },
      { step: 'Saw the Astaara Pass', users: u7('paywall_open') },
      { step: 'Bought the pass', users: u7('pay_success') },
    ],
    install: {
      browserOpens: u7('app_open.browser'), sawSheet: u7('install_sheet'), tapped: u7('install_click'),
      installedOpens: u7('app_open.installed'), inApp: u7('install_sheet.inapp'),
    },
    notes: { installedOpens: u7('app_open.installed'), turnedOn: u7('notes_on'), rate: pct(u7('notes_on'), u7('app_open.installed')) },
    match: { done: u7('match_done'), shared: u7('match_share'), invitesOpened: u7('match_invite_open') },
    sources: Object.entries(sources).sort((a, b) => b[1] - a[1]).slice(0, 12),
    events: Object.entries(events).sort((a, b) => b[1] - a[1]).slice(0, 30),
    cohorts: cohorts.slice(0, 21),
  };
}
