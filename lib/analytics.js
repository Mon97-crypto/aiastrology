// First-party, privacy-friendly analytics. No cookies, no IPs, no third parties:
// each device has a random anonymous ID, and we keep only daily counters plus
// 30 days of activity per new device for retention (D1 / D7 / D30).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.js';

const FILE = path.join(DATA_DIR, 'analytics.json');
const TZ = Number(process.env.ANALYTICS_TZ ?? 330); // day boundaries in IST by default
const KEEP_DAYS = 120;

export const EVENTS = [
  'app_open', 'onboard_done', 'tarot_flip', 'share', 'paywall_open', 'pay_success',
  'notes_on', 'notes_off', 'install_click', 'sub_play', 'ask', 'kundli_view',
  'match_view', 'match_done', 'match_share', 'match_invite_open', 'install_sheet', 'streak_saved',
];
const AID_RE = /^[a-z0-9]{12,40}$/;
const LABEL_RE = /^[a-z0-9_.-]{1,24}$/;

let state = { users: {}, days: {}, cohorts: {}, today: { date: null, seen: [] } };
try { state = { ...state, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { /* first run */ }
let seen = new Set(state.today.seen);
let dirty = false;

export const dayOf = (now = new Date()) => new Date(now.getTime() + TZ * 60000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const addDays = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);

function bucket(date) {
  return (state.days[date] ??= { ev: {}, u: {}, nu: 0, src: {} });
}

/** Record one event. Returns false for anything malformed (silently ignored by the API). */
export function track(aid, event, { k, source } = {}, now = new Date()) {
  if (!AID_RE.test(String(aid)) || !EVENTS.includes(event)) return false;
  const date = dayOf(now);
  if (state.today.date !== date) { state.today.date = date; seen = new Set(); }
  const day = bucket(date);
  const label = LABEL_RE.test(String(k ?? '')) ? k : null;

  let user = state.users[aid];
  if (!user) {
    const src = LABEL_RE.test(String(source ?? '')) ? source : 'direct';
    user = state.users[aid] = { f: date, a: 1, s: src };
    day.nu += 1;
    day.src[src] = (day.src[src] || 0) + 1;
    (state.cohorts[date] ??= { n: 0, d1: 0, d7: 0, d30: 0 }).n += 1;
  } else {
    const off = daysBetween(user.f, date);
    if (off > 0 && off <= 30 && !(user.a & (2 ** off))) {
      user.a += 2 ** off;
      const c = state.cohorts[user.f];
      if (c && off === 1) c.d1 += 1;
      if (c && off === 7) c.d7 += 1;
      if (c && off === 30) c.d30 += 1;
    }
  }

  day.ev[event] = (day.ev[event] || 0) + 1;
  if (label) day.ev[`${event}.${label}`] = (day.ev[`${event}.${label}`] || 0) + 1;
  for (const key of ['_active', event, label ? `${event}.${label}` : null]) {
    if (key && !seen.has(`${aid}|${key}`)) { seen.add(`${aid}|${key}`); day.u[key] = (day.u[key] || 0) + 1; }
  }
  dirty = true;
  return true;
}

function prune(now = new Date()) {
  const today = dayOf(now);
  for (const [aid, u] of Object.entries(state.users)) if (daysBetween(u.f, today) > 31) delete state.users[aid];
  for (const d of Object.keys(state.days)) if (daysBetween(d, today) > KEEP_DAYS) delete state.days[d];
  for (const d of Object.keys(state.cohorts)) if (daysBetween(d, today) > KEEP_DAYS) delete state.cohorts[d];
}

export function flush() {
  if (!dirty) return;
  prune();
  state.today.seen = [...seen];
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(state));
  fs.renameSync(`${FILE}.tmp`, FILE);
  dirty = false;
}
setInterval(() => { try { flush(); } catch (e) { console.error('analytics flush:', e.message); } }, 30_000).unref();
process.once('SIGTERM', () => { try { flush(); } finally { process.exit(0); } });

const sumRange = (dates, pick) => dates.reduce((s, d) => s + (pick(state.days[d]) || 0), 0);
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** Everything the Studio dashboard needs, computed from the counters. */
export function report(now = new Date()) {
  const today = dayOf(now);
  const last = (n) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
  const d30 = last(30); const d7 = last(7);
  const u7 = (key) => sumRange(d7, (d) => d?.u[key]);

  const series = d30.map((date) => ({
    date, active: state.days[date]?.u._active || 0, newUsers: state.days[date]?.nu || 0,
    paid: state.days[date]?.ev.pay_success || 0,
  }));

  const cohorts = Object.entries(state.cohorts)
    .filter(([date]) => daysBetween(date, today) >= 1 && daysBetween(date, today) <= 45)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, c]) => {
      const age = daysBetween(date, today);
      return { date, users: c.n, d1: age >= 1 ? pct(c.d1, c.n) : null, d7: age >= 7 ? pct(c.d7, c.n) : null, d30: age >= 30 ? pct(c.d30, c.n) : null };
    });
  const avg = (key) => {
    const rows = cohorts.filter((c) => c[key] !== null && c.users >= 5);
    const users = rows.reduce((s, c) => s + c.users, 0);
    return users ? Math.round(rows.reduce((s, c) => s + c[key] * c.users, 0) / users * 10) / 10 : null;
  };

  const sources = {};
  for (const d of d30) for (const [s, n] of Object.entries(state.days[d]?.src || {})) sources[s] = (sources[s] || 0) + n;

  const events = {};
  for (const d of d7) for (const [e, n] of Object.entries(state.days[d]?.ev || {})) events[e] = (events[e] || 0) + n;

  const opens = u7('app_open');
  return {
    today,
    kpis: {
      activeToday: state.days[today]?.u._active || 0,
      newToday: state.days[today]?.nu || 0,
      activeWeekSum: u7('_active'),
      new30: sumRange(d30, (d) => d?.nu),
      paid30: sumRange(d30, (d) => d?.ev.pay_success),
      retention: { d1: avg('d1'), d7: avg('d7'), d30: avg('d30') },
    },
    series,
    funnel: [
      { step: 'Opened the app', users: opens },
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
