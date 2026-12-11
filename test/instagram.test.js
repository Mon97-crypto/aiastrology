import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Agents write drafts; only the owner's approval posts. Instagram is a stand-in here.
process.env.VERCEL = '1';
process.env.UROPAY_API_KEY = 'k'; process.env.UROPAY_SECRET = 's';
process.env.SESSION_SECRET = 'ig-test-secret-0123456789abcdef0123456789';
process.env.DATA_KEY = 'ig-test-data-key-0123456789abcdef0123456';
process.env.ADMIN_PASSWORD = 'studio-pass-123';
process.env.IG_AGENT_KEY = 'agent-key-0123456789-abcdefghijklmnop';
process.env.IG_ACCESS_TOKEN = 'tok-secret-123';
process.env.IG_DAILY_POSTS = '3';
process.env.IG_POLL_MS = '5'; process.env.IG_WAIT_MS = '60';
const log = []; let state = { status: 'FINISHED', failMedia: false, slow: 0 };
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', async () => {
    const url = new URL(req.url, 'http://x'); const params = Object.fromEntries(new URLSearchParams(b)); const q = Object.fromEntries(url.searchParams);
    const token = params.access_token || q.access_token; log.push({ method: req.method, path: url.pathname, params, q, token });
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (token !== 'tok-secret-123' && token !== 'tok-new-456') return send(401, { error: { message: 'Invalid OAuth access token' } });
    if (url.pathname.endsWith('/me')) return send(200, { user_id: '1789', username: 'astaaraastro', account_type: 'CREATOR' });
    if (url.pathname === '/refresh_access_token') return send(200, { access_token: 'tok-new-456', expires_in: 5184000 });
    if (req.method === 'POST' && url.pathname.endsWith('/media')) { if (state.failMedia) return send(400, { error: { message: 'Media could not be fetched from that link' } }); if (state.slow) await new Promise((r) => setTimeout(r, state.slow)); return send(200, { id: `c${log.length}` }); }
    if (req.method === 'POST' && url.pathname.endsWith('/media_publish')) return send(200, { id: `m${log.length}` });
    if (q.fields === 'status_code,status') return send(200, { status_code: state.status });
    if (q.fields === 'permalink') return send(200, { permalink: `https://www.instagram.com/p/${url.pathname.split('/').pop()}/` });
    send(404, { error: { message: 'unknown' } });
  });
});
await new Promise((ok) => mock.listen(0, ok));
process.env.IG_GRAPH_BASE = `http://localhost:${mock.address().port}`;
const { default: app } = await import('../server.js');
const ig = await import('../lib/instagram.js');
test.after(() => { mock.close(); mock.closeAllConnections?.(); });

const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections?.(); });
const call = (path, method = 'GET', headers = {}, body) => fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }));
const AGENT = { Authorization: `Bearer ${process.env.IG_AGENT_KEY}` };
await fetch(`${base}/api/meta`);
const login = await call('/api/admin/login', 'POST', {}, { password: 'studio-pass-123' });
const OWNER = { Authorization: `Bearer ${login.data.token}` };
const IMG = 'https://cdn.example.com/post.jpg'; const VID = 'https://cdn.example.com/reel.mp4';
const draft = async (b, who = AGENT) => (await call('/api/ig/drafts', 'POST', who, b)).data.draft;
const approve = (id, force) => call(`/api/admin/ig/drafts/${id}/approve`, 'POST', OWNER, force ? { force: true } : {});
const publishes = () => log.filter((l) => l.path.endsWith('/media_publish')).length;

test('the agent key adds and edits drafts but can never approve or post; every other door is locked', async () => {
  assert.equal((await call('/api/ig/drafts')).status, 401);
  assert.equal((await call('/api/ig/drafts', 'GET', { Authorization: 'Bearer wrong-wrong-wrong-wrong-wrong' })).status, 401);
  const made = await call('/api/ig/drafts', 'POST', AGENT, { type: 'image', caption: 'Today the Moon is in your 5th house.', media: [IMG], plannedFor: '2026-12-14', notes: 'from ig-caption' });
  assert.equal(made.status, 201); assert.equal(made.data.draft.status, 'draft'); assert.equal(made.data.draft.source, 'agent');
  const id = made.data.draft.id;
  // The agent cannot approve, reject, delete or post anything.
  for (const [m, p] of [['POST', `/api/admin/ig/drafts/${id}/approve`], ['POST', `/api/admin/ig/drafts/${id}/reject`], ['DELETE', `/api/admin/ig/drafts/${id}`], ['GET', '/api/admin/ig'], ['POST', '/api/admin/ig/token/refresh']]) {
    assert.equal((await call(p, m, AGENT, m === 'POST' ? {} : undefined)).status, 401, `${m} ${p}`);
  }
  assert.equal(publishes(), 0, 'nothing was posted');
  // Setting a status through the agent door does nothing.
  const sneaky = await call(`/api/ig/drafts/${id}`, 'PUT', AGENT, { status: 'posted', caption: 'Edited.' });
  assert.equal(sneaky.data.draft.status, 'draft'); assert.equal(sneaky.data.draft.caption, 'Edited.');
  assert.equal((await call('/api/ig/drafts', 'POST', AGENT, { media: ['http://insecure.example/x.jpg'] })).status, 400, 'only https links');
  assert.equal((await call('/api/ig/drafts', 'POST', AGENT, { media: ['https://user:pw@x.example/a.jpg'] })).status, 400, 'no links with passwords in them');
});

