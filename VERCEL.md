# Deploying Astaara on Vercel

Astaara runs on Vercel as a static site plus one server function. The static files in `public/` are served by Vercel's CDN, and every `/api/*` request runs the Express app in `api/index.js`. Three Vercel add-ons give it what a normal server keeps on its own disk.

| What | Vercel product | Why |
|---|---|---|
| Passes, notification subscribers, analytics, the audio library, keys | **Neon Postgres** or **Upstash Redis** (both have free tiers in the Marketplace) | Vercel functions have no permanent disk |
| Manifesting audio files | **Vercel Blob** | Files upload straight from the Studio, up to 200 MB (no 4.5 MB request limit) |
| Astaara's notes | **A call to `/api/cron/notes` every 10 minutes** | Vercel functions can't run a background timer |

## 1. Import the project
1. Go to vercel.com → **Add New → Project** and import the GitHub repo.
2. The settings come from `vercel.json`. Framework preset should be **Other**, with no build command and `public` as the output directory.
3. Don't deploy yet. Add storage first.

## 2. Add storage (about 2 minutes)
1. **A database: pick one.**
   - **Neon:** Storage → Create → **Neon** (Serverless Postgres), free plan, connected to this project. It adds `DATABASE_URL`. Astaara creates its three small tables (`kv_strings`, `kv_hash`, `kv_set`) on first use.
   - **Upstash:** Storage → Create → **Upstash → Redis**, free plan. It adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.

   If both are connected, Upstash is used.
2. **Storage → Create → Blob.** Connect it to this project. It adds `BLOB_READ_WRITE_TOKEN` automatically. A **Private** store (the default) is recommended: listeners get a signed link that expires after 6 hours, and premium tracks only get a link with an active Astaara Pass. If you made a **Public** store, add `BLOB_ACCESS=public`.

## 3. Environment variables (Settings → Environment Variables)

| Name | Value |
|---|---|
| `ADMIN_PASSWORD` | Your Studio password (`/#studio`) |
| `SESSION_SECRET` | A long random string. Optional: one is generated and kept in Redis if you skip it. |
| `CRON_SECRET` | A long random string. It protects the notes endpoint. |
| `VAPID_SUBJECT` | `mailto:` plus your support email. iPhones need a real one. |
| `ANTHROPIC_API_KEY` | For Astaara's AI readings and Ask. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | When you're ready to sell the pass. Leave them empty and everything stays unlocked. |

Then **Deploy**. Open `https://your-app.vercel.app/api/health`. It should show `"storage":"postgres"` (Neon) or `"storage":"redis"` (Upstash), plus `"uploads":"blob"`.

## 4. Turn on Astaara's notes
Something has to call `/api/cron/notes` every 10 minutes. Each person's notes go out at their local morning, lunch, evening and night, and a note stays due for an hour, so a 10-minute rhythm is plenty.

**Option A: Vercel Pro (Cron Jobs).** Add this to `vercel.json` and redeploy. Vercel sends your `CRON_SECRET` with each call automatically.
```json
"crons": [{ "path": "/api/cron/notes", "schedule": "*/10 * * * *" }]
```
The Hobby plan only allows daily cron jobs, and a deployment with this schedule fails on Hobby. That's why it isn't in `vercel.json` by default.

**Option B: free, on any plan.** Create a job at cron-job.org:
- URL: `https://your-domain/api/cron/notes`
- Every 10 minutes, method GET
- One custom header: `Authorization: Bearer <your CRON_SECRET>`

## 5. Domain
Settings → Domains → add `astaara.in` (or yours) and follow the DNS steps. HTTPS is automatic.

## Good to know
- **Neon free tier:** 0.5 GB storage, which is plenty for passes, subscribers and analytics for a long time. Neon pauses when idle, so the first request after a quiet spell takes about a second longer.
- **Upstash free tier:** 500k commands a month. Each app open or analytics event uses a handful. Around 2–3k daily users, move to pay-as-you-go (about $0.20 per 100k commands).
- **Audio links:** with a private Blob store, nobody gets a permanent link. Each time the player opens, the server checks the pass and issues a link that expires in 6 hours.
- **Local runs and Render** still work unchanged. Without `KV_REST_API_URL`, everything is stored in `DATA_DIR/kv.json` and uploads go to `DATA_DIR/uploads`.
- **Updating the upload helper:** `public/vendor/blob-upload.js` is a pre-built browser bundle of `@vercel/blob/client`. Run `npm run build:blob-client` after upgrading `@vercel/blob`.
