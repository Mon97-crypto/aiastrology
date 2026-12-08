# Deploying Astaara on Vercel

Astaara runs on Vercel as a static site plus one server function. The static files in `public/` are served by Vercel's CDN, and every `/api/*` request runs the Express app in `api/index.js`. Two things give it what a normal server keeps on its own disk and clock.

| What | Vercel product | Why |
|---|---|---|
| Passes, notification subscribers, analytics, keys | **Neon Postgres** or **Upstash Redis** (both have free tiers in the Marketplace) | Vercel functions have no permanent disk |
| Astaara's notes | **A call to `/api/cron/notes` every 10 minutes** | Vercel functions can't run a background timer |

## 1. Import the project
1. Go to vercel.com → **Add New → Project** and import the GitHub repo.
2. The settings come from `vercel.json`. Framework preset should be **Other**, with no build command and `public` as the output directory.
3. Don't deploy yet. Add storage first.

## 2. Add a database (about 2 minutes)
1. **A database: pick one.**
   - **Neon:** Storage → Create → **Neon** (Serverless Postgres), free plan, connected to this project. It adds `DATABASE_URL`. Astaara creates its three small tables (`kv_strings`, `kv_hash`, `kv_set`) on first use.
   - **Upstash:** Storage → Create → **Upstash → Redis**, free plan. It adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.

   If both are connected, Upstash is used.

**Node version:** `package.json` pins Node **22.x**, the version Astaara is tested on. Vercel uses that unless the project's **Settings → General → Node.js Version** overrides it, so set that to 22.x too. A newer Node chosen automatically can stop the app from starting ("Unexpected token 'export'").

## 3. Environment variables (Settings → Environment Variables)

| Name | Value |
|---|---|
| `ADMIN_PASSWORD` | Your Studio password. Open `/#studio` (no link to it anywhere in the app) for your analytics and **Tester mode**: everything free on your device for testing, left out of the analytics. |
| `SESSION_SECRET` | A long random string. Optional: one is generated and kept in Redis if you skip it. |
| `GOOGLE_CLIENT_ID` | From Google Cloud (section 5). Turns on sign-in, profiles, the People Vault and the daily check-in pulse. Not a secret. |
| `CRON_SECRET` | At least 16 random characters (e.g. the output of `openssl rand -hex 32`). It protects the notes endpoint; use the same value in cron-job.org. |
| `VAPID_SUBJECT` | `mailto:` plus your support email, e.g. `mailto:hello@yourdomain.in`. Push services contact this address if something goes wrong; iPhones need a real one. The push keys themselves are generated and stored for you. |
| `ANTHROPIC_API_KEY` | For Astaara's AI readings and Ask. |
| `UROPAY_API_KEY`, `UROPAY_SECRET` | To sell the pass by UPI with UroPay. See "Payments with UroPay" below. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | When you're ready to sell the pass. Leave them empty and everything stays unlocked. |

Then **Deploy**. Open `https://your-app.vercel.app/api/health`. It should show `"storage":"postgres"` (Neon) or `"storage":"redis"` (Upstash),.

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

## 5. Sign in with Google
1. Go to console.cloud.google.com, create a project called "Astaara", then open **APIs & Services → OAuth consent screen**:
   - User type: **External**.
   - App name: Astaara, plus your support email and logo.
   - Scopes: just **email** and **profile**.
   - Publish the app, so it isn't left in testing mode.
2. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID** and choose **Web application**. Under **Authorized JavaScript origins**, add `https://your-domain` and `https://your-app.vercel.app`. No redirect URIs are needed.
3. Copy the **Client ID** (ending in `.apps.googleusercontent.com`) into Vercel as `GOOGLE_CLIENT_ID` and redeploy.

From then on, everyone signs in with Google and goes through a short set-up (name, birth details, life now, astrologer persona). Passes and question packs live on the account, so they work on every phone. Google sign-in doesn't work inside Instagram's or Facebook's built-in browser, so the sign-in screen tells those visitors to open the link in Chrome or Safari.

## 6. Payments with UroPay (UPI straight to your bank)
1. Sign up at app.uropay.me. Under **API KEYS**, click **Regenerate keys**, then copy the key and secret into `UROPAY_API_KEY` and `UROPAY_SECRET` in Vercel.
2. In the UroPay dashboard, set your **UPI ID (VPA)** and name: payments go straight to that account.
3. Under **Webhooks**, add `https://<your-domain>/api/pass/upi/webhook`.
4. Install the **UroPay companion app** on the Android phone that receives your bank's UPI credit SMS, and keep it running. It reads only those SMS and confirms payments, usually within 2 minutes. Without it, every payment waits for you to approve it by hand in the UroPay dashboard.
5. Use the dashboard's **TEST** environment for a ₹ test payment first, then switch to **PRODUCTION**.

How a purchase works for your user:
- They enter their email and tap **Pay ₹599 with UPI**.
- On a phone they tap **Open GPay / PhonePe / Paytm**; on a computer they scan the QR code.
- They paste the 12-digit UPI reference number (UTR) and tap **Confirm payment**.
- The pass unlocks as soon as UroPay confirms the payment.

If confirmation goes to manual review, the pass unlocks by itself the next time they open Astaara after you approve it. They can restore the pass on any phone with their email and the UTR.

## 7. Domain
Settings → Domains → add `astaara.in` (or yours) and follow the DNS steps. HTTPS is automatic.

## Good to know
- **Neon free tier:** 0.5 GB storage, which is plenty for passes, subscribers and analytics for a long time. Neon pauses when idle, so the first request after a quiet spell takes about a second longer.
- **Upstash free tier:** 500k commands a month. Each app open or analytics event uses a handful. Around 2–3k daily users, move to pay-as-you-go (about $0.20 per 100k commands).
- **Local runs and Render** still work unchanged. Without a database URL, everything is stored in `DATA_DIR/kv.json`.

## Custom domain (www.astaaraastro.store)

1. Vercel → your project → Settings → Domains: add `www.astaaraastro.store` and `astaaraastro.store`. Copy the DNS records Vercel shows into your registrar's DNS page, exactly as shown.
2. In the same page, set `astaaraastro.store` to redirect to `www.astaaraastro.store`.
3. Environment variables: add `CANONICAL_HOST` = `www.astaaraastro.store`, then redeploy. Every page request on any other address (apex, the vercel.app address) is then sent there permanently, and canonical links, the sitemap and share images all use it.
4. Google Cloud Console → Credentials → your OAuth client → Authorized JavaScript origins: add `https://www.astaaraastro.store`.
5. UroPay dashboard → Webhooks: `https://www.astaaraastro.store/api/pass/upi/webhook`.
6. Google Search Console: add the `https://www.astaaraastro.store/` property and submit `/sitemap.xml`.