test('connection shows the handle; the token never appears in any answer', async () => {
  const r = await call('/api/admin/ig', 'GET', OWNER);
  assert.equal(r.data.connection.connected, true); assert.equal(r.data.connection.handle, 'astaaraastro'); assert.equal(r.data.agentKeySet, true);
  assert.ok(!JSON.stringify(r.data).includes('tok-secret-123') && !JSON.stringify(r.data).includes(process.env.IG_AGENT_KEY));
});

test('approving posts an image once, with the caption, and records the link', async () => {
  const d = await draft({ type: 'image', caption: 'The Moon moves house every two days or so. Check yours today.', media: [IMG] });
  const n = log.length;
  const r = await approve(d.id);
  assert.equal(r.status, 200); assert.equal(r.data.draft.status, 'posted'); assert.match(r.data.draft.permalink, /instagram\.com\/p\//);
  const made = log.slice(n).find((l) => l.path.endsWith('/media') && l.method === 'POST');
  assert.equal(made.params.image_url, IMG); assert.match(made.params.caption, /Moon moves house/);
  assert.ok(log.slice(n).some((l) => l.path.endsWith('/media_publish')));
  assert.equal((await approve(d.id)).status, 409, 'cannot post twice');
  assert.equal((await call('/api/admin/ig', 'GET', OWNER)).data.postedToday, 1);
});

test('warnings need an explicit "post anyway"; errors cannot be forced', async () => {
  const w = await draft({ type: 'image', caption: 'Guaranteed results for every Moon sign. Real astrologers checked it.', media: [IMG] });
  const before = publishes();
  const r = await approve(w.id);
  assert.equal(r.status, 409); assert.ok(r.data.warnings.some((x) => /guaranteed/.test(x)) && r.data.warnings.some((x) => /real astrologers/i.test(x)));
  assert.equal(publishes(), before, 'nothing posted on a warning');
  assert.equal((await approve(w.id, true)).data.draft.status, 'posted');
  const e = await draft({ type: 'image', caption: 'x'.repeat(2300), media: [IMG] });
  assert.equal((await approve(e.id, true)).status, 400, 'too long cannot be forced');
  const ph = await draft({ type: 'image', caption: 'Hello {{your number}}', media: [IMG] });
  assert.equal((await approve(ph.id, true)).status, 400, 'a placeholder cannot be forced');
  const nm = await draft({ type: 'image', caption: 'No picture yet', media: [] });
  assert.equal((await approve(nm.id, true)).status, 400, 'needs its media');
});

test('the daily limit protects the account', async () => {
  assert.equal(await ig.postedToday(), 2, 'two posts so far today');
  const third = await draft({ type: 'image', caption: 'The third of the day.', media: [IMG] });
  assert.equal((await approve(third.id)).status, 200);
  const d = await draft({ type: 'image', caption: 'One more for today.', media: [IMG] });
  const r = await approve(d.id);
  assert.equal(r.status, 429); assert.match(r.data.error, /daily limit/);
});

test('a video Instagram is still processing is finished later; a failure can be retried', async () => {
  process.env.IG_DAILY_POSTS = '10';
  state.status = 'IN_PROGRESS';
  const reel = await draft({ type: 'reel', caption: 'Your Moon sign has a word for 2027.', media: [VID] });
  const first = await approve(reel.id);
  assert.equal(first.status, 200); assert.equal(first.data.draft.status, 'processing');
  assert.equal((await call(`/api/admin/ig/drafts/${reel.id}/check`, 'POST', OWNER, {})).data.stillProcessing, true);
  state.status = 'FINISHED';
  const done = await call(`/api/admin/ig/drafts/${reel.id}/check`, 'POST', OWNER, {});
  assert.equal(done.data.draft.status, 'posted');
  const made = log.filter((l) => l.params.media_type === 'REELS').at(-1);
  assert.equal(made.params.video_url, VID);

  state.failMedia = true;
  const bad = await draft({ type: 'image', caption: 'This link will fail.', media: [IMG] });
  const f = await approve(bad.id);
  assert.equal(f.status, 502); assert.match(f.data.error, /could not be fetched/); assert.ok(!f.data.error.includes('tok-secret'));
  state.failMedia = false;
  assert.equal((await approve(bad.id)).data.draft.status, 'posted', 'a failed draft can be approved again');
});

test('a carousel creates each slide, then the carousel, then publishes', async () => {
  const d = await draft({ type: 'carousel', caption: 'Five things your Moon house says.', media: [IMG, IMG.replace('post', 'two'), IMG.replace('post', 'three')] });
  const n = log.length;
  assert.equal((await approve(d.id)).data.draft.status, 'posted');
  const posts = log.slice(n).filter((l) => l.method === 'POST' && l.path.endsWith('/media'));
  assert.equal(posts.filter((p) => p.params.is_carousel_item === 'true').length, 3);
  const parent = posts.at(-1); assert.equal(parent.params.media_type, 'CAROUSEL'); assert.equal(parent.params.children.split(',').length, 3);
  const short = await draft({ type: 'carousel', caption: 'Only one slide', media: [IMG] });
  assert.equal((await approve(short.id)).status, 400, 'a carousel needs 2 to 10 slides');
});

test('two taps on Approve post once', async () => {
  state.slow = 80;
  const d = await draft({ type: 'image', caption: 'A double tap should post once.', media: [IMG] });
  const before = publishes();
  const [a, b] = await Promise.all([approve(d.id), approve(d.id)]);
  state.slow = 0;
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(publishes() - before, 1);
});

test('reject, edit and delete follow the rules', async () => {
  const d = await draft({ type: 'story', caption: '', media: [IMG] });
  assert.equal((await call(`/api/admin/ig/drafts/${d.id}/reject`, 'POST', OWNER, {})).data.draft.status, 'rejected');
  assert.equal((await approve(d.id)).status, 409, 'a rejected draft is not posted');
  const edited = await call(`/api/admin/ig/drafts/${d.id}`, 'PUT', OWNER, { caption: 'Back in the queue' });
  assert.equal(edited.data.draft.status, 'draft', 'editing a rejected draft puts it back');
  assert.equal((await call(`/api/admin/ig/drafts/${d.id}`, 'DELETE', OWNER)).status, 200);
  const posted = (await call('/api/admin/ig', 'GET', OWNER)).data.drafts.find((x) => x.status === 'posted');
  assert.equal((await call(`/api/ig/drafts/${posted.id}`, 'PUT', AGENT, { caption: 'Changing history' })).status, 409, 'a posted draft cannot be edited');
});

test('renewing the token stores the new one sealed and uses it afterwards', async () => {
  const r = await call('/api/admin/ig/token/refresh', 'POST', OWNER, {});
  assert.equal(r.status, 200); assert.ok(r.data.daysLeft >= 59);
  const kv = await import('../lib/kv.js');
  const raw = await kv.cmd('GET', 'ig:token'); assert.ok(raw.includes('_enc') && !raw.includes('tok-new-456'), 'sealed in storage');
  const n = log.length; await call('/api/admin/ig', 'GET', OWNER);
  assert.equal(log.slice(n).find((l) => l.path.endsWith('/me')).token, 'tok-new-456');
  assert.equal((await call('/api/admin/ig', 'GET', OWNER)).data.connection.tokenDaysLeft >= 59, true);
});

test('lint catches the brand rules', () => {
  const l = (caption) => ig.lintDraft({ type: 'image', caption, media: [IMG] });
  assert.deepEqual(l('Your sky today, in plain words.').warnings, []);
  assert.ok(l('Your day — in one line').warnings.some((x) => /dash/.test(x)));
  assert.ok(l('You will definitely marry this year').warnings.some((x) => /definitely/.test(x)));
  assert.ok(l('Shiva is speaking to you in the chat').warnings.some((x) => /Shiva himself/.test(x)));
  assert.ok(l('Remove your bad luck today').warnings.some((x) => /bad luck/.test(x)));
  assert.ok(l('#a '.repeat(31)).errors.some((x) => /hashtags/.test(x)));
});
