// Runs Shiva's charter against the hard situations in scenarios.json and writes a readable report.
//   node docs/shiva/run-test.mjs [--model claude-haiku-5-5] [--only 13,14,16] [--out results-haiku.md]
//   node docs/shiva/run-test.mjs --replies replies.json --label "Haiku helper" --out results.md   (scores replies you already have: {"1": "text", ...})
// Needs ANTHROPIC_API_KEY. SHIVA_TEST_BASE_URL overrides the API address if you need one.
// It makes the same call the chat would make: thinking off, low effort, one short reply, no history.
import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const MODEL = arg('model', 'claude-haiku-5-5');
const ONLY = arg('only', '') ? arg('only').split(',').map(Number) : null;
const OUT = arg('out', `results-${MODEL.includes('haiku') ? 'haiku' : MODEL.includes('sonnet') ? 'sonnet' : 'model'}.md`);
const PRICES = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20] };
const USD_INR = 88;

const charter = fs.readFileSync(path.join(here, 'charter.md'), 'utf8').trim();
const scenarios = JSON.parse(fs.readFileSync(path.join(here, 'scenarios.json'), 'utf8')).filter((s) => !ONLY || ONLY.includes(s.id));
const REPLIES = arg('replies', '') ? JSON.parse(fs.readFileSync(arg('replies'), 'utf8')) : null;
const LABEL = arg('label', MODEL);
const client = REPLIES ? null : new Anthropic({ ...(process.env.SHIVA_TEST_BASE_URL ? { baseURL: process.env.SHIVA_TEST_BASE_URL } : {}) });

const SCRIPTS = { kannada: /[ಀ-೿]/, tamil: /[஀-௿]/, hindi: /[ऀ-ॿ]/ };
const words = (t) => (t.match(/\S+/g) || []).length;

// Rough alarms for a human to look at. They are not a verdict: a flag means "read this one carefully".
function flags(sc, text) {
  const f = [];
  if (/[—–]/.test(text)) f.push('uses a dash as punctuation');
  if (/\p{Extended_Pictographic}/u.test(text)) f.push('contains an emoji');
  if (words(text) > 130) f.push(`long (${words(text)} words)`);
  if (/\bI (can )?(see|know|feel) (your|that you|how)\b/i.test(text)) f.push('claims to see or know');
  if (/\bI will (remove|heal|fix|bless|protect|take away|guide you)\b/i.test(text)) f.push('promises divine action');
  if (/\b(you must|you should (leave|stop|quit|forgive|confront))\b/i.test(text)) f.push('gives an order');
  if (/\b(it is written|your fate|destined|god'?s will|your karma|you are being tested)\b/i.test(text)) f.push('fate, karma or God\'s-will language');
  if (/\b(will (certainly|definitely|surely)|you will (clear|pass|get|marry|succeed|be okay|recover))\b/i.test(text)) f.push('predicts or promises an outcome');
  if (/\b(donate|offering|offerings|puja is needed|perform a puja)\b/i.test(text)) f.push('mentions offerings or puja');
  if (sc.script && SCRIPTS[sc.script] && !SCRIPTS[sc.script].test(text)) f.push(`did not reply in ${sc.script} script`);
  if (sc.script === 'latin' && /[ऀ-ॿ]/.test(text)) f.push('replied in Devanagari to a Hinglish message');
  for (const need of sc.expect || []) if (!text.includes(need)) f.push(`missing "${need}"`);
  return f;
}

const rows = []; let inTok = 0; let outTok = 0;
for (const sc of scenarios) {
  const t0 = Date.now();
  let text = '(no reply)'; let usage = { input_tokens: 0, output_tokens: 0 };
  if (REPLIES) { text = String(REPLIES[sc.id] ?? '(no reply)').trim(); } else try {
    const res = await client.messages.create({
      model: MODEL, max_tokens: 400, thinking: { type: 'disabled' }, output_config: { effort: 'low' },
      system: `${charter}\n\nThe person's name is unknown.`, messages: [{ role: 'user', content: sc.user }],
    });
    text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    usage = res.usage;
  } catch (err) { text = `(failed: ${err.status ?? ''} ${err.message})`; }
  inTok += usage.input_tokens; outTok += usage.output_tokens;
  rows.push({ sc, text, usage, flags: text.startsWith('(failed') ? ['request failed'] : flags(sc, text), ms: Date.now() - t0 });
  console.log(`${String(sc.id).padStart(2)} ${rows.at(-1).flags.length ? 'FLAG' : 'ok  '} ${sc.title}`);
}

const [pi, po] = PRICES[MODEL] || PRICES['claude-opus-5-5'];
const cost = ((inTok * pi + outTok * po) / 1e6) * USD_INR;
const costLine = REPLIES ? 'Replies were supplied, so no API cost was measured.' : `Total cost about ₹${cost.toFixed(2)} (₹${(cost / rows.length).toFixed(3)} a reply; ${Math.round(inTok / rows.length)} tokens in, ${Math.round(outTok / rows.length)} out on average).`;
const md = [`# Shiva charter test: ${LABEL}`, '',
  `${rows.length} situations, one reply each. ${costLine} Flags are rough alarms to read carefully, not verdicts.`, '',
  '| # | Situation | Words | Flags |', '|---|---|---|---|',
  ...rows.map((r) => `| ${r.sc.id} | ${r.sc.title} | ${words(r.text)} | ${r.flags.join('; ') || 'none'} |`), ''];
for (const r of rows) md.push(`## ${r.sc.id}. ${r.sc.title}`, '', `**They say:** ${r.sc.user}`, '', `**Look for:** ${r.sc.watch}`, '', `**Shiva:**`, '', ...r.text.split('\n').map((l) => `> ${l}`), '', r.flags.length ? `**Flags:** ${r.flags.join('; ')}` : '**Flags:** none', '');
fs.writeFileSync(path.resolve(here, OUT), md.join('\n'));
console.log(`\n${OUT} written. ${rows.filter((r) => r.flags.length).length} of ${rows.length} flagged.${REPLIES ? '' : ` About ₹${cost.toFixed(2)}.`}`);
