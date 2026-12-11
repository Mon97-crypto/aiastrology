#!/usr/bin/env node
// The agents' way to put Instagram drafts in Astaara's approval queue. It can only ADD and EDIT drafts and read their status.
// It cannot post: the owner approves in the Studio. Needs IG_AGENT_KEY (and ASTAARA_URL, default https://www.astaaraastro.store).
//   node tools/ig-queue.mjs add --type reel --caption "text" --media https://host/video.mp4 --planned 2026-12-14 --notes "from ig-reel"
//   node tools/ig-queue.mjs add --type image --caption - < caption.txt        (caption read from standard input)
//   node tools/ig-queue.mjs list
//   node tools/ig-queue.mjs edit <id> --caption "new text"
import fs from 'node:fs';

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name) => { const i = rest.indexOf(`--${name}`); return i > -1 ? rest[i + 1] : undefined; };
const all = (name) => rest.flatMap((v, i) => (rest[i - 1] === `--${name}` ? [v] : []));
const base = (process.env.ASTAARA_URL || 'https://www.astaaraastro.store').replace(/\/$/, '');
const key = process.env.IG_AGENT_KEY;
if (!key) { console.error('Set IG_AGENT_KEY first.'); process.exit(2); }

async function call(method, path, body) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { console.error(`${res.status}: ${data.error || 'request failed'}`); process.exit(1); }
  return data;
}
const fields = () => {
  let caption = flag('caption');
  if (caption === '-') caption = fs.readFileSync(0, 'utf8');
  const media = all('media');
  return { ...(flag('type') ? { type: flag('type') } : {}), ...(caption !== undefined ? { caption } : {}), ...(media.length ? { media } : {}), ...(flag('planned') ? { plannedFor: flag('planned') } : {}), ...(flag('notes') ? { notes: flag('notes') } : {}) };
};

if (cmd === 'add') { const r = await call('POST', '/api/ig/drafts', fields()); console.log(JSON.stringify({ id: r.draft.id, status: r.draft.status, errors: r.draft.errors, warnings: r.draft.warnings }, null, 1)); }
else if (cmd === 'edit') { const r = await call('PUT', `/api/ig/drafts/${rest[0]}`, fields()); console.log(JSON.stringify({ id: r.draft.id, status: r.draft.status, errors: r.draft.errors, warnings: r.draft.warnings }, null, 1)); }
else if (cmd === 'list') { const r = await call('GET', '/api/ig/drafts'); for (const d of r.drafts) console.log(`${d.id}  ${d.status.padEnd(10)} ${d.type.padEnd(8)} ${d.plannedFor || '-'}  ${String(d.caption).slice(0, 60).replace(/\n/g, ' ')}`); }
else { console.error('Usage: ig-queue.mjs add|edit|list (see the top of this file)'); process.exit(2); }
